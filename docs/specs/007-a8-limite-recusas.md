# Spec 007 — A8: limite de 3 recusas que o usuário não consegue zerar

Status: aprovada (Lucas, 2026-12-04). Achado: BASELINE A8.

## Problema

`POST /projects/:id/join-request` bloqueia com 429 depois de 3 recusas no mesmo projeto. A contagem usa as notificações `REQUEST_REJECTED` do próprio usuário, que ele apaga com `PATCH /notifications/read-all` seguido de `DELETE /notifications/read`. Assim o limite volta a zero. Não há outro registro: cada novo pedido apaga o anterior.

## Decisão (Lucas, 2026-12-04)

Criar uma tabela própria de recusas, que nenhuma rota do usuário apaga.

## Requisitos

- **REQ-001:** Nova tabela `MemberRequestRejection` (`id`, `projectId`, `userId`, `createdAt`), com `onDelete: Cascade` para projeto e usuário e índice `(projectId, userId)`.
- **REQ-002:** `PATCH /member-requests/:id` com `status: "REJECTED"` grava uma linha na mesma transação que muda o status. Corpo sem `status` (NEW-3) não grava.
- **REQ-003:** O limite conta as linhas dessa tabela para o par (usuário, projeto). O 4º pedido depois de 3 recusas responde 429, como antes.
- **REQ-004:** A migration copia para a tabela as notificações `REQUEST_REJECTED` que ainda existem, para não zerar quem já tem recusas.

## Critérios de aceite

| AC | Dado / Quando / Então | Teste |
|---|---|---|
| AC-001 | 3 recusas → o 4º pedido responde 429 | `caracterização: após 3 recusas o 4º pedido -> 429` |
| AC-002 | 3 recusas e notificações apagadas → o 4º pedido continua 429 | `A8: apagar notificações não zera o limite...` |

Testes em `tests/member-requests.test.ts`.

## Dados, LGPD e migration

- Migration `20261204120000_add_member_request_rejection`: cria a tabela e faz o backfill. Ela só adiciona; nada existente é alterado ou apagado.
- **Deploy:** o `start` do Render roda `prisma migrate deploy` (D6), então a migration é aplicada sozinha no próximo deploy.
- Backfill: as recusas cujas notificações o usuário já apagou não são recuperáveis. `gen_random_uuid()` exige PostgreSQL 13 ou mais novo. O backfill foi conferido no banco de teste (com ROLLBACK), copiando só `REQUEST_REJECTED`. Não foi testado com dados reais.
- Dado pessoal: vínculo usuário-projeto e data da recusa. Finalidade: aplicar o limite de pedidos. Base legal: execução do serviço (art. 7º, V). Retenção: enquanto o projeto e a conta existirem (cascade na exclusão).

## Contrato e rollback

Nenhuma rota nem resposta muda. Rollback: reverter o commit e apagar a tabela (`DROP TABLE "MemberRequestRejection";`) com uma migration nova. Nunca edite a migration já aplicada.
