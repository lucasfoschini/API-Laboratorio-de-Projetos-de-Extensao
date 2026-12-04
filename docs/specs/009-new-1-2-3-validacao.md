# Spec 009 — NEW-1, NEW-2, NEW-3: validação de corpo em 3 rotas

Status: aprovada (Lucas, 2026-12-04). Achados: BASELINE NEW-1, NEW-2, NEW-3.

## Problema

Três rotas recebiam o corpo sem `validate()`:

- **NEW-1:** `POST /publications/:id/suggest` sem `suggestion` gravava `revisionRequested = true` e depois quebrava com 500. A publicação ficava presa em revisão.
- **NEW-2:** `POST /projects/:id/join-request` sem `message` chegava ao Prisma com `undefined` e respondia 500.
- **NEW-3:** `PATCH /member-requests/:id` com corpo `{}` caía no ramo de recusa: notificava o aluno e mantinha o pedido `PENDING`. Um `status` fora do enum respondia 500.

## Requisitos

Schemas Zod estritos (campo extra → 400), aplicados com `validate()` na rota. Resposta de erro: 400 `"Validation error"`, sem efeito colateral.

- **REQ-001 (`suggestPublicationSchema`):** `params.id` UUID; `suggestion` string, sem espaços nas pontas, com 1 a 5000 caracteres.
- **REQ-002 (`joinRequestSchema`):** `params.id` UUID; `message` string, sem espaços nas pontas, com 1 a 500 caracteres. O front já exige de 30 a 500; o servidor não aplica o mínimo de 30, para não mudar a regra de negócio.
- **REQ-003 (`reviewRequestSchema`):** `params.requestId` UUID; `status` só `APPROVED` ou `REJECTED`.

## Critérios de aceite

| AC | Dado / Quando / Então | Teste |
|---|---|---|
| AC-001 | Sugestão ausente, só espaços, número ou com mais de 5000 caracteres → 400, `revisionRequested` continua `false` | `NEW-1: ...` |
| AC-002 | Pedido sem mensagem, só espaços, número, com mais de 500 caracteres ou com id inválido → 400, nada gravado | `NEW-2: ...` |
| AC-003 | Revisão com `{}`, `ACCEPTED` ou `PENDING` → 400, pedido continua `PENDING`, sem notificação nem recusa registrada | `NEW-3: ...` |

## Contrato e impacto no front

- O front envia exatamente esses campos: `useQueries.ts` (`joinRequest`, `review`, `suggest`). Os limites batem com a tela: mensagem de 30 a 500 caracteres em `app/projetos/[id]/page.tsx`, sugestão não vazia em `app/publicacoes/[id]/page.tsx`.
- Muda o status de erro: id que não é UUID passa a dar 400, e não 404 ou 500. Entradas válidas não mudam.

## Rollback

Reverter o commit. Sem migration.
