import { prisma } from "../src/config/prisma";
import { resend } from "../src/lib/mailer";
import { api, cookieHeader, cookieValue, setCookies } from "./helpers/http";
import { createUser, DEFAULT_PASSWORD } from "./helpers/factories";
import { signRefreshToken } from "../src/utils/jwt";

const registerBody = (over: Record<string, unknown> = {}) => ({
  name: "Maria Silva",
  email: "maria@example.test",
  password: "Senha1234",
  role: "ALUNO",
  ...over,
});

describe("auth: register", () => {
  it("cria usuário, define cookies e não devolve senha", async () => {
    const res = await api().post("/auth/register").send(registerBody());
    expect(res.status).toBe(201);
    expect(res.body.user.email).toBe("maria@example.test");
    expect(res.body.user.role).toBe("ALUNO");
    expect(res.body.user).not.toHaveProperty("password");
    expect(res.body).not.toHaveProperty("accessToken");
    expect(cookieValue(res, "labativo_access_token")).toBeTruthy();
    expect(cookieValue(res, "labativo_refresh_token")).toBeTruthy();
    expect(setCookies(res).every((c) => /HttpOnly/i.test(c))).toBe(true);
    const db = await prisma.user.findUnique({ where: { email: "maria@example.test" } });
    expect(db?.password).not.toBe("Senha1234");
  });

  it("e-mail repetido -> 409", async () => {
    await api().post("/auth/register").send(registerBody());
    const res = await api().post("/auth/register").send(registerBody());
    expect(res.status).toBe(409);
  });

  it.each([
    ["senha curta", { password: "Ab1" }],
    ["senha sem maiúscula", { password: "senha12345" }],
    ["e-mail inválido", { email: "nao-e-email" }],
    ["nome curto", { name: "A" }],
    ["sem role (campo obrigatório hoje)", { role: undefined }],
    ["role inexistente", { role: "ADMIN" }],
  ])("entrada inválida (%s) -> 400", async (_n, over) => {
    const res = await api().post("/auth/register").send(registerBody(over));
    expect(res.status).toBe(400);
  });

  it("campos extras (id, createdAt) são ignorados", async () => {
    const res = await api()
      .post("/auth/register")
      .send(registerBody({ id: "11111111-1111-4111-8111-111111111111", createdAt: "2000-01-01T00:00:00Z" }));
    expect(res.status).toBe(201);
    expect(res.body.user.id).not.toBe("11111111-1111-4111-8111-111111111111");
    expect(new Date(res.body.user.createdAt).getFullYear()).toBeGreaterThan(2000);
  });

  // Regra de negócio (DECISIONS D8): o próprio usuário escolhe ser PROFESSOR no cadastro.
  it("C1/D8: cadastro aceita role PROFESSOR escolhido pelo usuário", async () => {
    const res = await api().post("/auth/register").send(registerBody({ role: "PROFESSOR" }));
    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe("PROFESSOR");
  });
});

describe("auth: login", () => {
  it("sucesso: 200, cookies e usuário sem senha", async () => {
    const { user } = await createUser({ email: "login@example.test" });
    const res = await api().post("/auth/login").send({ email: user.email, password: DEFAULT_PASSWORD });
    expect(res.status).toBe(200);
    expect(res.body.user.id).toBe(user.id);
    expect(res.body.user).not.toHaveProperty("password");
    expect(cookieValue(res, "labativo_access_token")).toBeTruthy();
    expect(cookieValue(res, "labativo_refresh_token")).toBeTruthy();
  });

  it("senha errada e usuário inexistente dão o mesmo erro genérico", async () => {
    const { user } = await createUser();
    const wrong = await api().post("/auth/login").send({ email: user.email, password: "Errada123" });
    const ghost = await api().post("/auth/login").send({ email: "ninguem@example.test", password: "Errada123" });
    expect(wrong.status).toBe(401);
    expect(ghost.status).toBe(401);
    expect(wrong.body).toEqual(ghost.body);
    expect(wrong.body.message).toBe("Credenciais inválidas");
    expect(setCookies(wrong)).toHaveLength(0);
  });

  it("corpo inválido -> 400", async () => {
    const res = await api().post("/auth/login").send({ email: "x" });
    expect(res.status).toBe(400);
  });
});

