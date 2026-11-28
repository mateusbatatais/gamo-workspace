# Plano — Onda 2F: atualização de dependências (2026-11-27)

> Plano para executar no Antigravity. Conferido no código pelo Claude em 2026-11-27.
> Desenho técnico de origem: `PLANO_ATUALIZACAO_DEPENDENCIAS.md` (raiz). Nenhuma etapa dele tinha
> sido feita até hoje: todas as versões abaixo foram conferidas nos `package.json`.
>
> **Fora desta onda:** Expo SDK 55 → 58 (app). Vira tarefa no admin com data-limite (ver o fim
> deste arquivo).

## Antes de começar (obrigatório)

Valem as regras da Onda 1 (`docs/planos/2026-11-27-onda-1-rapidas.md` › "Antes de começar"):
- ler os `AGENTS.md`;
- uma etapa por vez;
- commit seletivo, sem `--no-verify` e **sem push**;
- português nos textos e comentários;
- sem `any`;
- testes do admin a partir de `C:\` maiúsculo.

Mais estas:
- **Um pacote (ou um par que anda junto) por commit.** O commit precisa passar sozinho em tipos,
  lint, testes e build do projeto. Mensagem: `chore(deps): <pacote> X → Y` e, no corpo, o que
  mudou no código por causa da versão nova.
- **Leia o changelog ou guia de migração** de cada versão principal antes de subir. Anote no corpo
  do commit o que o guia pedia e o que foi aplicado.
- Use `pnpm add <pacote>@<versão>` no projeto certo (cada `gamo-*` é um repo próprio, com o próprio
  `pnpm-lock.yaml`). Nada de `pnpm update` geral.
- Se uma etapa empacar (quebra sem solução clara em ~1 hora), **pare, desfaça a etapa** e anote o
  motivo para o Mateus. Não force com `// @ts-ignore`, `any` ou desligando teste.
- **Não atualizar:** `@types/node` 26, Prisma 8 (ainda RC) e TypeScript 7 (motivos no plano de
  origem).
- **Ao fim de cada etapa:** marcar 🟢 e a data na etapa correspondente do
  `PLANO_ATUALIZACAO_DEPENDENCIAS.md`, num commit da raiz.

---

## Etapa 1 — Pacotes pequenos e isolados

| # | Projeto | Pacote | Hoje → alvo | Como conferir |
|---|---|---|---|---|
| 1.1 | web | `next-cloudinary` | 6.17 → **remover** | Já conferido: nenhum import no código. Tirar do `package.json` e rodar o build. |
| 1.2 | api, web | `dotenv` | 17 → 18 | Ler o changelog (mudou o log padrão ao carregar?). Subir a api local, `world-server` e `import-worker`. No web, os scripts que leem `.env`. |
| 1.3 | api | `pdfkit` | 0.19 → 0.21 | Gerar um PDF de pedido (`purchase.pdf.ts`) num teste ou script local e abrir. |
| 1.4 | api | `nodemailer` | 9 → 10 | `pnpm test:smtp` com destinatário da equipe (nunca de cliente). |
| 1.5 | api | `web-push` | 3 → 4 | Testes do módulo de push; um envio de teste para o navegador de quem estiver testando. |
| 1.6 | api | `@google/genai` | 2 → 3 | Ler o guia de migração. Testar com **no máximo 3 chamadas**, modelo fixo (nunca `gemini-flash-latest`) e sem rodada em massa (`AGENTS.md` da raiz). |
| 1.7 | web | `@hookform/resolvers` | 5 → 7 | Os 2 formulários com `zodResolver`: validar erro e envio. |
| 1.8 | web | `react-dropzone` + `file-selector` | 19 → 20 e 4 → 5, juntos | As 4 telas com dropzone (fotos e planilha): arrastar, escolher e tipo recusado. |
| 1.9 | web | `@lottiefiles/dotlottie-react` | 0.19 → 0.22 | Animações de carregamento aparecem. |
| 1.10 | web, admin, api | `jsdom` 31 + `@testing-library/jest-dom` 8 | 29 → 31 e 7 → 8 | Só testes: a suíte inteira de cada projeto passando. |
| 1.11 | city | `i18next` 27 + `react-i18next` 18, juntos | 26 → 27 e 17 → 18 | `pnpm verify` no gamo-city e o checklist do agent `city-reviewer` (`.claude/agents/city-reviewer.md`). **Nunca** `pnpm deploy:vps`. |

## Etapa 2 — Next 16.4 no web

Hoje: `next` 16.2. O build quebra no 16.4: o Turbopack não resolve o worker que o `@ffmpeg/ffmpeg`
cria com `new URL(..., import.meta.url)` (corte de vídeo do post, `utils/video-trim.ts:57-60`,
que hoje chama `ffmpeg.load({ coreURL, wasmURL })`).

1. Servir também o worker em `public/ffmpeg`: o `ffmpeg-core.js` e o `.wasm` já vão para lá por
   `scripts/copy-ffmpeg-core.js`. Copiar também o worker do `@ffmpeg/ffmpeg` e passar
   `classWorkerURL` no `ffmpeg.load`.
2. Esse ajuste vai **num commit separado, antes** da troca de versão. Ele precisa funcionar ainda no
   16.2.
