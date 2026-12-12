# Plano: séries passam a vir só do IGDB (2026-12-11)

> Tarefa no admin: **#310**. Escrito para o Antigravity, mas o **Claude executou as Etapas 1 a 3 e
> parte da 4 em 2026-12-11** (o Antigravity estava sem cota). Ver "Andamento" no fim.

## Decisão do Mateus

Séries vêm **só do IGDB**. A RAWG deixa de ser fonte de série.
**Ajuste de 2026-12-11 (Claude, com dados reais):** só com `collections` sumiriam Star Wars, Batman,
Dragon Ball e Marvel, que no IGDB são **franquias**. Então: jogo sem coleção usa a **franquia**;
franquia com o mesmo nome de uma coleção (ou com a maioria dos jogos numa coleção) segue a coleção, e
coleções repetidas de mesmo nome viram a maior. Sem séries duplicadas. As séries
atuais (vindas da RAWG) são migradas: as que existem no IGDB ganham o vínculo e o nome correto; as
que não existem somem. Jogo em mais de uma coleção: o sistema escolhe sozinho pela regra abaixo, e o
admin pode trocar.

## Como está hoje (conferido)

**Números de produção (2026-12-11):**

| O quê | Quantidade |
|---|---|
| Séries (`Series`) | 1.316 (256 com 1 jogo só; 1 vazia) |
| Jogos no catálogo | 228.205 |
| Jogos com série | 6.929 |
| Jogos com `igdbId` | 17.174 |
| Jogos com série mas sem `igdbId` | 4.254 |
| Jogos que estão em alguma coleção de usuário | 9.809 (8.246 com `igdbId`, 2.916 com série, 357 com série e sem `igdbId`) |
| Itens de coleção (`UserGame`) em jogos com série | 15.347 |

**As séries atuais são ruins porque o nome é adivinhado.** O código está em
`gamo-api/src/modules/game/game.service.ts`:

- `processGameSeries` (~linha 161) busca `GET /games/{slug}/game-series` na RAWG;
- `generateSeriesIdentifier` adivinha o nome pela palavra ou par de palavras mais comum nos slugs.

Por isso existem séries como "The Legend" (38 jogos), "Call Of", "Yu", "Spider", "Record Of" e
"Imagine". Quem dispara isso é `getGameDetails` (~linha 506, abrir a página do jogo) quando
`noSeries` é false. Hoje 228.002 jogos têm `noSeries = true`, então quase não roda, mas ainda pode
rodar.

**Rotas públicas que criam dados pela RAWG** (`src/modules/game/series.controller.ts`,
montado em `/api/games/series`):

- `GET /:slug`: se a série não existe, `getSeriesDetails` (`series.service.ts`) busca na RAWG e
  **cria a série e faz upsert de até 40 jogos** (`series.repository.ts › findOrCreateSeries`). Isso
  acontece para qualquer slug digitado na URL.
- `POST /:slug/refresh`: **sem login**. Faz o mesmo e ainda troca os jogos da série (`set`).
- Qualquer pessoa consegue encher o catálogo de lixo e gastar a cota da RAWG. É o primeiro conserto
  (Etapa 1).

**Onde a série aparece:**

- **Site:** `gamo-web/hooks/useGameDetails.ts` chama `GET /games/series/:slug`; o resultado aparece
  em `components/organisms/_game/GameInfo/GameInfo.tsx`.
