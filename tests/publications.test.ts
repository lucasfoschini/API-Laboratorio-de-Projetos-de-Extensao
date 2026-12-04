import { prisma } from "../src/config/prisma";
import { api, ZERO_UUID } from "./helpers/http";
import { createProject, createPublication, createUser, publicationBody } from "./helpers/factories";

async function scene() {
  const owner = await createUser({ role: "PROFESSOR" });
  const student = await createUser();
  const outsider = await createUser();
  const otherProf = await createUser({ role: "PROFESSOR" });
  const project = await createProject({ owner: owner.user, members: [student.user] });
  return { owner, student, outsider, otherProf, project };
}


describe("publicações: criação", () => {
  it("ALUNO membro cria -> pendente, autor = ele", async () => {
    const s = await scene();
    const res = await api().post("/publications").set("Authorization", s.student.bearer).send(publicationBody(s.project.id));
    expect(res.status).toBe(201);
    expect(res.body.approved).toBe(false);
    expect(res.body.userId).toBe(s.student.user.id);
  });

  it("PROFESSOR (dono) cria -> aprovada", async () => {
    const s = await scene();
    const res = await api().post("/publications").set("Authorization", s.owner.bearer).send(publicationBody(s.project.id));
    expect(res.status).toBe(201);
    expect(res.body.approved).toBe(true);
  });

  it("campos extras (approved, userId, revisionRequested) são ignorados", async () => {
    const s = await scene();
    const res = await api()
      .post("/publications")
      .set("Authorization", s.student.bearer)
      .send({ ...publicationBody(s.project.id), approved: true, userId: s.owner.user.id, revisionRequested: true });
    expect(res.status).toBe(201);
    const db = await prisma.publication.findUniqueOrThrow({ where: { id: res.body.id } });
    expect(db.approved).toBe(false);
    expect(db.userId).toBe(s.student.user.id);
    expect(db.revisionRequested).toBe(false);
  });

  it("sem sessão -> 401; projeto inexistente -> 404; corpo inválido -> 400", async () => {
    const s = await scene();
    expect((await api().post("/publications").send(publicationBody(s.project.id))).status).toBe(401);
    expect((await api().post("/publications").set("Authorization", s.student.bearer).send(publicationBody(ZERO_UUID))).status).toBe(404);
    expect((await api().post("/publications").set("Authorization", s.student.bearer).send({ title: "x" })).status).toBe(400);
  });

  // Spec 001 (C2): só dono ou membro publica; só o dono tem aprovação automática.
  it("C2/AC-001: não membro (ALUNO) não consegue publicar em projeto alheio", async () => {
    const s = await scene();
    const res = await api().post("/publications").set("Authorization", s.outsider.bearer).send(publicationBody(s.project.id));
    expect(res.status).toBe(403);
    expect(await prisma.publication.count()).toBe(0);
  });

  it("C2/AC-002: PROFESSOR sem vínculo não publica em projeto alheio", async () => {
    const s = await scene();
    const res = await api().post("/publications").set("Authorization", s.otherProf.bearer).send(publicationBody(s.project.id));
    expect(res.status).toBe(403);
    expect(await prisma.publication.count()).toBe(0);
  });

  it("C2/AC-003: PROFESSOR membro (não dono) cria -> pendente", async () => {
    const s = await scene();
    await prisma.project.update({ where: { id: s.project.id }, data: { members: { connect: { id: s.otherProf.user.id } } } });
    const res = await api().post("/publications").set("Authorization", s.otherProf.bearer).send(publicationBody(s.project.id));
    expect(res.status).toBe(201);
    expect(res.body.approved).toBe(false);
  });
});

