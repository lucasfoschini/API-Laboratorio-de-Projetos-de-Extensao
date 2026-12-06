# Arquitetura — LabEx / Laboratório Ativo

Visão do sistema inteiro (API + front). O front aponta para este arquivo.
Regras de negócio e rotas: [FEATURES.md](FEATURES.md). Dívida técnica e segurança: [BASELINE.md](BASELINE.md). Decisões: [DECISIONS.md](DECISIONS.md).

Última revisão: 2026-12-03.

## Repositórios

| Pasta local | Repositório | Deploy |
|---|---|---|
| `labex-api/` | `github.com/lucasfoschini/API-Laboratorio-de-Projetos-de-Extensao` | Render |
| `labex-front/` | `github.com/lucasfoschini/Laboratorio-de-Projetos` | Vercel (`lexatec.vercel.app`) |

São dois repositórios git independentes. A pasta que os contém não é um repositório.

## Stack

| Camada | Tecnologia |
|---|---|
| API | Express 5, TypeScript 5.9 (strict), Prisma 5.22, Zod 4, bcrypt, jsonwebtoken, helmet, express-rate-limit, node-cache, Resend, `@google/generative-ai` |
| Front | Next.js 16 (App Router; todas as páginas são Client Components), React 19, TanStack Query 5, axios, react-hook-form, Zod 3, Tailwind 3, sonner |
| Banco | PostgreSQL. Provedor, região e backups não aparecem no código (lacuna L2 em BASELINE). |
| Arquivos | Cloudinary, upload direto do navegador, assinado pela API (`POST /uploads/signature`) |
| E-mail | Resend |
| IA | Gemini (`gemini-3.5-flash-lite`, trocável por `GEMINI_MODEL`), opcional |

## Mapa

```
Navegador (páginas client do Next)
  │  axios /api/*  (withCredentials)
  ▼
Next rewrite /api/:path* → NEXT_PUBLIC_API_URL   (next.config.js)
  │                                   EventSource /api/notifications/stream
  ▼
Express API (Render, uma instância)
  helmet → cookieParser → CORS allowlist → json/urlencoded 1 MB
  → compression → rate limit global → rate limit de auth
  → routes/index.ts → errorHandler
  │
  modules/<feature>/{routes, controller, service, validation}
    ├─ Prisma (singleton) → PostgreSQL
    ├─ node-cache (memória)  e  sseManager (memória)
    ├─ Resend (e-mail)
    └─ Gemini (IA)

Navegador → Cloudinary (upload direto com assinatura da API, `uploadImage` em lib/api/axios.ts)
```

Padrão da API: monólito modular por feature (controller → service → Prisma). Não há camada de domínio separada.
Exceções: `users/user.routes.ts` e `projects/activity.routes.ts` fazem a lógica e as chamadas ao Prisma direto na rota.

## Fluxos críticos

1. **Autenticação**
   - Login e cadastro emitem access token (padrão 15 min, `JWT_EXPIRES_IN`) e refresh token (7 dias) em cookies httpOnly `labativo_access_token` e `labativo_refresh_token`.
   - Em produção os cookies usam `SameSite=None; Secure` (front e API em domínios diferentes). Em desenvolvimento, `SameSite=Lax`.
   - A API aceita o token do cookie ou do header `Authorization: Bearer` (compatibilidade com Postman/Insomnia).
   - No front, o axios intercepta 401 e chama `/auth/refresh` com fila de requisições (`lib/api/axios.ts`).
   - Cada login cria uma `Session` no banco; o refresh carrega o id dela (`sid`). O refresh exige sessão ativa e estende a expiração (7 dias, deslizante). Logout revoga a sessão daquele navegador; reset de senha revoga todas. O access token não consulta o banco e vale até expirar (spec 010).
   - `middleware.ts` do front só checa se o cookie existe e decodifica o `role` sem verificar a assinatura. É gating de UX; a autorização real é da API.
2. **Entrada em projeto:** join-request → o dono revisa (transação) → notificação SSE e e-mail.
3. **Publicação:** create (aprovada na hora se o autor é PROFESSOR) → pendente → approve, suggest ou reject → notificação e e-mail aos inscritos.
4. **Reset de senha:** token aleatório de 32 bytes com validade de 1 h e uso único; e-mail via Resend com link para `FRONTEND_URL`.
5. **Tempo real:** `sseManager` guarda `Map<userId, Set<Response>>` em memória. Heartbeat a cada 30 s; o front faz polling de 5 min como fallback.

## Processos automáticos

- Self-ping a cada 12 min para `RENDER_EXTERNAL_URL` (`src/server.ts`), para a instância free do Render não dormir.
- `npx prisma migrate deploy` roda no start do container, antes do `node dist/server.js`.
- Não há cron nem worker.

## Dependências externas

Render, Vercel, PostgreSQL, Resend, Cloudinary (variáveis `CLOUDINARY_*` na API, spec 012), Gemini.

## Limites conhecidos de escala

Rate limit global: logado conta por usuário (id do JWT validado); anônimo por IP. Motivo: atrás de Vercel (rewrite `/api`) + Cloudflare + Render o IP visto muda a cada requisição (medido em 2026-12-06), então contar por IP misturava usuários. O limite de auth (login/cadastro/esqueci a senha) continua por IP e fica fraco pelo mesmo motivo.

Cache, SSE e rate limit ficam em memória do processo. Com mais de uma instância da API, notificações em tempo real, invalidação de cache e limites deixam de funcionar de forma consistente. Detalhes em BASELINE (M2).