- **App:** `components/game/GameDetailModal.tsx` e `GameRelationsSection.tsx` (mesmo endpoint).
- **Admin:**
  - editar e criar jogo usam `components/SeriesAutocomplete.tsx`, com `GET /api/admin/series` e
    `/api/admin/series/:id/games` (`admin.service.ts › searchSeries` e `listSeriesGames`, #306);
  - o botão RAWG do editar jogo chama `POST /api/admin/games/:id/enrich` (`enrichGameFromRawg`).
- **Conquistas:** `achievement.metrics.ts` (~linha 412) conta jogos por `seriesId` (franquia). Ao
  trocar as séries, a contagem de cada usuário muda. Conferir que **conquista já desbloqueada não é
  retirada** (só registrar; não precisa mexer).

**IGDB:**

- o cliente fica em `src/modules/integration/igdb/igdb.service.ts` (`igdbQuery<T>(endpoint, body)`,
  com token e limite de taxa);
- o sync de jogos fica em `src/modules/game/sync/gameSync.service.ts`, que hoje não pede
  `collections`.

## Regras

- **Fonte:** campo `collections` do jogo no IGDB (a "série": Sonic the Hedgehog, The Legend of
  Zelda). **Não** usar `franchises`, que são amplas demais (Star Wars, Marvel).
- **Jogo em mais de uma coleção:** usar a coleção com **mais jogos do nosso catálogo**. Empate:
  menor id do IGDB. O admin pode trocar no editar jogo, e a escolha manual não é sobrescrita (ver
  `seriesLocked` abaixo).
- **Coleção com 1 jogo só no nosso catálogo** não vira série (hoje há 256 assim, que não servem
  para nada).
- **Jogo sem `igdbId`** fica sem série. Os 357 jogos de coleção nessa situação perdem a série até
  ganharem `igdbId` (a reconciliação do IGDB continua ligando jogos; quando ligar, a série vem
  junto).
- **Nada pesado no processo da API.** A rodada de migração roda como script ou job em lote com
  limite, no `import-worker` ou por script com `--dry-run`, nunca numa requisição HTTP. O IGDB
  aceita até 500 ids por consulta e 4 requisições por segundo: os 17 mil jogos cabem em cerca de 35
  consultas. **Não tem IA nem custo.**
- Nunca rodar script contra produção direto da máquina; a aplicação vai por migration ou por botão
  no admin (ver `AGENTS.md` da raiz).

## Etapa 1: fechar a RAWG para séries (API, pequena)

1. `series.controller.ts`:
   - `GET /:slug` só lê do banco (404 se não existir);
   - `POST /:slug/refresh`: **apagar a rota**;
   - apagar `getSeriesDetails` via RAWG, `refreshSeries`, `findOrCreateSeries` e
     `updateSeriesGames` de `series.service.ts` e `series.repository.ts`, se nada mais usar.
2. `game.service.ts`:
   - remover `processGameSeries`, `fetchAllGameSeries`, `generateSeriesIdentifier` e o
     `findOrCreateSeries` local;
   - `getGameDetails` deixa de chamar a série.
3. `enrichGameFromRawg` (admin) **não** mexe em `seriesId` nem em `noSeries`.
4. **Testes:**
   - `GET /games/series/slug-inexistente` dá 404 e **não chama** a RAWG (axios mockado);
   - a rota de refresh não existe mais;
   - abrir um jogo com `noSeries = false` não chama a RAWG.

## Etapa 2: guardar o vínculo com o IGDB (schema e cliente)

1. **Migration Prisma:**
   - `Series.igdbCollectionId Int? @unique`;
   - `Game.seriesLocked Boolean @default(false)`, que fica true quando o admin escolhe a série à
     mão, para a rodada automática não sobrescrever.
   - Atualizar `prisma/schema.prisma`.
2. **`igdb.service.ts`:**
   - `fetchCollectionsForGames(igdbIds: number[])`: lotes de 500, devolve `Map<igdbId, number[]>`
     (`fields collections; where id = (...); limit 500;`);
   - `fetchCollections(ids: number[])`: `fields name, slug; where id = (...); limit 500;`.
   - Tipos próprios, sem `any`.
3. **Testes do cliente** com HTTP mockado: lotes de 500, jogo sem coleção e jogo com duas coleções.

## Etapa 3: rodada de migração com prévia (API e admin)

1. **Serviço `seriesIgdbMigration`** com dois modos:
   - **Prévia (`dryRun`)** monta um relatório:
     - para cada coleção do IGDB com 2 ou mais jogos nosso(s): nome, slug e jogos;
     - a série atual que casa com ela: mesmo nome normalizado (`normalizeGameTitle` ou similar) **ou**
       a maioria dos jogos em comum;
     - classificação de cada série em: **renomear** (casou: ganha `igdbCollectionId`, nome e slug do
       IGDB), **nova** (coleção sem série atual) ou **apagar** (série atual sem coleção);
     - jogos que **mudam de série** ou **perdem a série**, com destaque para os que estão em coleções
       de usuários;
     - totais.
   - **Aplicar** (só SUPER_ADMIN), numa transação por lote de séries:
     - cria e renomeia as séries;
     - liga os jogos pelo `igdbId` (pulando `seriesLocked`);
     - tira `seriesId` dos jogos sem coleção;
     - apaga as séries que ficaram vazias;
     - grava `noSeries = false` em quem ganhou série.
     - **Slug:** se o slug do IGDB já existir em outra série, sufixo `-2`.
     - Registrar na Auditoria (`ADMIN_SERIES_IGDB_MIGRATION`) com os totais.
2. **Onde roda:** job em lote, no `import-worker` ou com o mesmo padrão de fila e limite das
   importações. A prévia fica guardada (tabela ou JSON) para o admin abrir sem refazer as consultas.
   Ver `gamo-api/AGENTS.md` › "Trabalho pesado no processo da API".
3. **Admin, página nova "Séries"** (em Catálogo, perto de Jogos):
   - botão **Gerar prévia do IGDB**;
   - tabela com abas Renomear, Novas, Apagar e Jogos que perdem série, com busca;
   - botão **Aplicar** com confirmação mostrando os totais.
   - Textos em i18n (pt e en).
4. **Testes:**
   - casamento por nome e por jogos em comum;
   - regra de duas coleções;
   - coleção de 1 jogo ignorada;
   - `seriesLocked` respeitado;
   - slug repetido;
   - aplicar duas vezes não duplica nada.

## Etapa 4: série no dia a dia (sync, editar jogo, página Séries)

1. **Sync do IGDB** (`gameSync.service.ts`, importação de jogo novo e `importGameFromIgdbById`): pede
   `collections` e liga o jogo à série (criando a série se a coleção tiver 2 ou mais jogos nossos).
   Também quando a reconciliação grava um `igdbId` novo num jogo.
2. **Admin › editar jogo › botão "Atualizar do IGDB"** (só jogo com `igdbId`):
   - mostra uma **prévia do que muda**: plataformas novas (união, nunca remove), descrição, data de
     lançamento, gêneros e série; cada item com caixa de marcar;
   - aplica só o que foi marcado;
   - escolher a série à mão grava `seriesLocked = true`.
   - O botão da **RAWG** passa a preencher só o que o IGDB não traz (galeria, screenshots, ESRB) e
     ganha esse texto explicativo.
3. **Página Séries do admin:**
   - buscar;
   - renomear (o nome em pt fica salvo; o IGDB não sobrescreve nome editado à mão: usar
     `nameLocked` ou guardar `igdbName` à parte);
   - ver jogos;
   - tirar um jogo da série;
   - mesclar duas séries;
   - apagar série.
4. **Testes:**
   - sync liga a série;
   - prévia do "Atualizar do IGDB" não grava nada;
   - aplicar só os campos marcados;
   - plataformas só somam.

## Etapa 5: documentação e catálogo

- `gamo-api/gamo_api_map.md`: séries vêm do IGDB; rota de refresh removida.
- `gamo-admin/gamo_admin_map.md`: página Séries e botão "Atualizar do IGDB".
- **Catálogo de funcionalidades** (admin → Funcionalidades): ficha "Séries de jogos (IGDB)",
  atualizada pelo Claude na revisão.
- `/test-coverage-review` antes de dar como pronto.

## Ordem de deploy

1. Etapa 1 pode ir sozinha: é conserto de segurança e não muda nada visível.
2. Etapas 2 e 3 vão juntas. Depois do deploy, o Mateus gera a prévia, confere e aplica.
3. Etapa 4 vai depois da migração aplicada.
4. Site e app **não mudam**: continuam lendo `game.series` e `GET /games/series/:slug`. Não precisa
   de OTA.

## Andamento (2026-12-11, Claude)

Commits sem push:
- **gamo-api:**
  - `c8f87c2d`: Etapa 1;
  - `364d3a19` e `011b79cb`: Etapas 2 e 3, com a franquia;
  - `6bb12be4`: sync semanal liga série existente.
- **gamo-admin:** `fc85e0e`: sub-aba **Jogos → IGDB → Séries**.

**Simulação com os dados de produção** (só leitura, planejador rodado no PC):

| O quê | Resultado |
|---|---|
| Séries | 1.316 hoje → 1.473 depois. 531 renomeadas (ex.: "The Legend" → "The Legend of Zelda", "Call Of" → "Call of Duty", "007" → "James Bond"), 942 novas (93 delas de franquia), 785 apagadas (ex.: "Imagine", "Spider", "X", "Series") |
| Jogos que ganham série | 4.245 |
| Jogos que trocam de série | 482 |
| Jogos que perdem a série | 4.422, sendo 4.254 sem vínculo com o IGDB. Em coleções de usuários são 507, sendo 149 com vínculo (ex.: Bloodborne, The Last Guardian, que não têm série no IGDB) |

- Nenhum nome repetido e nenhum slug repetido.
- Rodar de novo depois de aplicar não muda nada.

**Etapa 4, parte 2 (2026-12-11, Claude, depois do push das etapas 1–3):**
- **Botão "Atualizar do IGDB"** no editar jogo (`gamo-api/src/modules/gameIgdbRefresh/` e
  `GameIgdbRefreshCard.tsx`):
  - a prévia não grava nada;
  - plataformas e gêneros só somam;
  - a série sugerida é a série que já existe para a coleção ou franquia;
  - aplicar consulta o IGDB de novo e grava só o que foi marcado.
- **O botão da RAWG não mudou de comportamento.** Ele já só preenchia galeria, cores, nota e ESRB,
  e descrição e data só quando estavam vazias. O cartão agora explica isso.
- **Gestão de séries** (`gamo-api/src/modules/seriesAdmin/` e sub-aba **Jogos → IGDB → Gerenciar
  séries**):
  - renomear mantém o slug e grava `nameLocked`;
  - tirar um jogo deixa o jogo travado sem série;
  - mesclar passa o vínculo do IGDB para a série que fica, quando ela não tem;
  - apagar deixa os jogos travados sem série;
  - mesclar e apagar são só para SUPER_ADMIN.
- **Ficou de fora:** a importação de jogo novo pelo IGDB não liga a série na hora. O sync semanal
  liga em até 1 semana.

**Depois da migração aplicada (2026-12-12, Claude):** o Mateus aplicou a troca inicial e a
ferramenta de uma vez saiu.
- **Séries novas sozinhas:** no fim da passada do sync semanal do IGDB entra a tarefa
  `series-igdb-sync` no import-worker (`seriesIgdb.service.ts`), com o cálculo
  `buildSeriesGrowthPlan`. Ela só soma:
  - cria a série de coleção ou franquia com 2 ou mais jogos livres;
  - liga jogo sem série à série que já existe do grupo, mesmo sendo o único livre;
  - nunca renomeia, apaga nem tira jogo de série;
  - audita `SERIES_IGDB_SYNC`.
- **Saíram:** a prévia, o aplicar, as rotas `/api/admin/series-igdb/*`, a sub-aba antiga
  "Séries" e a busca por nome parecido ou jogos em comum, que só servia para casar as séries
  da RAWG. A sub-aba "Gerenciar séries" virou **Jogos → IGDB → Séries** (`igdb=series`).
- **`Game.noSeries` e `Series.nameLocked` saíram do código e do `schema.prisma`:**
  - "Sem série" agora é a caixa **"Série fixa (o IGDB não troca)"** (`seriesLocked`) no
    criar e editar jogo. Escolher uma série marca a caixa sozinha; marcada sem série deixa o
    jogo sem série de propósito; desmarcar devolve o jogo ao IGDB.
  - `nameLocked` perdeu a função, porque nada renomeia série sozinho.
  - As colunas continuam no banco até o deploy seguinte, porque `deploy/swap.sh` roda as duas
    versões juntas por cerca de 1 minuto. Apagar com uma migration própria depois deste
    deploy (tarefa no admin).
