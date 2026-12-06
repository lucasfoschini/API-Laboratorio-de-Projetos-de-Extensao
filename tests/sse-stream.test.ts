import http from "node:http";
import type { AddressInfo } from "node:net";
import { app } from "../src/app";
import { createUser } from "./helpers/factories";

// Navegador sempre manda Accept-Encoding: gzip; o evento precisa chegar na hora, não preso no buffer do gzip.
it("SSE entrega o evento 'connected' imediatamente mesmo com Accept-Encoding gzip", async () => {
  const u = await createUser();
  const server = app.listen(0);
  const { port } = server.address() as AddressInfo;
  try {
    const first = await new Promise<{ enc: string | undefined; chunk: string }>((resolve, reject) => {
      const req = http.get(
        { port, path: "/notifications/stream", headers: { Authorization: u.bearer, "Accept-Encoding": "gzip" } },
        (res) => {
          res.once("data", (c: Buffer) => { resolve({ enc: res.headers["content-encoding"], chunk: c.toString() }); req.destroy(); });
        },
      );
      req.on("error", () => undefined);
      setTimeout(() => { req.destroy(); reject(new Error("nenhum evento em 2s")); }, 2000);
    });
    expect(first.enc).toBeUndefined();
    expect(first.chunk).toContain("event: connected");
  } finally {
    server.closeAllConnections();
    server.close();
  }
});

import { NotificationService } from "../src/modules/notifications/notification.service";
import { api } from "./helpers/http";

it("resumo do sino não fica preso no cache: nova notificação e 'ler todas' aparecem na hora", async () => {
  const u = await createUser();
  const summary = async () =>
    (await api().get("/dashboard/notification-summary").set("Authorization", u.bearer)).body.systemNotifications.length;

  expect(await summary()).toBe(0); // popula o cache
  await NotificationService.create({ userId: u.user.id, type: "INFO", message: "nova" });
  expect(await summary()).toBe(1);
  await api().patch("/notifications/read-all").set("Authorization", u.bearer);
  expect(await summary()).toBe(0);
});
