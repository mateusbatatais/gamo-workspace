# Feed: conversas que voltam a subir + "Tópico quente"

> Plano, sem código. Substitui a pontuação sugerida pelo GPT por um modelo que encaixa no feed atual (UNION de 11 tipos ordenado por data, paginação por cursor de data).

## 1. Decisões

| Pergunta | Decisão | Por quê |
|---|---|---|
| Vale em que feed? | **Global e "quem eu sigo"**. Perfil (`userSlug`) continua cronológico. | É a mesma coluna nos dois, sem custo extra. No perfil, o dono quer ver a própria linha do tempo. |
| Quanto um post antigo sobe? | **Volta como se tivesse 1/4 da idade** (ver §2). | Um post de 3 dias com comentário novo aparece entre os posts de ~18 h. Com o volume atual de posts, isso é perto do topo, mas nunca acima do que acabou de sair. |
| Quem movimenta? | Comentário ou resposta **de outra pessoa**, aprovado, de conta sem shadowban nem moderação. | Curtida, edição e o autor respondendo no próprio post não contam. |
| Selo | **Início: 5 comentários de 3 pessoas (fora o autor) em 6 h**, com ajuste depois de medir (etapa 0). | O critério do GPT é razoável, mas pode ser raro demais para o volume do Gamo. Os números ficam num arquivo de configuração. |
| Tipos além de post | **Primeira versão: só publicações.** Listas, checklists e fotos de evento ficam como tarefa. | Eles têm comentários em outras tabelas (`gameListId`, `gamingEventId`). Estender depois é a mesma lógica. |
| Post fixado | Intocado. | Já é tratado fora da paginação. |

## 2. Ordenação: "empurrão com freio"

Coluna nova `FeedPost.rankedAt` (data). Começa igual a `createdAt`.

Quando entra um comentário que conta:

```
rankedAt = max(rankedAt, createdAt + FATOR × (horaDoComentário − createdAt))
```

com `FATOR = 0,75` (o post "recupera" 75% da idade; equivale a k = 0,25 da conversa anterior).

| Idade do post quando recebe o comentário | Passa a ordenar como um post de |
|---|---|
| 2 h | 30 min |
| 1 dia | 6 h |
| 3 dias | 18 h |
| 7 dias | 42 h |
| 30 dias | 7,5 dias (na prática não sobe) |

Propriedades:
- **Ninguém domina o topo.** Mesmo com comentários sem parar, o post fica "1/4 da idade atrás" e esse atraso cresce a cada hora. Publicação nova sempre passa na frente.
- **Parou a conversa, o post afunda sozinho**, sem job nem recálculo: o `rankedAt` só não avança mais.
- **Só aumenta.** Isso protege a paginação (§4).
- Contas: um `UPDATE ... SET "rankedAt" = GREATEST(...)` por comentário. Nada pesado no processo da API.

Exclusão de comentário **não desfaz** o empurrão. Aceitável: spam já é contido pelo limite de 20/min, pela moderação e pelo shadowban. Vai documentado.

## 3. Selo "Tópico quente"

- **Calculado na leitura, sem guardar nada.** Uma consulta agrupada só com os ids dos posts da página (sem N+1): número de comentários e de pessoas distintas nas últimas 6 h, contando só:
  - comentários de quem não é o autor;
  - comentários com `moderated = true`;
  - autores sem `shadowbannedAt` e sem `deletedAt`.
- Isso torna os comentários excluídos automáticos (são apagados de verdade), e o selo some sozinho quando a janela passa.
- Resposta da API: campo novo `post.hotTopic: { recentComments: number } | null`. Apps antigos ignoram.
- Visual: etiqueta pequena "🔥 Tópico quente" ao lado da data, cor de destaque do Gamo, sem fundo chamativo (não pode parecer fixado). Texto por i18n.
- A data do cartão continua sendo `createdAt` ("há 3 dias").

## 4. Paginação (compatível com app antigo)

- No UNION, cada tipo ganha uma coluna `sortAt`: `p."rankedAt"` nas publicações e `createdAt` (ou o campo de hoje) nos demais. `ORDER BY "sortAt" DESC`, e o filtro do cursor passa a ser `sortAt < cursor`.
- `nextCursor` vira o `sortAt` do último item. **Continua sendo uma data em texto**, então versões antigas do app, que só devolvem o texto, seguem funcionando.
- Não há repetição: um post que recebe comentário durante a rolagem só sobe, para uma parte já vista. No máximo ele "pula" uma página que o usuário ainda não viu e aparece no topo ao atualizar.
- `createdAt` da resposta segue sendo a data original. Hoje o service usa `createdAt` para exibir **e** para o cursor; isso será separado.

