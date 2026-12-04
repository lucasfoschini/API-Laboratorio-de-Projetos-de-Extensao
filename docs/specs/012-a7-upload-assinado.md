# Spec 012 — A7: upload assinado no Cloudinary

Status: aprovada (Lucas, 2026-12-04). Achado: BASELINE A7.

## Problema

O front enviava imagens direto ao Cloudinary com um preset *unsigned* (`labex_uploads`) e o cloud name (`dbsn1ch65`), ambos no JavaScript público. Qualquer pessoa, sem conta no LabEx, podia subir qualquer arquivo na conta: gasto de cota e hospedagem de conteúdo malicioso num endereço da plataforma. Os limites de tamanho e de tipo existiam só no navegador.

## Requisitos

- **REQ-001:** `POST /uploads/signature`, com `authMiddleware` e limite de 60 por 15 min por IP. Devolve `{ cloudName, apiKey, timestamp, signature, folder, allowedFormats }`.
- **REQ-002:** A assinatura é o SHA-1 de `allowed_formats=jpg,png,webp,gif&folder=labex&timestamp=<agora>` seguido do `CLOUDINARY_API_SECRET`. A pasta e os formatos são fixos no servidor; o corpo do cliente é ignorado. O secret nunca aparece na resposta.
- **REQ-003:** `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` e `CLOUDINARY_API_SECRET` são opcionais no `env.ts`. Sem eles, a rota responde 503, e a API sobe normalmente.
- **REQ-004:** Front: `uploadImage(file)` em `lib/api/axios.ts` pede a assinatura e envia ao Cloudinary com `api_key`, `timestamp`, `signature`, `folder` e `allowed_formats`. Usado em `ImageUpload.tsx`, `app/publicacoes/page.tsx` e `app/publicacoes/[id]/editar/page.tsx`. O preset e o cloud name saem do código.

## Critérios de aceite

| AC | Dado / Quando / Então | Teste |
|---|---|---|
| AC-001 | Sem sessão → 401 | `A7 AC-001` |
| AC-002 | Logado → 200; assinatura confere; pasta e formatos fixos mesmo com corpo malicioso; secret fora da resposta | `A7 AC-002` |
| AC-003 | Sem variáveis do Cloudinary → 503 | `A7 AC-003` |

Testes em `tests/uploads.test.ts`. Não verificado: um upload real no Cloudinary (só depois de configurar as variáveis). Teste manual após o deploy.

## Rollout (ordem importa)

1. Render: definir `CLOUDINARY_CLOUD_NAME=dbsn1ch65`, `CLOUDINARY_API_KEY` e `CLOUDINARY_API_SECRET` (painel do Cloudinary → Settings → API Keys). Deploy da API.
2. Deploy do front. Testar o upload: foto de perfil, capa de projeto e imagem de publicação.
3. Cloudinary → Settings → Upload → Upload presets → `labex_uploads`: trocar para **Signed** ou apagar o preset. Só depois disso o upload anônimo deixa de funcionar.

Se o passo 3 for feito antes do 2, o upload do front antigo para de funcionar.

## Limites

- O tamanho máximo não é assinado. Vale o limite do plano do Cloudinary e os 10 MB checados no navegador.
- As imagens novas vão para a pasta `labex`. As antigas ficam onde estão.
- Uma assinatura vale 1 h (regra do Cloudinary) para enviar um arquivo com aqueles parâmetros.

## Rollback

Reverter os commits (API e front) e voltar o preset para Unsigned.
