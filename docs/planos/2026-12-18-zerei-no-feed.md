# Plano — "Zerei" no feed e checklist com curtir/comentar (#342)

Data: 2026-12-18. Executor: Antigravity (ou Copilot). Revisão: Claude.

## Decisões do Mateus (2026-12-18)

- **A.** No modal de terminar, a chave "Postar no feed" lembra a última escolha da pessoa; na
  primeira vez vem **desmarcada**.
- **B.** O post do dia das marcações de checklist continua **automático** (como hoje); só ganha
  curtir e comentar.
- **C.** Entra o post novo "**Completei o checklist**" (100%).

## O que já existe (não refazer)

- `GamePlay.shareToFeed` (gamo-api `prisma/schema.prisma`, `gamePlay.schema.ts`, `gamePlay.service.ts`
  — `upsert` já guarda e herda o valor anterior: `input.shareToFeed ?? previous?.shareToFeed ?? false`).
- Ramo do feed `gamePlayUnion` em `gamo-api/src/modules/feed/feed.repository.ts` (tipo `GAME`, ação
  `BEATEN`, id `play-<id>`), hoje com `likesCount`/`commentsCount` = 0 e `isLiked` = false.
- Cards: web `components/organisms/Feed/FeedActivityItem/FeedActivityItem.tsx`; app
  `components/feed/FeedGameBeatenItem.tsx`. **Nenhum cliente envia `shareToFeed: true` hoje.**
- Modal de terminar: web `components/organisms/GameJourney/GameJourneySheet.tsx` (modo `finish`;
  aberto por `CollectionSetChecklist`, `MissingTimeCard`, `HomePlayingNowCompact`, `PlayingNowSection`,
  `PublicGameDetailModal`, `SimpleGameForm`); app `components/gamePlay/GameFinishSheet.tsx` (aberto em
  `app/add-item/game.tsx`, `app/checklists/[id].tsx`, `app/game-time-pending.tsx`, `PlayingNowSection`).
- Checklist: `checklistMarksUnion` (tipo `SET_MARK`, id `<setId>-<AAAAMMDD>`, um post por checklist por
  dia) e `yearChallengeUnion` (`YEAR_CHALLENGE`), ambos com contadores 0. O `setUnion` (checklist
  compartilhado) já usa `CollectionSetLike` + `Comment.collectionSetId` — **modelo a copiar**.
- Listas: `GameListLike`, `Comment.gameListId`, `POST /lists/:id/like` — o mesmo padrão.

## Etapa 1 — Postar que terminou (API + web + app)

**API**
1. `GamePlay` ganha `shareCaption String? @db.VarChar(280)` (legenda pública opcional; a `note` da
   jornada continua particular e **nunca** vai ao feed) e `sharedAt DateTime?` (data do post: gravada
   quando `shareToFeed` passa de false → true; ordenação do feed usa `COALESCE(sharedAt, finishedAt)`).
   Migration Prisma.
2. `gamePlayInput` aceita `shareCaption` (trim, até 280, vazio → null). Moderação de texto igual à dos
   comentários/posts (procure o serviço usado em `comment.service`/`feed.service` e reutilize).
3. Curtidas/comentários: model `GamePlayLike { userId, gamePlayId, createdAt, @@id([userId, gamePlayId]) }`
   com `onDelete: Cascade`; `Comment.gamePlayId Int?` + relação + índice. Rotas `POST /plays/:id/like`
   (toggle, só se o post está visível para quem curte) e comentários pelo mesmo módulo `comment`
   (estenda o schema/repository como foi feito para `gameListId`/`collectionSetId`; respeite
   shadowban, bloqueio e moderação exatamente como no `setUnion`).
4. `gamePlayUnion`: contadores e `isLiked` reais (copie as subconsultas do `setUnion`),
   `content` = `shareCaption`, horas e "como terminou" no que o card já mostra.
5. Notificação ao dono por curtida/comentário: siga o que as listas fazem hoje (se listas não
   notificam curtida, não notifique curtida aqui; comentário segue o padrão de comentário).
