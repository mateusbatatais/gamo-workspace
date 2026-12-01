# Plano de atualização de dependências

> **Pendências deste plano estão em admin → Tarefas** (desde 2026-11-25). Este documento fica como desenho técnico e registro de decisões; o que falta fazer e o andamento ficam nas tarefas.

Levantamento de 2026-11-21 (`pnpm outdated` nos 5 projetos). O que era simples (sem troca de versão principal) já foi atualizado e commitado no mesmo dia em api, web, admin e app. Aqui fica só o que exige etapa própria. Cada etapa é um commit (ou uma série curta) por projeto e precisa passar sozinha em tipos, lint, testes e build. A ordem vai do menor risco para o maior.

Ao concluir uma etapa, marque-a com 🟢 e a data. Quando tudo estiver feito, este arquivo pode ser apagado.

## Não atualizar por enquanto

- **`@types/node` 26**: os tipos acompanham o Node que roda em produção, não a última versão. Hoje a api roda em `node:22` e o web em `node:24` (Dockerfiles). Só sobe junto com o Node do Dockerfile.
- **Prisma 8** (api): ainda em versão de testes (`8.0.0-rc`). Esperar a versão estável e ler o guia de migração.
- **TypeScript 7** (todos): é o compilador novo, reescrito em Go. Esperar o `typescript-eslint`, o Next e o Vite declararem suporte; depois testar projeto a projeto, começando pelo gamo-city.

## 🟢 Etapa 1: pacotes pequenos e isolados (baixo risco) — 2026-11-28

> Concluída em todos os projetos (`gamo-api`, `gamo-web`, `gamo-admin` e `gamo-city`). `@testing-library/jest-dom` 8 exige Vitest 5 e subiu junto na Etapa 5.

Um commit por pacote, com o teste da tela que ele afeta.

| Projeto | Pacote | De → para | O que conferir |
|---|---|---|---|
| web | `next-cloudinary` | 6 → remover | Nenhum import no código; conferir e tirar do `package.json`. |
| api, web | `dotenv` | 17 → 18 | Subida da api, do `world-server` e do `import-worker`; scripts que leem `.env`. |
| api | `pdfkit` | 0.19 → 0.21 | PDF do pedido (`purchase.pdf.ts`): gerar um e abrir. |
| api | `nodemailer` | 9 → 10 | Envio de e-mail (`pnpm test:smtp`). |
| api | `web-push` | 3 → 4 | Notificação push no navegador. |
| api | `@google/genai` | 2 → 3 | Chamadas de IA (triagem, cadastro por foto). Testar com poucas chamadas, modelo fixo; nada de rodada em massa. |
| web | `@hookform/resolvers` | 5 → 7 | 2 formulários com `zodResolver`. |
| web | `react-dropzone` + `file-selector` | 19 → 20, 4 → 5 | Juntos; 5 telas de upload (fotos, planilha). |
| web | `@lottiefiles/dotlottie-react` | 0.19 → 0.22 | Animações de carregamento. |
| web, admin | `jsdom` 31 + `@testing-library/jest-dom` 8 | — | Só testes; suíte inteira passando. |
| city | `i18next` 27 + `react-i18next` 18 | — | Juntos; `pnpm verify` e `/city-review`. |

## 🟢 Etapa 2: Next 16.4 no web — 2026-11-28

O build quebra no Next 16.4: o Turbopack não resolve o worker que o `@ffmpeg/ffmpeg` cria com `new URL(..., import.meta.url)` (corte de vídeo do post, `utils/video-trim.ts`).

1. Servir também o worker do ffmpeg em `public/ffmpeg` (como já é feito com o core, em `scripts/copy-ffmpeg-core.js`) e passar `classWorkerURL` no `ffmpeg.load`.
2. Subir `next`, `eslint-config-next` e `@next/eslint-plugin-next` juntos.
3. Testar: cortar um vídeo no post do feed (curto e longo), build, páginas públicas principais.

## 🟢 Etapa 3: Stripe — 2026-11-28