describe("auth: /me", () => {
  it("sem sessão -> 401", async () => {
    expect((await api().get("/auth/me")).status).toBe(401);
  });

  it("token inválido -> 401", async () => {
    const res = await api().get("/auth/me").set("Authorization", "Bearer lixo");
    expect(res.status).toBe(401);
  });

  it("com cookie do login -> 200", async () => {
    const { user } = await createUser();
    const login = await api().post("/auth/login").send({ email: user.email, password: DEFAULT_PASSWORD });
    const res = await api().get("/auth/me").set("Cookie", cookieHeader(login));
    expect(res.status).toBe(200);
    expect(res.body.id).toBe(user.id);
    expect(res.body).not.toHaveProperty("password");
  });

  it("com Bearer -> 200", async () => {
    const { user, bearer } = await createUser();
    const res = await api().get("/auth/me").set("Authorization", bearer);
    expect(res.status).toBe(200);
    expect(res.body.email).toBe(user.email);
  });

  it("PATCH /me atualiza campos permitidos e ignora role/email/id", async () => {
    const { user, bearer } = await createUser({ email: "orig@example.test" });
    const res = await api()
      .patch("/auth/me")
      .set("Authorization", bearer)
      .send({ name: "Novo Nome", role: "PROFESSOR", email: "outro@example.test", id: "x" });
    expect(res.status).toBe(200);
    const db = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(db.name).toBe("Novo Nome");
    expect(db.role).toBe("ALUNO");
    expect(db.email).toBe("orig@example.test");
  });

  it("PATCH /me sem sessão -> 401", async () => {
    expect((await api().patch("/auth/me").send({ name: "Xx" })).status).toBe(401);
  });
});

describe("auth: refresh e logout", () => {
  it("refresh via cookie renova os cookies", async () => {
    const { user } = await createUser();
    const login = await api().post("/auth/login").send({ email: user.email, password: DEFAULT_PASSWORD });
    const res = await api().post("/auth/refresh").set("Cookie", cookieHeader(login)).send({});
    expect(res.status).toBe(200);
    expect(res.body.user.id).toBe(user.id);
    expect(cookieValue(res, "labativo_access_token")).toBeTruthy();
  });

  it("refresh via corpo (refreshToken)", async () => {
    const { user } = await createUser();
    const login = await api().post("/auth/login").send({ email: user.email, password: DEFAULT_PASSWORD });
    const refreshToken = cookieValue(login, "labativo_refresh_token");
    const res = await api().post("/auth/refresh").send({ refreshToken });
    expect(res.status).toBe(200);
  });

  it("refresh sem token -> 401", async () => {
    expect((await api().post("/auth/refresh").send({})).status).toBe(401);
  });

  it("refresh com token inválido ou com access token -> 401", async () => {
    const { user, token } = await createUser();
    expect((await api().post("/auth/refresh").send({ refreshToken: "lixo" })).status).toBe(401);
    expect((await api().post("/auth/refresh").send({ refreshToken: token })).status).toBe(401);
    expect(user.id).toBeTruthy();
  });

  it("logout limpa os cookies", async () => {
    const res = await api().post("/auth/logout");
    expect(res.status).toBe(200);
    const cookies = setCookies(res);
    expect(cookies.some((c) => c.startsWith("labativo_access_token=;"))).toBe(true);
    expect(cookies.some((c) => c.startsWith("labativo_refresh_token=;"))).toBe(true);
  });

  it("A6 (decisão, spec 010): access token já emitido vale até expirar mesmo após logout", async () => {
    const { bearer } = await createUser();
    await api().post("/auth/logout");
    const res = await api().get("/auth/me").set("Authorization", bearer);
    expect(res.status).toBe(200);
  });
});

describe("A6: sessões revogáveis (spec 010)", () => {
  const login = async (email: string, password = DEFAULT_PASSWORD) => {
    const res = await api().post("/auth/login").send({ email, password });
    expect(res.status).toBe(200);
    return cookieValue(res, "labativo_refresh_token") as string;
  };
  const refresh = (refreshToken: string) => api().post("/auth/refresh").send({ refreshToken });

  it("AC-001: logout revoga a sessão daquele navegador (cookie ou corpo)", async () => {
    const { user } = await createUser();
    const viaCookie = await login(user.email);
    expect((await api().post("/auth/logout").set("Cookie", `labativo_refresh_token=${viaCookie}`)).status).toBe(200);
    expect((await refresh(viaCookie)).status).toBe(401);
    const viaBody = await login(user.email);
    expect((await api().post("/auth/logout").send({ refreshToken: viaBody })).status).toBe(200);
    expect((await refresh(viaBody)).status).toBe(401);
  });

  it("AC-002: logout em um navegador não derruba o outro", async () => {
    const { user } = await createUser();
    const a = await login(user.email);
    const b = await login(user.email);
    await api().post("/auth/logout").send({ refreshToken: a });
    expect((await refresh(b)).status).toBe(200);
  });

  it("AC-003: reset de senha revoga todas as sessões do usuário, e só dele", async () => {
    const { user } = await createUser();
    const other = await createUser();
    const a = await login(user.email);
    const b = await login(user.email);
    const otherSession = await login(other.user.email);
    await api().post("/auth/forgot-password").send({ email: user.email });
    const rec = await prisma.passwordResetToken.findFirstOrThrow({ where: { userId: user.id } });
    expect((await api().post("/auth/reset-password").send({ token: rec.token, password: "NovaSenha123" })).status).toBe(200);
    expect((await refresh(a)).status).toBe(401);
    expect((await refresh(b)).status).toBe(401);
    expect((await refresh(otherSession)).status).toBe(200);
  });

  it("AC-004: refresh do formato antigo (sem sessão) -> 401", async () => {
    const { user } = await createUser();
    const legacy = signRefreshToken({ sub: user.id, role: user.role, email: user.email, name: user.name });
    expect((await refresh(legacy)).status).toBe(401);
  });

  it("AC-005: o mesmo refresh pode ser usado várias vezes (várias abas)", async () => {
    const { user } = await createUser();
    const t = await login(user.email);
    const [r1, r2] = await Promise.all([refresh(t), refresh(t)]);
    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);
    expect((await refresh(t)).status).toBe(200);
  });

  it("AC-006: sessão expirada -> 401; logout sem token ou com token inválido -> 200", async () => {
    const { user } = await createUser();
    const t = await login(user.email);
    await prisma.session.updateMany({ where: { userId: user.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await refresh(t)).status).toBe(401);
    expect((await api().post("/auth/logout").send({})).status).toBe(200);
    expect((await api().post("/auth/logout").send({ refreshToken: "lixo" })).status).toBe(200);
  });

  it("AC-007: sessão de outro usuário não serve (sid trocado) -> 401", async () => {
    const a = await createUser();
    const b = await createUser();
    await login(a.user.email);
    const sidA = (await prisma.session.findFirstOrThrow({ where: { userId: a.user.id } })).id;
    const forged = signRefreshToken({ sub: b.user.id, role: b.user.role, email: b.user.email, name: b.user.name, sid: sidA });
    expect((await refresh(forged)).status).toBe(401);
  });
});

