# Prompts — #359 (avatar único: aro dos stories, online e selo do City em todo lugar)

Para o Mateus colar no Antigravity, **um prompt por conversa, na ordem** (API → web → app). Cada
um termina com commit sem push. O Claude revisa antes do push.

## O que o Mateus pediu (2026-12-22)

1. No visualizador de stories, tocar no **nome** da pessoa leva ao perfil dela.
2. O **aro dos stories** (colorido = não visto, cinza = visto) faz parte do **componente de
   avatar**: aparece onde quer que a foto da pessoa apareça. Tocar num avatar com aro abre os
   stories dela. É o aro que diz "tem story".
3. A **bolinha verde de online** aparece em todo avatar de usuário, não só no chat. O **selo do
   City** também (ele já vem do próprio avatar; falta garantir que toda foto de usuário passe pelo
   componente).

## Decisões tomadas para o prompt (o Mateus pode mudar)

- Avatar **sem** story ativo: comportamento de hoje (vai ao perfil onde já ia; onde não era
  clicável, continua não sendo).
- Avatar **com** story: abre o visualizador. O perfil continua a um toque pelo nome ao lado ou pelo
  nome no cabeçalho do visualizador (igual ao Instagram).
- Aro aparece também para visitante deslogado (a faixa de stories já é pública); bolinha de online
  não (a API de presença exige login e respeita "esconder status").
- Sem aro nem clique de story: na própria faixa de stories (já tem o aro dela), no cabeçalho do
  visualizador, na edição de perfil/escolha de foto e em pilhas de avatares miniatura (< 24 px).
- Avatar de grupo do chat (`GroupAvatar`) não é de usuário: fica como está.

## O que já existe (conferido no código em 2026-12-22)

- **API**: `gamo-api/src/modules/stories/stories.service.ts` › `getStoriesTray` (regras de
  visibilidade: story não apagado e não expirado, moderado ou do próprio, conta não bloqueada,
  shadowban, bloqueio entre usuários; `hasUnseen` por `StoryView`; LIMIT 30). Presença em lote:
  `gamo-api/src/modules/presence/` (`GET /api/presence?ids=`, máx. 100, só logado). Índice
  `Story(userId, expiresAt)` já existe.
- **Web**: `components/atoms/Avatar/Avatar.tsx` já desenha selo do City e bolinha (`isOnline`),
  mas a bolinha só aparece via `components/molecules/PresenceAvatar` (usado em 5 telas). `<Avatar>`
  é usado em ~46 arquivos e há ~43 lugares que desenham `profileImage` com `<img>/<Image>` direto.
  Aro só existe em `components/organisms/Stories/StoriesTray.tsx` (classes `story-ring-unseen`,
  `story-ring-spin`). `StoryViewer` só é montado dentro do `StoriesTray`. Presença em lote:
  `hooks/usePresence.ts`. Stories: `hooks/useStories.ts`.
- **App**: `components/ui/UserAvatar.tsx` já tem selo do City e bolinha (`userId` opcional), mas
  só 9 dos 39 usos passam `userId`; ~10 lugares desenham a foto com `Image` direto. Aro em
  `components/stories/StoryAvatarRing.tsx` (tamanho fixo 65). `StoryViewerModal` só é montado em
  `components/stories/StoriesSection.tsx`. Perfil: `/user/[slug]` (web e app).

---

## Prompt 1 — API: quem tem story ativo, em lote

