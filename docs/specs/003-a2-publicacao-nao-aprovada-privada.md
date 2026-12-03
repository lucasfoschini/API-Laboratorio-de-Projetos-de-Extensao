# Spec 003 — A2, NEW-4, NEW-5: publicação não aprovada fora das rotas públicas

Status: aprovada (Lucas, 2026-12-03). Achados: BASELINE A2, NEW-4, NEW-5. Fecha a exposição residual registrada na A1 (spec 002).

## Problema

Três rotas públicas expõem publicações pendentes ou em revisão:

- `GET /publications/:id` (sem autenticação) devolve qualquer publicação, inclusive o conteúdo completo e o e-mail dos autores (A2).
- `GET /projects/:id` (público) lista todas as publicações do projeto e entrega os ids que alimentam a A2 (NEW-4).
- `GET /users/:id` (perfil público) lista título, resumo e tags das publicações do usuário e as conta sem filtro (NEW-5).

## Objetivo e não-objetivos

- Objetivo: publicação não aprovada só é vista por quem trabalha nela.
- Não-objetivos: e-mails em `PUBLICATION_INCLUDE` e `detailInclude` nas publicações aprovadas (A4); acesso de ADMIN; mudanças no front.

## Requisitos

- **REQ-001:** `GET /publications/:id` passa a usar `optionalAuthMiddleware`. Uma publicação aprovada continua pública. Uma não aprovada (pendente ou em revisão) só é devolvida ao dono do projeto, ao criador (`userId`) ou a um co-autor (`authors`), o mesmo grupo que pode apagá-la (`delete`). Para os demais, a resposta é 404 `"Publicação não encontrada"`, igual à de publicação inexistente.
- **REQ-002:** `GET /projects/:id` (e as respostas de create e update do projeto, que usam o mesmo `detailInclude`) lista só publicações com `approved: true`, para todos, inclusive o dono.
- **REQ-003:** `GET /users/:id` lista e conta (`_count.publications`) só publicações com `approved: true`.

## Critérios de aceite

| AC | Dado / Quando / Então | Teste |
|---|---|---|
| AC-001 | Publicação pendente: sem login, usuário sem vínculo ou outro professor → 404, sem e-mail no corpo | `A2/AC-001: ...` |
| AC-002 | Publicação em revisão: dono do projeto, criador e co-autor → 200 | `A2/AC-002: ...` |
| AC-003 | Publicação aprovada continua pública; inexistente 404; id inválido 400 | `GET /:id de aprovada é público...` (já existia) |
| AC-004 | Detalhe do projeto com publicações aprovada, pendente e em revisão → só a aprovada, com e sem login do dono | `NEW-4: ...` |
| AC-005 | Perfil com uma aprovada e uma pendente → lista e contagem só da aprovada | `NEW-5: ...` |

Testes em `tests/publications.test.ts`.

## Contrato e impacto no front

O formato das respostas não muda. Mudam o status (404) e o conteúdo das listas.

- `app/publicacoes/[id]/page.tsx` e `app/publicacoes/[id]/editar/page.tsx` usam `usePublication`. O autor e o criador continuam vendo e editando as pendentes, e o dono continua vendo para revisar. O front manda a sessão por cookie, que o `optionalAuthMiddleware` lê.
- `app/projetos/[id]/page.tsx` mostra a lista de publicações do projeto. O dono deixa de ver ali as pendentes, mas continua vendo na seção de pendentes do dashboard.
- `app/usuarios/[id]/page.tsx` mostra só as aprovadas, e o número de publicações do perfil passa a contar só elas.

## Segurança e LGPD

- Fecha a leitura sem login de conteúdo não publicado e do e-mail dos autores dessas publicações (a cadeia NEW-4 + A2). Reduz exposição de dado pessoal.
- O 404 é igual para "não existe" e "não pode ver".
- Risco residual: as publicações aprovadas continuam expondo e-mails (A4).
- `GET /publications/:id` passa a variar conforme a sessão, mas a resposta não traz `Cache-Control: private` nem `Vary: Cookie`. Hoje não há cache de borda na frente da API. Se algum dia houver, essa rota precisa desses headers.
- Com token expirado, o autor recebe 404 numa publicação pendente, e não 401 (o front só renova a sessão em 401). Na prática, as outras chamadas da página já renovam a sessão.

## Dados e performance

Sem migration. `getById` continua com uma única query, e a decisão de acesso é feita em memória. Os filtros `approved` usam colunas já carregadas. O `cached` de `getAll` não é afetado. Impacto no pool desprezível.

## Rollout e rollback

Deploy normal. Rollback: reverter o commit.
