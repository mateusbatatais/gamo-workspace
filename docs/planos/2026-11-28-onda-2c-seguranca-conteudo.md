# Plano — Onda 2C: segurança do conteúdo do usuário (2026-11-28)

> Plano para executar no Antigravity. Levantado no código pelo Claude em 2026-11-28.
> Tarefa de origem em **admin → Tarefas**: #94 "Web moderno: revisar a segurança do conteúdo do
> usuário" (origem: `gamo-web/docs/MODERN_WEB_ROADMAP.md` › Etapa 6).
>
> **Já corrigido pelo Claude (não refazer):** o JSON-LD do perfil e das listas deixava o texto do
> usuário fechar o `<script>` (XSS armazenado). Agora usa `serializeJsonLd`
> (`gamo-web/components/atoms/JsonLd/JsonLd.tsx`, commit web `7120f0c1`).

## Antes de começar (obrigatório)

Valem as regras da Onda 1 (`docs/planos/2026-11-27-onda-1-rapidas.md` › "Antes de começar"):
- ler os `AGENTS.md`;
- uma etapa por vez, com teste junto;
- commit seletivo por etapa, sem `--no-verify` e **sem push**;
- português nos textos e comentários;
- sem `any`.

Mais estas:
- No gamo-web, use a skill `modern-web-guidance` (guias `sanitize-untrusted-html`,
  `secure-external-subresources`, `validate-origins`). Busca genérica, nunca com dado do Gamo.
- Biblioteca nova só com ok do Mateus. Já existem `react-markdown` e `sanitize-html` no web.
- **Mostre ao Mateus o desenho de cada etapa** antes de codar (o que muda, o que o usuário vai
  notar). Espere o ok.

## O que o levantamento achou (base deste plano)

| Risco | Onde |
|---|---|
| E-mails com texto de usuário sem escape (HTML/phishing em e-mail da Gamo) | `gamo-api/src/infra/email.ts`: `sendContactEmail` (~2025-2036, formulário público), pedido de cancelamento com o motivo livre (~1674-1706), `renderTemplate` (~161-176), `partnerLink` (~37-38), nomes em ~709-710, ~1032, ~1090. Já existe `escapeHtml` (~4339). |
| Imagem de qualquer domínio vira rastreador (vaza IP de quem vê) | `![](url)` no `Markdown` (post, comentário, chat); `og:image` sem validação (`gamo-api/src/modules/feed/linkPreview.service.ts` ~126 → `gamo-web/components/atoms/LinkPreview/LinkPreview.tsx` ~116-123); imagem/áudio do chat aceitam qualquer string (`gamo-api/src/modules/chat/chat.controller.ts` ~77-82); imagens do post `z.string().url()` (`gamo-api/src/modules/feed/feed.schema.ts` ~39). |
| Sem cabeçalhos de segurança | `gamo-web/next.config.ts` ~21-36 só tem `frame-ancestors` e `X-Frame-Options`; nada de nosniff, Referrer-Policy, Permissions-Policy, HSTS; `X-Powered-By` ligado. `/city/*` e `/images/*` saem pelo Caddy sem nenhum cabeçalho. |
| Links de usuário | `gamo-web/components/atoms/Markdown/Markdown.tsx` ~66-90: sem `nofollow ugc`; `//host` sai sem `rel` nem `target`; `disallowLinks` deixa o `href` no HTML. |
| Pequenos | iframe do YouTube sem `referrerpolicy` (`LinkPreview.tsx` ~26-32); `WhatsAppButton.tsx` ~22 com `window.open` sem `noopener`; `<noscript>` do Meta Pixel ignora o consentimento (`MetaPixel.tsx` ~44-50); `public/sw.js` ~49-65 abre `data.url` do push sem validar. |

---

## Etapa 1 — E-mails sem HTML de usuário (gamo-api)

- Passar **todo** texto vindo de usuário por `escapeHtml` antes de entrar no HTML do e-mail. Isso
  vale para nome, e-mail, mensagem, motivo, nome de item e slug.
- `renderTemplate`: escapar os valores dos parâmetros por padrão. Se algum template precisar de HTML
  num parâmetro, criar um parâmetro explícito "já seguro" (nome claro, ex.: `htmlSafe`).
- Assunto do e-mail: tirar quebras de linha do texto do usuário.
- **Testes:** contato com `<script>`/`<a href>` no nome e na mensagem sai escapado; motivo do
  cancelamento idem; `renderTemplate` escapa por padrão.

## Etapa 2 — Imagens só de domínios conhecidos

