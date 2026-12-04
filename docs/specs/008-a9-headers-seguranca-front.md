# Spec 008 — A9: headers de segurança no front

Status: aprovada (Lucas, 2026-12-04). Achado: BASELINE A9. Repositório: `labex-front` (`next.config.js`).

## Problema

O front não envia CSP, HSTS, `X-Frame-Options` nem `X-Content-Type-Options`, e expõe `X-Powered-By: Next.js`. Sem `frame-ancestors`, o site pode ser embutido em iframe (clickjacking).

## Requisitos

- **REQ-001:** `poweredByHeader: false`.
- **REQ-002:** Em todas as rotas: `Strict-Transport-Security: max-age=63072000; includeSubDomains`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin` e `Permissions-Policy` sem câmera, microfone nem geolocalização.
- **REQ-003:** A CSP aplicada contém só diretivas que não afetam o funcionamento: `base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self'`.
- **REQ-004:** A CSP completa vai em `Content-Security-Policy-Report-Only`: `default-src 'self'`, scripts e estilos `'self' 'unsafe-inline'`, imagens `https:`, `data:` e `blob:` (URLs livres em publicações e posts), `connect-src 'self' https://api.cloudinary.com` (a API passa pelo rewrite `/api`).

## Verificação

- `curl -D -` em `npm run dev`: todos os headers presentes, sem `X-Powered-By`.
- Não verificado: o console do navegador em produção, para ver violações do Report-Only. Faça isso depois do deploy, nas páginas de publicação, de projeto, de upload e no dashboard (SSE).

## Próximo passo (fora do escopo)

Sem violações no Report-Only, passar a política completa a aplicada. Para tirar `'unsafe-inline'` de `script-src`, é preciso usar nonce gerado no `middleware.ts`, e isso torna as páginas dinâmicas.

## Rollback

Reverter o commit no front.
