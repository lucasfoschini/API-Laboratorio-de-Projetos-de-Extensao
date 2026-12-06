import { isCompletedLate } from "../src/modules/projects/activity.service";

describe("isCompletedLate (prazo é o dia inteiro em Brasília)", () => {
  const due = new Date("2026-12-20T00:00:00.000Z");

  it("no próprio dia do prazo, mesmo à noite em Brasília, não atrasa", () => {
    expect(isCompletedLate(due, new Date("2026-12-20T02:00:00Z"))).toBe(false); // 19/12 23h BRT
    expect(isCompletedLate(due, new Date("2026-12-20T13:00:00Z"))).toBe(false); // 20/12 10h BRT
    expect(isCompletedLate(due, new Date("2026-12-21T02:59:00Z"))).toBe(false); // 20/12 23h59 BRT
  });

  it("a partir do dia seguinte em Brasília, atrasa", () => {
    expect(isCompletedLate(due, new Date("2026-12-21T03:00:00Z"))).toBe(true); // 21/12 00h BRT
  });
});

import { api } from "./helpers/http";
import { createProject, createUser } from "./helpers/factories";

describe("atividade com prazo hoje (Brasília)", () => {
  const ymd = (offsetDays: number) =>
    new Date(Date.now() + offsetDays * 86_400_000).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });

  it("aceita prazo hoje, recusa ontem e concluir hoje não marca atraso", async () => {
    const prof = await createUser({ role: "PROFESSOR" });
    const p = await createProject({ owner: prof.user });
    const body = (dueDate: string) => ({ title: "Atividade", description: "Teste de prazo", dueDate, responsibleIds: [prof.user.id] });

    const ontem = await api().post(`/projects/${p.id}/activities`).set("Authorization", prof.bearer).send(body(ymd(-1)));
    expect(ontem.status).toBe(400);

    const hoje = await api().post(`/projects/${p.id}/activities`).set("Authorization", prof.bearer).send(body(ymd(0)));
    expect(hoje.status).toBe(201);

    const done = await api().patch(`/projects/${p.id}/activities/${hoje.body.id}/toggle`).set("Authorization", prof.bearer);
    expect(done.status).toBe(200);
    expect(done.body.completedLate).toBe(false);
  });
});
