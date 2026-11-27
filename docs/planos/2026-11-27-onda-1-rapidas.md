# Plano — Onda 1: tarefas rápidas (2026-11-27)

> Plano para executar no Antigravity. Conferido no código pelo Claude em 2026-11-27.
> As tarefas de origem estão em **admin → Tarefas** (o título de cada etapa é o da tarefa).
> Ao terminar cada etapa, o Mateus marca a tarefa como concluída no admin.

## Antes de começar (obrigatório)

1. Leia `AGENTS.md` (raiz), `COMECE-AQUI.md` e o `AGENTS.md` de cada projeto que for mexer.
2. Uma etapa = um commit (ou poucos) no repo da etapa, com `git add` só dos arquivos da etapa
   (nunca `git add -A`). Nunca `--no-verify`, nunca `HUSKY=0`.
3. **Não faça push.** O Mateus revisa (com o Claude) e publica.
4. Código e variáveis em inglês; comentários e textos em português; nada de `any`; textos visíveis
   sempre por i18n (web: `messages/pt.json` + `messages/en.json`; app: `locales/pt-BR.json` +
   `locales/en.json`).
5. Toda etapa vem com teste (Vitest na API/web/admin, Jest no app). Teste do app nunca dentro de
   `gamo-app/app/` (o Expo Router trata como rota).
