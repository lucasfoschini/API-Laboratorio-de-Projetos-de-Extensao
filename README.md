# 🔬 Laboratório Ativo — API

Backend da plataforma **Laboratório Ativo**, uma plataforma acadêmica para gestão de projetos de extensão universitária.

**Stack:** Node.js · TypeScript · Express 5 · Prisma ORM · PostgreSQL · Zod · JWT em cookies httpOnly · Resend · Docker

---

## 🔗 Repositórios do Projeto

| Repositório | Descrição | Deploy |
|---|---|---|
| [API-Laboratorio-de-Projetos-de-Extensao](https://github.com/lucasfoschini/API-Laboratorio-de-Projetos-de-Extensao) | Este repositório — Backend REST API | [Render](https://render.com) |
| [Laboratorio-de-Projetos](https://github.com/lucasfoschini/Laboratorio-de-Projetos) | Frontend Next.js | [Vercel](https://vercel.com) |

---

## 📚 Documentação

| Documento | Conteúdo |
|---|---|
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Mapa do sistema (API + front), fluxos, dependências externas |
| [docs/FEATURES.md](docs/FEATURES.md) | Todas as rotas, entidades, regras de negócio e páginas do front |
| [docs/DECISIONS.md](docs/DECISIONS.md) | Decisões técnicas já tomadas |
| [docs/BASELINE.md](docs/BASELINE.md) | Dívida técnica e achados de segurança |

---

## 🚀 Início Rápido

```bash
cp .env.example .env         # preencher as variáveis (veja abaixo)
docker-compose up db -d      # PostgreSQL local na porta 55432
npm install
npm run prisma:migrate       # criar as tabelas
npm run dev                  # API na porta definida em PORT
```

> **Porta:** o `.env.example` usa `PORT=3333`, mas o front aponta para `http://localhost:3334` por padrão. Use `PORT=3334` aqui ou defina `NEXT_PUBLIC_API_URL=http://localhost:3333` no front.

> **Sem Docker?** Aponte `DATABASE_URL` para uma instância PostgreSQL existente e pule o `docker-compose`.

---

## ⚙️ Variáveis de Ambiente

Validadas no boot por `src/config/env.ts` (a API não sobe se uma obrigatória faltar).

| Variável | Obrigatória | Padrão | Uso |
|---|---|---|---|
| `DATABASE_URL` | sim | — | Conexão PostgreSQL |
| `JWT_SECRET` | sim | — | Mínimo 32 caracteres |
| `CORS_ORIGIN` | sim | — | Origens permitidas, separadas por vírgula |
| `RESEND_API_KEY` | sim | — | Envio de e-mail (falta no `.env.example`) |
| `NODE_ENV` | não | `development` | `development`, `test` ou `production` |
| `PORT` | não | `3333` | Porta HTTP |
| `JWT_REFRESH_SECRET` | não | derivado de `JWT_SECRET` | Recomendado definir em produção |
| `JWT_EXPIRES_IN` | não | `15m` | Validade do access token |
| `JWT_REFRESH_IN` | não | `7d` | Validade do refresh token |
| `FRONTEND_URL` | não | `http://localhost:3000` | Links nos e-mails |
| `BCRYPT_SALT_ROUNDS` | não | `12` | Entre 10 e 16 |
| `RATE_LIMIT_WINDOW_MS` / `RATE_LIMIT_MAX` | não | 15 min / `100` | Rate limit global |
| `AUTH_RATE_LIMIT_MAX` | não | `10` | Login, cadastro e esqueci-senha |
| `GEMINI_API_KEY` | não | — | Sugestões de IA; sem ela `/ai/*` responde 503 |
| `RENDER_EXTERNAL_URL` | não | — | Definida pelo Render; liga o keep-alive |

As chaves `SMTP_*` e `PROFESSOR_*`/`ALUNO_*` do `.env.example` não são usadas pelo código atual.

---

## 🗺️ Rotas e modelos

Lista completa em [docs/FEATURES.md](docs/FEATURES.md). Módulos: `auth`, `projects` (com `activities`), `publications`, `posts`, `member-requests`, `notifications` (SSE), `dashboard`, `users`, `ai`, mais `GET /health`.

---

## 🐳 Docker

Use o `docker-compose.yml` para subir só o banco (`docker-compose up db -d`).

O serviço `api` do compose ainda não sobe: falta `RESEND_API_KEY` nas variáveis dele. Em produção (Render) o `Dockerfile` roda `prisma migrate deploy` e depois `node dist/server.js`.

---

## 📁 Estrutura de Pastas

```
src/
├── app.ts                  # middlewares globais (helmet, CORS, rate limit)
├── server.ts               # listen + keep-alive do Render
├── config/                 # env (Zod), prisma, cache (node-cache), sse
├── constants/              # USER_SELECT, USER_PUBLIC_SELECT
├── lib/                    # cliente Resend
├── middlewares/            # auth, role, validate, error
├── modules/<feature>/      # routes → controller → service + validation
├── routes/index.ts         # registro das rotas
└── utils/                  # cookie, email, http-error, jwt
prisma/
├── schema.prisma
├── migrations/
└── seed.ts                 # não insere dados
```

---

## 🔐 Autenticação

- Login e cadastro definem os cookies httpOnly `labativo_access_token` e `labativo_refresh_token`.
- `POST /auth/refresh` renova os cookies; `POST /auth/logout` os apaga.
- Para testar no Postman/Insomnia, também é aceito `Authorization: Bearer <accessToken>`.

Detalhes do fluxo em [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

---

## 🤝 Contribuindo

1. Crie uma branch: `git checkout -b feat/nome-da-feature`
2. Faça as alterações e commit: `git commit -m "feat: descrição"`
3. Abra um Pull Request para `main`
