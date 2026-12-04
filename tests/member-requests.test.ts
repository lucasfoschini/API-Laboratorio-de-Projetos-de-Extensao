import { prisma } from "../src/config/prisma";
import { api, ZERO_UUID } from "./helpers/http";
import { createProject, createUser, TestUser } from "./helpers/factories";


async function scene(vacancies = 5) {
  const owner = await createUser({ role: "PROFESSOR" });
  const student = await createUser();
  const other = await createUser();
  const project = await createProject({ owner: owner.user, vacancies });
  return { owner, student, other, project };
}

const join = (projectId: string, u: TestUser, message = "Quero participar") =>
  api().post(`/projects/${projectId}/join-request`).set("Authorization", u.bearer).send({ message });

const review = (id: string, u: TestUser, body: Record<string, unknown>) =>
  api().patch(`/member-requests/${id}`).set("Authorization", u.bearer).send(body);

describe("member-requests: pedido de entrada", () => {
  it("aluno pede -> 201 PENDING", async () => {
    const s = await scene();
    const res = await join(s.project.id, s.student);
    expect(res.status).toBe(201);
    expect(res.body.status).toBe("PENDING");
    expect(res.body.userId).toBe(s.student.user.id);
  });

  it("duplicado -> 409; dono -> 400; já membro -> 409; projeto inexistente -> 404; sem sessão -> 401", async () => {
    const s = await scene();
    await join(s.project.id, s.student);
    expect((await join(s.project.id, s.student)).status).toBe(409);
    expect((await join(s.project.id, s.owner)).status).toBe(400);
    await prisma.project.update({ where: { id: s.project.id }, data: { members: { connect: { id: s.other.user.id } } } });
    expect((await join(s.project.id, s.other)).status).toBe(409);
    expect((await join(ZERO_UUID, s.student)).status).toBe(404);
    expect((await api().post(`/projects/${s.project.id}/join-request`).send({ message: "x" })).status).toBe(401);
  });

  it("prazo de inscrição encerrado -> 403", async () => {
    const owner = await createUser({ role: "PROFESSOR" });
    const student = await createUser();
    const project = await createProject({ owner: owner.user, applicationDeadline: new Date(Date.now() - 86_400_000) });
    expect((await join(project.id, student)).status).toBe(403);
  });

  it("NEW-2: pedido sem message, vazio, longo demais ou com id inválido -> 400, sem gravar (spec 009)", async () => {
    const s = await scene();
    const post = (body: unknown, id = s.project.id) =>
      api().post(`/projects/${id}/join-request`).set("Authorization", s.student.bearer).send(body as object);
    expect((await post({})).status).toBe(400);
    expect((await post({ message: "   " })).status).toBe(400);
    expect((await post({ message: 123 })).status).toBe(400);
    expect((await post({ message: "x".repeat(501) })).status).toBe(400);
    expect((await post({ message: "Quero participar" }, "nao-uuid")).status).toBe(400);
    expect(await prisma.memberRequest.count()).toBe(0);
  });

  it("dono lista pedidos do projeto; não dono 403; /my lista só os próprios", async () => {
    const s = await scene();
    await join(s.project.id, s.student);
    await join(s.project.id, s.other);
    const asOwner = await api().get(`/projects/${s.project.id}/join-requests`).set("Authorization", s.owner.bearer);
    expect(asOwner.status).toBe(200);
    expect(asOwner.body).toHaveLength(2);
    expect((await api().get(`/projects/${s.project.id}/join-requests`).set("Authorization", s.student.bearer)).status).toBe(403);
    const mine = await api().get("/member-requests/my").set("Authorization", s.student.bearer);
    expect(mine.status).toBe(200);
    expect(mine.body).toHaveLength(1);
  });
});