6. No admin, rode os testes a partir de `C:\` maiúsculo (com `c:\` o `vi.mock` falha).
7. Ordem sugerida: 1 → 2 → 3 → 4 → 5 → 6 → 7. As etapas 8 e 9 mexem em produção: **só preparar**,
   quem aplica é o Mateus.

## O que a conferência achou

| Tarefa | Situação |
|---|---|
| Checklists: preço do "À venda" sempre em BRL | **Já feito** (`CollectionSetForSalePanel` usa `formatCurrencyFromReais`). Só marcar como concluída. |
| Leilão: testar regra do "Editar leilão" | **Metade**: app tem teste (`gamo-app/utils/auctionDetail.test.ts`); web não tem. |
| Checklists: testar criação com "uma de cada região" no web | **Metade**: linha e configurações testadas; falta o assistente de criação. |
| Demais itens deste plano | **Não feitos.** |

---

## Etapa 1 — Web: autocomplete nos campos de login e senha

**Tarefa:** "Web moderno: autocomplete nos campos de login e senha". **Repo:** gamo-web.

Hoje nenhum campo de login tem `autoComplete`, então o gerenciador de senhas do navegador não
preenche nem oferece salvar.

- `components/organisms/AuthForm/AuthForm.tsx`: adicionar `autoComplete?: string` ao
  `FieldConfig` e repassar para o input.
- Preencher nos formulários:
  - `app/[locale]/(auth)/login/page.tsx` e `components/organisms/AuthModal/AuthModal.tsx`
    (login): e-mail `username` (ou `email`), senha `current-password`.
  - `app/[locale]/(auth)/signup/page.tsx` e o cadastro do `AuthModal`: e-mail `email`,
    senha `new-password`.
  - `app/[locale]/(auth)/reset-password/page.tsx`: as duas senhas `new-password`.
  - `app/[locale]/(auth)/recover/page.tsx`: e-mail `email`.
  - `components/organisms/Account/ChangePasswordForm/ChangePasswordForm.tsx`: atual
    `current-password`, novas `new-password`.
  - `components/organisms/Account/SetInitialPasswordForm/SetInitialPasswordForm.tsx`:
    `new-password`.
  - **Não** mexer no `RAIntegrationCard` (senha de serviço de terceiro: usar `off`).
- Conferir se o componente `Input` (`components/atoms/Input`) repassa o `autoComplete`.

**Testes:** em `AuthForm.test.tsx`, o campo de senha do login recebe
`autocomplete="current-password"` e o de cadastro `new-password`.
**Pronto quando:** `pnpm lint`, `pnpm build` e os testes passam.

## Etapa 2 — Web: Enter seguro para teclado japonês/chinês (IME)

**Tarefa:** "Web moderno: Enter seguro para teclado japonês/chinês". **Repo:** gamo-web.

Quem digita com IME aperta Enter para **confirmar a palavra**. Hoje esse Enter envia a mensagem
pela metade. Nenhum arquivo do web checa `isComposing`.

- Criar um helper único em `lib/keyboard.ts`:
  `isSubmitEnter(event: React.KeyboardEvent): boolean`, que retorna `false` quando
  `event.nativeEvent.isComposing` é verdadeiro ou `event.keyCode === 229`, e `true` só para Enter
  sem Shift.
- Usar o helper **só onde Enter envia texto digitado**. Conferir um por um:
  `Chat/ChatComposer.tsx`, `Chat/FloatingChatWidget.tsx`, `Chat/ChatListMini.tsx`,
  `molecules/CommentInput/CommentInput.tsx`, `Feed/CreateFeedPost/CreateFeedPost.tsx`,
  `molecules/SearchBar/SearchBar.tsx`, `Modals/CreateGameModal.tsx`, `KitForm/KitForm.tsx`,
  `Account/AccountDetailsForm/AccountDetailsForm.tsx`,
  `CollectionSets/CreateWizard/ChecklistActionStep.tsx`.
  Fica fora o que usa Enter para clicar em botão, cartão ou lista (Radio, Dropdown, MultiSelect,
  cards, NotificationBell, SmartAppBanner, dropzone).

**Testes:** `lib/keyboard.test.ts` cobrindo Enter normal, Shift+Enter, `isComposing` e `keyCode`
229. Mais um teste no `ChatComposer` ou no `CommentInput`: Enter com `isComposing` não envia.
**Pronto quando:** lint, build e testes passam.

## Etapa 3 — Leilão: lance mínimo vindo da API (web + app + API)

**Tarefa:** "Leilão: usar o lance mínimo vindo da API nas telas de lance".
**Repos:** gamo-api, gamo-web, gamo-app (nessa ordem).

A tabela de incrementos existe em 3 cópias:
- `gamo-api/src/modules/auction/auction.increments.ts` (a oficial);
- `gamo-web/lib/auctionIncrement.ts`;
- `gamo-app/utils/auctionIncrement.ts`.

A API já devolve `minimumBid` em centavos: `auction.service.ts` (listagem e detalhe do leilão)
e `market.repository.ts` (leilão dentro do anúncio).

1. **API:**
   - Ao lado de cada `minimumBid`, devolver `minimumIncrement`, o degrau do lance, calculado
     com `getMinBidIncrement`. As telas mostram "lance mínimo R$ X · degrau R$ Y".
   - Descobrir como as telas recebem lance novo em tempo real (evento de socket do leilão) e
     incluir `minimumBid` e `minimumIncrement` nesse evento. Senão a tela fica com o mínimo
     velho depois de outro lance.
   - Criar `GET /auctions/increment-table` (público, com cache) devolvendo `BID_INCREMENTS`,
     para o botão de regras.
   - Atualizar os schemas e tipos de resposta e os testes do service e do socket.
2. **Web:**
   - `components/organisms/Modals/InlineBidForm.tsx` e `PlaceBidModal.tsx` passam a usar
     `minimumBid` e `minimumIncrement` recebidos, por props ou pelo hook de `hooks/useAuctions.ts`
     (já tem `minimumBid?`), em vez de `getMinimumNextBid` e `getMinBidIncrement`.
   - `molecules/AuctionRulesButton/AuctionRulesButton.tsx` busca a tabela por um hook novo
     (React Query, `staleTime` longo).
   - Depois que não sobrar uso, apagar `lib/auctionIncrement.ts` e o teste dele.
3. **App:** o mesmo em `components/market/PlaceBidModal.tsx` e
   `components/market/AuctionRulesButton.tsx`, com chamada em `services/api` e hook em `hooks/`.
   Depois apagar `utils/auctionIncrement.ts`.

**Cuidado:** enquanto o app antigo (sem OTA) estiver nos aparelhos, a API continua aceitando o
lance validado no servidor como hoje (`auction.service.ts` › mínimo). Nada muda na regra, só em
quem calcula para mostrar.

**Testes:**
- API: `minimumBid` e `minimumIncrement` no detalhe, na listagem, no Market e no evento de socket.
- Web e app: o modal mostra o mínimo vindo do leilão e recusa valor abaixo dele.

**Pronto quando:** nenhuma referência a `auctionIncrement` sobra no web e no app (`grep`), e os
testes dos três repos passam.

## Etapa 4 — App: link "Ver detalhes do leilão" no modal do anúncio

**Tarefa:** "Leilão: link "Ver detalhes do leilão" no modal do anúncio (app)". **Repo:** gamo-app.

`components/market/AuctionDetailsCard.tsx` aparece dentro de
`components/ui/itemDetail/ItemDetailModalFrame.tsx` e `components/profile/UserKitDetailModal.tsx`,
mas não leva à página do leilão (`app/auction/[id].tsx`).

- Adicionar um botão ou link "Ver detalhes do leilão" no cartão, com a prop
  `onOpenAuction(auctionId)`.
- Nos dois modais, **fechar o modal antes de navegar**. Modal do React Native + `router.push`
  ao mesmo tempo trava a tela no iOS. Siga o padrão já usado no app (fecha, espera o
  `MODAL_SWAP_DELAY_MS` e navega para `/auction/[id]`).
- Texto novo em `locales/pt-BR.json` e `locales/en.json`.

**Testes:** em `AuctionDetailsCard.test.tsx`, o toque no link chama `onOpenAuction` com o id.
**Pronto quando:** `npx tsc --noEmit` e os testes passam.

## Etapa 5 — Web: teste da regra do "Editar leilão"

**Tarefa:** "Leilão: testar a regra de exibição do botão "Editar leilão"". **Repo:** gamo-web.

No app a regra já está em `utils/auctionDetail.ts` (`getAuctionViewState`) e testada. No web ela
está misturada na página `app/[locale]/(site)/auctions/[id]/page.tsx`.

- Extrair a regra para uma função pura em `lib/auctionViewState.ts`, espelhando a do app.
  Regras: o dono vê "Editar" só sem lances, e com lances a edição trava; o visitante logado em
  leilão ativo pode dar lance; quem não está logado ou chega antes do início não dá lance.
- A página passa a usar a função. O comportamento não muda.
- No app, conferir se a tela "Meus leilões" usa a mesma regra. Se tiver regra própria, extrair e
  testar também.

**Testes:** `lib/auctionViewState.test.ts` com os mesmos casos do teste do app.
**Pronto quando:** lint, build e testes passam.

## Etapa 6 — Web: teste da criação com "uma de cada região"

**Tarefa:** "Checklists: testar criação com "uma de cada região" no web". **Repo:** gamo-web.

- No teste do assistente de criação (`components/organisms/CollectionSets/CreateWizard/`,
  `CollectionSetCreateWizard`), adicionar um caso: ação "Tenho", 2 regiões marcadas e a opção
  "uma de cada região" ligada. O payload enviado tem `eachRegion: true`.
- Mais um caso: com 1 região, a opção não aparece e o payload não tem `eachRegion`.

**Pronto quando:** os testes passam. É só teste, sem mudança de comportamento.

## Etapa 7 — Admin: esconder parte do CPF/CNPJ e da chave Pix

**Tarefa:** "Admin: mascarar CPF e chave Pix nas listagens". **Repo:** gamo-admin.

Onde aparece completo hoje:
- `src/pages/users/detail.tsx` (CPF/CNPJ formatado e chave Pix);
- `src/pages/withdrawals/list.tsx` (chave Pix na tabela e no modal, com botão copiar).

Conferir também `users/TrustLevelCard.tsx`, `users/ImpersonationPanel.tsx` e
`referral/settings.tsx`.

- Criar `src/utils/maskPersonalData.ts`:
  - `maskDocument`: CPF `***.456.789-**`; CNPJ `12.***.***/0001-**`.
  - `maskPixKey`, conforme o tipo:
    - e-mail `ma***@gmail.com`;
    - telefone `(**) *****-1234`;
    - CPF/CNPJ pela regra acima;
    - chave aleatória mostra só os 4 primeiros e os 4 últimos.
- Mostrar mascarado por padrão, com um botão de olho "Mostrar". O botão **copiar** continua
  copiando o valor completo, porque o financeiro precisa dele para pagar o saque.
- Este passo é só na tela. O registro de quem abriu o dado é a tarefa "Admin: registrar quem viu
  CPF, Pix e endereço", da Onda 2. Deixe o botão "Mostrar" num componente único
  (`RevealableValue`), para a Onda 2 só chamar a API dentro dele.

**Testes:** `maskPersonalData.test.ts` com todos os tipos, mais um teste de componente:
mascarado por padrão, completo depois de "Mostrar".
**Revisão:** é tela que exibe dado pessoal, então rodar a revisão LGPD (`/lgpd-review` no Claude).
**Pronto quando:** testes e `tsc` do admin passam.

## Etapa 8 — Infra: assetlinks em `gamo.games` sem www (só preparar)

**Tarefa:** "Deep link Android: servir assetlinks.json em gamo.games sem www".
**Repo:** gamo-api (`deploy/Caddyfile`).

Conferido em 2026-11-27: `https://gamo.games/.well-known/assetlinks.json` responde **301** e o
`www` responde 200.

