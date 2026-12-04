# Spec 014 — BUG-03 / BUG-05: resumo e tags com o Gemini

Status: implementada (2026-12-04), aguardando aprovação do Lucas.

## Diagnóstico

O que o código mostra:

- **BUG-05 (tags), causa confirmada:** o prompt pedia palavras-chave "separadas por ponto". Os rótulos do front também diziam "separadas por ponto", mas o envio separa por **vírgula** (`tags.split(",")`). Uma sugestão "robótica. sensores. CLP" virava **uma única tag** gigante.
- **BUG-03 e BUG-05 (falha em geral), causa externa não confirmada:** o front engolia todo erro com uma mensagem fixa ("Erro ao gerar resumo." / "Verifique a chave do Gemini"), e a API não registrava o motivo: qualquer exceção do SDK virava 500 "Internal server error". Não dá para saber pelo código se o problema em produção é a chave, a cota, o modelo ou a rede. O `.env` não foi lido, e nenhuma chamada real ao Gemini foi feita, para não gastar cota.
- Causa real (diagnóstico local de 2026-12-04, com a mesma chave do Render): a chave é válida, mas o alias `gemini-flash-latest` travava até o timeout e os modelos `gemini-2.5-*` respondem 404 ("no longer available to new users"). O padrão passou a ser o modelo fixo `gemini-3.5-flash-lite` (resposta em ~2 s). Continua trocável por `GEMINI_MODEL`, sem deploy de código.
- Se o Google responder 5xx (sobrecarga momentânea, observada uma vez no teste local), a API faz uma nova tentativa antes de devolver 503.
- Ferramenta de diagnóstico: `npx tsx scripts/gemini-diag.ts` (lê a chave do `.env` sem imprimi-la).

## Mudanças

- `ai.service.ts`: uma única função `generate()` compartilhada pelas duas rotas.
  - Timeout de 20 s.
  - Erros mapeados: 429 → 429 "Limite de uso da IA atingido"; timeout → 504; resposta vazia → 502; chave ausente, chave inválida, modelo inexistente ou rede → 503 "A IA está indisponível no momento. Você pode preencher o campo manualmente."
  - Log `[AI] <operação>: Gemini HTTP <status> ... (modelo X)` sem a chave.
- Tags (D13: separadas por ponto, regra do dono do produto): o front passa a separar por ponto com `parseTags` (`lib/utils.ts`), e não mais por vírgula. `normalizeTags()` aceita ponto em fim de palavra, vírgula, ponto e vírgula ou quebra de linha. A função tira numeração e aspas, remove duplicatas sem diferenciar maiúsculas, descarta tags com mais de 40 caracteres e devolve no máximo 5, separadas por ". ".
- `ai.validation.ts`: corpo estrito. `title` é obrigatório (até 300 caracteres), `description` aceita até 5000 caracteres e `pubType` é um enum. Assim, campos extras não entram no prompt.
- Front:
  - Mostra a mensagem real da API.
  - Desabilita o botão durante a chamada.
  - Soma as tags sugeridas às digitadas, sem repetir.
  - Pede confirmação antes de substituir um resumo já escrito.
  - Os rótulos continuam "separadas por ponto"; a edição de projeto, que dizia "vírgula", foi alinhada.

## Critérios de aceite (SDK mockado, sem custo)

| AC | Teste |
|---|---|
| Normalização de tags | `IA: normalização de tags` |
| AC-001: tags sem duplicata, separadas por ". " | `AC-001` |
| AC-002: resumo devolvido | `AC-002` |
| AC-003: 429/400/404/timeout/rede → mensagem em português; a chave não aparece na resposta nem no log | `AC-003` |
| AC-004: resposta vazia → 502 | `AC-004` |
| AC-005: sem chave → 503 sem chamar o Gemini; corpo inválido → 400 | `AC-005` |

## Validação manual pendente (Lucas)

1. Render: confira se `GEMINI_API_KEY` existe. Se `GEMINI_MODEL` estiver definido como `gemini-flash-latest` ou `gemini-2.5-*`, remova a variável ou troque para `gemini-3.5-flash-lite`.
2. Depois do deploy, gere um resumo. Se falhar, os logs do Render mostram `[AI] ... Gemini HTTP <status>`. 400 com "API key not valid" indica a chave. 404 indica o modelo: use `GEMINI_MODEL=gemini-2.5-flash`. 429 indica a cota gratuita.

Nenhum billing foi habilitado.
