# Funcionalidades e regras de negócio — LabEx

Inventário do que existe hoje. Arquitetura: [ARCHITECTURE.md](ARCHITECTURE.md).
Última revisão: 2026-12-03. Fonte: código (`src/routes/index.ts`, `src/modules/*/*.routes.ts`, `prisma/schema.prisma`, `labex-front/app/**/page.tsx`).

## Papéis

Enum `Role`: `ALUNO` e `PROFESSOR`. Não existe administrador.
O middleware `authorize()` existe em `src/middlewares/`, mas nenhuma rota o usa: as checagens de papel e de dono ficam nos services.

## Rotas da API

Legenda de auth: **—** pública · **opc** autenticação opcional · **sim** exige login.

### Infra
| Método | Rota | Auth |
|---|---|---|
| GET | `/health` | — |

### `/auth`
| Método | Rota | Auth | Observação |
|---|---|---|---|
| POST | `/register` | — | Rate limit de auth. Aceita `role` no corpo: o usuário escolhe ser ALUNO ou PROFESSOR (regra intencional, DECISIONS D8). |
| POST | `/login` | — | Rate limit de auth. Define os cookies de sessão. |
| POST | `/refresh` | — | Renova os cookies se a sessão estiver ativa (spec 010). |
| POST | `/logout` | — | Só limpa os cookies. |
| GET | `/me` | sim | |
| PATCH | `/me` | sim | |
| POST | `/forgot-password` | — | Rate limit de auth. |
| POST | `/reset-password` | — | |

### `/projects`
| Método | Rota | Auth |
|---|---|---|
| GET | `/` | — |
| GET | `/:id` | opc |
| POST | `/` | sim |
| PATCH, DELETE | `/:id` | sim (dono) |
| POST, DELETE, GET | `/:id/subscribe` | sim |
| POST | `/:id/join-request` | sim |
| GET | `/:id/join-requests` | sim (dono) |
| GET | `/:id/posts` | — |
| POST | `/:id/posts` | sim (membro) |
| DELETE | `/:id/leave` | sim |
| DELETE | `/:id/members/:userId` | sim (dono) |

### `/projects/:projectId/activities`
| Método | Rota | Auth |
|---|---|---|
| GET | `/`, `/:activityId` | sim |
| POST | `/` | sim |
| PATCH | `/:activityId/toggle` | sim |
| DELETE | `/:activityId` | sim |

### `/publications`
| Método | Rota | Auth |
|---|---|---|
| GET | `/`, `/:id` | — |
| GET | `/pending/:projectId` | sim |
| POST | `/` | sim |
| PATCH | `/:id` | sim (autor ou criador da publicação; o dono do projeto recebe 403) |
| PATCH | `/:id/approve`, `/:id/reject` | sim (dono do projeto) |
| POST | `/:id/suggest` | sim (dono do projeto) |
| DELETE | `/:id` | sim |

### Demais módulos
| Prefixo | Rotas | Auth |
|---|---|---|
| `/posts` | GET `/:postId` (pública); PATCH e DELETE `/:postId` (autor ou dono do projeto) | misto |
| `/member-requests` | GET `/my`; PATCH `/:requestId` (dono revisa); DELETE `/:requestId` (solicitante cancela) | sim |
| `/notifications` | GET `/stream` (SSE); GET `/`; PATCH `/read-all`; PATCH `/:id/read`; DELETE `/read` | sim |
| `/dashboard` | GET `/`, `/overview`, `/notification-summary`, `/stats`, `/projects`, `/requests/mine`, `/requests/pending`, `/subscriptions`, `/subscribed-activity` | sim |
| `/users` | GET `/me`; PATCH `/me`; GET `/search?q=` (máx. 8 resultados); GET `/:id` (perfil) | ver `user.routes.ts` |
| `/ai` | POST `/suggest-tags`; POST `/suggest-abstract`. Respondem 503 sem `GEMINI_API_KEY`. | sim |

## Entidades (Prisma)

User · Project · MemberRequest · MemberRequestRejection · Subscription · Post · Media · Publication · Activity · Notification · PasswordResetToken.
Enums: `Role`, `ProjectCategory`, `ProjectStatus`, `ProjectArea`, `MemberRequestStatus`, `PublicationType`, `MediaType`.
Migrations: 15, de 2026-02-28 a 2026-07-23 (`prisma/migrations/`).

## Regras de negócio

- **Status do projeto:** `ABERTO` → `EM_ANDAMENTO` → `FINALIZADO`. Ao aprovar a última vaga, o projeto passa para `EM_ANDAMENTO` automaticamente.
- **Vagas:** a aprovação de uma solicitação é recusada com 409 quando não há vaga.
- **Recusas:** depois de 3 recusas no mesmo projeto, o usuário não pode pedir de novo (429). A contagem usa a tabela `MemberRequestRejection`, que o usuário não apaga (spec 007).
- **Publicações:**
  - Autor PROFESSOR: nasce aprovada. Autor ALUNO: nasce pendente.
  - O dono do projeto aprova, recusa ou envia sugestões.
  - Se havia sugestão pendente, editar a publicação a devolve para revisão. Sem sugestão pendente, a edição mantém o estado de aprovação (ver BASELINE A3).
  - Listagem pública mostra só aprovadas.
- **Posts:** só membros publicam; autor ou dono do projeto edita e apaga. Mídia enviada na edição substitui a lista anterior.
- **Atividades:** têm vários responsáveis e prazo; `completedLate` marca conclusão após o prazo.
- **Criação de projeto:** a UI restringe a PROFESSOR (`labex-front/middleware.ts`); a API não checa o papel (ver BASELINE L9).

## Páginas do front

| Rota | Login |
|---|---|
| `/` | não |
| `/auth/login`, `/auth/register`, `/auth/esqueci-senha`, `/auth/redefinir-senha` | não |
| `/projetos`, `/projetos/[id]`, `/projetos/[id]/atividades/[activityId]` | não |
| `/projetos/novo`, `/projetos/[id]/editar` | sim, PROFESSOR |
| `/publicacoes`, `/publicacoes/[id]` | não |
| `/publicacoes/[id]/editar` | sim |
| `/dashboard`, `/perfil` | sim |
| `/usuarios/[id]` | não |
| `/acesso-negado` | não |

O front não tem route handlers: fala com a API pelo rewrite `/api/*`.
