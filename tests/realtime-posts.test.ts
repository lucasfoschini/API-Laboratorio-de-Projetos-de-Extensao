import { api } from "./helpers/http";
import { createProject, createUser } from "./helpers/factories";

it("quem acompanha o projeto vê o post novo no sino na hora (sem esperar o cache de 60s)", async () => {
  const prof = await createUser({ role: "PROFESSOR" });
  const fan = await createUser();
  const p = await createProject({ owner: prof.user });
  await api().post(`/projects/${p.id}/subscribe`).set("Authorization", fan.bearer);

  const posts = async () =>
    (await api().get("/dashboard/notification-summary").set("Authorization", fan.bearer)).body.activity.posts.length;

  expect(await posts()).toBe(0); // popula o cache
  const res = await api().post(`/projects/${p.id}/posts`).set("Authorization", prof.bearer)
    .send({ title: "Novidade", content: "Conteudo do topico com mais de vinte caracteres" });
  expect(res.status).toBe(201);
  expect(await posts()).toBe(1);
});

it("acompanhar/deixar de acompanhar aparece no dashboard na hora", async () => {
  const prof = await createUser({ role: "PROFESSOR" });
  const fan = await createUser();
  const p = await createProject({ owner: prof.user });
  const subs = async () =>
    (await api().get("/dashboard/overview").set("Authorization", fan.bearer)).body.subscriptions.length;

  expect(await subs()).toBe(0);
  await api().post(`/projects/${p.id}/subscribe`).set("Authorization", fan.bearer);
  expect(await subs()).toBe(1);
  await api().delete(`/projects/${p.id}/subscribe`).set("Authorization", fan.bearer);
  expect(await subs()).toBe(0);
});