describe("publicações: troca de projeto (C2)", () => {
  it("C2/AC-006: mover para projeto sem vínculo -> 403 e nada muda", async () => {
    const s = await scene();
    const alheio = await createProject({ owner: s.otherProf.user });
    const pub = await createPublication({ projectId: s.project.id, author: s.student.user });
    const res = await api().patch(`/publications/${pub.id}`).set("Authorization", s.student.bearer).send({ projectId: alheio.id });
    expect(res.status).toBe(403);
    const db = await prisma.publication.findUniqueOrThrow({ where: { id: pub.id } });
    expect(db.projectId).toBe(s.project.id);
  });

  it("C2/AC-007: mover aprovada para projeto onde é só membro -> volta a pendente", async () => {
    const s = await scene();
    const outro = await createProject({ owner: s.otherProf.user, members: [s.student.user] });
    const pub = await createPublication({ projectId: s.project.id, author: s.student.user, approved: true });
    const res = await api().patch(`/publications/${pub.id}`).set("Authorization", s.student.bearer).send({ projectId: outro.id });
    expect(res.status).toBe(200);
    const db = await prisma.publication.findUniqueOrThrow({ where: { id: pub.id } });
    expect(db.projectId).toBe(outro.id);
    expect(db.approved).toBe(false);
  });

  it("C2/REQ-003: dono move para projeto próprio -> aprovada", async () => {
    const s = await scene();
    const proprio = await createProject({ owner: s.student.user });
    const pub = await createPublication({ projectId: s.project.id, author: s.student.user });
    const res = await api().patch(`/publications/${pub.id}`).set("Authorization", s.student.bearer).send({ projectId: proprio.id });
    expect(res.status).toBe(200);
    expect((await prisma.publication.findUniqueOrThrow({ where: { id: pub.id } })).approved).toBe(true);
  });

  it("C2/REQ-003: publicação em revisão movida para projeto próprio continua pendente", async () => {
    const s = await scene();
    const proprio = await createProject({ owner: s.student.user });
    const pub = await createPublication({ projectId: s.project.id, author: s.student.user, revisionRequested: true });
    const res = await api().patch(`/publications/${pub.id}`).set("Authorization", s.student.bearer).send({ projectId: proprio.id });
    expect(res.status).toBe(200);
    expect((await prisma.publication.findUniqueOrThrow({ where: { id: pub.id } })).approved).toBe(false);
  });

  it("C2/REQ-004: mover para projeto inexistente -> 404 e nada muda", async () => {
    const s = await scene();
    const pub = await createPublication({ projectId: s.project.id, author: s.student.user });
    const res = await api().patch(`/publications/${pub.id}`).set("Authorization", s.student.bearer).send({ projectId: ZERO_UUID });
    expect(res.status).toBe(404);
    expect((await prisma.publication.findUniqueOrThrow({ where: { id: pub.id } })).projectId).toBe(s.project.id);
  });

  it("C2: listagem pública reflete na hora a perda de aprovação ao mover", async () => {
    const s = await scene();
    const outro = await createProject({ owner: s.otherProf.user, members: [s.student.user] });
    const pub = await createPublication({ projectId: s.project.id, author: s.student.user, approved: true });
    expect((await api().get("/publications")).body.total).toBe(1); // aquece o cache
    await api().patch(`/publications/${pub.id}`).set("Authorization", s.student.bearer).send({ projectId: outro.id });
    expect((await api().get("/publications")).body.total).toBe(0);
  });
});

