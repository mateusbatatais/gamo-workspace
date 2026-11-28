# Plano — Onda 3A: Checklists, etapa 5 (2026-11-28)

> Plano para executar no Antigravity. Levantado no código pelo Claude em 2026-11-28.
> Tarefas de origem em **admin → Tarefas**:
> - #24 curtidas e comentários;
> - #25 lembrete de prazo;
> - #26 desafio do ano;
> - #29 checklists oficiais.
>
> Documentos: `gamo-api/docs/JOGATINA_ROADMAP.md` (Fase 2) e a seção "Checklists" de
> `gamo-web/gamo_functionality_map.md`.
> Decisões anteriores do dono (não perguntar de novo):
> - marcar Quero pelo checklist não exige telefone;
> - modo "uma de cada região";
> - feed agrupado (`SET_MARKED`);
> - sem "Querer todos";
> - a lista mantém a ordem da API.

## Antes de começar (obrigatório)

Valem as regras da Onda 1 (`docs/planos/2026-11-27-onda-1-rapidas.md` › "Antes de começar"):
- uma etapa por vez, com teste junto (api, web e app);
- commit seletivo, sem `--no-verify` e **sem push**;
- português nos textos, i18n em pt e en (web) e pt-BR e en (app);
- sem `any`;
- no app, nunca `.test.tsx` dentro de `app/`.

Mais estas:
- Migration Prisma **só adiciona**.
- **Mostre o desenho de cada etapa ao Mateus** e espere o ok. As decisões padrão abaixo são sugestões
  para ele confirmar.
- Tipo novo de notificação entra em `NOTIFICATION_TYPE_CATEGORY_MAP` (`notification.service.ts`) e em
  `TYPES_BY_CATEGORY` (`notificationInboxCategory.ts`). O teste `notification.inboxList.test.ts`
  confere os dois.

---

## Etapa 1 — Curtidas e comentários no checklist público

**Copiar o padrão das listas de jogos (GameList):**
- `GameListLike`;
- `Comment.gameListId` e `Mention.gameListId`;
- rotas em `list.routes.ts` (~29-31);
- `toggleLike` e `assertCommentableList` (`list.service.ts` ~177-217);
- notificação `GAME_LIST_COMMENT` (`comment.service.ts` ~224-249).

**Mudanças:**
1. **Banco:**
   - tabela `CollectionSetLike` (PK usuário + checklist, cascade);
   - `Comment.collectionSetId Int?` com índice;
   - `Mention.collectionSetId Int?`.
2. **API:**
   - `POST /collection-sets/:id/like`;
   - `GET /collection-sets/:id/comments` (login opcional);
   - `POST /collection-sets/:id/comments`.
   Valem as mesmas regras de quem pode ver a página pública (`getPublicSet`: checklist público +
   privacidade da coleção + bloqueio entre usuários). Checklist privado e oficial não recebem
   curtida nem comentário.
3. **Decisões padrão (confirmar):**
   - curtir dá XP como na lista (`LIKE_GIVEN`/`LIKE_RECEIVED`, sem XP em curtida própria, revertido
     ao descurtir);
   - comentário notifica o dono com o tipo novo `COLLECTION_SET_COMMENT` (categoria social);
     curtida não notifica;
   - quem está em shadowban não notifica ninguém (regra da Onda 2A);
   - checklist que volta a ser privado: curtidas e comentários ficam guardados, só somem da vista;
   - o card agrupado `SET_MARKED` **não** ganha curtida e comentário (fica só o `SET_SHARED`).
4. **Feed** (`feed.repository.ts`, ramo `setUnion` ~875-928):
   - trocar os `0`/`false` por contagens reais, como no ramo da lista (~854-856);
   - **aplicar `shadowbanSqlFilter` ao dono do checklist**, que hoje falta;
   - `feed.service.ts` (~733-746): levar `likesCount`, `commentsCount` e `likedByMe` no objeto
     `collectionSet`.
5. **Web:**
   - `FeedCollectionSetCard` ganha curtir e comentários, no modelo do `FeedListCard` (hooks como
     `useGameListLike` e `useListComments`);
   - a página pública (`PublicCollectionSetView`, ISR de 300 s) busca contagens e comentários no
     cliente.
6. **App:**
   - `FeedSetSharedItem` no modelo do `FeedListItem` (curtida otimista);
   - comentários na tela pública (`app/user/[slug]/checklists/[id].tsx`).
7. **Testes:**
   - API: visibilidade, curtir/descurtir com XP, comentário notifica o dono, shadowban, feed com
     contagens;
   - web e app: cards e página pública.

