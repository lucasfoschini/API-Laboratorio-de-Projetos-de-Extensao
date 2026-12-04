import { prisma } from "../src/config/prisma";
import { api, ZERO_UUID } from "./helpers/http";
import { createProject, createUser, projectBody } from "./helpers/factories";

describe("projetos", () => {
  it("listagem pública responde sem login", async () => {
    const owner = await createUser({ role: "PROFESSOR" });
    await createProject({ owner: owner.user });
    const res = await api().get("/projects");
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(1);
    expect(res.body.data).toHaveLength(1);
  });

  it("listagem aceita page/limit/status na query", async () => {
    const owner = await createUser({ role: "PROFESSOR" });
    await createProject({ owner: owner.user });
    await createProject({ owner: owner.user });
    const res = await api().get("/projects?page=1&limit=1&status=open");
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.total).toBe(2);
  });

  test.failing("M1: limit não numérico não causa erro 500", async () => {
    jest.spyOn(console, "error").mockImplementation(() => undefined);
    const res = await api().get("/projects?limit=abc");
    expect(res.status).toBeLessThan(500);
  });

  it("GET /:id público; inexistente 404; id inválido 400", async () => {
    const owner = await createUser({ role: "PROFESSOR" });
    const p = await createProject({ owner: owner.user });
    expect((await api().get(`/projects/${p.id}`)).status).toBe(200);
    expect((await api().get(`/projects/${ZERO_UUID}`)).status).toBe(404);
    expect((await api().get("/projects/nao-uuid")).status).toBe(400);
  });

  it("criação: dono vem do token e campos extras (ownerId, id, status, members) são ignorados", async () => {
    const prof = await createUser({ role: "PROFESSOR" });
    const other = await createUser({ role: "PROFESSOR" });
    const res = await api()
      .post("/projects")
      .set("Authorization", prof.bearer)
      .send({ ...projectBody(), ownerId: other.user.id, id: ZERO_UUID, status: "FINALIZADO", members: [other.user.id] });
    expect(res.status).toBe(201);
    const db = await prisma.project.findUniqueOrThrow({ where: { id: res.body.id }, include: { members: true } });
    expect(db.ownerId).toBe(prof.user.id);
    expect(db.id).not.toBe(ZERO_UUID);
    expect(db.status).toBe("ABERTO");
    expect(db.members.map((m) => m.id)).toEqual([prof.user.id]);
  });

  it("criação sem sessão -> 401; corpo inválido -> 400", async () => {
    const prof = await createUser({ role: "PROFESSOR" });
    expect((await api().post("/projects").send(projectBody())).status).toBe(401);
    expect((await api().post("/projects").set("Authorization", prof.bearer).send({ title: "x" })).status).toBe(400);
  });

  it("L9 (caracterização): a API deixa um ALUNO criar projeto", async () => {
    const aluno = await createUser({ role: "ALUNO" });
    const res = await api().post("/projects").set("Authorization", aluno.bearer).send(projectBody());
    expect(res.status).toBe(201);
  });

  it("só o dono edita; ownerId no corpo é ignorado", async () => {
    const owner = await createUser({ role: "PROFESSOR" });
    const other = await createUser({ role: "PROFESSOR" });
    const p = await createProject({ owner: owner.user });
    expect((await api().patch(`/projects/${p.id}`).set("Authorization", other.bearer).send({ title: "Titulo alterado" })).status).toBe(403);
    expect((await api().patch(`/projects/${p.id}`).send({ title: "Titulo alterado" })).status).toBe(401);
    const ok = await api().patch(`/projects/${p.id}`).set("Authorization", owner.bearer).send({ title: "Titulo alterado", ownerId: other.user.id });
    expect(ok.status).toBe(200);
    const db = await prisma.project.findUniqueOrThrow({ where: { id: p.id } });
    expect(db.title).toBe("Titulo alterado");
    expect(db.ownerId).toBe(owner.user.id);
  });

  it("só o dono apaga", async () => {
    const owner = await createUser({ role: "PROFESSOR" });
    const other = await createUser({ role: "PROFESSOR" });
    const p = await createProject({ owner: owner.user });
    expect((await api().delete(`/projects/${p.id}`).set("Authorization", other.bearer)).status).toBe(403);
    expect((await api().delete(`/projects/${p.id}`)).status).toBe(401);
    expect(await prisma.project.count()).toBe(1);
    expect((await api().delete(`/projects/${p.id}`).set("Authorization", owner.bearer)).status).toBe(200);
    expect(await prisma.project.count()).toBe(0);
  });
});