- **api**: `stripe` 22 → 23. Ler o changelog (versão da API do Stripe muda).
- **web**: `@stripe/stripe-js` 9 → 10 e `@stripe/react-stripe-js` 6 → 7, juntos.
- A Stripe só atende vendedor de fora do Brasil. Testar em modo de teste: compra com cartão, recusa e "processing".

## 🟢 Etapa 4: Firebase 13 no web — 2026-11-28

`firebase` 12 → 13. Testar login com Google, Apple e Facebook, sessão expirada e telefone.

## 🟢 Etapa 5: Vitest 5 (api, web, admin) — 2026-11-28

O gamo-city já está no Vitest 5 e serve de referência. Subir `vitest` e os `@vitest/*` juntos em cada projeto (junto com `@testing-library/jest-dom` 8 em web e admin). No web, `@storybook/addon-vitest` 10.6.x já declara suporte a Vitest 5 (`^4 || ^5`). Suíte inteira passando nos 3 projetos.

## ⏸️ Etapa 6: react-router 8 no admin (bloqueada por `@refinedev/react-router`)

> Conferido em 2026-11-28: a última versão publicada de `@refinedev/react-router` (`2.0.4`) exige `"react-router": "^7.0.2"` em `peerDependencies` e ainda não suporta `react-router` 8. Etapa interrompida conforme regra do plano; retomar quando o Refine lançar suporte à v8.

O admin está na 7 e o import aparece em ~87 arquivos. O gamo-city já usa a 8. Seguir o guia de migração e abrir todas as páginas do admin depois (listas, edição, aprovações, financeiro).

## 🟡 Etapa 7: app, Expo SDK 55 → 58 (código e testes concluídos em 2026-12-01; falta build/lojas)

> SDK 55 → 56 → 57 → 58, `react-native` 0.88.1, `react` 19.3.0, `@testing-library/react-native` 14, `jest` 30, `jest-expo` 58, `@native-html/render` (no lugar de `react-native-render-html`), patches revisados (corrigidos upstream no SDK 58), plugins do `app.config.ts` atualizados e R8 (`enableMinifyInReleaseBuilds` + `enableShrinkResourcesInReleaseBuilds`) habilitado.
> **Atenção ao ambiente local:** o SDK 56+ recusa `JAVA_HOME` em `.env` fora de `.env.local` (mover `JAVA_HOME` para `.env.local` ou usar `EXPO_NO_DOTENV=1`).

Exige **build novo nas duas lojas**. Os aparelhos com o binário antigo deixam de receber OTA até atualizarem o app.

1. **Um SDK por vez** (55 → 56 → 57 → 58), seguindo o guia de cada versão e usando `npx expo install --fix` para alinhar os pacotes nativos (React Native 0.83 → 0.88, `react-native-*`, `@react-native-firebase/*` 27, `@stripe/stripe-react-native` 0.85, `react-native-gesture-handler` 3, `@react-native-google-signin/google-signin` 17, `@react-native-async-storage/async-storage` 3, `react-native-webview` 14, `react-native-view-shot` 6).
2. **Refazer os patches** de `pnpm-workspace.yaml` (`@expo/cli`, `@react-native/gradle-plugin`, `@stripe/stripe-react-native`, `expo-router`, `expo-modules-core`, `expo-notifications`). Conferir se cada um ainda é necessário.
3. **Testes**: `jest` 30, `jest-expo` 58, `@testing-library/react-native` 14 e `@types/jest` 30, junto com o SDK. Antes, corrigir as 2 falhas que já existem (`WalletCard`, `auction-detail-screen`).
4. **Trocar `react-native-render-html`** (descontinuado, usado em 1 componente).
5. Aproveitar o build para **ligar o R8** (ver roadmap do app) e testar no aparelho o roteiro de lá: logins, checkout, mapa, câmera/código de barras, vídeo, Stories e push com o app fechado.
6. Android pelo `pnpm android:build-prod`, iOS pelo EAS; OTA só depois de as duas lojas aprovarem.