## Etapa 2 — Lembrete de prazo do checklist

O prazo já existe (`CollectionSet.deadline`). **O "Quero jogar" (`GamePlay.deadline`) fica fora**: não
há tela que grave esse prazo hoje (vira tarefa no roadmap).

1. **Decisões padrão (confirmar):**
   - avisar **3 dias antes** e **no dia seguinte ao prazo** (atrasado), uma vez cada, só em checklist
     ainda não completo;
   - aviso no app (in-app + push) e e-mail, respeitando a preferência "Lembretes" do usuário
     (`remindersApp`/`remindersEmail`);
   - **não** entra na cota diária de reengajamento: é prazo que a própria pessoa definiu;
   - horário de Brasília, rotina diária às 9h.
2. **Rotina nova em `gamo-api/src/jobs/`, agendada em `app.ts`:**
   - para não repetir, guardar uma chave que inclui o prazo (`set:<id>:<data-do-prazo>:3d` ou
     `:late`). Se a pessoa mudar o prazo, a chave muda e o aviso volta a valer;
   - usar o `EngagementEmailLog` com tipo novo e ajustar a limpeza dele para não apagar esses
     registros antes do tempo, ou guardar em `Notification.data`, como faz
     `mission-expiring-soon-reminder.ts`. Escolha um, justifique no desenho e teste.
3. **Notificação** tipo `CHECKLIST_DEADLINE` (categoria lembretes), com link para o checklist.
   Textos em i18n.
4. **Testes:**
   - 3 dias antes, atrasado, não repete, prazo mudado volta a avisar;
   - checklist completo não avisa;
   - preferência desligada não manda.

## Etapa 3 — Desafio do ano: zerar N jogos

**Decisão padrão (confirmar): o desafio é o checklist "Jogos que zerei no ano" (`GAME_FINISHED_YEAR`),
com uma meta.**
- **Banco:** `CollectionSet.goal Int?` (a meta N). Só faz sentido em `GAME_FINISHED_YEAR`.
- **O que conta:**
  - jogos distintos com `GamePlay` BEATEN ou COMPLETED e `finishedAt` dentro do ano;
  - DROPPED não conta;
  - rejogar o mesmo jogo conta uma vez.
- **Fonte da verdade: `GamePlay`.** O `UserGame.progress` continua como espelho antigo (gatilhos do
  banco); não migrar agora.
- **Recompensa (confirmar):** XP fixo (sugestão 500) uma única vez por ano ao bater a meta, com
  proteção contra marcar/desmarcar, no padrão `XPTransaction.metadata` de `collectionSet.xp.ts`.
  Mais um post no feed "Fulano completou o desafio do ano" se o checklist for público.
- **Web e app:**
  - criar o checklist do ano com o campo "Meta";
  - barra "N de M" no checklist;
  - aviso de parabéns ao bater a meta.
- **Fora (roadmap):** lembrete no meio do ano e eventos `GAME_COMPLETED`/`GAME_COMPLETED_100` no
  motor de missões.
- **Testes:** contagem por ano, distintos, DROPPED fora, XP uma vez só, desmarcar não dá XP de novo.

## Etapa 4 — Checklists oficiais

**Conteúdo: quem cadastra é o Mateus**, pelo admin (Catálogo → Checklists oficiais), começando por
"NES – lançamentos americanos" (sem os títulos só do Famicom) e "Nintendo 64 completo".

Antigravity:
1. Conferir que o fluxo do admin funciona de ponta a ponta: criar, pôr itens, publicar e ver em
   "Começar de um checklist oficial" no web e no app.
2. Ordem da lista de oficiais: hoje o primeiro por ordem alfabética aparece como "recomendado".
   Sugestão: campo `position Int?` no oficial, editável no admin. O primeiro da ordem é o
   recomendado. Confirmar com o Mateus.
3. Corrigir o que estiver quebrado no caminho.

---

## Quando terminar

Entregue ao Mateus:
1. commits por repositório, com o app pronto para OTA;
2. a ficha do catálogo de funcionalidades para curtidas/comentários, lembrete de prazo e desafio do
   ano;
3. se cabe na página `/features` do web;
4. pendências no formato da inclusão rápida, incluindo `Jogatina: prazo no "Quero jogar" (tela para
   gravar GamePlay.deadline) #tarefa !baixa +site +app`.

Rode o `/test-coverage-review` (ou o checklist da skill) no fim. O Claude confere antes do push.
