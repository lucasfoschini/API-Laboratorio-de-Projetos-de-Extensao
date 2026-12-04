# Baseline técnica e de segurança — LabEx

> **Atenção:** este arquivo descreve vulnerabilidades ainda abertas. Não o publique em repositório público antes de corrigir os itens críticos e altos.

Fotografia do estado em 2026-12-02 (auditoria somente leitura). Linhas reconferidas em 2026-12-03: C1, C2, A3, A8. As demais podem ter mudado: reconfira antes de editar.
Gates (lint, tipos, testes, build) **não foram executados** nesta auditoria.

**Etapa 2 (2026-12-03):** os testes em `labex-api/tests/` caracterizam C1 como regra (D8) e reproduzem C2, A1, A2, A3, A8, M1 e NEW-1..3 como `test.failing` com o ID no nome. Ao corrigir um item, troque o `test.failing` por `test` e atualize o status aqui.

Legenda: **[P]** comprovado no código · **[R]** risco potencial.
Status: `aberto` · `em andamento` · `corrigido (commit/PR)`. Ao corrigir, atualize o status e cite o teste de regressão.

## Críticos

| ID | Achado | Evidência | Status |
|---|---|---|---|
| C1 [P] | Cadastro aceita `role`: qualquer pessoa vira PROFESSOR. | `src/modules/auth/auth.validation.ts:16`, `auth.service.ts:58`; o front envia `role` em `app/auth/register/page.tsx:37` | **aceito como regra de negócio** (L1 respondida em 2026-12-03; ver DECISIONS D8). Consequência: nenhuma regra pode confiar em `role === PROFESSOR` como prova de confiança. |
| C2 [P] | Publicação não exige que o autor seja membro do projeto e é aprovada na hora se o autor é PROFESSOR. Como o papel PROFESSOR é autodeclarado (D8), qualquer pessoa publica conteúdo aprovado em qualquer projeto. | `src/modules/publications/publication.service.ts:60-68` | **corrigido** (spec `docs/specs/001-c2-publicacao-exige-vinculo.md`; testes `C2/*` em `tests/publications.test.ts`; commit `ec19a43`) |
| C3 [P] | `.env`/`.env.local` do front foi versionado e enviado ao GitHub. Tratar como vazado e rotacionar. | `labex-front`, commits `d53fcb1`, `7b9bcaf`, `888b345` | **sem impacto** (Lucas, 2026-12-04): o arquivo só tinha `NEXT_PUBLIC_API_URL=localhost`, que não é segredo |

## Altos