describe("publicações: leitura", () => {
  it("listagem pública só traz aprovadas", async () => {
    const s = await scene();
    const ok = await createPublication({ projectId: s.project.id, author: s.student.user, approved: true });
    await createPublication({ projectId: s.project.id, author: s.student.user, approved: false });
    const res = await api().get("/publications");
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(1);
    expect(res.body.data.map((p: { id: string }) => p.id)).toEqual([ok.id]);
  });

  it("GET /:id de aprovada é público; inexistente 404; id inválido 400", async () => {
    const s = await scene();
    const pub = await createPublication({ projectId: s.project.id, author: s.student.user, approved: true });
    expect((await api().get(`/publications/${pub.id}`)).status).toBe(200);
    expect((await api().get(`/publications/${ZERO_UUID}`)).status).toBe(404);
    expect((await api().get("/publications/nao-uuid")).status).toBe(400);
  });

  it("A2/AC-001: não aprovada -> 404 sem login e para quem não é dono, criador nem co-autor", async () => {
    const s = await scene();
    const pub = await createPublication({ projectId: s.project.id, author: s.student.user, approved: false });
    const anon = await api().get(`/publications/${pub.id}`);
    expect(anon.status).toBe(404);
    expect(JSON.stringify(anon.body)).not.toContain(s.student.user.email);
    expect((await api().get(`/publications/${pub.id}`).set("Authorization", s.outsider.bearer)).status).toBe(404);
    expect((await api().get(`/publications/${pub.id}`).set("Authorization", s.otherProf.bearer)).status).toBe(404);
    const rev = await createPublication({ projectId: s.project.id, author: s.student.user, revisionRequested: true });
    expect((await api().get(`/publications/${rev.id}`)).status).toBe(404);
    expect((await api().get(`/publications/${rev.id}`).set("Authorization", s.outsider.bearer)).status).toBe(404);
  });

  it("A2/AC-002: não aprovada -> 200 para dono do projeto, criador e co-autor", async () => {
    const s = await scene();
    const pub = await createPublication({ projectId: s.project.id, author: s.student.user, revisionRequested: true });
    await prisma.publication.update({ where: { id: pub.id }, data: { authors: { connect: [{ id: s.outsider.user.id }] } } });
    for (const u of [s.owner, s.student, s.outsider]) {
      expect((await api().get(`/publications/${pub.id}`).set("Authorization", u.bearer)).status).toBe(200);
    }
  });

  it("NEW-4: GET /projects/:id lista só publicações aprovadas, inclusive para o dono", async () => {
    const s = await scene();
    const ok = await createPublication({ projectId: s.project.id, author: s.student.user, approved: true });
    await createPublication({ projectId: s.project.id, author: s.student.user });
    await createPublication({ projectId: s.project.id, author: s.student.user, revisionRequested: true });
    for (const req of [api().get(`/projects/${s.project.id}`), api().get(`/projects/${s.project.id}`).set("Authorization", s.owner.bearer)]) {
      const res = await req;
      expect(res.status).toBe(200);
      expect(res.body.publications.map((p: { id: string }) => p.id)).toEqual([ok.id]);
    }
  });

  it("NEW-5: GET /users/:id lista e conta só publicações aprovadas", async () => {
    const s = await scene();
    const ok = await createPublication({ projectId: s.project.id, author: s.student.user, approved: true });
    await createPublication({ projectId: s.project.id, author: s.student.user });
    const res = await api().get(`/users/${s.student.user.id}`);
    expect(res.status).toBe(200);
    expect(res.body.publications.map((p: { id: string }) => p.id)).toEqual([ok.id]);
    expect(res.body._count.publications).toBe(1);
  });

  // Spec 005 (A4): e-mail fica no perfil (decisão D9); telefone só com login; listagens sem e-mail.
  it("A4/AC-001: GET /users/:id sem login traz e-mail e não traz telefone; com login traz os dois", async () => {
    const s = await scene();
    await prisma.user.update({ where: { id: s.student.user.id }, data: { phone: "11999990000" } });
    const anon = await api().get(`/users/${s.student.user.id}`);
    expect(anon.status).toBe(200);
    expect(anon.body.email).toBe(s.student.user.email);
    expect(anon.body).not.toHaveProperty("phone");
    expect(JSON.stringify(anon.body)).not.toContain("11999990000");
    const logged = await api().get(`/users/${s.student.user.id}`).set("Authorization", s.outsider.bearer);
    expect(logged.body.phone).toBe("11999990000");
  });

  it("A4/AC-002: detalhe de projeto e publicações (lista e item) não trazem e-mail de dono, membro nem autor", async () => {
    const s = await scene();
    const pub = await createPublication({ projectId: s.project.id, author: s.student.user, approved: true });
    const emails = [s.owner.user.email, s.student.user.email];
    for (const req of [
      api().get(`/projects/${s.project.id}`),
      api().get(`/projects/${s.project.id}`).set("Authorization", s.outsider.bearer),
      api().get("/publications"),
      api().get(`/publications/${pub.id}`),
    ]) {
      const res = await req;
      expect(res.status).toBe(200);
      for (const e of emails) expect(JSON.stringify(res.body)).not.toContain(e);
    }
  });

  it("pending: sem sessão 401; dono vê as pendentes (exclui as em revisão)", async () => {
    const s = await scene();
    const pend = await createPublication({ projectId: s.project.id, author: s.student.user });
    await createPublication({ projectId: s.project.id, author: s.student.user, revisionRequested: true });
    expect((await api().get(`/publications/pending/${s.project.id}`)).status).toBe(401);
    const res = await api().get(`/publications/pending/${s.project.id}`).set("Authorization", s.owner.bearer);
    expect(res.status).toBe(200);
    expect(res.body.map((p: { id: string }) => p.id)).toEqual([pend.id]);
  });

  it("A1/AC-001: não dono (sem vínculo, membro, outro professor) recebe 404 nas pendentes", async () => {
    const s = await scene();
    await createPublication({ projectId: s.project.id, author: s.student.user });
    for (const u of [s.outsider, s.student, s.otherProf]) {
      const res = await api().get(`/publications/pending/${s.project.id}`).set("Authorization", u.bearer);
      expect(res.status).toBe(404);
      expect(JSON.stringify(res.body)).not.toContain(s.student.user.email);
    }
  });

  it("A1/AC-002: dono lista as pendentes do próprio projeto", async () => {
    const s = await scene();
    const pub = await createPublication({ projectId: s.project.id, author: s.student.user });
    const res = await api().get(`/publications/pending/${s.project.id}`).set("Authorization", s.owner.bearer);
    expect(res.status).toBe(200);
    expect(res.body.map((p: { id: string }) => p.id)).toEqual([pub.id]);
  });

  it("A1/AC-003: projeto inexistente -> 404; sem sessão -> 401", async () => {
    const s = await scene();
    expect((await api().get(`/publications/pending/${ZERO_UUID}`).set("Authorization", s.owner.bearer)).status).toBe(404);
    expect((await api().get(`/publications/pending/${s.project.id}`)).status).toBe(401);
  });
});

