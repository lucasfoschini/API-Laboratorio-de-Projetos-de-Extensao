import crypto from "crypto";
import { env } from "../src/config/env";
import { api } from "./helpers/http";
import { createUser } from "./helpers/factories";

// Spec 012 (A7): upload no Cloudinary só com assinatura emitida pela API para usuário logado.
const sign = (params: Record<string, string | number>) =>
  crypto
    .createHash("sha1")
    .update(Object.entries(params).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${v}`).join("&") + "test-cloudinary-secret-fake")
    .digest("hex");

describe("A7: assinatura de upload", () => {
  it("AC-001: sem sessão -> 401", async () => {
    expect((await api().post("/uploads/signature")).status).toBe(401);
  });

  it("AC-002: logado recebe assinatura válida com pasta e formatos fixos; o secret não sai", async () => {
    const { bearer } = await createUser();
    const res = await api().post("/uploads/signature").set("Authorization", bearer)
      .send({ folder: "outra", allowed_formats: "svg,html" }); // ignorado: o cliente não escolhe
    expect(res.status).toBe(200);
    const b = res.body;
    expect(b).toMatchObject({ cloudName: "test-cloud", apiKey: "123456789012345", folder: "labex", allowedFormats: "jpg,png,webp,gif" });
    expect(Math.abs(b.timestamp - Math.floor(Date.now() / 1000))).toBeLessThan(5);
    expect(b.signature).toBe(sign({ allowed_formats: "jpg,png,webp,gif", folder: "labex", timestamp: b.timestamp }));
    expect(JSON.stringify(b)).not.toContain("test-cloudinary-secret-fake");
  });

  it("AC-003: sem Cloudinary configurado -> 503", async () => {
    const { bearer } = await createUser();
    const secret = env.CLOUDINARY_API_SECRET;
    env.CLOUDINARY_API_SECRET = undefined;
    try {
      expect((await api().post("/uploads/signature").set("Authorization", bearer)).status).toBe(503);
    } finally {
      env.CLOUDINARY_API_SECRET = secret;
    }
  });
});