## 5. Onde é disparado

| Momento | Onde | Regra |
|---|---|---|
| Comentário ou resposta criado | `commentService.createComment` (as respostas herdam `feedPostId` do pai) | Empurra se for válido (§1). |
| Comentário aprovado pela moderação | `adminService.moderateComment` e aprovação em lote (`admin.service.ts` ~6112) | Empurra usando a hora da aprovação. |
| Edição, curtida, exclusão | — | Não faz nada. |

## 6. Arquivos

**gamo-api**
- `prisma/schema.prisma`: `FeedPost.rankedAt` + `@@index([rankedAt])`; `Comment` `@@index([feedPostId, createdAt])`. Esse índice falta hoje e já deixa o `commentsCount` lento.
- Migration: cria a coluna e preenche com `createdAt` aplicando a regra aos comentários válidos já existentes (só SQL, sem JS), para o efeito valer desde o primeiro dia.
- `src/modules/feed/feedRanking.config.ts` (novo): `BUMP_FACTOR`, `HOT_WINDOW_HOURS`, `HOT_MIN_COMMENTS`, `HOT_MIN_USERS`.
- `src/modules/feed/feedRanking.service.ts` (novo): `bumpPostForComment(...)` e `getHotTopics(postIds)`.
- `feed.repository.ts`: `sortAt` nos unions, ORDER e cursor.
- `feed.service.ts`: `nextCursor` por `sortAt`, inclusão do `hotTopic`. Também em `getPostById`, para a página do post mostrar o selo.
- `comment.service.ts`, `admin.service.ts`: chamada ao empurrão.

**gamo-web**: [FeedPostCard.tsx](file:///c:/Users/Mateus/projetos/gamo/gamo-web/components/organisms/Feed/FeedPostCard/FeedPostCard.tsx) (selo), tipo do post e i18n. `useFeed` não muda.

**gamo-app**: [FeedPostCard.tsx](file:///c:/Users/Mateus/projetos/gamo/gamo-app/components/feed/FeedPostCard.tsx) (selo), tipo e i18n. Vai por OTA.

## 7. Testes (para o `/test-coverage-review`)

- Comentário de outra pessoa sobe o post; do autor, não; curtida, não; edição, não.
- Resposta sobe igual a um comentário principal.
- Comentário pendente de moderação não sobe; sobe ao ser aprovado.
- Comentarista em shadowban não sobe o post nem conta para o selo.
- `rankedAt` nunca diminui; com comentário constante, um post novo sempre passa na frente.
- Selo: aparece com 5 comentários de 3 pessoas; não aparece com 2 pessoas ou com comentários do autor; some depois de 6 h.
- Paginação: sem item repetido entre páginas quando um post sobe no meio; cursor antigo (data) aceito.
- Data exibida igual a `createdAt` mesmo depois de subir.
- Perfil continua cronológico.

## 8. Etapas

0. **Medir (só leitura no banco, com seu ok):** posts por dia nos últimos 30 dias, e quantos posts teriam ganhado o selo com 5/3/6h e com 4/3/6h. Ajusto os números antes de começar.
1. API: migration + config + empurrão + ordenação + selo + testes → staging (`./staging.sh api`).
2. Web e app: selo → staging, conferir no feed global com as contas `teste*`.
3. Produção: push da API (a migration roda ao subir), depois web, depois OTA do app.
4. Depois de ~2 semanas: revisar `BUMP_FACTOR` e o critério do selo com dados reais.

## 9. Pendências para Tarefas (colar na inclusão rápida)

- `Feed: revisar fator de subida e critério do Tópico quente após 2 semanas #tarefa !normal +api`

> **Atualização (2026-12-29, #283):** listas (`GameList.rankedAt`) e checklists públicos não oficiais (`CollectionSet.rankedAt`) passaram a subir no feed ranqueado com comentários/respostas aprovados de terceiros (mesmo fator de `FeedPost`, data base `COALESCE("sharedAt", "createdAt")`, colunas opcionais sem backfill/índice, `sortAt` e cursor com `GREATEST(COALESCE("sharedAt", "createdAt"), "rankedAt")`, perfil continua cronológico). Foto de evento permanece fora do escopo por não ter comentários próprios.

Ficha do catálogo de funcionalidades: entregue junto com a implementação.