| ID | Achado | Evidência | Status |
|---|---|---|---|
| A1 [P] | IDOR: qualquer usuário logado lê as publicações pendentes de qualquer projeto, com e-mails dos autores. | `publication.service.ts:163-173` (`getPending`) | **corrigido na rota `/pending`** (spec `docs/specs/002-a1-pendentes-so-dono.md`; testes `A1/*` em `tests/publications.test.ts`). Exposição residual (NEW-4 + A2, NEW-5) fechada na spec 003 |
| A2 [P] | `GET /publications/:id` devolve publicação não aprovada. | `publication.service.ts:363-370` | **corrigido** (spec `docs/specs/003-a2-publicacao-nao-aprovada-privada.md`; testes `A2/*`) |
| A3 [P] | Editar o conteúdo de publicação aprovada não a devolve para revisão; só volta se havia sugestão pendente. A troca de `projectId` foi resolvida no C2. Agravante: co-autores (`authorIds`) são qualquer usuário, sem vínculo com o projeto, e ganham direito de editar conteúdo aprovado. | `publication.service.ts` (`update`) | **corrigido** (spec 004; testes `A3/AC-*`). Co-autor sem vínculo continua possível, mas a edição dele volta para revisão. |
| A4 [P] | PII sem login: `GET /users/:id` usa `USER_SELECT` (e-mail, telefone); listagens públicas de projetos e publicações trazem e-mails. `USER_PUBLIC_SELECT` existe e não é usado. Impacto LGPD. | `user.routes.ts:100-105`, `project.service.ts:41-42`, `publication.service.ts:31-32` | **corrigido** (spec 005; testes `A4/AC-*`). E-mail no perfil continua público por decisão (D9); telefone só com login. |
| A5 [P] | HTML injection em e-mails: `title`, `reason`, nomes entram sem escape. | `publication.service.ts:116,206,244,299,349,490`; `member-request.service.ts:107,204,219` | **corrigido** (spec 006; testes `tests/emails.test.ts`), junto com NEW-7 |
| A6 [P] | Sessões não revogáveis (ver D2): refresh stateless, logout só limpa cookie, reset de senha não derruba sessões. | `auth.service.ts:95-114`, `auth.routes.ts:22-27` | **corrigido** (spec 010; tabela `Session`, testes `A6/AC-*`). Access token segue válido até expirar (decisão). |
| A7 [P] | Upload unsigned no Cloudinary com preset e cloud name fixos; limites só no cliente. | `labex-front/components/ui/ImageUpload.tsx:8-9,54` | **corrigido** (spec 012; upload assinado pela API, testes `tests/uploads.test.ts`). Depende de configurar as variáveis no Render e trocar o preset para Signed |
| A8 [P] | Limite de 3 recusas burlável: conta notificações, que o próprio usuário apaga com `DELETE /notifications/read`. | `member-request.service.ts:70-78` | **corrigido** (spec 007; tabela `MemberRequestRejection` com migration e backfill; teste `A8`) |
| A9 [P] | Front sem headers de segurança (CSP, HSTS, X-Frame-Options) e com `X-Powered-By`. | `labex-front/next.config.js` | **corrigido parcialmente** (spec 008; front `fix/a9-headers-seguranca`): headers aplicados; CSP completa aplicada após validação em Report-Only sem violações (front `fix/csp-enforce`). Resta `unsafe-inline` em scripts (sem nonce) |

## Médios

