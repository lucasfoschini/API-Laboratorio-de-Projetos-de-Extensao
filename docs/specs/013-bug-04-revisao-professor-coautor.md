# Spec 013 — BUG-04: loop de revisão com professor coautor (e BUG-01)

Status: implementada (2026-12-04); regra decidida pelo Lucas; aguardando aprovação para commit.

## Problema

Cenário relatado: um aluno cria uma publicação e marca como coautor o professor responsável pelo projeto. O professor sugere alterações, edita a publicação e salva. A publicação volta para as solicitações de revisão dele mesmo.

### Causa raiz (confirmada por teste)

1. `suggest()` notificava o criador e **todos** os autores, inclusive quem enviou a sugestão. O professor coautor recebia a própria `PUBLICATION_SUGGESTION`, com link para `/publicacoes/:id/editar`.
2. Em `update()`, `wasRevisionRequested` era verdadeiro para **qualquer** editor. A edição do professor era tratada como reenvio: `approved=false` e `revisionRequested=false`, a sugestão dos alunos era apagada e o próprio professor recebia uma `PUBLICATION_PENDING`. Isso reiniciava o ciclo.
3. O front mostrava "Reenviar para aprovação" para o professor e redirecionava para as solicitações dele.

Os testes `BUG-04/AC-001` e `AC-002` falharam antes da correção (recebido 1 em vez de 0; `revisionRequested` falso em vez de verdadeiro).

## Regra (D11, decidida pelo Lucas)

- Enquanto a publicação está em revisão (pendente ou com sugestão aberta), o professor responsável pelo projeto **não edita**, mesmo sendo coautor: só envia sugestões, aprova ou recusa. A API responde 403 ("Durante a revisão, o professor responsável só pode enviar sugestões, aprovar ou recusar a publicação.").
- Depois de aprovada, ele edita normalmente como coautor (a aprovação se mantém, regra A3).
- Exceção: publicação criada por ele mesmo.
- Quem envia a sugestão não a recebe.
- A política de aprovação (C2) não muda. A coautoria não aprova nada automaticamente.

## Critérios de aceite

| AC | Cenário | Teste |
|---|---|---|
| AC-001 | Professor coautor sugere → o aluno é notificado e o professor não | `BUG-04/AC-001` |
| AC-002 | Professor coautor tenta editar a publicação pendente ou com sugestão → 403; nada muda; nenhuma `PUBLICATION_PENDING` | `BUG-04/AC-002` |
| AC-003 | Aluno reenvia → pendente e o professor é notificado uma vez; o professor aprova e depois edita como coautor, e a publicação continua aprovada | `BUG-04/AC-003` |
| — | Aluno edita depois da sugestão → reenvio normal | `edição após sugestão volta para revisão e limpa sugestões` |

Front:
- `app/publicacoes/[id]/page.tsx`: em revisão, o professor responsável vê "Sugestão" no lugar de "Editar", mesmo sendo coautor. Antes, o botão "Sugestão" só aparecia para professor que não era autor.
- `app/publicacoes/[id]/editar/page.tsx`: se ele abrir a edição por link, a página mostra "Publicação em revisão" e o caminho para enviar a sugestão.

## BUG-01 (mesma fase)

`app/projetos/[id]/page.tsx` mostrava "Atualização enviada para análise" a quem não era professor nem dono. O model `Post` não tem campo de aprovação, então o tópico é sempre publicado na hora. Agora a mensagem é sempre "Tópico publicado com sucesso!". O fluxo não mudou.

## Dados existentes

Produção não foi consultada nem alterada. Para medir o efeito do bug, rode esta consulta, só de leitura:

```sql
-- Sugestões que o próprio professor responsável recebeu
SELECT n.id, n."createdAt" FROM "Notification" n
JOIN "Publication" p ON n.message LIKE '%[pubId:' || p.id || ']%'
JOIN "Project" pr ON pr.id = p."projectId"
WHERE n.type = 'PUBLICATION_SUGGESTION' AND n."userId" = pr."ownerId";
```

Essas notificações são inofensivas, mas levam ao fluxo errado. O professor pode apagá-las pelo sino. Nenhuma limpeza automática foi feita.

## Risco residual

Um coautor que não é dono do projeto (por exemplo, outro professor membro) continua reenviando ao editar. Esse comportamento é o correto, porque quem aprova é o dono.
