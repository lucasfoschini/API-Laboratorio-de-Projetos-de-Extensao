import { api } from "./helpers/http";

// Produção: navegador -> Vercel (rewrite /api) -> Render. O X-Forwarded-For chega "cliente, ipVercel".
const remaining = async (xff: string) =>
  Number((await api().get("/projects?limit=1").set("X-Forwarded-For", xff)).headers["ratelimit-remaining"]);

describe("rate limit por cliente atrás do proxy da Vercel", () => {
  it("clientes diferentes vindos do mesmo IP da Vercel têm contadores separados", async () => {
    const a1 = await remaining("203.0.113.1, 198.51.100.9");
    const a2 = await remaining("203.0.113.1, 198.51.100.9");
    const b1 = await remaining("203.0.113.2, 198.51.100.9");
    expect(a2).toBe(a1 - 1);
    expect(b1).toBe(a1); // B não gastou do balde de A
  });
});

import { createUser } from "./helpers/factories";

describe("rate limit por usuário logado", () => {
  const remaining = async (bearer: string, xff: string) =>
    Number((await api().get("/projects?limit=1").set("Authorization", bearer).set("X-Forwarded-For", xff))
      .headers["ratelimit-remaining"]);

  it("usuários diferentes atrás do mesmo IP não dividem o limite; o mesmo usuário em IPs diferentes, sim", async () => {
    const a = await createUser();
    const b = await createUser();
    const a1 = await remaining(a.bearer, "203.0.113.50, 198.51.100.9");
    const b1 = await remaining(b.bearer, "203.0.113.50, 198.51.100.9");
    const a2 = await remaining(a.bearer, "203.0.113.77, 198.51.100.7");
    expect(b1).toBe(a1); // B tem balde próprio
    expect(a2).toBe(a1 - 1); // A segue no mesmo balde mesmo trocando de IP
  });
});

it("token inválido não ganha balde de usuário: cai no IP", async () => {
  const xff = "203.0.113.90, 198.51.100.9";
  const ip1 = Number((await api().get("/projects?limit=1").set("X-Forwarded-For", xff)).headers["ratelimit-remaining"]);
  const forged = Number((await api().get("/projects?limit=1").set("Authorization", "Bearer forjado.invalido.x").set("X-Forwarded-For", xff)).headers["ratelimit-remaining"]);
  expect(forged).toBe(ip1 - 1);
});
