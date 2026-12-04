# Spec 004 — A3: edição de publicação aprovada volta para revisão

Status: aprovada (Lucas, 2026-12-03). Achado: BASELINE A3. A parte de troca de `projectId` já foi resolvida no C2 (spec 001).

## Problema

`PATCH /publications/:id` deixa o criador ou qualquer co-autor mudar o conteúdo de uma publicação aprovada sem que ela volte para revisão. Ela só volta se havia sugestão de revisão pendente. Agravante: co-autores (`authorIds`) podem ser qualquer usuário, sem vínculo com o projeto, e ganham o direito de editar conteúdo já aprovado e público.

## Objetivo e não-objetivos

- Objetivo: conteúdo público só muda com o aval do dono do projeto.
- Não-objetivos: restringir quem pode ser co-autor; aviso no front de que a edição volta para revisão; cache do dashboard dos inscritos (NEW-6); escape de HTML nos demais e-mails (NEW-7).

## Requisitos

- **REQ-001:** Se a publicação está aprovada e quem edita não é o dono do projeto, a edição grava `approved: false`. Vale para qualquer campo, inclusive `authorIds`.
- **REQ-002:** A edição feita pelo dono do projeto mantém a aprovação.
- **REQ-003:** A troca de `projectId` segue a regra do C2: a aprovação depende de quem edita ser dono do projeto de destino.
- **REQ-004:** Uma publicação em revisão (`revisionRequested`) continua voltando para pendente ao ser editada (comportamento anterior).
- **REQ-005:** Quando a REQ-001 se aplica, o dono do projeto recebe uma notificação `PUBLICATION_PENDING` e um e-mail, como na reenvio após revisão. O texto de usuário no e-mail passa por `escapeHtml`.

## Critérios de aceite

| AC | Dado / Quando / Então | Teste |
|---|---|---|
| AC-001 | Aprovada; aluno criador edita → 200, `approved: false`, dono notificado, rota pública responde 404 | `A3/AC-001: ...` |
| AC-002 | Aprovada; co-autor sem vínculo com o projeto edita → `approved: false` | `A3/AC-002: ...` |
| AC-003 | Aprovada; dono do projeto (co-autor) edita → continua aprovada, sem notificação | `A3/AC-003: ...` |
| AC-004 | Pendente; aluno edita → continua pendente, sem notificação nova | `A3/AC-004: ...` |

Testes em `tests/publications.test.ts`. O fluxo de revisão (REQ-004) e o C2 (REQ-003) já têm testes próprios.

## Contrato e impacto no front

Entrada e saída não mudam; muda o valor de `approved` na resposta. `app/publicacoes/[id]/editar/page.tsx` mostra "Alterações salvas" e não avisa que a publicação voltou para aprovação. Depois de salvar, a publicação sai das listas públicas até o dono aprovar.

## Segurança e LGPD

Fecha a alteração de conteúdo público sem aprovação, inclusive por co-autor externo ao projeto. Sem dado pessoal novo.

## Dados e performance

Sem migration. Uma notificação e um e-mail a mais por edição de publicação aprovada feita por quem não é o dono.

## Rollout e rollback

Deploy normal. Rollback: reverter o commit.
