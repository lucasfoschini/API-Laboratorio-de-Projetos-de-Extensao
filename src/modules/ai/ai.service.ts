import { GoogleGenerativeAI, GoogleGenerativeAIAbortError, GoogleGenerativeAIFetchError } from "@google/generative-ai";
import { HttpError } from "../../utils/http-error";

// Modelo fixo (não alias): em 2026-12 o alias "gemini-flash-latest" travava até o timeout e os 2.5 deram 404
// ("no longer available to new users"). Trocável sem deploy de código: GEMINI_MODEL=<modelo>.
const MODEL      = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
const TIMEOUT_MS = 20_000;
const MAX_TAGS   = 5;
const MAX_TAG_LEN = 40;

const UNAVAILABLE = "A IA está indisponível no momento. Você pode preencher o campo manualmente.";

interface SuggestContext {
  title:       string;
  description?: string | undefined;
  area?:       string | undefined;
  pubType?:    string | undefined; // ARTICLE | REPORT | PRESENTATION | THESIS
}

/** Transforma a resposta livre do modelo em tags: separa por ponto em fim de palavra (não quebra "Node.js"),
 *  vírgula, ponto e vírgula ou quebra de linha; tira numeração e aspas, remove duplicatas e limita. */
export function normalizeTags(raw: string): string[] {
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const part of raw.split(/,|;|\n|\.(?=\s|$)/)) {
    const tag = part.replace(/^[\s\-*•\d.)]+/, "").replace(/["'`]/g, "").replace(/\.$/, "").trim();
    const key = tag.toLocaleLowerCase("pt-BR");
    if (!tag || tag.length > MAX_TAG_LEN || seen.has(key)) continue;
    seen.add(key);
    tags.push(tag);
    if (tags.length === MAX_TAGS) break;
  }
  return tags;
}

/** Chamada única ao Gemini, com timeout e erros traduzidos. Nunca registra a chave. */
async function generate(operation: string, prompt: string): Promise<string> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    console.error(`[AI] ${operation}: GEMINI_API_KEY ausente`);
    throw new HttpError(503, UNAVAILABLE);
  }
  try {
    const model  = new GoogleGenerativeAI(key).getGenerativeModel({ model: MODEL }, { timeout: TIMEOUT_MS });
    // Uma nova tentativa quando o Google responde 5xx (sobrecarga momentânea, visto em 2026-12).
    const result = await model.generateContent(prompt).catch((err: unknown) => {
      if (err instanceof GoogleGenerativeAIFetchError && (err.status ?? 0) >= 500) return model.generateContent(prompt);
      throw err;
    });
    const text   = result.response.text().trim();
    if (!text) throw new HttpError(502, "A IA não retornou uma sugestão. Tente novamente.");
    return text;
  } catch (err) {
    if (err instanceof HttpError) throw err;
    if (err instanceof GoogleGenerativeAIFetchError) {
      // A mensagem do Google não contém a chave; status e texto bastam para diagnóstico.
      console.error(`[AI] ${operation}: Gemini HTTP ${err.status ?? "?"} ${err.statusText ?? ""} (modelo ${MODEL}): ${err.message}`);
      if (err.status === 429) throw new HttpError(429, "Limite de uso da IA atingido. Tente novamente em alguns minutos.");
      throw new HttpError(503, UNAVAILABLE);
    }
    if (err instanceof GoogleGenerativeAIAbortError) {
      console.error(`[AI] ${operation}: timeout de ${TIMEOUT_MS} ms (modelo ${MODEL})`);
      throw new HttpError(504, "A IA demorou para responder. Tente novamente.");
    }
    // Resposta bloqueada, formato inesperado ou falha de rede.
    console.error(`[AI] ${operation}: falha (modelo ${MODEL}): ${err instanceof Error ? err.message : String(err)}`);
    throw new HttpError(503, UNAVAILABLE);
  }
}

export class AiService {
  /** Sugere até 5 tags separadas por ". " (regra do dono do produto; o front separa por ponto). */
  async suggestTags(ctx: SuggestContext): Promise<string> {
    const areaHint = ctx.area ? `Área: ${ctx.area}.` : "";
    const typeHint = ctx.pubType ? `Tipo de publicação: ${ctx.pubType}.` : "";
    const descHint = ctx.description ? `Descrição: ${ctx.description}` : "";

    const prompt = `
Você é um assistente acadêmico especializado em projetos de extensão universitária.
Gere exatamente 5 palavras-chave relevantes para o seguinte projeto/publicação.

Título: ${ctx.title}
${areaHint}
${typeHint}
${descHint}

Regras:
- Retorne APENAS as palavras-chave separadas por ponto e espaço (ex: "automação. controle. robótica. sensores. CLP")
- Sem explicações, sem numeração, sem formatação extra
- Palavras em português, específicas e técnicas
- Não repita o título
`.trim();

    const tags = normalizeTags(await generate("suggestTags", prompt));
    if (tags.length === 0) throw new HttpError(502, "A IA não retornou tags válidas. Tente novamente.");
    return tags.join(". ");
  }

  /** Sugere um resumo/abstract para uma publicação */
  async suggestAbstract(ctx: SuggestContext): Promise<string> {
    const typeLabels: Record<string, string> = {
      ARTICLE:      "artigo científico",
      REPORT:       "relatório técnico",
      PRESENTATION: "apresentação",
      THESIS:       "trabalho de conclusão de curso (TCC)",
    };
    const typeLabel = (ctx.pubType && Object.prototype.hasOwnProperty.call(typeLabels, ctx.pubType) ? typeLabels[ctx.pubType] : undefined) ?? "publicação acadêmica";
    const descHint  = ctx.description ? `Descrição do projeto: ${ctx.description}` : "";
    const areaHint  = ctx.area ? `Área: ${ctx.area}.` : "";

    const prompt = `
Você é um assistente acadêmico especializado em projetos de extensão universitária.
Escreva um resumo acadêmico conciso (3 a 5 frases) para um ${typeLabel} com base nas informações abaixo.

Título: ${ctx.title}
${areaHint}
${descHint}

Regras:
- Escreva em português formal e acadêmico
- O resumo deve apresentar o contexto, objetivo e contribuição esperada
- Sem marcadores, sem título, apenas o texto corrido do resumo
- Máximo de 120 palavras
`.trim();

    return generate("suggestAbstract", prompt);
  }
}
