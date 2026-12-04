# Spec 011 — NEW-6: atividade do dashboard sem conteúdo e sem cache velho

Status: aprovada (Lucas, 2026-12-04). Achado: BASELINE NEW-6.

## Problema

`GET /dashboard/notification-summary` (cache de 60 s por usuário) e `GET /dashboard/subscribed-activity` buscavam as publicações dos projetos que o usuário segue sem `select`: traziam `content`, `abstract`, `userId` e o resto. Quando uma publicação aprovada voltava para revisão (A3) ou era apagada, o cache dos inscritos não era invalidado. Por até 60 s eles viam o conteúdo ainda não aprovado.

## Requisitos

- **REQ-001:** As duas consultas usam `select` com `id`, `title`, `projectId`, `createdAt` e `project { id, title }`, os campos que o `Navbar.tsx` usa.
- **REQ-002:** Ao editar ou apagar uma publicação que estava aprovada, a API invalida o cache do dashboard de todos os inscritos do projeto de origem (`DashboardService.invalidateSubscribers`).

## Critério de aceite

| AC | Dado / Quando / Então | Teste |
|---|---|---|
| AC-001 | Inscrito vê 2 aprovadas só com os campos mínimos; uma volta para revisão e a outra é apagada → o resumo seguinte não traz nenhuma nem o título novo | `NEW-6: ...` em `tests/publications.test.ts` |

## Contrato e impacto no front

- As publicações da atividade perdem os campos que o front não lê. `components/layout/Navbar.tsx` usa só `id`, `title`, `projectId`, `createdAt` e `project.title`.
- `subscribed-activity` não é chamado por nenhuma tela hoje (só existe o hook em `useQueries.ts`).

## Fora do escopo

- Oráculo de existência: approve, suggest, reject, delete e update respondem 404 para inexistente e 403 para alheia. Não vaza conteúdo, só a existência do id (UUID, difícil de adivinhar).
- Posts da atividade continuam com `include` completo. Não há regra de aprovação para posts.

## Performance

Uma query a mais (`subscription.findMany` por projeto) só ao editar ou apagar uma publicação aprovada. O cache é em memória (D5).

## Rollback

Reverter o commit.