| ID | Achado | Evidência |
|---|---|---|
| M1 [P] | `limit` sem teto e `NaN` vira 500; chave de cache vem de query não validada; várias listas sem limite. | `project.controller.ts:15-16`, `post.controller.ts:15-16`, `project.service.ts:173` |
| M2 [P] | Rate limit, cache e SSE em memória: só funcionam com uma instância. `broadcast` envia para todos os conectados. | `src/config/sse.ts:54-65`, `src/config/cache.ts`, `app.ts` |
| M3 [P] | Corridas: vagas checadas fora da transação; reset de senha não atômico; SSE emitido antes do commit. | `member-request.service.ts:145-151,175-177`, `auth.service.ts:154-162` |
| M4 [P] | `/ai/*` sem limite de tamanho de entrada nem rate limit próprio. | `ai.service.ts:29-77` |
| M5 [P] | JWT sem algoritmo fixo nem `iss`/`aud`; refresh secret derivado de `JWT_SECRET` quando `JWT_REFRESH_SECRET` falta. | `utils/jwt.ts:11-29`, `config/env.ts:28` |
| M6 [P] | Enumeração de contas: 409 no cadastro; login pula bcrypt para usuário inexistente; e-mail não normalizado; sem lockout por conta. | `auth.service.ts` |
| M7 [R] | CSRF: `SameSite=None` sem token; requisições sem `Origin` passam no CORS; `urlencoded` é aceito. | `app.ts:34-38`, `utils/cookie.ts` |
| M8 [P] | SSE do front não trata 401/expiração; `console.log` do userId. | `labex-front/lib/hooks/useSSE.ts:48,117` |
| M9 [P] | Sem graceful shutdown (SIGTERM); `/health` não checa o banco. | `src/server.ts`, `routes/index.ts:15` |
| M10 [P] | Dockerfile usa `npm install`, roda como root e faz `migrate deploy` no start. | `Dockerfile` |
| M11 [P] | `z.string().url()` aceita `javascript:`. | schemas de validação |
| NEW-1 [P] | `POST /publications/:id/suggest` sem `suggestion` dá 500, depois de já gravar `revisionRequested = true`: a publicação fica presa em revisão. Rota sem validação de corpo. | `publication.service.ts` (`suggest`, `suggestion.slice`), `publication.routes.ts` — **corrigido** (spec 009; teste `NEW-1`) |
| NEW-2 [P] | `POST /projects/:id/join-request` sem `message` não é validado; o Prisma recebe `undefined`. | `project.routes.ts` (rota sem `validate`), `member-request.controller.ts` (`create`) — **corrigido** (spec 009; teste `NEW-2`) |
| NEW-3 [P] | `PATCH /member-requests/:id` com corpo `{}` cai no ramo de recusa: envia notificação `REQUEST_REJECTED` e responde 200, mas o pedido segue `PENDING`. Também: `status` fora do enum (ex.: `"ACCEPTED"`) chega ao Prisma e responde 500. | `member-request.controller.ts` (`review`), `member-request.routes.ts` — **corrigido** (spec 009; teste `NEW-3`) |
| NEW-4 [P] | `GET /projects/:id` (público) lista todas as publicações do projeto, inclusive pendentes e em revisão (id, título, tipo, ano). Com o id, A2 entrega o conteúdo completo e os e-mails sem login. Corrigir junto com A2. | `project.service.ts:44` (`detailInclude().publications` sem `approved: true`), `project.routes.ts:19` — **corrigido** (spec 003; teste `NEW-4`) |
| NEW-5 [P] | `GET /users/:id` (perfil público) lista as publicações do usuário sem filtrar `approved` (título, abstract, tags, projeto). | `src/modules/users/user.routes.ts:134-143` — **corrigido** (spec 003; teste `NEW-5`) |
| NEW-6 [P] | `notificationSummary` e `subscribedActivity` do dashboard (fonte do `activity.publications` do Navbar) buscam publicações sem `select` (trazem `content`, `abstract`, `userId`) e ficam 60 s em cache por usuário. Quando uma aprovada volta para revisão, o cache dos inscritos não é invalidado: por até 60 s eles veem o conteúdo novo ainda não aprovado. Observação relacionada: approve, suggest, reject, delete e update respondem 404 para inexistente e 403 para alheia (oráculo de existência, sem conteúdo). | `dashboard.service.ts:21,59-64,178`, `publication.service.ts` — **corrigido** (spec 011; teste `NEW-6`). O oráculo 404/403 continua aceito (sem conteúdo). |
| NEW-7 [P] | E-mails HTML interpolam texto de usuário sem `escapeHtml` (títulos de projeto e publicação, nomes, motivo da recusa): injeção de HTML e links no e-mail enviado pela plataforma. O e-mail de reenvio e edição do `update` foi corrigido na A3. | `publication.service.ts:123,217,255,310,360`, `project.service.ts:339,392`, `member-request.service.ts:107,204,219` — **corrigido** (spec 006, junto com A5). Resta: os assuntos passam por `escapeHtml`, mas assunto é texto puro, então aspas e `&` aparecem como entidades (cosmético). |

## Baixos