- No bloco `gamo.games { ... }` do `deploy/Caddyfile`, antes do `redir`, servir
  `/.well-known/assetlinks.json` e `/.well-known/apple-app-site-association` igual ao `www`:
  mesma origem, `reverse_proxy` para o `web` ou o mesmo `handle` usado no bloco `www.gamo.games`.
  O resto continua redirecionando.
- Commitar só o Caddyfile.
- **Não aplicar em produção.** O Mateus aplica seguindo o passo a passo do `AGENTS.md`
  (seção "Caddyfile": `scp` → `validate` → backup → `cat >` → `reload`).

**Pronto quando:** commit feito. Depois de aplicado, conferir que a URL sem www responde 200 com
`content-type: application/json`.

## Etapa 9 — Infra: remover a Vercel (só preparar)

**Tarefa:** "Infra: remover a integração da Vercel do gamo-web e gamo-admin".

- Apagar `gamo-web/vercel.json`. Conferir antes que nada no build da VPS o usa: o cache de
  `/_next/static` e o `apple-app-site-association` já são servidos pelo Next e pelo Caddy.
- Apagar `gamo-admin/vercel.json`. O admin sai pelo Cloudflare Workers, então conferir no repo
  como o Workers trata rotas da SPA, para não quebrar o F5 numa página interna.
- O Mateus desinstala a app da Vercel nos dois repositórios do GitHub.

**Pronto quando:** commits feitos, `pnpm build` do web e do admin passam.

---

## Fica com o Mateus (não é do Antigravity)

- **IGDB: ligar o Switch 2.** Pede migration de dados: o console Switch 2 hoje liga só à
  plataforma Switch (7), e não à 9900001. Fica para um plano próprio com o Claude, porque mexe em
  dado do catálogo em produção.
- **Certificado de origem na `api.gamo.games`**: troca de certificado em produção, com o Claude.
- Etapas 8 e 9: aplicar o Caddyfile e desinstalar a Vercel.
- Marcar no admin as tarefas concluídas, incluindo "Checklists: mostrar preço do "À venda"
  sempre em BRL", que já estava pronta.

## Quando terminar

Entregue ao Mateus:
1. a lista de commits por repo;
2. o que ficou de fora e por quê;
3. as pendências novas no formato da inclusão rápida do admin
   (`Título #tarefa !normal +site`).

O Claude confere tudo antes do push.
