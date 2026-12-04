# Spec 005 — A4: dado pessoal sem login

Status: aprovada (Lucas, 2026-12-04). Achado: BASELINE A4.

## Problema

- `GET /users/:id` (público) usa `USER_SELECT` e devolve e-mail e telefone para qualquer visitante.
- `GET /projects/:id` devolve o e-mail do dono e de cada membro.
- `GET /publications` e `GET /publications/:id` devolvem o e-mail do criador e de cada autor.

As listagens permitem coletar os e-mails de todos os participantes de uma só vez.

## Decisões do Lucas (2026-12-04)

- O e-mail continua público no perfil, mesmo sem login. Ele serve para que pessoas de fora contatem participantes de projetos (DECISIONS D9).
- O telefone aparece só para quem fez login.
- O e-mail sai das respostas de projeto e publicação, porque o front não o usa.

## Requisitos

- **REQ-001:** `GET /users/:id` sem sessão não traz `phone`. Com sessão, traz `phone`. O `email` continua em ambos os casos.
- **REQ-002:** `detailInclude` de projetos (`GET /projects/:id` e respostas de create e update) não traz `email` de `owner` nem de `members`.
- **REQ-003:** `PUBLICATION_INCLUDE` não traz `email` de `user` nem de `authors`. Isso vale para todas as rotas que o usam, inclusive as pendentes do dono.

## Critérios de aceite

| AC | Dado / Quando / Então | Teste |
|---|---|---|
| AC-001 | Usuário com telefone: perfil sem login traz e-mail e não traz telefone; com login traz os dois | `A4/AC-001: ...` |
| AC-002 | Detalhe de projeto (com e sem login), lista e item de publicação não contêm e-mail de dono, membro nem autor | `A4/AC-002: ...` |

Testes em `tests/publications.test.ts`.

## Contrato e impacto no front

- O campo `email` some de `owner`, `members`, `authors` e `user` nessas respostas. O front não lê esses campos (busca por `.email` em `app/`, `components/` e `lib/`).
- `phone` some do perfil para visitante sem login. `components/ui/UserProfileModal.tsx` já trata o campo como opcional.
- Os e-mails de notificação usam queries próprias com `email` e não são afetados.

## Segurança e LGPD

- Reduz a exposição de dado pessoal (telefone; e-mail em massa).
- Risco aceito: o e-mail do perfil continua público e pode ser coletado perfil a perfil. Mitigação sugerida, fora desta etapa: avisar no cadastro e no `/perfil` que o e-mail aparece no perfil público.
- Fora do escopo: `GET /users/search` (autenticada) busca por e-mail e o devolve; atividades, dashboard e pedidos de entrada (autenticados) trazem e-mails a quem tem vínculo.

## Dados e performance

Sem migration. Um `select` a menos em cada resposta.

## Rollout e rollback

Deploy normal. Rollback: reverter o commit.