```
Monorepo Gamo. Leia AGENTS.md da raiz e gamo-api/AGENTS.md antes de tudo, e
docs/planos/2026-12-22-prompt-avatar-stories-online.md inteiro (pedido, decisões e o que já
existe). Responda e comente em português; código em inglês. Nunca use `any`. Nunca pule hooks
do git (nada de --no-verify). Commit seletivo (git add <arquivo>, nunca -A): outras conversas
mexem nos mesmos repos. Não faça push.

Tarefa (#359, etapa 1): endpoint em lote que diz quais usuários têm story ativo, para o avatar
mostrar o aro em qualquer tela.

GET /api/stories/active?ids=1,2,3  (optionalAuthMiddleware, igual a /stories/tray)
→ { users: [{ id: number, slug: string, hasUnseen: boolean }] }  só os que têm story visível.

Regras:
1. Exatamente as MESMAS regras de visibilidade de getStoriesTray em
   gamo-api/src/modules/stories/stories.service.ts (deletedAt, expiresAt, moderado ou do próprio,
   conta bloqueada/blockedUntil, shadowbanSqlFilter, bloqueio entre usuários via
   getBlockedUserIds). Extraia as condições comuns para uma função/fragmento SQL compartilhado
   pelas duas consultas — não copie e cole (regra "sem lógica duplicada").
2. hasUnseen igual à faixa (false para o próprio viewer; visitante sem login = true).
3. Validação com zod no stories.schema.ts: ids inteiros positivos, sem repetidos, no máximo 100
   (mesmo limite de MAX_PRESENCE_IDS em presence.service.ts; reaproveite o padrão de
   presence.schema.ts). Mais de 100 → 400.
4. UMA consulta para o lote inteiro (nada de uma consulta por id). Use o índice
   Story(userId, expiresAt) que já existe; confira com EXPLAIN no banco local.
5. Rate limit: siga o padrão das rotas públicas de leitura do módulo (veja como o anti-scraping
   trata rotas em lote; se houver limitador de leitura, aplique).
6. Rota declarada ANTES de "/:id" no stories.routes.ts para não colidir.
7. Controller fino, lógica no service (regra do AGENTS).

Testes (Vitest, em src/modules/stories/__tests__/): devolve só quem tem story ativo; ignora
expirado, apagado, não moderado de outro, usuário bloqueado pela conta, shadowbanned (para quem
não é o próprio) e bloqueio nas duas direções; hasUnseen muda depois de StoryView; o próprio
viewer vem com hasUnseen false; > 100 ids → 400; ids inválidos → 400; visitante funciona.

Documente o endpoint onde os outros de stories estão documentados (docs/ da API e o mapa de
funcionalidades se ele lista rotas). Rode lint, tsc e os testes do módulo. Rode
/test-coverage-review. Commit no gamo-api: "feat(stories): endpoint em lote de story ativo
(#359)". Sem push. No fim, me diga o formato exato da resposta para eu passar à etapa 2.
```

---

## Prompt 2 — Web: avatar com aro, online e abrir story de qualquer lugar