describe("publicações: moderação", () => {
  it("dono aprova -> aprovada + notifica o autor", async () => {
    const s = await scene();
    const pub = await createPublication({ projectId: s.project.id, author: s.student.user });
    const res = await api().patch(`/publications/${pub.id}/approve`).set("Authorization", s.owner.bearer);
    expect(res.status).toBe(200);
    expect((await prisma.publication.findUniqueOrThrow({ where: { id: pub.id } })).approved).toBe(true);
    const n = await prisma.notification.findMany({ where: { userId: s.student.user.id, type: "PUBLICATION_APPROVED" } });
    expect(n).toHaveLength(1);
  });

  it("não dono (professor alheio, autor, sem sessão) não aprova", async () => {
    const s = await scene();
    const pub = await createPublication({ projectId: s.project.id, author: s.student.user });
    expect((await api().patch(`/publications/${pub.id}/approve`).set("Authorization", s.otherProf.bearer)).status).toBe(403);
    expect((await api().patch(`/publications/${pub.id}/approve`).set("Authorization", s.student.bearer)).status).toBe(403);
    expect((await api().patch(`/publications/${pub.id}/approve`)).status).toBe(401);
    expect((await prisma.publication.findUniqueOrThrow({ where: { id: pub.id } })).approved).toBe(false);
  });

  it("aprovar inexistente -> 404", async () => {
    const s = await scene();
    expect((await api().patch(`/publications/${ZERO_UUID}/approve`).set("Authorization", s.owner.bearer)).status).toBe(404);
  });

  it("dono recusa -> publicação removida + notifica o autor; não dono 403", async () => {
    const s = await scene();
    const pub = await createPublication({ projectId: s.project.id, author: s.student.user });
    expect((await api().patch(`/publications/${pub.id}/reject`).set("Authorization", s.otherProf.bearer).send({})).status).toBe(403);
    const res = await api().patch(`/publications/${pub.id}/reject`).set("Authorization", s.owner.bearer).send({ reason: "Fora do escopo" });
    expect(res.status).toBe(200);
    expect(await prisma.publication.findUnique({ where: { id: pub.id } })).toBeNull();
    const n = await prisma.notification.findMany({ where: { userId: s.student.user.id, type: "PUBLICATION_REJECTED" } });
    expect(n).toHaveLength(1);
    expect(n[0]?.message).toContain("Fora do escopo");
  });

  it("dono sugere -> em revisão, sai da fila e notifica; não dono 403", async () => {
    const s = await scene();
    const pub = await createPublication({ projectId: s.project.id, author: s.student.user });
    expect((await api().post(`/publications/${pub.id}/suggest`).set("Authorization", s.otherProf.bearer).send({ suggestion: "x" })).status).toBe(403);
    const res = await api().post(`/publications/${pub.id}/suggest`).set("Authorization", s.owner.bearer).send({ suggestion: "Melhore o resumo" });
    expect(res.status).toBe(200);
    expect((await prisma.publication.findUniqueOrThrow({ where: { id: pub.id } })).revisionRequested).toBe(true);
    const n = await prisma.notification.findMany({ where: { userId: s.student.user.id, type: "PUBLICATION_SUGGESTION" } });
    expect(n).toHaveLength(1);
    expect(n[0]?.message).toContain(`[pubId:${pub.id}]`);
    const pending = await api().get(`/publications/pending/${s.project.id}`).set("Authorization", s.owner.bearer);
    expect(pending.body).toHaveLength(0);
  });

  it("NEW-1: sugestão ausente, vazia ou longa demais -> 400 e a publicação não fica presa em revisão (spec 009)", async () => {
    const s = await scene();
    const pub = await createPublication({ projectId: s.project.id, author: s.student.user });
    for (const body of [{}, { suggestion: "  " }, { suggestion: 1 }, { suggestion: "x".repeat(5001) }]) {
      expect((await api().post(`/publications/${pub.id}/suggest`).set("Authorization", s.owner.bearer).send(body)).status).toBe(400);
    }
    expect((await prisma.publication.findUniqueOrThrow({ where: { id: pub.id } })).revisionRequested).toBe(false);
  });
});