| ID | Achado |
|---|---|
| B1 [P] | Zero testes nos dois repositórios (jest e supertest instalados na API, sem testes). |
| B2 [P] | Sem CI, sem ESLint/Prettier configurados. O script `lint` do front usa `next lint`, removido no Next 16 (hipótese; não executado). **Status (etapa 2): ESLint e `quality-gate.yml` configurados nos dois repos; Prettier segue pendente.** |
| B3 [P] | Dependências e configs mortas: `nodemailer` na API e no front, `resend` no front, chaves SMTP e `PROFESSOR_*` no `.env.example` da API; `RESEND_API_KEY` ausente no `.env.example` e no `docker-compose.yml`; portas divergentes (3333, 3334, 10000). |
| B4 [P] | Acessibilidade: sem `aria-*`, labels sem `htmlFor`, modal sem `role="dialog"` nem focus trap, botões só com ícone, dropzone e toolbar sem teclado. |
| B5 [P] | Front: 4 `error.tsx` e 4 `loading.tsx` idênticos; 2 editores de perfil (`/perfil` não atualiza o auth context); `PASSWORD_RULES` duplica `passwordSchema`; 167 `any`; páginas com 750–950 linhas; `error.tsx` exibe `error.message`; `ReactQueryDevtools` sempre ligado. |
| B6 [P] | API: N+1 em `dashboard.service.ts:129-138`, `activity.service.ts:51-56` e no envio de e-mails; `Media` sem índice em `postId`; campos legados `resetToken*` em User; CORS recusado vira 500; `validate.middleware.ts:24` atribui `req.query` (getter no Express 5). |
| B7 [P] | Observabilidade: só `console`, sem logger estruturado, request id nem métricas. |
| B8 [P] | `npm audit --audit-level=high` falha hoje (etapa 2; passo do CI com `continue-on-error` até a limpeza). API: 10 high/critical: `body-parser`, `brace-expansion`, `compression` (direta), `cross-spawn` (crit.), `handlebars` (crit.), `ip-address`, `js-yaml`, `nodemailer` (direta), `proxy-addr` (crit.), `zod` (direta). Front: 13: `axios` (direta), `brace-expansion`, `browserslist`, `cross-spawn` (crit.), `follow-redirects`, `js-yaml`, `nanoid`, `next` (direta, crit.), `nodemailer` (direta), `postcss` (direta), `sharp`, `source-map-js`, `zod` (direta). `npm audit fix` não foi executado. |
| B9 [P] | Lint (etapa 2): regras rebaixadas a `warn` por violações existentes. API (25 warnings): `no-explicit-any` 13, `no-unused-vars` 8, `security/detect-object-injection` 4. Front (242 warnings): `no-explicit-any` 181, `no-unused-vars` 33, `no-img-element` 7, `no-unescaped-entities` 6, `set-state-in-effect` 4, `exhaustive-deps` 4, `prefer-const` 2, `incompatible-library` 2, `immutability` 1, `jsx-no-comment-textnodes` 1, `no-anonymous-default-export` 1. Voltar a `error` após limpeza. |

## Lacunas de conhecimento

| ID | Pergunta |
|---|---|
| L1 | ~~Como professores são cadastrados hoje?~~ Respondida em 2026-12-03: o auto-cadastro como PROFESSOR é intencional (D8). |
| L2 | Provedor do Postgres (Neon?), região, backups/PITR, `connection_limit`. |
| L3 | Quantas instâncias rodam no Render; plano free ou pago. |
| L4 | Branch de produção do front (`main` ou `master`) e se o deploy é automático. |
| L5 | O que havia no `.env` versionado do front. |
| L6 | Limites e moderação do preset Cloudinary `labex_uploads`. |
| L7 | Existe ambiente de homologação? |
| L8 | Base legal e finalidade dos dados pessoais; alunos podem ser menores? Retenção e exclusão de conta (não existem no produto). |
| L9 | Criar projeto deve ser exclusivo de PROFESSOR? Hoje só a UI restringe; a API aceita qualquer usuário logado. |

## Ordem de correção planejada

~~C2~~ (feito) → ~~A1~~ (feito) → ~~A2~~ (feito, com NEW-4 e NEW-5) → ~~A3~~ (feito) → ~~A4~~ (feito) → ~~A5~~ (feito, com NEW-7) → ~~A8~~ (feito) → ~~A9~~ (parcial, CSP em Report-Only) → ~~A6~~ (feito). Cada uma com spec curta em `docs/specs/`, teste de regressão e PR próprio. Antes: testes de caracterização (etapa 2).