```
Monorepo Gamo. Leia AGENTS.md da raiz e gamo-web/AGENTS.md antes de tudo, e
docs/planos/2026-12-22-prompt-avatar-stories-online.md inteiro. Responda e comente em português;
código em inglês. Nunca use `any`. Cores só do preset do Tailwind do projeto (cor fora da paleta
= pare e me pergunte). Textos visíveis por i18n (next-intl, pt/en/es). Nunca pule hooks do git.
Commit seletivo (git add <arquivo>). Não faça push. A etapa 1 (GET /api/stories/active?ids=,
resposta { users: [{ id, slug, hasUnseen }] }) já está commitada no gamo-api.

Tarefa (#359, etapa 2, só gamo-web):

A. Nome no visualizador leva ao perfil
   Em components/organisms/Stories/StoryViewer.tsx, no cabeçalho, o nome (e a foto) viram link
   para /user/[slug] da pessoa (use o Link com locale do projeto). Ao clicar, fecha o visualizador
   e navega. O link não pode disparar o "toque para avançar/voltar" nem o arrastar
   (data-story-no-drag já existe no header; confira o useStorySwipe).

B. Status de story em lote (hook)
   Crie hooks/useStoryStatus.ts no MESMO padrão de hooks/usePresence.ts (cada avatar pede o seu
   id; os pedidos da tela juntam numa chamada só, máx. 100, janela curta). Para não duplicar a
   lógica do lote, extraia o "juntador" de usePresence para uma função genérica reaproveitada
   pelos dois hooks (mantenha os testes de usePresence passando). Cache por usuário
   (["stories","active",id]); staleTime de 60 s. Funciona sem login (a rota aceita visitante).
   Quando a pessoa vê um story (mutação de view em useStories) ou publica/apaga o seu, atualize
   esse cache (aro colorido → cinza; aro aparece/some no próprio avatar).

C. Visualizador global
   Hoje o StoryViewer só é montado dentro do StoriesTray. Crie um provider (ex.:
   contexts/StoryViewerContext.tsx, montado no layout do (site)) com openStories(slug, owners?)
   que monta UM StoryViewer para o site inteiro. O StoriesTray passa a usar esse provider (nada
   de dois visualizadores). Aberto a partir de um avatar solto, a lista de "owners" é só aquela
   pessoa (ou a faixa, se ela estiver lá — decida o mais simples e me conte).

D. O avatar vira o lugar único
   - Avatar (components/atoms/Avatar) ganha a aparência do aro: prop `storyRing?: "unseen" |
     "seen"`, desenhado em volta da foto, com as mesmas classes/animação do StoriesTray
     (story-ring-unseen, story-ring-spin, respeitando prefers-reduced-motion — mova o
     usePrefersReducedMotion para hooks/ e reaproveite). Espessura proporcional ao tamanho
     (xs..xl). A bolinha de online e o selo do City continuam onde estão, por cima do aro.
   - Transforme PresenceAvatar em UserAvatar (molecule) — ou renomeie e mantenha um reexport
     temporário — que recebe userId (e slug) e junta: online (useIsOnline), aro
     (useStoryStatus) e clique. Com story ativo: o avatar vira botão que chama openStories(slug)
     e faz preventDefault + stopPropagation (muitos avatares estão dentro de <Link> de perfil ou
     de card). Sem story: não intercepta nada (fica como hoje). aria-label do botão:
     "Ver stories de {nome}".
   - Props para desligar: `showStoryRing={false}` (faixa de stories, cabeçalho do visualizador,
     edição de perfil/escolha de foto) e avatares < 24 px sem aro.

E. Migrar todas as fotos de usuário
   Procure todo lugar que desenha foto de USUÁRIO: `<Avatar` com profileImage/avatar de pessoa
   (~46 arquivos) e `<img>`/`<Image>` com profileImage direto (~43 ocorrências; rode
   `grep -rn "profileImage" components app --include=*.tsx`). Troque pelo UserAvatar passando
   userId e slug. Onde o dado não traz o id do usuário, confira se a API já manda; se não manda,
   anote a tela e o endpoint num resumo no fim (NÃO mexa na API nesta etapa). Não mexa em
   GroupAvatar nem em logo de loja/marca. Mantenha tamanhos e layout de cada tela iguais.

F. Testes (Vitest + Testing Library)
   - useStoryStatus: junta pedidos, respeita 100 por chamada, atualiza após ver story.
   - Avatar: desenha aro unseen/seen; sem animação com reduced motion; selo City e bolinha
     continuam.
   - UserAvatar: com story, clique abre o visualizador e NÃO navega o Link pai; sem story, o
     clique segue para o Link.
   - StoryViewer: nome é link para /user/[slug] e fecha o visualizador.
   Atualize StoriesTray.test.tsx / StoryViewer.test.tsx se mudarem. Storybook do Avatar: casos
   com aro.

G. Fechamento
   pnpm lint, tsc e testes. Rode /test-coverage-review e /lgpd-review (online aparece em mais
   telas: conferir que "esconder status" e bloqueio continuam valendo). Atualize
   gamo_functionality_map.md (stories e perfil). Commits no gamo-web, em partes que passem
   sozinhas no pre-commit: (1) hook + provider + avatar; (2) migração das telas. Mensagens
   "feat(avatar): ... (#359)". Sem push. No fim: lista das telas migradas e das que ficaram
   sem userId (com o endpoint que falta mandar o id).
```

---

## Prompt 2b — Web: correções depois da revisão (suíte completa)

Revisão do Claude (2026-12-22): tsc ok; suíte completa do Vitest com 23 falhas em 14 arquivos,
todas da etapa 2. Causas: UserAvatar puxa o StoryViewer inteiro pelo contexto (6 arquivos nem
carregam e o visualizador entra no bundle de todas as páginas); testes sem QueryClient/Auth/intl;
useStories passou a usar useAuth. Ajustes extras: Avatar sem matchMedia por instância; TopicCard
com botão dentro de botão.

