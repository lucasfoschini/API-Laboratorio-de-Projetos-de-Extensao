# Decisões registradas — LabEx

Registro de decisões que já estão no código. Cada uma descreve o que existe e por quê, sem julgamento. Riscos ligados a elas ficam em [BASELINE.md](BASELINE.md).
Nova decisão: acrescente uma seção com o próximo número.

## D1 — Tokens em cookies httpOnly

- **Contexto:** front na Vercel e API no Render, em domínios diferentes.
- **Decisão:** access e refresh tokens em cookies httpOnly (`labativo_access_token`, `labativo_refresh_token`). Em produção `SameSite=None; Secure`. O front não guarda token em `localStorage`.
- **Consequência:** a proteção contra CSRF depende do CORS com allowlist (BASELINE M7). A API também aceita `Authorization: Bearer` para ferramentas de teste.

## D2 — Refresh token stateless (substituída pela D10)

- **Decisão:** o refresh é um JWT assinado, sem registro no banco.
- **Consequência:** não há revogação de sessão; logout só limpa cookies; mudança de papel vale após a expiração do token (BASELINE A6). Mudar isso exige migration e derruba as sessões atuais.

## D3 — Rewrite do Next como proxy da API

- **Decisão:** o front chama `/api/*`, e `next.config.js` reescreve para `NEXT_PUBLIC_API_URL`.
- **Consequência:** chamadas do navegador saem para a origem do front; o SSE também passa pelo rewrite.

## D4 — Upload direto ao Cloudinary, assinado pela API (revisada em 2026-12-04)

- **Decisão:** o navegador envia a imagem direto ao Cloudinary, sem passar o arquivo pela API. Desde a spec 012, cada upload exige uma assinatura de `POST /uploads/signature` (só logado; pasta `labex` e formatos `jpg,png,webp,gif` fixos). Antes era um preset unsigned.
- **Consequência:** o tipo é limitado pela assinatura; o tamanho, pelo plano do Cloudinary e pelo navegador (A7).

## D5 — Estado em memória (cache, SSE, rate limit)

- **Decisão:** `node-cache`, `sseManager` e o store do `express-rate-limit` ficam na memória do processo.
- **Consequência:** funciona com uma instância só. Escalar horizontalmente exige um store compartilhado (BASELINE M2).

## D6 — Migrations no start do container

- **Decisão:** o `CMD` do Dockerfile roda `prisma migrate deploy` antes de iniciar a API.
- **Consequência:** com mais de uma instância, os starts concorrem pela migration (BASELINE M10).

## D7 — Keep-alive por self-ping

- **Decisão:** a API pinga a própria URL pública a cada 12 min quando `RENDER_EXTERNAL_URL` existe.
- **Motivo:** evitar que a instância free do Render durma.

## D8 — Papel PROFESSOR autodeclarado no cadastro

- **Decisão:** no `POST /auth/register` o próprio usuário escolhe `ALUNO` ou `PROFESSOR`. Confirmado pelo Lucas em 2026-12-03 como regra atual.
- **Consequência:** o papel PROFESSOR não prova identidade nem confiança. Regras de acesso devem se basear em vínculo com o recurso (dono, membro), não só no papel. Afeta diretamente C2 (BASELINE).

## D9 — E-mail público no perfil

- **Decisão:** `GET /users/:id` devolve o e-mail do usuário mesmo sem login, para que pessoas de fora contatem participantes de projetos. Confirmado pelo Lucas em 2026-12-04 (spec 005). O telefone só aparece com login.
- **Consequência:** o e-mail pode ser coletado perfil a perfil. As listagens de projetos e publicações não trazem e-mail. Recomenda-se avisar no cadastro e no perfil que o e-mail é público (LGPD, transparência).

## D10 — Sessões revogáveis sem rotação

- **Decisão (Lucas, 2026-12-04, spec 010):** tabela `Session`; o refresh JWT carrega o `sid`. Logout revoga a sessão daquele navegador; reset de senha revoga todas. Sem rotação do refresh, para não derrubar várias abas que renovam ao mesmo tempo. O access token continua stateless e vale até expirar (`JWT_EXPIRES_IN`). No deploy, refresh tokens antigos (sem `sid`) deixam de valer: todos fazem login de novo uma vez.
- **Consequência:** um refresh roubado vale até o logout, o reset de senha ou 7 dias sem uso. Mantenha `JWT_EXPIRES_IN` curto (15m).

## D11 — Em revisão, o professor responsável só sugere

- **Decisão (Lucas, 2026-12-04, spec 013):** enquanto a publicação está em revisão (pendente ou com sugestão aberta), o dono do projeto não edita, mesmo sendo coautor: só envia sugestões, aprova ou recusa (`PATCH /publications/:id` → 403). Depois de aprovada, ele edita normalmente como coautor. Exceção: publicação criada por ele mesmo. Quem envia a sugestão não a recebe.
- **Motivo:** a edição do professor coautor virava reenvio e a publicação voltava para a fila dele mesmo (BUG-04). Editar na revisão era redundante com sugerir. A política de aprovação (C2) não mudou.

## D13 — Tags separadas por ponto

- **Decisão (Lucas, 2026-12-04):** o usuário separa tags por ponto ("robótica. sensores. CLP"), como pedido pelo dono do produto. O front usa `parseTags`/`joinTags` (`lib/utils.ts`): ponto no fim de palavra separa, ponto dentro da palavra (`Node.js`) não, vírgula também é aceita. A IA devolve as tags separadas por ". ". A API continua recebendo `tags: string[]`.

## D12 — Formato de erro de validação

- **Decisão (2026-12-04, spec 015):** `fieldErrors` é indexado pelo nome do campo (`abstract`, `escopo`), e não por `body`. `message` traz o primeiro erro em português. A estrutura `{ message, errors: { fieldErrors, formErrors } }` se mantém. O front centraliza a leitura em `lib/api/errors.ts`.
