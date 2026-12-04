# Spec 001 — C2: publicação exige vínculo com o projeto

Status: aprovada (Lucas, 2026-12-03). Achado: BASELINE C2. Decisão relacionada: DECISIONS D8.

## Problema

`PublicationService.create` não verifica se o autor tem vínculo com o projeto e aprova a publicação na hora quando `role === PROFESSOR`. Como o papel PROFESSOR é autodeclarado (D8), qualquer pessoa publica conteúdo já aprovado em qualquer projeto. `update` permite trocar `projectId` sem checar vínculo com o novo projeto, o que contorna a mesma regra.

## Objetivo e não-objetivos

- Objetivo: só dono ou membro do projeto publica nele; só o dono tem aprovação automática.
- Não-objetivos: A3 (reaprovação ao editar conteúdo), validação de `authorIds`, publicações antigas já gravadas (sem migração de dados).

## Requisitos

- **REQ-001:** criar publicação exige que o usuário seja dono (`project.ownerId`) ou membro (`project.members`) do projeto. Caso contrário: 403 `"Você não participa deste projeto"`.
- **REQ-002:** a publicação nasce aprovada só se o autor for o dono do projeto. Membro (ALUNO ou PROFESSOR) cria pendente. O papel não influencia mais a aprovação.
- **REQ-003:** em `update`, se `projectId` mudar, o usuário precisa ser dono ou membro do novo projeto (senão 403) e `approved` passa a ser `true` só se ele for dono do novo projeto.
- **REQ-004:** projeto inexistente continua 404.

## Critérios de aceite

| AC | Dado / Quando / Então | Teste |
|---|---|---|
| AC-001 | Usuário sem vínculo (ALUNO) cria publicação no projeto → 403 | `C2/AC-001: não membro (ALUNO)...` |
| AC-002 | PROFESSOR sem vínculo cria → 403 | `C2/AC-002: PROFESSOR sem vínculo...` |
| AC-003 | PROFESSOR membro, não dono, cria → 201 e `approved: false` | `C2/AC-003: PROFESSOR membro (não dono)...` |
| AC-004 | Dono cria → 201 e `approved: true` | `PROFESSOR (dono) cria -> aprovada` |
| AC-005 | ALUNO membro cria → 201 e `approved: false` | `ALUNO membro cria -> pendente...` |
| AC-006 | Autor move a publicação para projeto onde não tem vínculo → 403, nada muda | `C2/AC-006: ...` |
| AC-007 | Autor move a publicação aprovada para projeto onde é só membro → `approved: false` | `C2/AC-007: ...` |
| AC-008 | Dono do destino move a publicação para lá → `approved: true`; se estava em revisão, continua pendente | `C2/REQ-003: ...` (2 testes) |
| AC-009 | Mover para projeto inexistente → 404, nada muda | `C2/REQ-004: ...` |
| AC-010 | Após mover, a listagem pública reflete a nova aprovação sem esperar o cache | `C2: listagem pública reflete...` |

Testes em `tests/publications.test.ts`.

## Contrato

Sem mudança de formato. Muda só o comportamento: `POST /publications` e `PATCH /publications/:id` passam a responder 403 nos casos acima. O front (`app/publicacoes/page.tsx`) já só oferece projetos onde o usuário é dono ou membro (`useDashboardProjects`), então o fluxo normal não é afetado.

## Segurança e LGPD

- Fecha escrita não autorizada em projeto alheio e auto-aprovação por papel autodeclarado.
- 403 em vez de 404: o projeto é público, então a existência não é segredo.
- Sem novo dado pessoal. Sem impacto LGPD.

## Dados e performance

Sem migration. No create, a query do projeto já existente passa a trazer `members` filtrado pelo usuário; no update com troca de projeto, um `findUnique` a mais. Impacto no pool desprezível. O update passa a invalidar o cache `publications:list`.

## Riscos residuais (aceitos, fora do escopo)

- Co-autores (`authorIds`) sem vínculo editam conteúdo aprovado: depende de A3.
- Checagem e escrita não são atômicas: no pior caso, quem acabou de sair do projeto deixa uma publicação **pendente**.
- Mover uma publicação que vira aprovada não notifica os inscritos do projeto de destino (comportamento anterior do update).
- `userRole` foi removido do contrato interno de `create`.

## Rollout e rollback

Deploy normal. Rollback: reverter o commit. Publicações antigas criadas sem vínculo não são alteradas; revisar manualmente se necessário.