```
Monorepo Gamo. Leia AGENTS.md da raiz e gamo-web/AGENTS.md, e
docs/planos/2026-12-22-prompt-avatar-stories-online.md. Responda e comente em português; código
em inglês. Nunca use `any`. Nunca pule hooks do git. Commit seletivo (git add <arquivo>). Não
faça push. Contexto: a etapa 2 da #359 (commits e7dc75d8 e 5454efdb no gamo-web) passou no
tsc, mas a suíte COMPLETA do Vitest tem 23 testes falhando em 14 arquivos, todos causados por
ela. Não mexa no gamo-app (outra conversa está nele).

1. Visualizador carregado só quando abre (causa de 6 arquivos que nem carregam: "Cannot find
   module .../next-intl/.../next/navigation" em ChatComposer, GroupAddMemberDialog,
   SuggestedUsersSection, CommentInput, OnboardingSocialStep e ReferralInvite).
   Hoje UserAvatar → contexts/StoryViewerContext.tsx → StoryViewer → Link de @/i18n/navigation,
   então TODO componente com avatar puxa o visualizador inteiro (também pesa no bundle de
   todas as páginas). Separe:
   - um arquivo leve só com o contexto, o tipo e o hook useStoryViewer (sem importar
     StoryViewer), que é o que o UserAvatar importa;
   - o StoryViewerProvider monta o StoryViewer com next/dynamic (ssr: false), só quando
     `viewer` não é null.
   Comportamento igual ao de hoje (StoriesTray e avatares soltos usam o mesmo provider).

2. Testes que montam avatar sem providers:
   ChatWindow.test.tsx, ChatWindow.groups.test.tsx, GroupInfoPanel.test.tsx,
   ReputationSection.test.tsx ("No QueryClient set"), ActivityRankingSection.test.tsx,
   WeeklyRankingStatus.test.tsx ("useAuth must be used within AuthProvider"),
   LandingFeaturedPost.test.tsx (sem NextIntlClientProvider).
   Nos testes que não são sobre o avatar, faça o mesmo que já fez nos 14 da etapa 2 (mock de
   UserAvatar desenhando o Avatar simples). Não mude o componente de produção para "passar no
   teste". Em ChatWindow.groups.test.tsx confira por que "bom dia" sumiu antes de mockar: se
   for só o avatar quebrando a renderização, o mock resolve.

3. hooks/useStories.test.tsx: o hook agora usa useAuth (atualização do cache do aro).
   Envolva com AuthProvider mockado no teste e mantenha as asserções de hoje; acrescente uma
   asserção de que ver um story atualiza ["stories","active",id].

4. Ajustes da revisão:
   a. components/atoms/Avatar/Avatar.tsx: tirar o usePrefersReducedMotion de dentro do Avatar
      (cada avatar do site registra um matchMedia; no feed são centenas). Resolva a animação
      só no CSS (variante motion-safe: do Tailwind ou @media (prefers-reduced-motion) na
      classe story-ring-spin) e veja se o Avatar ainda precisa de "use client". Os testes de
      reduced motion passam a conferir a classe, não o hook.
   b. components/molecules/TopicCard/TopicCard.tsx: o card inteiro é <button> e o avatar com
      story vira outro <button> dentro dele (HTML inválido, aviso do React). Passe
      showStoryRing={false} nesse card (é o caminho mais simples) ou reorganize o clique.

5. Fechamento: rode a suíte COMPLETA do Vitest (não só os arquivos alterados) e o tsc
   --noEmit. Se sobrar alguma falha, rode o mesmo teste no commit 28b0a9c2 (antes da #359)
   para provar se é anterior; só pode sobrar o que já falhava antes, e me diga quais.
   Commit no gamo-web: "fix(avatar): visualizador sob demanda e testes da suíte (#359)".
   Sem push.
```

---

## Prompt 3 — App: o mesmo no UserAvatar

