# Spec 002 — A1: publicações pendentes só para o dono do projeto

Status: aprovada (Lucas, 2026-12-03). Achado: BASELINE A1. Relacionada: spec 001 (só o dono aprova).

## Problema

`GET /publications/pending/:projectId` exige login, mas `PublicationService.getPending` ignora quem pede. Qualquer usuário logado lê as publicações pendentes de qualquer projeto, com o e-mail dos autores (`PUBLICATION_INCLUDE`). É um IDOR.

## Objetivo e não-objetivos

- Objetivo: só o dono do projeto lista as pendentes, porque só ele pode aprovar ou rejeitar (`approve`/`reject`).
- Não-objetivos: e-mails no `PUBLICATION_INCLUDE` das rotas públicas (A4); publicações não aprovadas em `GET /publications/:id` (A2); acesso de ADMIN (o `approve` também não dá acesso a ADMIN).

## Requisitos

- **REQ-001:** `getPending` recebe o `userId` da sessão e só responde se `project.ownerId === userId`.
- **REQ-002:** quem não é dono e projeto inexistente recebem a mesma resposta: 404 `"Projeto não encontrado"`. Sem sessão continua 401.

## Critérios de aceite

| AC | Dado / Quando / Então | Teste |
|---|---|---|
| AC-001 | Usuário sem vínculo, membro do projeto ou outro professor pede as pendentes → 404, sem e-mail do autor no corpo | `A1/AC-001: ...` |
| AC-002 | Dono pede as pendentes → 200 com a lista | `A1/AC-002: ...` |
| AC-003 | Projeto inexistente → 404; sem sessão → 401 | `A1/AC-003: ...` |

Testes em `tests/publications.test.ts`.

## Contrato

O formato da resposta não muda. Quem não é dono, que antes recebia 200, agora recebe 404. O único uso no front é `usePendingPublications`, chamado em `app/dashboard/page.tsx` só para `ownedProjects` de professor. O fluxo normal não é afetado.

## Segurança e LGPD

- Fecha a leitura de publicações não aprovadas de terceiros e a exposição do e-mail dos autores a usuários sem vínculo. Reduz exposição de dado pessoal.
- O 404 é igual para "não existe" e "não é seu", para não confirmar quais projetos têm pendências.

## Dados e performance

Sem migration. Um `findFirst` a mais por chamada, pela chave primária. Impacto no pool desprezível.

## Rollout e rollback

Deploy normal. Rollback: reverter o commit.