6. Ao apagar o `GamePlay` ou voltar o status para não concluído, o post some (o filtro já exige
   BEATEN/COMPLETED); curtidas/comentários caem em cascata só quando o `GamePlay` é apagado.
7. Exclusão de conta/anonimização: incluir `GamePlayLike` e comentários com `gamePlayId` onde os de
   lista são tratados (`user.repository.ts` anonymizeUser). Rodar `/lgpd-review` (legenda = texto
   público novo).

**Web e app**
8. Modal de terminar (só no modo `finish`): chave "Postar no feed que terminei" + campo "Escreva algo
   (opcional)" que só aparece com a chave ligada. Valor inicial = `shareToFeed` da jornada anterior
   desse jogo se houver; senão a última escolha da pessoa (guardar localmente: `localStorage` no web,
   store persistido no app); primeira vez = desligado. Avisar abaixo, pequeno: "Aparece para quem pode
   ver sua coleção".
9. Ao salvar com a chave ligada: toast "Publicado no feed" com link para o post (ou o perfil).
10. Card do feed (web `FeedActivityItem`, app `FeedGameBeatenItem`): botão curtir e comentar iguais
    aos do card de lista; legenda acima da capa. Abrir comentários pelo mesmo componente das listas.
11. Hooks novos só em `hooks/` (web) e no padrão do app; nada de `fetch` em componente; i18n pt/en.

## Etapa 2 — Checklist: curtir/comentar e "Completei" (API + web + app)

1. `SET_MARK` e `YEAR_CHALLENGE`: contadores, `isLiked` e comentários passam a ser os do **próprio
   checklist** (`CollectionSetLike` / `Comment.collectionSetId`, mesmas subconsultas do `setUnion`).
   Assim curtir o post do dia curte o checklist (é a decisão mais simples e não cria tabela por dia).
   O card mostra o total do checklist; deixe isso claro no código.
2. "Completei o checklist": `CollectionSet.completedAt DateTime?` gravado **uma vez** quando o
   checklist chega a 100% (mesmo princípio de `goalCompletedAt`: desmarcar/remarcar não duplica).
   Avaliar no ponto em que a marcação já recalcula o resumo do checklist (procure onde o resumo
   `owned/total` é montado depois de marcar em `collectionSet.actions.ts`/`collectionSet.service.ts`);
   **não** varrer todos os checklists nem carregar universo grande à toa (regra do monorepo: trabalho
   pesado fora do processo da API). Checklist com 0 itens nunca completa. Oficiais (`isOfficial`)
   não geram post. `GAME_FINISHED_YEAR` com meta já tem o `YEAR_CHALLENGE`: não gerar os dois.
3. Ramo novo `setCompletedUnion` (tipo `SET_COMPLETED`), mesma privacidade do `setUnion`
   (visibilidade PUBLIC + regra de coleção + bloqueio + shadowban), curtidas/comentários do checklist.
   Clientes antigos: só incluir o ramo com o cabeçalho de recurso (`X-Client-Features`, como
   `checklistMarks`) — adicione `checklistCompleted`.
4. Cards web/app para `SET_COMPLETED` (título do checklist, "N de N", capa dos primeiros itens se já
   houver helper) e curtir/comentar nos cards `SET_MARK`/`YEAR_CHALLENGE`.
5. Backfill: **não** criar posts retroativos (só vale do deploy em diante).

## Regras

- Português nos comentários/docs, inglês no código; sem `any`; i18n pt e en.
- Testes: API (Vitest) para o union com contadores, toggle de like (visibilidade/bloqueio), legenda
  moderada, `completedAt` gravado 1x; web (Vitest) modal com a chave e lembrança da escolha, card com
  curtir; app (Jest) idem. Rodar `/test-coverage-review` e `/lgpd-review`.
- Commits pequenos e seletivos (outras ferramentas trabalham na mesma pasta: nunca `git add -A`).
  **Sem push.** Atualizar `gamo_api_map.md`, `gamo_functionality_map.md`, `gamo_app_feature_map.md`
  e avaliar a página `/features`.
- Ordem de publicação: API → web → app (OTA). O app só manda `checklistCompleted` depois da API no ar.