```
Monorepo Gamo. Leia AGENTS.md da raiz e gamo-app/AGENTS.md antes de tudo, e
docs/planos/2026-12-22-prompt-avatar-stories-online.md inteiro. Responda e comente em português;
código em inglês. Nunca use `any`. Textos por i18n (pt/en/es). Nunca crie .test.tsx dentro de
gamo-app/app/ (testes ficam em __tests__ ou ao lado do componente em components/). Nunca pule
hooks do git. Commit seletivo. Não faça push. Etapas 1 (API GET /api/stories/active?ids=) e 2
(web) já estão commitadas: use o gamo-web como referência de comportamento.

Tarefa (#359, etapa 3, só gamo-app):

A. Nome no visualizador leva ao perfil
   Em components/stories/StoryViewerModal.tsx, cabeçalho: nome e foto tocáveis → fecha o modal e
   router.push(`/user/${slug}`). Cuidado com a navegação logo depois de fechar um Modal do RN
   (veja o que o projeto já faz para isso; há nota de "RN Modal + navegação"). O toque não pode
   disparar avançar/voltar nem o gesto de deslizar.

B. Status de story em lote
   hooks/useStoryStatus.ts no mesmo padrão do hooks/usePresence.ts do app (lote, máx. 100,
   staleTime 60 s), extraindo o juntador comum para não duplicar. Atualizar o cache ao ver,
   publicar ou apagar story (useStories / mutações do app).

C. Visualizador global
   StoryViewerModal hoje só vive no StoriesSection. Crie um provider/store (veja se o projeto usa
   context ou stores/ para isso e siga) montado no layout raiz, com openStories(slug), e faça o
   StoriesSection usar o mesmo. Um modal só no app.

D. UserAvatar vira o lugar único
   - StoryAvatarRing aceita qualquer tamanho (hoje fixo em 65/60): espessura e folga
     proporcionais ao `size`. UserAvatar ganha o aro quando a pessoa tem story ativo, com selo do
     City e bolinha de online por cima, como hoje.
   - Toque: com story → openStories(slug); sem story → comportamento atual (onPress ou perfil).
     accessibilityLabel "Ver stories de {nome}" quando abrir story.
   - Prop para desligar o aro (faixa de stories, cabeçalho do visualizador, AvatarPicker/edição
     de perfil) e nada de aro abaixo de 24 px.
   - Gesture-handler dentro de Modal: se algum avatar estiver dentro de Modal, confira que o
     toque funciona (há nota de bug conhecido no projeto).

E. Migrar todas as fotos de usuário
   Os 39 usos de <UserAvatar> passam userId (hoje só 9 passam) e slug; os ~10 lugares que
   desenham a foto com <Image> direto (`grep -rnE "profileImage|avatarUrl" app components
   --include=*.tsx`) passam a usar UserAvatar. Sem mexer na API: onde faltar o id, anote. Não
   mexer em GroupAvatar. Layout igual ao de hoje.

F. Testes (Jest): useStoryStatus (lote e cache), UserAvatar (aro, toque abre story, sem story vai
   ao perfil, presença continua — ajuste UserAvatar.presence.test.tsx), StoryAvatarRing em
   tamanhos diferentes, StoryViewerModal (nome leva ao perfil). Ajuste StoriesSection.test.tsx e
   StoryViewerModal.test.tsx.

G. Fechamento
   lint, tsc e testes do app. /test-coverage-review e /lgpd-review. Atualize
   gamo_app_feature_map.md. Commits no gamo-app em partes que passem sozinhas no pre-commit,
   "feat(avatar): ... (#359)". Sem push. Diga se dá para ir por OTA (só JS) ou se precisa de
   build. No fim: telas migradas e telas sem userId.
```

---

## Depois das 3 etapas (o Claude faz na revisão)

- Revisar os três repos antes do push; conferir que nenhum avatar dentro de link ficou
  "engolindo" o clique para o perfil quando a pessoa não tem story.
- Atualizar a ficha de Stories no catálogo de funcionalidades
  (`node tools/gamo-admin.mjs features ...`) e concluir a #359.
