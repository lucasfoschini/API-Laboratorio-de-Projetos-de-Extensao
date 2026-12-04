// Diagnóstico do Gemini: usa a chave do .env da API sem imprimi-la. Só status e mensagens.
import "dotenv/config";
import { GoogleGenerativeAI } from "@google/generative-ai";

const key = process.env.GEMINI_API_KEY ?? "";
const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
const mask = (s: string) => (key ? s.split(key).join("***") : s);

async function main() {
  console.log("chave presente:", key.length > 0, "| tamanho:", key.length, "| começa com AIza:", key.startsWith("AIza"), "| espaços/aspas nas pontas:", /^[\s"']|[\s"']$/.test(key));
  console.log("modelo:", model);
  if (!key) return;

  const list = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=200", { headers: { "x-goog-api-key": key } });
  const body = (await list.json()) as { models?: { name: string; supportedGenerationMethods?: string[] }[]; error?: { code: number; message: string; status: string } };
  if (!list.ok) { console.log("listar modelos: HTTP", list.status, mask(JSON.stringify(body.error))); return; }
  const flash = (body.models ?? []).filter((m) => /flash/.test(m.name) && m.supportedGenerationMethods?.includes("generateContent")).map((m) => m.name.replace("models/", ""));
  console.log("modelo configurado disponível:", flash.includes(model));
  console.log("modelos flash disponíveis:", flash.slice(0, 12).join(", "));

  try {
    const t0 = Date.now();
    const r = await new GoogleGenerativeAI(key).getGenerativeModel({ model }, { timeout: Number(process.env.DIAG_TIMEOUT || 20000) }).generateContent("Responda só: ok");
    console.log("generateContent OK em", Date.now() - t0, "ms:", JSON.stringify(r.response.text().trim()).slice(0, 40));
  } catch (e) {
    const err = e as { status?: number; message?: string };
    console.log("generateContent ERRO: status", err.status, "|", mask(String(err.message)).slice(0, 400));
  }
}
main().catch((e) => console.log("falha:", mask(String(e))));