describe("auth: forgot/reset password", () => {
  const MSG = "Se o e-mail existir, você receberá as instruções.";

  it("e-mail existente: 200, gera token e dispara e-mail (mock)", async () => {
    const { user } = await createUser();
    const res = await api().post("/auth/forgot-password").send({ email: user.email });
    expect(res.status).toBe(200);
    expect(res.body.message).toBe(MSG);
    expect(await prisma.passwordResetToken.count({ where: { userId: user.id, used: false } })).toBe(1);
    expect(resend.emails.send).toHaveBeenCalledTimes(1);
  });

  it("e-mail inexistente: mesma resposta, sem token e sem e-mail (não enumera)", async () => {
    const { user } = await createUser();
    const real = await api().post("/auth/forgot-password").send({ email: user.email });
    jest.clearAllMocks();
    const ghost = await api().post("/auth/forgot-password").send({ email: "ghost@example.test" });
    expect(ghost.status).toBe(real.status);
    expect(ghost.body).toEqual(real.body);
    expect(resend.emails.send).not.toHaveBeenCalled();
  });

  it("e-mail em formato inválido -> 400", async () => {
    expect((await api().post("/auth/forgot-password").send({ email: "x" })).status).toBe(400);
  });

  it("novo pedido invalida o token anterior", async () => {
    const { user } = await createUser();
    await api().post("/auth/forgot-password").send({ email: user.email });
    await api().post("/auth/forgot-password").send({ email: user.email });
    const tokens = await prisma.passwordResetToken.findMany({ where: { userId: user.id } });
    expect(tokens).toHaveLength(2);
    expect(tokens.filter((t) => !t.used)).toHaveLength(1);
  });

  it("reset com token válido troca a senha; reutilizar -> 400", async () => {
    const { user } = await createUser();
    await api().post("/auth/forgot-password").send({ email: user.email });
    const rec = await prisma.passwordResetToken.findFirstOrThrow({ where: { userId: user.id } });

    const ok = await api().post("/auth/reset-password").send({ token: rec.token, password: "NovaSenha123" });
    expect(ok.status).toBe(200);

    const oldLogin = await api().post("/auth/login").send({ email: user.email, password: DEFAULT_PASSWORD });
    const newLogin = await api().post("/auth/login").send({ email: user.email, password: "NovaSenha123" });
    expect(oldLogin.status).toBe(401);
    expect(newLogin.status).toBe(200);

    const again = await api().post("/auth/reset-password").send({ token: rec.token, password: "OutraSenha123" });
    expect(again.status).toBe(400);
  });

  it("token expirado -> 400 e senha não muda", async () => {
    const { user } = await createUser();
    await prisma.passwordResetToken.create({
      data: { token: "expirado-token", expiresAt: new Date(Date.now() - 1000), userId: user.id },
    });
    const res = await api().post("/auth/reset-password").send({ token: "expirado-token", password: "NovaSenha123" });
    expect(res.status).toBe(400);
    const login = await api().post("/auth/login").send({ email: user.email, password: DEFAULT_PASSWORD });
    expect(login.status).toBe(200);
  });

  it("token inexistente -> 400; senha fraca -> 400", async () => {
    expect((await api().post("/auth/reset-password").send({ token: "nada", password: "NovaSenha123" })).status).toBe(400);
    expect((await api().post("/auth/reset-password").send({ token: "nada", password: "fraca" })).status).toBe(400);
  });
});
