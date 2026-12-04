# Spec 010 — A6: sessões revogáveis

Status: aprovada (Lucas, 2026-12-04). Achado: BASELINE A6. Decisão: DECISIONS D10 (substitui a D2).

## Problema

O refresh token é um JWT de 7 dias sem registro no banco. O logout só limpa cookies, e o reset de senha não derruba as sessões abertas. Um refresh roubado vale por até 7 dias, renováveis, sem como revogar.

## Decisões do Lucas

- Tabela de sessões, sem rotação do refresh.
- Aceitar a janela do access token: ele vale até expirar, sem consulta ao banco por requisição.
- No deploy, os refresh tokens antigos deixam de valer: todos fazem login de novo uma vez.

## Requisitos

- **REQ-001:** Nova tabela `Session` (`id`, `userId`, `createdAt`, `expiresAt`, `revokedAt`), com cascade na exclusão do usuário e índice em `userId`.
- **REQ-002:** Login e cadastro criam uma sessão de 7 dias, e o refresh JWT carrega `sid`. O access token não muda.
- **REQ-003:** `POST /auth/refresh` exige sessão com o mesmo `sid` e o mesmo usuário, não revogada e não vencida. Se não houver, responde 401. Com sessão válida, estende `expiresAt` por mais 7 dias, como o cookie. O mesmo refresh pode ser usado várias vezes.
- **REQ-004:** `POST /auth/logout` revoga a sessão do refresh do cookie ou do corpo. Token ausente ou inválido não é erro: continua 200 e limpa os cookies.
- **REQ-005:** `POST /auth/reset-password` troca a senha, marca o token como usado e revoga todas as sessões do usuário, numa única transação.
- **REQ-006:** Refresh sem `sid` (formato antigo) responde 401.
- **REQ-007:** Cada login apaga as sessões vencidas ou revogadas do usuário (retenção mínima).

## Critérios de aceite

| AC | Dado / Quando / Então | Teste |
|---|---|---|
| AC-001 | Logout (cookie ou corpo) → refresh daquela sessão 401 | `A6 AC-001` |
| AC-002 | Dois logins; logout em um → o outro renova (200) | `A6 AC-002` |
| AC-003 | Reset de senha → todas as sessões do usuário 401; a de outro usuário continua 200 | `A6 AC-003` |
| AC-004 | Refresh sem `sid` → 401 | `A6 AC-004` |
| AC-005 | O mesmo refresh duas vezes em paralelo e mais uma depois → 200 | `A6 AC-005` |
| AC-006 | Sessão vencida → 401; logout sem token ou com lixo → 200 | `A6 AC-006` |
| AC-007 | `sid` de outro usuário num refresh assinado → 401 | `A6 AC-007` |
| — | Access token já emitido vale após o logout (decisão) | `A6 (decisão, spec 010)` |

Testes em `tests/auth.test.ts`.

## Contrato e front

- As rotas, os corpos e as respostas não mudam. Mudam só os casos de 401 em `/auth/refresh`.
- Front: o interceptor de 401 em `lib/api/axios.ts` já manda para o login quando o refresh falha. O logout já chama `/auth/logout` com o cookie. Não há mudança no front.

## Segurança e LGPD

- Fecha a revogação no logout e no reset. Fica aberto, por decisão: o access token vale até expirar (`JWT_EXPIRES_IN`). O cookie de acesso tem `maxAge` de 1 h, mas quem limita é o `exp` do JWT. Em produção, use `JWT_EXPIRES_IN=15m`.
- Um refresh roubado vale até o logout, o reset ou 7 dias sem uso. A rotação com detecção de reuso ficou fora, por decisão.
- Dado pessoal: vínculo usuário-sessão e datas, sem IP nem user agent. Finalidade: autenticação. Base legal: execução do contrato (art. 7º, V). Retenção: até 7 dias depois do último uso; as sessões vencidas e revogadas são apagadas no login seguinte e todas somem com a conta (cascade).

## Migration e deploy

- `20261204130000_add_session`: só cria a tabela. Roda sozinha no deploy do Render (D6).
- Efeito no deploy: todos os usuários logados precisam entrar de novo uma vez.
- Sessões revogadas de quem nunca mais faz login ficam no banco até a conta ser apagada. Se a tabela crescer, crie um job de limpeza (`expiresAt < now() OR revokedAt IS NOT NULL`).

## Rollback

Reverter o commit: o código volta a aceitar qualquer refresh válido, e as sessões criadas depois do deploy continuam funcionando. Remover a tabela exige uma migration nova. Nunca edite a migration já aplicada.
