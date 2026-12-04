# CLAUDE.md — labex-api

API do LabEx / Laboratório Ativo (plataforma de projetos de extensão). **Em produção (Render).**

Leia antes de mudar algo:
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): mapa, fluxos, dependências externas.
- [docs/FEATURES.md](docs/FEATURES.md): rotas, entidades, regras de negócio.
- [docs/BASELINE.md](docs/BASELINE.md): achados de segurança e dívida técnica com IDs.
- [docs/DECISIONS.md](docs/DECISIONS.md): decisões já tomadas.

## Stack real

Express 5 · TypeScript 5.9 strict (`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`) · Prisma 5.22 · PostgreSQL · Zod 4 · bcrypt · jsonwebtoken · Resend · Gemini.
Regras comuns aos dois repositórios: `../AGENTS.md`. Referência aprofundada sob demanda (stack genérica; adapte, **não** migre): `../docs/REFERENCIA-ENGENHARIA.md`.

## Comandos

```bash
npm run dev              # tsx watch src/server.ts
npm run build            # prisma generate && tsc
npx tsc --noEmit         # tipos
npm run lint
npm test                 # jest --runInBand (tests/)
npm run gate             # lint + typecheck + test + build
npm run prisma:migrate   # migrate dev (só banco local)
```

Não rode `prisma migrate deploy` nem `start` contra banco compartilhado ou de produção. Não leia `.env`.

## Convenções

- Módulo por feature em `src/modules/<feature>/`: `*.routes.ts` → `*.controller.ts` → `*.service.ts`, com `*.validation.ts` (Zod) aplicado por `validate()` na rota.
- Erros: lance `HttpError(status, mensagem)` (`src/utils/http-error.ts`); o `errorHandler` responde.
- Prisma só pelo singleton `src/config/prisma.ts`.
- Saída de usuário com `USER_SELECT` ou `USER_PUBLIC_SELECT` (`src/constants/`); nunca a entidade crua.
- Dono e papel vêm de `req.user` (JWT), nunca do corpo.
- Texto de usuário em e-mail HTML passa por `escapeHtml` (`src/utils/email.ts`).
- Cache: `cached`/`invalidate` de `src/config/cache.ts`; invalide após mutações.

## Regras deste projeto

- Cada etapa de alteração precisa de aprovação explícita do Lucas.
- Antes de corrigir algo da BASELINE, escreva teste de caracterização e spec curta em `docs/specs/`.
- Não altere contrato de rota (formato de entrada ou saída) sem checar o uso no `labex-front`.
- Ao corrigir um achado, atualize o status dele em `docs/BASELINE.md`.
- Commit, push, deploy e migration fora do local só com pedido explícito.
