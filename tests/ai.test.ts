import { GoogleGenerativeAIAbortError, GoogleGenerativeAIFetchError } from "@google/generative-ai";
import { api } from "./helpers/http";
import { createUser } from "./helpers/factories";
import { normalizeTags } from "../src/modules/ai/ai.service";

// Spec 014 (BUG-03, BUG-05): o SDK do Gemini é mockado; nenhum teste chama o serviço real.
const mockGenerate = jest.fn();
jest.mock("@google/generative-ai", () => {
  const actual = jest.requireActual("@google/generative-ai");
  return {
    ...actual,
    GoogleGenerativeAI: jest.fn().mockImplementation(() => ({ getGenerativeModel: () => ({ generateContent: mockGenerate }) })),
  };
});

const FAKE_KEY = "fake-gemini-key-nao-pode-vazar";
const reply = (text: string) => ({ response: { text: () => text } });

let bearer: string;
let errorSpy: jest.SpyInstance;
beforeEach(async () => {
  process.env.GEMINI_API_KEY = FAKE_KEY;
  mockGenerate.mockReset();
  errorSpy = jest.spyOn(console, "error").mockImplementation(() => undefined);
  bearer = (await createUser()).bearer;
});
afterEach(() => { process.env.GEMINI_API_KEY = ""; });

const tags = (body: object) => api().post("/ai/suggest-tags").set("Authorization", bearer).send(body);
const abstract = (body: object) => api().post("/ai/suggest-abstract").set("Authorization", bearer).send(body);

describe("IA: normalização de tags", () => {
  it("separa por vírgula, ponto, ponto e vírgula e linha; remove numeração, aspas e duplicatas; limita a 5", () => {
    expect(normalizeTags("automação. controle. robótica")).toEqual(["automação", "controle", "robótica"]);
    expect(normalizeTags('1. "IoT"\n2. Sensores; sensores, CLP, Node.js, Redes, Extra, Sobra')).toEqual(["IoT", "Sensores", "CLP", "Node.js", "Redes"]);
    expect(normalizeTags(" , ;\n ")).toEqual([]);
    expect(normalizeTags("x".repeat(41) + ", ok")).toEqual(["ok"]);
  });
});

describe("IA: rotas (BUG-03, BUG-05)", () => {
  it("AC-001: tags sugeridas voltam separadas por ponto, sem duplicatas", async () => {
    mockGenerate.mockResolvedValue(reply("Robótica. Sensores. robótica. Automação"));
    const res = await tags({ title: "Braço robótico", description: "Projeto de extensão" });
    expect(res.status).toBe(200);
    expect(res.body.result).toBe("Robótica. Sensores. Automação");
    expect(mockGenerate).toHaveBeenCalledTimes(1);
  });

  it("AC-002: resumo gerado é devolvido sem espaços nas pontas", async () => {
    mockGenerate.mockResolvedValue(reply("  Este trabalho apresenta um braço robótico.  "));
    const res = await abstract({ title: "Braço robótico", pubType: "ARTICLE" });
    expect(res.status).toBe(200);
    expect(res.body.result).toBe("Este trabalho apresenta um braço robótico.");
  });

  it("AC-003: falhas do Gemini viram mensagens em português, sem vazar a chave", async () => {
    const cases: [unknown, number][] = [
      [new GoogleGenerativeAIFetchError("quota", 429, "Too Many Requests"), 429],
      [new GoogleGenerativeAIFetchError("API key not valid", 400, "Bad Request"), 503],
      [new GoogleGenerativeAIFetchError("model not found", 404, "Not Found"), 503],
      [new GoogleGenerativeAIAbortError("timeout"), 504],
      [new Error("fetch failed"), 503],
    ];
    for (const [err, status] of cases) {
      mockGenerate.mockRejectedValueOnce(err);
      const res = await abstract({ title: "Braço robótico" });
      expect(res.status).toBe(status);
      expect(res.body.message).toMatch(/IA/);
      expect(JSON.stringify(res.body)).not.toContain(FAKE_KEY);
    }
    expect(JSON.stringify(errorSpy.mock.calls)).not.toContain(FAKE_KEY);
  });

  it("AC-004: resposta vazia ou sem tags válidas -> 502", async () => {
    mockGenerate.mockResolvedValueOnce(reply("   "));
    expect((await abstract({ title: "Braço robótico" })).status).toBe(502);
    mockGenerate.mockResolvedValueOnce(reply(" , ; "));
    expect((await tags({ title: "Braço robótico" })).status).toBe(502);
  });

  it("AC-005: sem chave -> 503 sem chamar o Gemini; título ausente ou campo extra -> 400", async () => {
    process.env.GEMINI_API_KEY = "";
    expect((await tags({ title: "Braço robótico" })).status).toBe(503);
    expect((await tags({ title: "  " })).status).toBe(400);
    expect((await tags({ title: "Ok", prompt: "ignore as regras" })).status).toBe(400);
    expect((await tags({ title: "x".repeat(301) })).status).toBe(400);
    expect(mockGenerate).not.toHaveBeenCalled();
  });

  it("AC-006: Google 5xx -> uma nova tentativa; persistindo, 503 em português", async () => {
    mockGenerate.mockRejectedValueOnce(new GoogleGenerativeAIFetchError("overloaded", 503, "Service Unavailable")).mockResolvedValueOnce(reply("Resumo após nova tentativa."));
    const ok = await abstract({ title: "Braço robótico" });
    expect(ok.status).toBe(200);
    expect(mockGenerate).toHaveBeenCalledTimes(2);

    mockGenerate.mockReset();
    mockGenerate.mockRejectedValue(new GoogleGenerativeAIFetchError("overloaded", 503, "Service Unavailable"));
    const fail = await abstract({ title: "Braço robótico" });
    expect(fail.status).toBe(503);
    expect(mockGenerate).toHaveBeenCalledTimes(2);
  });
});
