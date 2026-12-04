# Spec 006 — A5 e NEW-7: texto de usuário escapado nos e-mails HTML

Status: aprovada (Lucas, 2026-12-04). Achados: BASELINE A5 e NEW-7.

## Problema

`sendPublicationEmail` e `sendRequestEmail` inserem o `body` como HTML, e os chamadores interpolam títulos, nomes e o motivo da recusa sem `escapeHtml`. Quem cria um projeto ou uma publicação, ou escolhe o próprio nome, consegue injetar HTML e links em e-mails que a plataforma envia a terceiros (phishing com remetente LEXA).

`sendProjectEmail` fazia o contrário: escapava o `body` inteiro. Não havia injeção, mas o `<strong>` do texto aparecia literalmente no e-mail.

## Requisitos

- **REQ-001:** Todo texto de usuário interpolado no `body` de `sendPublicationEmail`, `sendRequestEmail` e `sendProjectEmail` passa por `escapeHtml`: títulos de projeto e publicação, nomes e motivo da recusa.
- **REQ-002:** O `body` dos três senders é HTML de confiança, montado pelo chamador. `sendProjectEmail` deixa de escapar o `body`, e o `<strong>` volta a funcionar.
- **REQ-003:** O texto dos e-mails não muda.

## Critérios de aceite

Usuários, projeto e publicação com `<img src=x onerror=alert(1)>` no nome ou no título. Nenhum HTML enviado contém `<img`, e ao menos um contém a versão escapada.

| AC | Fluxo | Teste |
|---|---|---|
| AC-001 | Pedido de entrada, aceite e recusa | `A5 AC-001` |
| AC-002 | Aprovação (autor e inscritos), sugestão e recusa com motivo | `A5 AC-002` |
| AC-003 | Publicação criada pelo dono avisa inscritos | `A5 AC-003` |
| AC-004 | Saída e remoção de membro; o `<strong>` aparece como tag | `A5 AC-004` |

Testes em `tests/emails.test.ts`.

## Fora do escopo

- O assunto (`subject`) é texto puro, mas passa por `escapeHtml`: aspas e `&` aparecem como entidades. Isso é cosmético, sem risco.
- `sendTopicEmail`, `sendActivityEmail` e `sendPasswordResetEmail` já escapam o que interpolam.
- A recusa do pedido de entrada com `status` fora do enum responde 500 (registrado em NEW-3).

## Contrato, dados e rollback

Nenhuma rota nem resposta muda, e não há migration. Rollback: reverter o commit.