describe("member-requests: revisão", () => {
  it("dono aprova -> vira membro, notifica, projeto segue ABERTO se sobrar vaga", async () => {
    const s = await scene(5);
    const r = await join(s.project.id, s.student);
    const res = await review(r.body.id, s.owner, { status: "APPROVED" });
    expect(res.status).toBe(200);
    const p = await prisma.project.findUniqueOrThrow({ where: { id: s.project.id }, include: { members: true } });
    expect(p.members.map((m) => m.id)).toContain(s.student.user.id);
    expect(p.status).toBe("ABERTO");
    expect(await prisma.notification.count({ where: { userId: s.student.user.id, type: "REQUEST_ACCEPTED" } })).toBe(1);
  });

  it("última vaga -> projeto passa para EM_ANDAMENTO", async () => {
    const s = await scene(2); // dono já ocupa 1 vaga
    const r = await join(s.project.id, s.student);
    expect((await review(r.body.id, s.owner, { status: "APPROVED" })).status).toBe(200);
    expect((await prisma.project.findUniqueOrThrow({ where: { id: s.project.id } })).status).toBe("EM_ANDAMENTO");
  });

  it("sem vaga -> 409 e nada muda", async () => {
    const s = await scene(1); // dono ocupa a única vaga
    const r = await join(s.project.id, s.student);
    const res = await review(r.body.id, s.owner, { status: "APPROVED" });
    expect(res.status).toBe(409);
    expect((await prisma.memberRequest.findUniqueOrThrow({ where: { id: r.body.id } })).status).toBe("PENDING");
    expect(await prisma.project.count({ where: { id: s.project.id, members: { some: { id: s.student.user.id } } } })).toBe(0);
  });

  it("dono recusa -> REJECTED + notificação REQUEST_REJECTED", async () => {
    const s = await scene();
    const r = await join(s.project.id, s.student);
    expect((await review(r.body.id, s.owner, { status: "REJECTED" })).status).toBe(200);
    expect(await prisma.notification.count({ where: { userId: s.student.user.id, type: "REQUEST_REJECTED" } })).toBe(1);
  });

  it("terceiro e o próprio solicitante não revisam (403); sem sessão 401; inexistente 404", async () => {
    const s = await scene();
    const r = await join(s.project.id, s.student);
    expect((await review(r.body.id, s.other, { status: "APPROVED" })).status).toBe(403);
    expect((await review(r.body.id, s.student, { status: "APPROVED" })).status).toBe(403);
    expect((await api().patch(`/member-requests/${r.body.id}`).send({ status: "APPROVED" })).status).toBe(401);
    expect((await review(ZERO_UUID, s.owner, { status: "APPROVED" })).status).toBe(404);
    expect((await prisma.memberRequest.findUniqueOrThrow({ where: { id: r.body.id } })).status).toBe("PENDING");
  });

  it("revisar duas vezes -> 400", async () => {
    const s = await scene();
    const r = await join(s.project.id, s.student);
    await review(r.body.id, s.owner, { status: "REJECTED" });
    expect((await review(r.body.id, s.owner, { status: "APPROVED" })).status).toBe(400);
  });

  it("NEW-3: revisão sem status válido -> 400, sem notificar nem mudar o pedido (spec 009)", async () => {
    const s = await scene();
    const r = await join(s.project.id, s.student);
    for (const body of [{}, { status: "ACCEPTED" }, { status: "PENDING" }]) {
      expect((await review(r.body.id, s.owner, body)).status).toBe(400);
    }
    expect((await prisma.memberRequest.findUniqueOrThrow({ where: { id: r.body.id } })).status).toBe("PENDING");
    expect(await prisma.notification.count({ where: { userId: s.student.user.id } })).toBe(0);
    expect(await prisma.memberRequestRejection.count()).toBe(0);
  });
});

describe("member-requests: cancelamento", () => {
  it("solicitante cancela pedido pendente", async () => {
    const s = await scene();
    const r = await join(s.project.id, s.student);
    const res = await api().delete(`/member-requests/${r.body.id}`).set("Authorization", s.student.bearer);
    expect(res.status).toBeLessThan(300);
    expect(await prisma.memberRequest.count()).toBe(0);
  });

  it("terceiro e dono não cancelam (403); inexistente 404; já avaliado 400", async () => {
    const s = await scene();
    const r = await join(s.project.id, s.student);
    expect((await api().delete(`/member-requests/${r.body.id}`).set("Authorization", s.other.bearer)).status).toBe(403);
    expect((await api().delete(`/member-requests/${r.body.id}`).set("Authorization", s.owner.bearer)).status).toBe(403);
    expect((await api().delete(`/member-requests/${ZERO_UUID}`).set("Authorization", s.student.bearer)).status).toBe(404);
    await review(r.body.id, s.owner, { status: "REJECTED" });
    expect((await api().delete(`/member-requests/${r.body.id}`).set("Authorization", s.student.bearer)).status).toBe(400);
  });
});

describe("member-requests: limite de 3 recusas", () => {
  async function rejectOnce(s: Awaited<ReturnType<typeof scene>>) {
    const r = await join(s.project.id, s.student);
    expect(r.status).toBe(201);
    expect((await review(r.body.id, s.owner, { status: "REJECTED" })).status).toBe(200);
  }

  it("caracterização: após 3 recusas o 4º pedido -> 429", async () => {
    const s = await scene();
    await rejectOnce(s);
    await rejectOnce(s);
    await rejectOnce(s);
    expect((await join(s.project.id, s.student)).status).toBe(429);
  });

  it("A8: apagar notificações não zera o limite de 3 recusas (spec 007)", async () => {
    const s = await scene();
    await rejectOnce(s);
    await rejectOnce(s);
    await rejectOnce(s);
    await api().patch("/notifications/read-all").set("Authorization", s.student.bearer);
    await api().delete("/notifications/read").set("Authorization", s.student.bearer);
    expect((await join(s.project.id, s.student)).status).toBe(429);
  });
});
