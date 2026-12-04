import fs from "fs";
import { prisma } from "../src/config/prisma";
import { api, ZERO_UUID } from "./helpers/http";
import { createUser, createProject, createPublication, DEFAULT_PASSWORD } from "./helpers/factories";

// BUG-07: catálogo de erros. Cada caso dispara o erro de verdade (Express + Postgres de teste)
// e confere status e mensagem: em português, sem texto técnico. Com ERROR_CATALOG_OUT=<arquivo>,
// grava a tabela "cenário → status → mensagem" para revisão.

type Res = { status: number; body: { message?: unknown } };
interface Case { area: string; scenario: string; status: number; run: () => Promise<Res> }

const TECHNICAL = /validation error|unauthorized|forbidden|internal server|not found|invalid|expected|too (small|big)|required|cannot (get|post)|prisma|stack|undefined|null|\{|\}/i;
const rows: string[] = [];

async function scene() {
  const owner   = await createUser({ role: "PROFESSOR" });
  const student = await createUser();
  const stranger = await createUser();
  const project = await createProject({ owner: owner.user, members: [student.user] });
  const pub = await createPublication({ projectId: project.id, author: student.user });
  return { owner, student, stranger, project, pub };
}

describe("catálogo de mensagens de erro (BUG-07)", () => {
  it("todas as mensagens de erro são humanas e em português", async () => {
    const s = await scene();
    const full = await createProject({ owner: s.owner.user, vacancies: 1, members: [s.student.user] });
    const as = (u: { bearer: string }) => u.bearer;

    const cases: Case[] = [
      // Autenticação e conta
      { area: "Cadastro", scenario: "e-mail já cadastrado", status: 409, run: () => api().post("/auth/register").send({ name: "Fulano", email: s.student.user.email, password: "Senha1234", role: "ALUNO", institution: "Inst" }) },
      { area: "Cadastro", scenario: "senha fraca", status: 400, run: () => api().post("/auth/register").send({ name: "Fulano", email: "novo@x.com", password: "abc", role: "ALUNO" }) },
      { area: "Cadastro", scenario: "e-mail inválido", status: 400, run: () => api().post("/auth/register").send({ name: "Fulano", email: "nao-e-email", password: "Senha1234", role: "ALUNO" }) },
      { area: "Login", scenario: "senha errada", status: 401, run: () => api().post("/auth/login").send({ email: s.student.user.email, password: "Errada123" }) },
      { area: "Login", scenario: "e-mail não cadastrado (mesma resposta)", status: 401, run: () => api().post("/auth/login").send({ email: "ninguem@x.com", password: DEFAULT_PASSWORD }) },
      { area: "Login", scenario: "e-mail em formato inválido", status: 400, run: () => api().post("/auth/login").send({ email: "abc", password: "x" }) },
      { area: "Sessão", scenario: "sem login", status: 401, run: () => api().get("/auth/me") },
      { area: "Sessão", scenario: "token inválido/expirado", status: 401, run: () => api().get("/auth/me").set("Authorization", "Bearer abc.def.ghi") },
      { area: "Sessão", scenario: "renovar sessão sem cookie", status: 401, run: () => api().post("/auth/refresh").send({}) },
      { area: "Senha", scenario: "link de redefinição inválido", status: 400, run: () => api().post("/auth/reset-password").send({ token: "a".repeat(64), password: "NovaSenha123" }) },
      { area: "Senha", scenario: "nova senha fraca", status: 400, run: () => api().post("/auth/reset-password").send({ token: "a".repeat(64), password: "abc" }) },
      { area: "Perfil", scenario: "foto com URL inválida", status: 400, run: () => api().patch("/users/me").set("Authorization", as(s.student)).send({ avatar: "nao-e-url" }) },
      { area: "Perfil", scenario: "usuário inexistente", status: 404, run: () => api().get(`/users/${ZERO_UUID}`) },

      // Projetos
      { area: "Projeto", scenario: "criar sem login", status: 401, run: () => api().post("/projects").send({}) },
      { area: "Projeto", scenario: "título curto", status: 400, run: () => api().post("/projects").set("Authorization", as(s.owner)).send({ title: "abc", description: "Descricao com mais de vinte caracteres", area: "CONTROLE_SISTEMAS", vacancies: 2, tempo: "1 mes", escopo: "Escopo ok" }) },
      { area: "Projeto", scenario: "escopo vazio", status: 400, run: () => api().post("/projects").set("Authorization", as(s.owner)).send({ title: "Projeto ok", description: "Descricao com mais de vinte caracteres", area: "CONTROLE_SISTEMAS", vacancies: 2, tempo: "1 mes", escopo: "" }) },
      { area: "Projeto", scenario: "projeto inexistente", status: 404, run: () => api().get(`/projects/${ZERO_UUID}`) },
      { area: "Projeto", scenario: "editar projeto de outro", status: 403, run: () => api().patch(`/projects/${s.project.id}`).set("Authorization", as(s.stranger)).send({ title: "Tentativa de edicao" }) },
      { area: "Projeto", scenario: "excluir projeto de outro", status: 403, run: () => api().delete(`/projects/${s.project.id}`).set("Authorization", as(s.student)) },
      { area: "Participação", scenario: "pedir para entrar no próprio projeto", status: 400, run: () => api().post(`/projects/${s.project.id}/join-request`).set("Authorization", as(s.owner)).send({ message: "Quero entrar" }) },
      { area: "Participação", scenario: "já é membro", status: 409, run: () => api().post(`/projects/${s.project.id}/join-request`).set("Authorization", as(s.student)).send({ message: "Quero entrar" }) },
      { area: "Participação", scenario: "mensagem vazia", status: 400, run: () => api().post(`/projects/${s.project.id}/join-request`).set("Authorization", as(s.stranger)).send({ message: "  " }) },
      { area: "Participação", scenario: "aprovar pedido sem vaga", status: 409, run: async () => {
        await api().post(`/projects/${full.id}/join-request`).set("Authorization", as(s.stranger)).send({ message: "Quero entrar" });
        const req = await prisma.memberRequest.findFirstOrThrow({ where: { projectId: full.id, userId: s.stranger.user.id } });
        return api().patch(`/member-requests/${req.id}`).set("Authorization", as(s.owner)).send({ status: "APPROVED" });
      } },
      { area: "Participação", scenario: "sair de projeto do qual não participa", status: 403, run: () => api().delete(`/projects/${s.project.id}/leave`).set("Authorization", as(s.stranger)) },
      { area: "Participação", scenario: "remover membro sem ser o dono", status: 403, run: () => api().delete(`/projects/${s.project.id}/members/${s.owner.user.id}`).set("Authorization", as(s.student)) },

      // Publicações
      { area: "Publicação", scenario: "resumo curto", status: 400, run: () => api().post("/publications").set("Authorization", as(s.student)).send({ title: "Titulo ok", abstract: "curto", type: "ARTICLE", year: 2026, projectId: s.project.id }) },
      { area: "Publicação", scenario: "ano inválido", status: 400, run: () => api().post("/publications").set("Authorization", as(s.student)).send({ title: "Titulo ok", abstract: "Resumo com mais de dez", type: "ARTICLE", year: 1500, projectId: s.project.id }) },
      { area: "Publicação", scenario: "publicar em projeto do qual não participa", status: 403, run: () => api().post("/publications").set("Authorization", as(s.stranger)).send({ title: "Titulo ok", abstract: "Resumo com mais de dez", type: "ARTICLE", year: 2026, projectId: s.project.id }) },
      { area: "Publicação", scenario: "pendente vista por estranho", status: 404, run: () => api().get(`/publications/${s.pub.id}`).set("Authorization", as(s.stranger)) },
      { area: "Publicação", scenario: "editar sem ser autor", status: 403, run: () => api().patch(`/publications/${s.pub.id}`).set("Authorization", as(s.stranger)).send({ title: "Outro titulo" }) },
      { area: "Revisão", scenario: "aprovar sem ser o professor do projeto", status: 403, run: () => api().patch(`/publications/${s.pub.id}/approve`).set("Authorization", as(s.student)) },
      { area: "Revisão", scenario: "sugestão vazia", status: 400, run: () => api().post(`/publications/${s.pub.id}/suggest`).set("Authorization", as(s.owner)).send({ suggestion: "" }) },
      { area: "Publicação", scenario: "excluir sem permissão", status: 403, run: () => api().delete(`/publications/${s.pub.id}`).set("Authorization", as(s.stranger)) },

      // Tópicos e atividades
      { area: "Tópico", scenario: "criar sem ser membro", status: 403, run: () => api().post(`/projects/${s.project.id}/posts`).set("Authorization", as(s.stranger)).send({ title: "Novidade", content: "Conteudo do topico com mais de vinte caracteres" }) },
      { area: "Tópico", scenario: "título vazio", status: 400, run: () => api().post(`/projects/${s.project.id}/posts`).set("Authorization", as(s.student)).send({ title: "", content: "" }) },
      { area: "Atividade", scenario: "criar sem ser membro", status: 403, run: () => api().post(`/projects/${s.project.id}/activities`).set("Authorization", as(s.stranger)).send({ title: "Tarefa", dueDate: "2099-01-01", responsibleIds: [s.student.user.id] }) },
      { area: "Atividade", scenario: "prazo no passado", status: 400, run: () => api().post(`/projects/${s.project.id}/activities`).set("Authorization", as(s.owner)).send({ title: "Tarefa", dueDate: "2000-01-01", responsibleIds: [s.student.user.id] }) },
      { area: "Atividade", scenario: "sem responsável", status: 400, run: () => api().post(`/projects/${s.project.id}/activities`).set("Authorization", as(s.owner)).send({ title: "Tarefa", dueDate: "2099-01-01", responsibleIds: [] }) },

      // Notificações, upload, IA
      { area: "Revisão", scenario: "professor coautor tenta editar em revisão", status: 403, run: async () => {
        await prisma.publication.update({ where: { id: s.pub.id }, data: { authors: { connect: { id: s.owner.user.id } } } });
        return api().patch(`/publications/${s.pub.id}`).set("Authorization", as(s.owner)).send({ title: "Ajuste do professor" });
      } },
      { area: "Notificação", scenario: "notificação inexistente", status: 404, run: () => api().patch(`/notifications/${ZERO_UUID}/read`).set("Authorization", as(s.stranger)) },
      { area: "Notificação", scenario: "marcar notificação de outro como lida (igual à inexistente)", status: 404, run: async () => {
        const n = await prisma.notification.create({ data: { userId: s.owner.user.id, type: "SYSTEM", message: "x" } });
        return api().patch(`/notifications/${n.id}/read`).set("Authorization", as(s.stranger));
      } },
      { area: "Upload", scenario: "assinatura sem login", status: 401, run: () => api().post("/uploads/signature") },
      { area: "IA", scenario: "IA sem chave configurada", status: 503, run: () => api().post("/ai/suggest-abstract").set("Authorization", as(s.student)).send({ title: "Robotica" }) },
      { area: "IA", scenario: "pedir sugestão sem título", status: 400, run: () => api().post("/ai/suggest-tags").set("Authorization", as(s.student)).send({ title: "" }) },

      // Requisição
      { area: "Geral", scenario: "JSON malformado", status: 400, run: () => api().post("/auth/login").set("Content-Type", "application/json").send('{"email":') },
      { area: "Geral", scenario: "endereço inexistente na API", status: 404, run: () => api().get("/rota-que-nao-existe") },
    ];

    const failures: string[] = [];
    for (const c of cases) {
      const res = await c.run();
      const msg = typeof res.body?.message === "string" ? res.body.message : "";
      rows.push(`| ${c.area} | ${c.scenario} | ${res.status} | ${msg || "(sem mensagem)"} |`);
      if (res.status !== c.status) failures.push(`${c.area} / ${c.scenario}: status ${res.status}, esperado ${c.status} (${msg})`);
      else if (!msg || TECHNICAL.test(msg)) failures.push(`${c.area} / ${c.scenario}: mensagem inadequada "${msg}"`);
    }

    const out = process.env.ERROR_CATALOG_OUT;
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- caminho vem do dev (ERROR_CATALOG_OUT), só em teste
    if (out) fs.writeFileSync(out, ["| Área | Cenário | Status | Mensagem |", "|---|---|---|---|", ...rows].join("\n"));
    expect(failures).toEqual([]);
  });
});
