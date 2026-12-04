import { api } from "./helpers/http";
import { createUser, createProject } from "./helpers/factories";

// Spec 015 (BUG-02, BUG-06, BUG-07): erros de validação por campo, em português.
describe("validação: mensagens por campo", () => {
  it("BUG-06: escopo curto ou só espaços -> erro no campo 'escopo' com o mínimo real", async () => {
    const { bearer } = await createUser({ role: "PROFESSOR" });
    const base = { title: "Projeto valido", description: "Descricao com mais de vinte caracteres", area: "CONTROLE_SISTEMAS", vacancies: 3, tempo: "6 meses" };
    for (const escopo of ["abc", "     ", ""]) {
      const res = await api().post("/projects").set("Authorization", bearer).send({ ...base, escopo });
      expect(res.status).toBe(400);
      expect(res.body.errors.fieldErrors.escopo).toEqual(["O escopo detalhado deve ter pelo menos 5 caracteres."]);
      expect(res.body.errors.fieldErrors.body).toBeUndefined();
      expect(res.body.message).toBe("O escopo detalhado deve ter pelo menos 5 caracteres.");
    }
    expect((await api().post("/projects").set("Authorization", bearer).send({ ...base, escopo: "Escopo ok" })).status).toBe(201);
  });

  it("BUG-02: resumo curto -> erro no campo 'abstract'; vários campos inválidos aparecem juntos", async () => {
    const owner = await createUser({ role: "PROFESSOR" });
    const project = await createProject({ owner: owner.user });
    const res = await api().post("/publications").set("Authorization", owner.bearer)
      .send({ title: "x", abstract: "curto", type: "ARTICLE", year: 2026, projectId: project.id });
    expect(res.status).toBe(400);
    expect(res.body.errors.fieldErrors.abstract).toEqual(["O resumo deve ter pelo menos 10 caracteres."]);
    expect(res.body.errors.fieldErrors.title).toEqual(["O título deve ter pelo menos 3 caracteres."]);
  });

  it("BUG-07: campo desconhecido vai para formErrors; mensagens padrão em português", async () => {
    const { bearer } = await createUser();
    const res = await api().post("/ai/suggest-tags").set("Authorization", bearer).send({ title: "Ok", extra: 1 });
    expect(res.status).toBe(400);
    expect(res.body.errors.formErrors).toHaveLength(1);
    expect(res.body.message).not.toMatch(/Unrecognized|Validation error/);
  });

  it("BUG-07: JSON malformado -> 400 em português (antes era 500)", async () => {
    const res = await api().post("/auth/login").set("Content-Type", "application/json").send('{"email":');
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/JSON/);
  });

  it("BUG-07: sem sessão -> 401 com mensagem em português", async () => {
    const res = await api().get("/dashboard/overview");
    expect(res.status).toBe(401);
    expect(res.body.message).toMatch(/Entre novamente/);
  });
});
