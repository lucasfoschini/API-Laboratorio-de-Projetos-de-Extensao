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