1. **API (validar na entrada):**
   - Imagens do post (`feed.schema.ts`) e imagem/áudio do chat: aceitar só os nossos domínios de mídia
     (Cloudinary próprio e R2/CDN). Reaproveitar a regra que já existe para o vídeo
     (`gamo-api/src/modules/upload/feedVideo.ts` ~427-479), num helper único em `src/shared/`.
   - `og:image` do preview de link: aceitar só `https:` e guardar; o web mostra pelo proxy de imagem
     (item 2). Se não for `https:`, gravar `null`.
2. **Web (exibir):**
   - `Markdown`: imagem escrita pelo usuário (`![](url)`) **não vira `<img>`**. Mostrar como link
     comum (ou só o texto alternativo).
   - Preview de link: exibir o `og:image` pelo loader de imagem do projeto (ImageKit), não direto do
     site de origem.
3. **Testes:** API recusa URL de fora no post e no chat; aceita Cloudinary e R2; `og:image` com
   `http:`/`data:` vira `null`; `Markdown` não renderiza `<img>`.

> Atenção: posts antigos podem ter imagem de fora. Não apagar nada; só validar o que entra daqui em
> diante e, no web, continuar exibindo o que já existe.

## Etapa 3 — Links de usuário

- No `Markdown`: link externo (inclusive `//host`) sempre com `target="_blank"` e
  `rel="noopener noreferrer nofollow ugc"`. Link interno (`/user/...`) continua na mesma aba.
- `disallowLinks`: renderizar como texto, sem `href` no HTML.
- `WhatsAppButton`: `window.open(url, "_blank", "noopener,noreferrer")`.
- iframe do YouTube: `referrerPolicy="strict-origin-when-cross-origin"` e `allow` só com o
  necessário (autoplay, encrypted-media, picture-in-picture, fullscreen).
- `<noscript>` do Meta Pixel: só renderizar com o mesmo consentimento do script.
- `public/sw.js`: abrir só URL do próprio site (mesma origem) ou caminho relativo.
- **Testes:** `Markdown` com link externo, `//host`, interno e `disallowLinks`.

## Etapa 4 — Cabeçalhos de segurança

1. **`gamo-web/next.config.ts`:**
   - `poweredByHeader: false`;
   - `X-Content-Type-Options: nosniff`;
   - `Referrer-Policy: strict-origin-when-cross-origin`;
   - `Permissions-Policy`: câmera e microfone só do próprio site (áudio do chat, scanner),
     geolocalização só do próprio site e o resto desligado. **Confira no código** o que usa câmera,
     microfone e localização antes de fechar a lista.
2. **`gamo-api/deploy/Caddyfile`:**
   - mesmos cabeçalhos para `/city/*` e `/images/*`, que saem direto pelo Caddy;
   - `/city` precisa continuar podendo embutir o site e ser embutido onde já é hoje: mantenha
     `frame-ancestors 'self'`;
   - HSTS: confirme no painel da Cloudflare se já está ligado. Se não estiver, avise o Mateus em vez
     de ligar sozinho (HSTS errado tranca o domínio).
   - Mudar o Caddyfile segue o passo a passo do `AGENTS.md` da raiz (validar, backup, `reload`). Só
     commita; quem aplica na VPS é o Mateus.
3. **CSP em modo "só relatório" (`Content-Security-Policy-Report-Only`):**
   - Montar a política com a lista de domínios do levantamento: scripts de Clarity, GTM, Meta,
     Stripe, Turnstile, Google Maps e Firebase; imagens; conexões (API, socket, Cloudinary, R2,
     Firebase, viacep, nominatim); frames (YouTube, Stripe, Turnstile, Firebase); `blob:` e
     `'wasm-unsafe-eval'` para o corte de vídeo (`/ffmpeg`).
   - Para receber os relatórios, criar `POST /api/csp-report` no gamo-api: sem login, limite por IP,
     só registra no log de forma resumida (diretiva, domínio bloqueado, página), **sem guardar dado
     pessoal**.
   - Fica em "só relatório" por uma semana. Ligar de verdade é uma tarefa nova, depois de ler os
     relatórios.

## Etapa 5 — Clarity (gravação de sessão)

- Feed, perfil e comentários não têm `data-clarity-mask`. Combinar com o Mateus uma de duas
  saídas:
  - **(A, recomendada)** ligar o modo de máscara "Strict" no painel do Clarity (sem código);
  - **(B)** marcar essas áreas com `data-clarity-mask` no código.
- Se for (B), fazer e testar.

---

## Quando terminar

Entregue ao Mateus:
1. commits por repositório;
2. o que ele precisa aplicar (Caddyfile na VPS) e conferir (HSTS e Clarity no painel);
3. o que ficou de fora;
4. pendências no formato da inclusão rápida, incluindo `CSP: ligar de verdade depois de 1 semana
   de relatórios #tarefa !normal +site`.

Rode a revisão LGPD na Etapa 4 (endpoint de relatório) e na Etapa 5 (Clarity). O Claude confere
antes do push.