describe("publicações: edição e exclusão", () => {
  it("edição após sugestão volta para revisão e limpa sugestões", async () => {
    const s = await scene();
    const pub = await createPublication({ projectId: s.project.id, author: s.student.user });
    await api().post(`/publications/${pub.id}/suggest`).set("Authorization", s.owner.bearer).send({ suggestion: "Melhore" });

    const res = await api().patch(`/publications/${pub.id}`).set("Authorization", s.student.bearer).send({ title: "Titulo revisado" });
    expect(res.status).toBe(200);
    const db = await prisma.publication.findUniqueOrThrow({ where: { id: pub.id } });
    expect(db.title).toBe("Titulo revisado");
    expect(db.approved).toBe(false);
    expect(db.revisionRequested).toBe(false);
    expect(await prisma.notification.count({ where: { type: "PUBLICATION_SUGGESTION" } })).toBe(0);
    expect(await prisma.notification.count({ where: { userId: s.owner.user.id, type: "PUBLICATION_PENDING" } })).toBe(1);
    const pending = await api().get(`/publications/pending/${s.project.id}`).set("Authorization", s.owner.bearer);
    expect(pending.body).toHaveLength(1);
  });

  // BUG-04 (spec 013): aluno cria com o professor dono do projeto como coautor.
  async function pubWithOwnerCoauthor(s: Awaited<ReturnType<typeof scene>>) {
    const pub = await createPublication({ projectId: s.project.id, author: s.student.user });
    await prisma.publication.update({ where: { id: pub.id }, data: { authors: { connect: { id: s.owner.user.id } } } });
    return pub;
  }

  it("BUG-04/AC-001: sugestão não notifica o próprio professor coautor; notifica o aluno", async () => {
    const s = await scene();
    const pub = await pubWithOwnerCoauthor(s);
    expect((await api().post(`/publications/${pub.id}/suggest`).set("Authorization", s.owner.bearer).send({ suggestion: "Melhore" })).status).toBe(200);
    expect(await prisma.notification.count({ where: { userId: s.owner.user.id, type: "PUBLICATION_SUGGESTION" } })).toBe(0);
    expect(await prisma.notification.count({ where: { userId: s.student.user.id, type: "PUBLICATION_SUGGESTION" } })).toBe(1);
  });

  it("BUG-04/AC-002: professor coautor não edita publicação em revisão (só sugere) -> 403 e nada muda", async () => {
    const s = await scene();
    const pub = await pubWithOwnerCoauthor(s);
    // pendente
    let res = await api().patch(`/publications/${pub.id}`).set("Authorization", s.owner.bearer).send({ title: "Ajuste do professor" });
    expect(res.status).toBe(403);
    expect(res.body.message).toMatch(/só pode enviar sugestões/);
    // com sugestão aberta
    await api().post(`/publications/${pub.id}/suggest`).set("Authorization", s.owner.bearer).send({ suggestion: "Melhore" });
    res = await api().patch(`/publications/${pub.id}`).set("Authorization", s.owner.bearer).send({ title: "Ajuste do professor" });
    expect(res.status).toBe(403);
    const db = await prisma.publication.findUniqueOrThrow({ where: { id: pub.id } });
    expect(db.title).not.toBe("Ajuste do professor");
    expect(db.revisionRequested).toBe(true);
    expect(await prisma.notification.count({ where: { userId: s.student.user.id, type: "PUBLICATION_SUGGESTION" } })).toBe(1);
    expect(await prisma.notification.count({ where: { type: "PUBLICATION_PENDING" } })).toBe(0);
  });

  it("BUG-04/AC-003: aluno reenvia -> pendente e professor notificado; professor aprova e depois, como coautor, edita mantendo aprovada", async () => {
    const s = await scene();
    const pub = await pubWithOwnerCoauthor(s);
    await api().post(`/publications/${pub.id}/suggest`).set("Authorization", s.owner.bearer).send({ suggestion: "Faltou a conclusão" });
    expect((await api().patch(`/publications/${pub.id}`).set("Authorization", s.student.bearer).send({ abstract: "Resumo corrigido pelo aluno com conclusão" })).status).toBe(200);
    let db = await prisma.publication.findUniqueOrThrow({ where: { id: pub.id } });
    expect(db.revisionRequested).toBe(false);
    expect(await prisma.notification.count({ where: { userId: s.owner.user.id, type: "PUBLICATION_PENDING" } })).toBe(1);

    expect((await api().patch(`/publications/${pub.id}/approve`).set("Authorization", s.owner.bearer)).status).toBe(200);
    expect((await api().patch(`/publications/${pub.id}`).set("Authorization", s.owner.bearer).send({ title: "Ajuste após aprovação" })).status).toBe(200);
    db = await prisma.publication.findUniqueOrThrow({ where: { id: pub.id } });
    expect(db.title).toBe("Ajuste após aprovação");
    expect(db.approved).toBe(true);
  });

  it("só autor/criador edita (divergência de FEATURES.md: dono do projeto recebe 403)", async () => {
    const s = await scene();
    const pub = await createPublication({ projectId: s.project.id, author: s.student.user });
    expect((await api().patch(`/publications/${pub.id}`).set("Authorization", s.owner.bearer).send({ title: "Outro titulo" })).status).toBe(403);
    expect((await api().patch(`/publications/${pub.id}`).set("Authorization", s.outsider.bearer).send({ title: "Outro titulo" })).status).toBe(403);
    expect((await api().patch(`/publications/${pub.id}`).send({ title: "Outro titulo" })).status).toBe(401);
  });

  it("edição ignora campos extras (approved, userId)", async () => {
    const s = await scene();
    const pub = await createPublication({ projectId: s.project.id, author: s.student.user });
    const res = await api().patch(`/publications/${pub.id}`).set("Authorization", s.student.bearer).send({ title: "Titulo novo", approved: true, userId: s.outsider.user.id });
    expect(res.status).toBe(200);
    const db = await prisma.publication.findUniqueOrThrow({ where: { id: pub.id } });
    expect(db.approved).toBe(false);
    expect(db.userId).toBe(s.student.user.id);
  });

  // Spec 004 (A3): só a edição do dono do projeto mantém a aprovação.
  it("A3/AC-001: aluno edita publicação aprovada -> volta para revisão e o dono é notificado", async () => {
    const s = await scene();
    const pub = await createPublication({ projectId: s.project.id, author: s.student.user, approved: true });
    const res = await api().patch(`/publications/${pub.id}`).set("Authorization", s.student.bearer).send({ title: "Conteudo alterado" });
    expect(res.status).toBe(200);
    const db = await prisma.publication.findUniqueOrThrow({ where: { id: pub.id } });
    expect(db.approved).toBe(false);
    expect(db.title).toBe("Conteudo alterado");
    expect(await prisma.notification.count({ where: { userId: s.owner.user.id, type: "PUBLICATION_PENDING" } })).toBe(1);
    expect((await api().get(`/publications/${pub.id}`)).status).toBe(404);
  });

  it("A3/AC-002: co-autor sem vínculo edita aprovada -> volta para revisão", async () => {
    const s = await scene();
    const pub = await createPublication({ projectId: s.project.id, author: s.student.user, approved: true });
    await prisma.publication.update({ where: { id: pub.id }, data: { authors: { connect: { id: s.outsider.user.id } } } });
    const res = await api().patch(`/publications/${pub.id}`).set("Authorization", s.outsider.bearer).send({ abstract: "Resumo trocado por co-autor externo" });
    expect(res.status).toBe(200);
    expect((await prisma.publication.findUniqueOrThrow({ where: { id: pub.id } })).approved).toBe(false);
  });

  it("A3/AC-003: dono do projeto (co-autor) edita aprovada -> continua aprovada, sem notificação", async () => {
    const s = await scene();
    const pub = await createPublication({ projectId: s.project.id, author: s.student.user, approved: true });
    await prisma.publication.update({ where: { id: pub.id }, data: { authors: { connect: { id: s.owner.user.id } } } });
    const res = await api().patch(`/publications/${pub.id}`).set("Authorization", s.owner.bearer).send({ title: "Ajuste do professor" });
    expect(res.status).toBe(200);
    expect((await prisma.publication.findUniqueOrThrow({ where: { id: pub.id } })).approved).toBe(true);
    expect(await prisma.notification.count({ where: { type: "PUBLICATION_PENDING" } })).toBe(0);
  });

  it("A3/AC-004: aluno edita publicação pendente -> continua pendente, sem notificação nova", async () => {
    const s = await scene();
    const pub = await createPublication({ projectId: s.project.id, author: s.student.user });
    const res = await api().patch(`/publications/${pub.id}`).set("Authorization", s.student.bearer).send({ title: "Ainda pendente" });
    expect(res.status).toBe(200);
    expect((await prisma.publication.findUniqueOrThrow({ where: { id: pub.id } })).approved).toBe(false);
    expect(await prisma.notification.count({ where: { type: "PUBLICATION_PENDING" } })).toBe(0);
  });

  // Spec 011 (NEW-6): atividade do dashboard sem conteúdo e sem cache velho para inscritos.
  it("NEW-6: inscrito não vê publicação que voltou para revisão nem a apagada; atividade só com campos mínimos", async () => {
    const s = await scene();
    await prisma.subscription.create({ data: { projectId: s.project.id, userId: s.outsider.user.id } });
    const pub = await createPublication({ projectId: s.project.id, author: s.student.user, approved: true });
    const pub2 = await createPublication({ projectId: s.project.id, author: s.student.user, approved: true });
    const summary = () => api().get("/dashboard/notification-summary").set("Authorization", s.outsider.bearer);
    const activity = () => api().get("/dashboard/subscribed-activity").set("Authorization", s.outsider.bearer);

    const before = await summary();
    expect(before.status).toBe(200);
    const ids = (r: { body: { activity?: { publications: { id: string }[] }; publications?: { id: string }[] } }) =>
      (r.body.activity?.publications ?? r.body.publications ?? []).map((p) => p.id).sort();
    expect(ids(before)).toEqual([pub.id, pub2.id].sort());
    for (const p of [...before.body.activity.publications, ...(await activity()).body.publications]) {
      expect(Object.keys(p).sort()).toEqual(["createdAt", "id", "project", "projectId", "title"]);
    }

    await api().patch(`/publications/${pub.id}`).set("Authorization", s.student.bearer).send({ title: "Rascunho nao aprovado" });
    await api().delete(`/publications/${pub2.id}`).set("Authorization", s.student.bearer);
    const after = await summary();
    expect(ids(after)).toEqual([]);
    expect(JSON.stringify(after.body)).not.toContain("Rascunho nao aprovado");
  });

  it("delete: criador e dono podem; terceiro 403; sem sessão 401", async () => {
    const s = await scene();
    const a = await createPublication({ projectId: s.project.id, author: s.student.user });
    const b = await createPublication({ projectId: s.project.id, author: s.student.user });
    expect((await api().delete(`/publications/${a.id}`).set("Authorization", s.outsider.bearer)).status).toBe(403);
    expect((await api().delete(`/publications/${a.id}`)).status).toBe(401);
    expect((await api().delete(`/publications/${a.id}`).set("Authorization", s.student.bearer)).status).toBeLessThan(300);
    expect((await api().delete(`/publications/${b.id}`).set("Authorization", s.owner.bearer)).status).toBeLessThan(300);
    expect(await prisma.publication.count()).toBe(0);
  });
});
