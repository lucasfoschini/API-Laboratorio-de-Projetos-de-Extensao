import jwt from "jsonwebtoken";
import { api, ZERO_UUID } from "./helpers/http";
import { createUser } from "./helpers/factories";

const P = ZERO_UUID;

const protectedRoutes: [string, string][] = [
  ["get", "/auth/me"],
  ["patch", "/auth/me"],
  ["post", "/projects"],
  ["patch", `/projects/${P}`],
  ["delete", `/projects/${P}`],
  ["post", `/projects/${P}/subscribe`],
  ["post", `/projects/${P}/join-request`],
  ["get", `/projects/${P}/join-requests`],
  ["post", `/projects/${P}/posts`],
  ["delete", `/projects/${P}/leave`],
  ["delete", `/projects/${P}/members/${P}`],
  ["get", `/projects/${P}/activities`],
  ["post", "/publications"],
  ["get", `/publications/pending/${P}`],
  ["patch", `/publications/${P}`],
  ["patch", `/publications/${P}/approve`],
  ["patch", `/publications/${P}/reject`],
  ["post", `/publications/${P}/suggest`],
  ["delete", `/publications/${P}`],
  ["get", "/member-requests/my"],
  ["patch", `/member-requests/${P}`],
  ["delete", `/member-requests/${P}`],
  ["get", "/notifications"],
  ["patch", "/notifications/read-all"],
  ["delete", "/notifications/read"],
  ["get", "/dashboard"],
  ["post", "/ai/suggest-tags"],
];

describe("abuso: rotas protegidas sem sessão", () => {
  it.each(protectedRoutes)("%s %s -> 401", async (method, path) => {
    const res = await (api() as unknown as Record<string, (p: string) => import("supertest").Test>)[method]!(path).send({});
    expect(res.status).toBe(401);
  });
});

describe("abuso: tokens forjados", () => {
  const claims = { sub: P, role: "PROFESSOR", email: "a@example.test", name: "X" };

  it("assinado com outro segredo -> 401", async () => {
    const token = jwt.sign(claims, "outro-segredo-qualquer-com-32-caracteres!!");
    const res = await api().get("/auth/me").set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(401);
  });

  it("alg none -> 401", async () => {
    const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
    const token = `${b64({ alg: "none", typ: "JWT" })}.${b64(claims)}.`;
    const res = await api().get("/auth/me").set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(401);
  });

  it("token expirado -> 401", async () => {
    const { user } = await createUser();
    const token = jwt.sign({ ...claims, sub: user.id }, process.env.JWT_SECRET as string, { expiresIn: -10 });
    const res = await api().get("/auth/me").set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(401);
  });

  it("refresh token não serve como access token -> 401", async () => {
    const token = jwt.sign(claims, process.env.JWT_REFRESH_SECRET as string, { expiresIn: 60 });
    const res = await api().get("/auth/me").set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(401);
  });
});

describe("abuso: infra", () => {
  it("GET /health responde 200", async () => {
    expect((await api().get("/health")).status).toBe(200);
  });

  it("helmet: sem X-Powered-By e com nosniff", async () => {
    const res = await api().get("/health");
    expect(res.headers["x-powered-by"]).toBeUndefined();
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
  });

  it("/ai sem GEMINI_API_KEY -> 503 para usuário logado", async () => {
    const { bearer } = await createUser();
    const res = await api().post("/ai/suggest-tags").set("Authorization", bearer).send({ title: "Robotica", description: "Projeto de robotica" });
    expect(res.status).toBe(503);
  });
});