3. Subir `next`, `eslint-config-next` e `@next/eslint-plugin-next` juntos.
4. Testar:
   - cortar um vídeo no post do feed (curto e longo);
   - `pnpm build`;
   - abrir home, item do catálogo, perfil, anúncio, leilão e login no `pnpm start`.

## Etapa 3 — Stripe

- **api:** `stripe` 22 → 23. A versão da API do Stripe muda: ler o changelog e conferir onde a api
  cria o cliente do Stripe e trata os webhooks.
- **web:** `@stripe/stripe-js` 9 → 10 e `@stripe/react-stripe-js` 6 → 7, juntos.
- A Stripe só atende vendedor de fora do Brasil. Testar **em modo de teste**, com cartões de teste
  do Stripe e contas de teste, nunca com dado real: compra aprovada, recusada e "processing".
- Se não houver como testar ponta a ponta (chaves de teste ausentes no local), parar e avisar o
  Mateus em vez de subir no escuro.

## Etapa 4 — Firebase 13 no web

`firebase` 12 → 13 **só no web**. O app também tem `firebase` 12, mas fica com o Expo (o app usa
`@react-native-firebase`, que anda junto com o SDK).

Testar:
- login com Google, Apple e Facebook;
- login por e-mail e senha;
- sessão expirada;
- verificação de telefone.

Os que não der para testar no local vão para a lista de conferência manual da entrega.

## Etapa 5 — Vitest 5 (api, web, admin)

O gamo-city já está no Vitest 5 e serve de referência (`gamo-city/package.json` e a config dele).
- Subir `vitest` e todos os `@vitest/*` juntos, um projeto por commit.
- No web, conferir também os testes do Storybook (`@storybook/addon-vitest`).
- Ler o guia de migração do Vitest 5. Atenção ao que este repo já usa:
  - mock global do Virtuoso no `vitest.setup.ts` do web;
  - `vi.useFakeTimers({ toFake: [...] })` (o `act()` do React 19.3 trava com todos os timers
    falsos).

**Critério:** a suíte inteira de cada projeto passa no pre-commit e pre-push.

## Etapa 6 — react-router 8 no admin (condicional)

O admin está na 7.15 e o import aparece em **94 arquivos**. Ele também usa
`@refinedev/react-router` 2.

1. **Antes de tudo**, conferir se o `@refinedev/react-router` tem versão que aceita react-router 8
   (`peerDependencies`). **Se não tiver, a etapa para aqui** e vira pendência ("esperar o Refine
   suportar react-router 8").
2. Se tiver: seguir o guia de migração 7 → 8 (o gamo-city já usa a 8 como referência) e subir
   `react-router` e `@refinedev/react-router` juntos.
3. Abrir todas as páginas do admin no `pnpm dev`:
   - listas e edição;
   - aprovações;
   - financeiro (saques, transações);
   - Auditoria e Tarefas;
   - as telas de MFA novas (`/mfa/setup`, `/mfa/verify`).

---

## Expo SDK 55 → 58 (app): fica fora desta onda

**Decisão do Claude em 2026-11-27: não fazer agora; voltar para admin → Tarefas com data-limite.**

Por quê:
- **Custo alto:** 3 versões de SDK em sequência, React Native 0.83 → 0.88, os 6 patches do
  `pnpm-workspace.yaml` para refazer, troca do `react-native-render-html` e build novo nas duas
  lojas.
- **Corta o OTA:** quem não atualizar o app pela loja para de receber OTA. O app recebe OTA quase
  toda semana (checklists, leilão, enquete).
- **Ganho imediato pequeno:** nada no backlog depende do SDK novo.
- **O prazo real são as lojas:**
  - a Apple passa a exigir o Xcode novo todo ano, por volta de abril;
  - o Google Play sobe o nível de API exigido todo ano, por volta de agosto.
  Enquanto o SDK 55 atender as duas, não há urgência.

**Quando fazer:** entre janeiro e fevereiro de 2027, antes do prazo da Apple. Ou antes, se algo no
backlog exigir uma biblioteca nativa nova. Junto, ligar o R8 (já estava previsto).

Antes de começar, conferir:
- que versão do Xcode a Apple vai exigir em abril de 2027 e se o SDK 55 compila com ela;
- o nível de API alvo exigido pelo Google Play em agosto de 2027;
- se a falha de teste `WalletCard` ainda existe (a do `auction-detail-screen` foi corrigida em
  2026-11-27).

O desenho técnico continua na Etapa 7 do `PLANO_ATUALIZACAO_DEPENDENCIAS.md`.

---

## Quando terminar

Entregue ao Mateus:
1. commits por repositório, com o que mudou no código em cada atualização;
2. as etapas que pararam e o motivo (a 6, se o Refine não suportar react-router 8);
3. a lista de conferência manual: o que não deu para testar no local (Stripe, logins sociais,
   push no navegador);
4. pendências novas no formato da inclusão rápida (`Título #tarefa !normal +site`).

O Claude confere antes do push. Ordem de push sugerida, uma etapa por vez, com o site no ar entre
elas: api (Etapa 1) → web (Etapa 1) → city → web (Etapa 2) → Stripe → Firebase → Vitest → admin.
