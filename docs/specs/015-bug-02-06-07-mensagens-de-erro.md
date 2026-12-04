# Spec 015 — BUG-02, BUG-06, BUG-07: mensagens de erro

Status: implementada (2026-12-04), aguardando aprovação do Lucas.

## Causa raiz

O `validate()` respondia `{ message: "Validation error", errors: error.flatten() }`. Os schemas são `{ body, params, query }`, então o `flatten()` agrupava **todos** os erros do corpo sob a chave `body`, como em `fieldErrors.body: ["Too small: expected string to have >=5 characters"]`. Com isso:

- o front mostrava só "Validation error" e não sabia qual campo destacar;
- o código do front que lia `fieldErrors.password`, `fieldErrors.name` etc. (cadastro, perfil, redefinir senha) nunca funcionou;
- as mensagens padrão do Zod vinham em inglês.

BUG-06: o campo técnico `escopo` é o "Escopo detalhado" da tela, obrigatório na API (mínimo de 5). No front, o campo era opcional e o código tinha um fallback (`data.escopo ?? data.description`) que nunca atuava, porque o formulário envia `""`. O mesmo vale para `tempo` ("Duração estimada").

## Mudanças

### API

- `validate()` passa a agrupar por nome do campo (`fieldErrors.escopo`). Erros sem campo, como chave desconhecida em schema estrito, vão para `formErrors`. `message` passa a ser o primeiro erro, e não "Validation error". A estrutura `{ message, errors: { fieldErrors, formErrors } }` se mantém.
- Locale `pt` do Zod (`z.config(z.locales.pt())`) para as mensagens padrão.
- Mensagens explícitas, com `trim()` antes do mínimo para que só espaços contem como vazio:
  - projeto: título 5–120, descrição ≥ 20, tempo ≥ 1, escopo ≥ 5;
  - publicação: título ≥ 3, resumo ≥ 10;
  - login: e-mail e senha.
- Mensagens traduzidas:
  - `errorHandler`: JSON malformado e corpo grande demais agora respondem 400/413 em português (antes eram 500). O erro 500 diz "Ocorreu um erro inesperado. Tente novamente em instantes.", sem detalhes.
  - "Unauthorized", "Invalid or expired token" e "Forbidden" foram traduzidos. Nenhum teste nem o front comparavam esses textos.

### Front

- `lib/api/errors.ts`:
  - `getErrorMessage(err, fallback)` cobre rede, timeout, 429, 500, 401, 403, 404 e 5xx, e nunca mostra stack ou JSON;
  - `getFieldErrors(err)` devolve os erros por campo.
- Publicação: o erro aparece junto ao campo (título, resumo), com borda vermelha e `role="alert"`, e o resumo mostra a dica "Mínimo de 10 caracteres". A validação local usa os mesmos mínimos, e o formulário fica preenchido.
- Projeto (criação): `projectCreateSchema` torna tempo e escopo obrigatórios (`*`), e os erros da API vão para o campo via `setError`.
- O toast de criação de publicação passa a usar o `approved` devolvido pela API. Antes, ele dizia "criada" para qualquer professor, mesmo quando a publicação ia para revisão (C2).
- "Esqueci a senha": falha de rede ou 5xx não mostra mais "e-mail enviado" (sucesso falso). Os erros 4xx continuam neutros, para não revelar se o e-mail existe.
- `catch` genéricos agora mostram a mensagem da API: dashboard (revisar solicitações, aprovar/recusar publicação, excluir projeto), projeto (finalizar, atividade, tópico, excluir), publicação (sugerir, upload) e upload de imagem.

## Inventário

| Funcionalidade | Local | Antes | Depois | Categoria | Status |
|---|---|---|---|---|---|
| Criar projeto | `validate()` + `projetos/novo` | "Validation error" | "O escopo detalhado deve ter pelo menos 5 caracteres." no campo | Limite de caracteres | Corrigido (BUG-06) |
| Criar publicação | `validate()` + `publicacoes/page.tsx` | "Validation error" | "O resumo deve ter pelo menos 10 caracteres." no campo | Limite de caracteres | Corrigido (BUG-02) |
| Cadastro, perfil, redefinir senha | front lia `fieldErrors.<campo>` | nunca encontrava | encontra | Campo | Corrigido (efeito do `validate()`) |
| Qualquer rota com JSON inválido | `errorHandler` | 500 "Internal server error" | 400 "Requisição inválida: ..." | Formato | Corrigido |
| Erro inesperado | `errorHandler` | "Internal server error" | "Ocorreu um erro inesperado..." | Inesperado | Corrigido |
| Sessão | `auth.middleware`, controllers | "Unauthorized" / "Invalid or expired token" | "Sua sessão expirou..." | Sessão | Corrigido |
| Papel | `role.middleware` | "Forbidden" | "Você não tem permissão..." | Permissão | Corrigido |
| IA | `ai.service` + forms | 500 / "Verifique a chave do Gemini" | 429/502/503/504 com orientação | Serviço externo | Corrigido (spec 014) |
| Esqueci a senha | `esqueci-senha` | sucesso em falha de rede | mensagem de conexão | Sucesso falso | Corrigido |
| Toasts genéricos | dashboard, projeto, publicação | "Erro ao ..." sem motivo | motivo da API na descrição | Geral | Corrigido |
| Upload | `ImageUpload` | "Erro ao fazer upload" | formatos e tamanho aceitos | Upload | Corrigido |
| Login | `loginSchema` | mensagem padrão do Zod | "Informe um e-mail válido." | Formato | Preventivo |

Testes em `tests/validation-errors.test.ts`.

## Fora do escopo (preventivo, não feito)

- Prisma `P2025` e similares continuam virando 500 genérico. É seguro, mas pouco informativo.
- `createPostSchema` é importado em `post.routes.ts` sem uso (warning de lint). A rota de criação é validada em `project.routes.ts`.
- `perfil/page.tsx` monta a mensagem por campo manualmente. Funciona e não foi alterado.
- O front não tem testes automatizados. A verificação é manual (veja o relatório).

## Decisão (Lucas, 2026-12-04)

Tempo e escopo continuam obrigatórios na criação, como a API já exigia. O fallback antigo do front (`??`) fica inócuo.
