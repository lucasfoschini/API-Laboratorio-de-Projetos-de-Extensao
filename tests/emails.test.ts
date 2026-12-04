import { prisma } from "../src/config/prisma";
import { resend } from "../src/lib/mailer";
import { api } from "./helpers/http";
import { createProject, createPublication, createUser } from "./helpers/factories";

// Spec 006 (A5, NEW-7): texto de usuário entra escapado nos e-mails HTML.
const EVIL = `<img src=x onerror=alert(1)>`;
const ESCAPED = "&lt;img src=x onerror=alert(1)&gt;";
const send = resend.emails.send as unknown as jest.Mock;
const htmls = () => send.mock.calls.map((c) => (c[0] as { html: string }).html);

function expectSafe() {
  const all = htmls();
  expect(all.length).toBeGreaterThan(0);
  for (const h of all) expect(h).not.toContain("<img");
  expect(all.some((h) => h.includes(ESCAPED))).toBe(true);
}

async function scene() {
  const owner = await createUser({ role: "PROFESSOR", name: `Prof ${EVIL}` });
  const student = await createUser({ name: `Aluno ${EVIL}` });
  const project = await createProject({ owner: owner.user, members: [student.user] });
  await prisma.project.update({ where: { id: project.id }, data: { title: `Projeto ${EVIL}` } });
  return { owner, student, project };
}

beforeEach(() => send.mockClear());

describe("A5: e-mails escapam texto de usuário", () => {
  it("AC-001: pedido de entrada e resposta (aceite/recusa)", async () => {
    const s = await scene();
    const other = await createUser({ name: `Outro ${EVIL}` });
    const join = (bearer: string) =>
      api().post(`/projects/${s.project.id}/join-request`).set("Authorization", bearer).send({ message: "Quero participar" });
    const r1 = await join(other.bearer);
    expect(r1.status).toBe(201);
    expectSafe();
    send.mockClear();
    expect((await api().patch(`/member-requests/${r1.body.id}`).set("Authorization", s.owner.bearer).send({ status: "APPROVED" })).status).toBe(200);
    expectSafe();
    send.mockClear();
    const third = await createUser();
    const r2 = await join(third.bearer);
    send.mockClear();
    expect((await api().patch(`/member-requests/${r2.body.id}`).set("Authorization", s.owner.bearer).send({ status: "REJECTED" })).status).toBe(200);
    expectSafe();
  });

  it("AC-002: publicação aprovada, sugestão e recusa com motivo", async () => {
    const s = await scene();
    const subscriber = await createUser();
    await prisma.subscription.create({ data: { projectId: s.project.id, userId: subscriber.user.id } });
    const pub = await createPublication({ projectId: s.project.id, author: s.student.user });
    await prisma.publication.update({ where: { id: pub.id }, data: { title: `Pub ${EVIL}` } });
    expect((await api().patch(`/publications/${pub.id}/approve`).set("Authorization", s.owner.bearer)).status).toBe(200);
    expectSafe();
    send.mockClear();
    expect((await api().post(`/publications/${pub.id}/suggest`).set("Authorization", s.owner.bearer).send({ suggestion: `Ajuste ${EVIL}` })).status).toBe(200);
    expectSafe();
    send.mockClear();
    const pub2 = await createPublication({ projectId: s.project.id, author: s.student.user });
    expect((await api().patch(`/publications/${pub2.id}/reject`).set("Authorization", s.owner.bearer).send({ reason: `Motivo ${EVIL}` })).status).toBe(200);
    expectSafe();
  });

  it("AC-003: nova publicação do dono avisa inscritos", async () => {
    const s = await scene();
    const subscriber = await createUser();
    await prisma.subscription.create({ data: { projectId: s.project.id, userId: subscriber.user.id } });
    const res = await api().post("/publications").set("Authorization", s.owner.bearer).send({
      title: `Pub ${EVIL}`, abstract: "Resumo suficientemente longo da publicacao", type: "ARTICLE", year: 2024, projectId: s.project.id,
    });
    expect(res.status).toBe(201);
    expectSafe();
  });

  it("AC-004: e-mails de projeto (saída e remoção de membro) escapam o texto e mantêm o <strong>", async () => {
    const s = await scene();
    expect((await api().delete(`/projects/${s.project.id}/leave`).set("Authorization", s.student.bearer)).status).toBe(200);
    expectSafe();
    expect(htmls().some((h) => h.includes("<strong>"))).toBe(true);
    send.mockClear();
    const m = await createUser();
    await prisma.project.update({ where: { id: s.project.id }, data: { members: { connect: { id: m.user.id } } } });
    expect((await api().delete(`/projects/${s.project.id}/members/${m.user.id}`).set("Authorization", s.owner.bearer)).status).toBe(200);
    expectSafe();
    expect(htmls().some((h) => h.includes("<strong>"))).toBe(true);
  });
});
