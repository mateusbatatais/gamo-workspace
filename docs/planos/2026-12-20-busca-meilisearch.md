# Plano — Busca com motor de busca (Meilisearch) (#346)

Data: 2026-12-20. Executor: Claude (ou Antigravity/Copilot por etapa). Revisão: Claude.

## Situação (2026-12-22)

**RETOMADO em 2026-12-22.** Decisão 1: Meilisearch. Decisão 2 (Mateus, 2026-12-22): **todas as
buscas do site e do app**, começando pelas mais usadas — barra do topo, marketplace e
autocompletes de jogo/console/acessório; pessoas por último. Desenho: o Meilisearch traduz texto
em IDs do catálogo e cada busca filtra no Postgres por esses IDs (ver "Mapa das buscas").
Execução pelo Antigravity com os prompts de `docs/planos/2026-12-22-prompt-346-meilisearch.md`
(4 → 8), um por conversa; o Claude revisa antes do push.
Etapas -1 e 0 **em produção** (2026-12-22; placar base 60/60 registrado na Etapa 0). Etapa 1a
**revisada e aprovada** (2026-12-22, com as correções de heartbeat, marca d'água com id, atraso de
commit, compose e staging sem worker); medida no staging: 229.065 jogos + 2.582 hardware em 57 s,
pico de 209 MB no Meilisearch, swap sem mudança.
**Etapa 1a EM PRODUÇÃO (2026-12-22 ~18h):** gamo-api até `9c8c3cd3` (inclui `84e31158`: alias marca
o jogo fora de transação, em melhor esforço, porque a transação quebrava testes de outros
módulos). Serviço `search` no ar em `/opt/gamo` (backups `*.bak-20261222-*-meili` do `.env`,
`api.env` e compose); `MEILI_MASTER_KEY` no `.env` (só `search` e `import-worker`), `MEILI_URL` e
`MEILI_SEARCH_KEY` no `api.env` (a API ainda não usa: `SEARCH_ENGINE` não definido = postgres).
Reindex: 228.377 jogos + 2.606 hardware; incremental rodando a cada minuto; Meilisearch ~210 MB,
4,7 GB livres, swap estável. **Etapa 1b EM PRODUÇÃO desde 2026-12-22 ~23h UTC** (código no deploy `91624ca2`; `SEARCH_ENGINE=meili` no `api.env`, backup `api.env.bak-*-meili-on`, API trocada sem queda; desligar: `SEARCH_ENGINE=postgres` + `bash swap.sh api`). Medida no staging antes:
motor central `searchCatalogIds`, integração no `searchGlobal`, `kit.service` mantido no Postgres,
contador `SearchUsage` nas 10 rotas + aba "Uso" no admin; placar 60/60 subiu de **25/60 → 41/60
no Top 1** e **30/60 → 45/60 no Top 5** (latência média **171 ms → 51 ms**); `search` do staging
permanece ligado até o fim da Etapa 6. Teste direto no índice: "zelda ocarian", "holow knight", "crash
bandicot" acham o jogo certo (1–21 ms). Limites vistos: "dualsok 4" (2 erros numa palavra de 7
letras) fica para os sinônimos; no índice `hardware`, "slim playstation 2" traz acessórios na
frente da variação — a busca deve filtrar por `kind`. Tarefa: #346.

## Mapa das buscas (levantado em 2026-12-22)

Todas as buscas por texto do site e do app, agrupadas pela rota da API. "IDs" = passa a usar os
IDs do catálogo vindos do Meilisearch (filtro no Postgres); "fica" = continua no Postgres.

| # | Rota | Quem usa | Como busca hoje | Etapa |
|---|---|---|---|---|
| 1 | `GET /api/search?q=` (`searchGlobal`) | barra do topo (site e app), menções e grupos no app | jogos por palavra + alias; consoles, acessórios e anúncios pela frase inteira | 1b |
| 2 | `GET /api/games?search=` (+ `/games/suggest`) | catálogo de jogos e ~15 autocompletes (adicionar à coleção, kits, listas, checklists, importações, onboarding, duplicado ao cadastrar) | palavra + alias; relevância em memória sobre 500 linhas | 1c |
| 3 | `GET /api/consoles?search=` | catálogo, adicionar console, filtro de console do marketplace, importação, checklists | palavra por palavra | 1c |
| 4 | `GET /api/accessories?search=` | catálogo, adicionar acessório, importação, checklists | palavra por palavra | 1c |
| 5 | `GET /api/market?search=` | marketplace (site e app, busca salva) | palavra por palavra, sem alias | 1d (kits/serviços ficam) |
| 6 | `GET /api/public/profile/:slug/{games,consoles,accessories}?search=` | busca dentro da coleção/vendas/desejos de um perfil | jogos pela frase inteira, sem alias | 1d |
| 7 | `GET /api/user-*/mine?search=` | "meus itens" ao montar kit | frase inteira | 1d |
| 8 | `GET /api/user/search`, `/collectors?search=` | menções, convites, grupos, privacidade, página de colecionadores | frase inteira em apelido/slug | 3 |
| — | grupos, listas, fórum/comentários, eventos, troféus, "meus anúncios", crews, lojas | — | frase inteira | fica |

Achados: o app pede à API a cada tecla em `add-item/game`, `lists/editor` e
`AddCollectionSetItemsModal` (sem espera; vira 300 ms na 1c). Não há log de acesso nem
`pg_stat_statements` em produção: para saber o uso real, a Etapa 1b cria o contador `SearchUsage`
por rota (aba "Uso" no admin).

## Revisão de 2026-12-22 (muda partes do plano abaixo)

Conferido no código do gamo-api em 2026-12-22:

1. **Etapa -1 não foi feita**: `deploy/buildkitd.toml` e os workflows continuam com o builder de
   5 GB parado segurando memória. Primeiro passo: parar o builder ao fim de cada deploy, dentro
   da trava entre repos.
2. **Sem `SearchOutbox`.** Há 19+ arquivos que escrevem em `Game` (admin, IGDB, triagem, mescla,
   importação) e um `UPDATE` cru em `gamePopularity.service.ts`; uma fila preenchida "pelos
   services" deixaria buracos. No lugar:
   - jogos por **marca d'água em `Game.updatedAt`** (o único dos modelos do índice que tem
     `updatedAt`), lote a cada 60 s no import-worker pela fila `workerTasks`;
   - `GameAlias` não tem `updatedAt`: quem cria/apaga alias (`gameAlias.service.ts`,
     `gameMerge.ts`, `gameTriageUndo.ts`) toca o `updatedAt` do jogo; o `UPDATE` cru da
     popularidade passa a gravar `"updatedAt" = now()`;
   - hardware (333 variações + 2.293 acessórios): reindexação completa a cada 15 min;
   - apagados/mesclados: reindexação completa diária às 04:30 em índice novo + troca de índices.
3. **O Meilisearch devolve só IDs**; a API carrega as linhas do Postgres com os mesmos filtros de
   hoje e mantém a ordem. Item desaprovado/apagado que ainda está no índice some sozinho, a
   resposta de `/search` fica idêntica e o índice não precisa de imagem nem de dado exibido.
4. **Disjuntor** além do tempo limite de 300 ms: 5 falhas seguidas → 30 s direto no Postgres.
5. **`kit.service.ts` fica no Postgres**: ele pega o 1º resultado de `searchGlobal` sozinho para
   montar kit; tolerância a erro de digitação ali escolheria item errado sem ninguém ver.
6. **Etapa 0 e LGPD**: só grava falta quando jogos, consoles e acessórios voltam vazios; descarta
   texto com cara de e-mail, telefone ou CPF (gente busca pessoas); nada de usuário/IP.
7. **Typo em números desligado** (se a versão escolhida permitir), para "FIFA 98" não achar
   "FIFA 99". `description` fora do índice (ruído e tamanho).
8. Etapa 1 dividida em **1a** (container, índice, sincronização, medição no staging; a busca
   ainda não usa) e **1b** (searchGlobal usa o Meilisearch com `SEARCH_ENGINE`, placar antes ×
   depois). A busca do catálogo (`game.repository.ts › listGames`) fica para depois da 1b.

## O que muda para quem usa (explicação curta, para retomar a conversa)

O Meilisearch é um programa gratuito só de busca, num container pequeno na VPS. O banco continua
sendo a fonte da verdade; o Meilisearch guarda uma cópia resumida do catálogo só para buscar.

| A pessoa digita | Hoje | Com o Meilisearch |
|---|---|---|
| "zelda ocarian" (erro de digitação) | nada | Zelda: Ocarina of Time |
| "ff7" | quase nada | Final Fantasy VII (sinônimo) |
| "final fantasy 7" | erra o VII | acha (sinônimo de número romano) |
| "gta sa" | nada | GTA: San Andreas (sinônimo) |
| "mega drive" ou "genesis" | só um dos nomes | os dois |
| "playstation 2 slim" × "slim playstation 2" | depende da ordem | igual |

Também: resultados mais bem ordenados (popular na frente quando empata) e resposta em poucos ms.
Site e app não mudam: continuam chamando `GET /search` da API, que passa a perguntar ao
Meilisearch e volta para o Postgres se ele cair ou demorar mais de 300 ms.

## Problema

A busca aberta (caixa de busca do site e do app, catálogo, anúncios, pessoas) erra quando a pessoa
digita diferente do cadastro: erro de digitação ("zelda ocarian"), abreviação ("ff7", "gta sa"),
número romano ("final fantasy 7" × "VII"), nome regional ("Mega Drive" × "Genesis"), plural e ordem
das palavras.

## Como é hoje (gamo-api)

- `GET /search` → `src/modules/search/search.service.ts` (`searchGlobal`): 5 consultas em paralelo
  (jogos, variações de console, acessórios, pessoas, anúncios), todas no Postgres.
- Jogos: palavra por palavra em `name`/`slug`/`keywords` + `GameAlias` (nomes alternativos do IGDB e
  do admin), depois uma 2ª tentativa sem os termos de plataforma. **O passo com trigram (tolerância a
  erro) foi desligado na busca ao digitar** por causa de pico de CPU (memória "Pico de CPU = busca sem
  índice"). Ou seja: hoje um erro de digitação dá zero resultado.
- Consoles e acessórios: `contains` na frase inteira (a ordem das palavras importa).
- Catálogo e importação usam `game.repository.ts`/`game.service.ts` (mesma lógica de palavras).
- Já existe matéria-prima boa: `GameAlias` (nomes alternativos), `Accessory.aliases`, termos de
  plataforma (`platformTerms`), popularidade (`Game.isPopular`).

## Proposta: Meilisearch na VPS

Por que ele: tolerância a erro de digitação pronta, sinônimos, filtros, ordem por relevância
+ popularidade, resposta em poucos ms, licença MIT, um container só. Elasticsearch fica de fora
(Java, 1–2 GB de RAM). Postgres com texto completo (`tsvector`) fica como plano B: não resolve erro
de digitação sem voltar ao trigram que derrubou a CPU.

**Custo:** zero em dinheiro. Memória: ver "Estudo de capacidade da VPS (2026-12-21)" abaixo — a
estimativa original (~150–400 MB) foi feita sem saber o tamanho real do catálogo (228 mil jogos).
Conclusão do estudo: **a VPS aguenta**, desde que o builder do deploy seja reduzido antes (Etapa -1)
e a indexação do Meilisearch seja limitada (1 núcleo, ~256 MB, reindexação completa só de madrugada).

### Etapa -1 — Abrir espaço na VPS (pequena, 1 sessão; vale com ou sem Meilisearch)

1. Medir o pico de memória do build do **site** (Next.js) no builder `gamo-limited` — o da API já
   foi medido (~0,5 GB desde 2026-12-21, ver abaixo).
2. Baixar o teto do builder de 5 GB para ~3 GB (ou o pico medido do site + folga) em
   `deploy/buildkitd.toml`/criação do builder, e liberar a memória dele ao fim de cada deploy (o
   builder parado segura ~2 GB). Runbook: `gamo-api/deploy/README.md` › "Runner self-hosted".
3. Conferir depois: `free -m` (swap em uso deve cair) e `docker stats --no-stream`.

**Andamento (2026-12-22):**
- Feito: adicionado o passo `Parar o builder` (`if: always()`, sucesso ou falha) ao fim de
  `gamo-api/.github/workflows/deploy-vps.yml` e `gamo-web/.github/workflows/deploy-vps.yml`. Ele
  usa `flock -n` em `/opt/gamo/.build.lock` para não parar o builder enquanto o outro repo
  estiver buildando; se conseguir a trava, mantém o lock durante `docker buildx stop gamo-limited || true`.
  O cache fica no volume do builder e o próximo build religa sozinho.
- Documentado em `gamo-api/deploy/README.md` › "Runner self-hosted".
- Commits (sem push):
  - `gamo-api`: `10e27d52` (`ci(deploy): parar builder gamo-limited ao fim do job (#346)`) e
    `0ff6fc78` (`docs(deploy): documentar parada do builder gamo-limited (#346)`)
  - `gamo-web`: `28b0a9c2` (`ci(deploy): parar builder gamo-limited ao fim do job (#346)`)
- Medição **antes** na VPS (2026-12-22 ~13:51 BRT, só leitura):
  - `free -m`: `total 7935 MiB`, `used 4758 MiB`, `free 1392 MiB`, `shared 586 MiB`,
    `buff/cache 2668 MiB`, **`available 3176 MiB`**; swap: `used 1085 MiB` / `2047 MiB`.
  - `docker stats --no-stream`: `buildx_buildkit_gamo-limited0` em **`2.056 GiB / 5 GiB`**
    (41,11%; leitura seguinte: `2.096 GiB`); demais principais: `postgres` 655 MiB, `web`
    501,8 MiB, `api` 402,1 MiB, `import-worker` 242,9 MiB, `staging-api` 190,7 MiB, `world`
    134,2 MiB, `staging-web` 93,7 MiB, `staging-world` 78,91 MiB, `caddy` 69,33 MiB, `dozzle`
    12,7 MiB, `coturn` 11,32 MiB.
- Pendente (para depois do próximo deploy do site): **medição do pico do build do site (Next.js)**
  e **redução do teto de 5 GB** (`deploy/buildkitd.toml` e recriação do builder não foram
  alterados agora). Também falta o push nos dois repos e conferir `free -m` e
  `docker stats --no-stream` após o deploy.

### Etapa 0 — Medir antes de mexer (pequena, 1 sessão)

1. Tabela `SearchMiss { normalized String @id, count Int, lastAt DateTime }`: a API soma +1 quando
   `/search` volta vazio (só o texto buscado, normalizado; **sem usuário, sem IP**). Fila em memória
   gravada a cada minuto para não escrever a cada tecla.
2. Admin → Catálogo: aba "Buscas sem resultado" (top 100), para alimentar sinônimos e o teste.
3. Lista de ~60 buscas reais de referência (`gamo-api/src/modules/search/__fixtures__/queries.ts`)
   com o resultado esperado. Vira o placar: Postgres hoje × Meilisearch depois.

**Andamento (2026-12-22):**
- Implementado (sem push):
  - `gamo-api`: tabela `SearchMiss` + migration `20261222143000_search_miss` (fora da lista
    `catalog` de `deploy/staging/seed-staging.sql`), `searchMiss.service.ts` (fila em memória
    com teto de 2.000 chaves, descarte LGPD de `@` e 8+ dígitos com ou sem pontuação antes de
    normalizar, corte em 60 chars, mínimo 3 chars, upsert em lote a cada 60 s via
    `scheduleInterval`, faxina diária de 90 dias), integração em `searchGlobal` (só quando
    `games`/`consoles`/`accessories` voltam vazios; `kit.service.ts` passa `{ recordMiss: false }`),
    rota `GET /api/admin/search-misses?limit=100`, fixture de 60 buscas conferidas no banco de
    staging e script `pnpm search:score`.
  - `gamo-admin`: página `Busca do catálogo` (`/catalog-search`) com a aba `"Buscas sem resultado"`
    (`SearchMissesTab.tsx`), entrada no menu Catálogo e no Ctrl+K, e teste Vitest.
  - Revisões concluídas: `/lgpd-review` (sem bloqueadores; nota residual baixa para nome civil
    sem `@`/dígitos) e `/test-coverage-review` (55 testes na API + 80/80 suites no admin).
- Commits (sem push):
  - `gamo-api`:
    - `81af45e0` — `feat(busca): adicionar tabela SearchMiss e fila de buscas sem resultado (#346)`
    - `ed322bff` — `feat(admin): rota GET /api/admin/search-misses (#346)`
    - `109d4d06` — `test(busca): testes de SearchMiss, controller, searchGlobal e kit (#346)`
    - `4fd8dccf` — `feat(busca): fixture de 60 buscas e script search:score (#346)`
    - `1d34e348` — `docs(api): documentar rotina de buscas sem resultado no mapa (#346)`
  - `gamo-admin`:
    - `4f48831` — `feat(catalogo): aba Buscas sem resultado em Busca do catálogo (#346)`
    - `3afc403` — `docs(admin): documentar aba Buscas sem resultado no mapa (#346)`
- **Placar parcial no staging (2026-12-22, Postgres hoje, 25/60 executadas):**
  - `exact`: **13/14 Top 1**, **14/14 Top 5** (`"Donkey Kong Country"` veio em 2º).
  - `typo`: **0/11 Top 1**, **0/11 Top 5** (`zelda ocarian`, `chrono triger`, `residente evil 4`,
    `god of war ragnrok`, `holow knight`, `metal ger solid`, `silente hill 2`,
    `donkey kong contry`, `crash bandicot`, `castlevania sinfony`, `playstaton 5`).
  - Na 26ª busca anônima (`"dualsok 4"`), o staging respondeu `HTTP 429` (`Retry-After: 86399`)
    porque `SCRAPING_THRESHOLDS.itemsPerDay.anonymous = 500` (~25 buscas anônimas com
    `DEFAULT_PER_PAGE = 20`) em `RATE_LIMIT_MODE=enforce`. `scripts/search-score.ts` foi ajustado
    para nunca dormir mais de 60 s num 429 e interromper com instrução clara.
- **Placar completo no staging (2026-12-22 ~15:30, Postgres hoje, 60/60, conta `teste1`):**
  **Top 1: 26/60 (43%) · Top 5: 30/60 (50%)** · latência média 320 ms · 0 erros. Esta é a linha
  de base para a Etapa 1b.

  | Categoria | Top 1 | Top 5 |
  |---|---|---|
  | exact | 13/14 | 14/14 |
  | typo | 0/12 | 0/12 |
  | abbreviation | 2/10 | 4/10 |
  | roman | 3/8 | 4/8 |
  | regional | 5/6 | 5/6 |
  | wordOrder | 0/5 | 0/5 |
  | accentPtEn | 3/5 | 3/5 |

  Leitura: erro de digitação e ordem das palavras dão zero (consoles/acessórios usam a frase
  inteira); abreviação e número romano dependem dos sinônimos da Etapa 2 ("ff7", "gta 5", "re4",
  "final fantasy 8", "dark souls 3"). "zelda breath of the wild switch" acha o jogo, mas as
  edições especiais vêm na frente. Para repetir: logar no staging e rodar
  `SEARCH_SCORE_TOKEN=<jwt> pnpm search:score` no gamo-api (anônimo trava no 429 da ~25ª busca).

**Etapa -1, medição depois (2026-12-22, deploys da API 18:04Z e do site 18:16Z):** builder parado
sozinho ao fim dos dois deploys; `available` 3.176 → **5.242 MiB** (+2 GB), swap em uso
1.085 → 835 MiB. Build do site: amostra de **1,79 GiB** no builder durante o Next.js (pico real
pode ser um pouco maior; não é amostragem contínua). Redução do teto de 5 GB fica opcional: com o
builder parado entre deploys, o risco só existe durante um deploy.

### Etapa 1 — Container e índice do catálogo (média)

1. Serviço `search` (imagem oficial `getmeili/meilisearch` com versão fixa) no `docker-compose.yml`,
   staging primeiro: rede interna (sem porta pública), volume próprio, `MEILI_MASTER_KEY` e
   `MEILI_ENV=production` no env, limite 1 CPU / 512 MB. Sem backup: o índice é refeito do banco.
   Limitar a indexação no próprio Meilisearch: `MEILI_MAX_INDEXING_THREADS=1` e
   `MEILI_MAX_INDEXING_MEMORY=256Mb` (sem isso ele usa os 2 núcleos e disputa com a API).
   No staging, medir o pico de uma indexação completa dos ~228 mil jogos ANTES da produção; depois
   do teste, parar o Meilisearch do staging (não deixar dois rodando na mesma VPS).
2. Índices `games` e `hardware` (variações de console + acessórios). Documento só com dado de
   catálogo: id, slug, nome, nomes alternativos (`GameAlias`, `aliases`), plataformas, ano, série,
   capa, aprovado, popularidade. Relevância: palavras → erro → proximidade → exatidão → popularidade.
3. Sincronização **fora do processo da API** (regra do monorepo): tabela `SearchOutbox { entity, id,
   op, createdAt }` preenchida pelos services ao criar/editar/aprovar/apagar jogo, alias, console,
   acessório; o `import-worker` esvazia a fila a cada 10 s em lotes de 500. Reindexação completa por
   comando (`pnpm search:reindex`), também no worker.
4. `searchGlobal` e a busca do catálogo consultam o Meilisearch com tempo limite de 300 ms; se ele
   cair ou demorar, voltam para o Postgres de hoje (o site nunca fica sem busca). Interruptor
   `SEARCH_ENGINE=meili|postgres` no env para desligar na hora.
5. Site e app **não mudam** nesta etapa: a resposta de `/search` continua igual.

**Andamento da Etapa 1a (2026-12-22):**
- Implementado e validado em `gamo-api` (sem push; busca `/search` **ainda NÃO** usa o Meilisearch):
  - Dependência `meilisearch@0.64.2`; tabela `SearchSyncState` + índice `Game(updatedAt, id)` na
    migration `20261222160000_search_sync_state` (fora da lista `catalog` de `seed-staging.sql`).
  - `deploy/docker-compose.yml` e `deploy/staging/docker-compose.yml`: serviço `search` com
    `getmeili/meilisearch:v1.60.2` (suporta `typoTolerance.disableOnNumbers: true`), sem porta
    publicada, `MEILI_ENV=production`, `MEILI_NO_ANALYTICS=true`, `MEILI_MAX_INDEXING_THREADS=1`,
    `MEILI_MAX_INDEXING_MEMORY=256Mb`, `cpus: "1.0"`, `mem_limit: 512m`, healthcheck em `/health`.
    Staging usa alias `search-staging`, volume `meili_staging_data` e perfil `worker` opcional para
    `import-worker-staging`. `make-env.sh` remove prefixo `MEILI` para não copiar chave de produção.
  - Módulo `src/modules/searchIndex/` (`client`, `documents`, `sync`, `cron`):
    - índice `games` (sem `description`, `disableOnAttributes: ["slug"]`,
      `disableOnNumbers: true`, ranking com `isPopular:desc` no fim);
    - índice `hardware` (`cv-<id>` e `acc-<id>`, `disableOnAttributes: ["uid"]`,
      `disableOnNumbers: true`);
    - sincronização no `import-worker` via `workerTasks`: jogos incrementais por marca d'água
      `Game.updatedAt` (60 s, lotes de 500, aprovados → upsert / desaprovados → delete), hardware
      completo (15 min) e jogos completo diário às 04:30 BRT (`games_tmp` + `swapIndexes`);
    - `gameAlias.service.ts`, `gameMerge.ts` e `gameTriageUndo.ts` tocam `Game.updatedAt` na mesma
      transação; `gamePopularity.service.ts` grava `"updatedAt" = now()` no `UPDATE` cru;
    - scripts `pnpm search:setup` e `pnpm search:reindex [games|hardware]` (enfileira no worker);
    - `/health` do `import-worker` expõe `search: { meili, lastSyncAt, pendentes }`.
  - Testes: 8/8 suites (51 testes) passaram (`searchIndex.test.ts` + aliases + merge + undo +
    popularidade + `backgroundJobs.test.ts`); `eslint` e `tsc --noEmit` limpos.
  - Docs: `gamo-api/deploy/README.md` e `gamo-api/gamo_api_map.md` atualizados.
- Commits em `gamo-api` (`master`, sem push):
  - `096f5c16` — `chore(busca): adicionar cliente meilisearch e tabela SearchSyncState (#346)`
  - `8fc48103` — `feat(deploy): adicionar serviço search (Meilisearch v1.60.2) nos composes (#346)`
  - `ed4534c5` — `fix(busca): atualizar Game.updatedAt em aliases e popularidade (#346)`
  - `dcb3eed5` — `feat(busca): módulo searchIndex, worker, cron, health e scripts CLI (#346)`
  - `519c190a` — `test(busca): testes do módulo searchIndex e de updatedAt em aliases (#346)`
  - `c703c99b` — `docs(busca): documentar Meilisearch no README de deploy e mapa da API (#346)`
- **Correções da revisão do Claude (2026-12-22, commits novos sem amend):**
  1. `touchWorkerTask(taskId)` em `src/shared/workerTasks.ts` renovando `lockedAt` a cada lote (e após `prepareTempIndex` / antes do swap) nos reindexes de `games` e `hardware`, evitando que tarefas longas (> 10 min) sejam recolhidas como travadas.
  2. `lastSyncedId Int?` adicionado na mesma migration `20261222160000_search_sync_state` (confirmado na VPS só leitura que não está em `_prisma_migrations` nem em produção `gamo` nem em staging `gamo_staging`). Sincronização incremental persiste e retoma do par `(updatedAt, id)` — testado com 1.200 jogos no mesmo `updatedAt` atravessando 3 execuções.
  3. Janela de atraso de commit (`updatedAt <= now() - 60 s`) no incremental para evitar pular linhas de transações longas.
  4. Guardas no incremental: retorna `{ skipped: true }` quando não há estado inicial de `"games"` (`no_initial_state`) e quando há tarefa `search-reindex-games-full` em `RUNNING` (`full_reindex_running`).
  5. Compose de produção usa `${MEILI_MASTER_KEY:-}` (não trava outros comandos `docker compose`); chave mestra vai só no `environment:` do `import-worker` e do `search`, nunca em `api.env`. README atualizado com a ordem correta.
  6. Removido `import-worker-staging` do compose do staging; `scripts/search-reindex.ts` ganhou `--direct` para medição via container descartável (`docker compose run --rm` com 1 CPU / 512 MB). Contagem só leitura no banco de staging (2026-12-22): **`WorkerTask` com `status = 'PENDING'` = 0**.
  - Commits das correções em `gamo-api` (`master`, sem push):
    - `34ba33ab` — `fix(worker): adicionar touchWorkerTask para heartbeat de tarefas longas (#346)`
    - `9abf7690` — `fix(busca): marca d'água (updatedAt, id), janela de 60s, guardas e heartbeat no searchIndex (#346)`
    - `23735b97` — `fix(deploy): chave mestra só no import-worker, --direct no search:reindex e staging sem worker (#346)`
  - Validação pós-correções: 3/3 suites (26 testes: `workerTasks`, `searchIndex`, `backgroundJobs`), `eslint` e `tsc --noEmit` limpos (exit 0).
- **Medição no staging (2026-12-22, `gamo-api` `23735b97`, `getmeili/meilisearch:v1.60.2`):**
  - Publicado no staging via `./staging.sh api`; migration `20261222160000_search_sync_state` aplicada sem erro.
  - Subido **apenas** `search` (`gamo-staging-search-1`, `cpus: 1.0`, `mem_limit: 512m`, `MEILI_MAX_INDEXING_THREADS=1`, `MEILI_MAX_INDEXING_MEMORY=256Mb`), sem `import-worker` no staging. `MEILI_MASTER_KEY` gerada direto em `/opt/gamo/staging/.env`.
  - `node dist/scripts/search-setup.js` configurou `games` e `hardware` e criou a chave somente leitura (`gamo-api-search-only`).
  - `node dist/scripts/search-reindex.js --direct` rodado em container descartável (`--cpus=1.0 --memory=512m`, 8 amostras de `docker stats` + `free -m` a cada ~7 s, `exit_code=0`, `aborted=0`):

    | Métrica | Valor medido |
    |---|---|
    | `games` indexados | **229.065** (100% dos `Game` aprovados) em **52,8 s** (`52780 ms`) |
    | `hardware` indexados | **2.582** (309 variações + 2.273 acessórios aprovados) em **0,9 s** (`915 ms`) |
    | Tempo total do reindex | **57 s** (`2026-12-22T19:30:52Z` → `19:31:49Z`) |
    | `search` RAM (antes → pico amostrado → pós-reindex em repouso) | `15,71 MiB` → `182,70 MiB` → **`208,6 MiB / 512 MiB` (40,75%)** |
    | `search` CPU (pico / repouso) | **93,30%** de 1 núcleo / 0,03% |
    | `search` OOM / restarts | `OOMKilled=false`, `restarts=0` |
    | Container `search-reindex --direct` (pico RAM / CPU) | **`216,80 MiB / 512 MiB` (42,35%)** / **25,93%** |
    | Disco do volume `meili_staging_data` | **`239,0 MiB`** (`games`: `indexSize` 232,8 MiB, `used` 142,8 MiB; `hardware`: `indexSize` 4,4 MiB) |
    | `free -m` `available` (antes → mínimo na indexação → pós-reindex → pós-parada) | `4374` → **`4122`** (−252 MiB) → `4311` → `4453 MiB` |
    | `Swap` em uso (antes → máximo → pós-parada) | **`373` → `373` → `373 MiB`** (+0 MiB) |

  - `SearchSyncState` conferido no banco `gamo_staging`: `games` (`lastDocCount=229065`, `lastSyncedAt=2026-12-22 19:30:53.049`, `lastSyncedId=0`, `lastError=NULL`) e `hardware` (`lastDocCount=2582`, `lastSyncedAt=2026-12-22 19:31:46.739`, `lastSyncedId=0`, `lastError=NULL`).
  - `/indexes/{games,hardware}/stats` retornou `200` com `isIndexing: false` e contagem exata.
  - **Limpeza feita:** `docker compose stop search` no staging (`gamo-staging-search-1` parado) e arquivos temporários removidos da VPS.
  - **Conclusão de capacidade:** com 1 CPU / 512 MB e `MEILI_MAX_INDEXING_MEMORY=256Mb`, a indexação completa coube com ampla folga (**208,6 MiB / 512 MiB** no `search`, 0 MiB de swap adicional e 57 s no total). A VPS aguenta sem upgrade de plano.

**Andamento da Etapa 1b (2026-12-22):**
- Implementado e validado (sem push):
  - **Motor central** (`gamo-api/src/modules/searchIndex/searchIndex.query.ts`): `searchCatalogIds(kind, query, { limit })` usando `createMeiliSearchClient()` (`MEILI_SEARCH_KEY`), interruptor `SEARCH_ENGINE=meili|postgres` (padrão `postgres`), query `< 2` chars → `null`, timeout de 300 ms via `AbortSignal` e disjuntor (5 falhas seguidas → 30 s direto no Postgres, 1 linha de log ao abrir).
  - **`searchGlobal` (`GET /api/search`)**: jogos, consoles e acessórios consultam `searchCatalogIds` (`limit: 50`) em paralelo, carregam linhas no Postgres com `id IN [...]` e mesmos filtros (`approved: true`, `console: { approved: true }`), mantendo a ordem do Meilisearch e payload idêntico (5 por grupo). Marketplace usa `gameId` / `consoleVariantId` / `accessoryId IN [...]`. Fallback para o Postgres por grupo; `kit.service.ts` passa `{ recordMiss: false, useMeili: false }`; `SearchMiss` também registra quando o Meilisearch responde vazio.
  - **Contador `SearchUsage`**: tabela + migration `20261222180000_search_usage` (`day DATE`, `surface`, `count`, sem usuário/IP/texto), fila em memória descarregada a cada 60 s via `scheduleInterval` (`startSearchUsageScheduler` em `app.ts`), ligada nas 10 superfícies (`search`, `games`, `games-suggest`, `consoles`, `accessories`, `market`, `profile-collection`, `mine`, `user-search`, `collectors`) apenas quando o parâmetro de busca vem preenchido. Rota admin `GET /api/admin/search-usage?days=30`.
  - **`gamo-admin`**: aba **"Uso"** (`SearchUsageTab.tsx`, `?tab=usage`) na página "Busca do catálogo" (`/catalog-search`).
  - **Validação**: suíte inteira do `gamo-api` passou antes de cada commit (`677/677` → `677/677` → `679/679` arquivos, `7.645` testes), `tsc --noEmit` e `eslint` limpos; `gamo-admin` `81/81` arquivos (`314` testes) e `tsc --noEmit` limpos. `/test-coverage-review`: **sem achados bloqueantes**.
- Commits locais (sem push):
  - `gamo-api`:
    - `ea5aac44` — `feat(busca): motor central searchCatalogIds com timeout e disjuntor (#346)`
    - `064c376f` — `feat(busca): integrar Meilisearch no searchGlobal mantendo kit no Postgres (#346)`
    - `f75e5be9` — `feat(busca): contador SearchUsage em memória nas 10 rotas e endpoint admin (#346)`
    - `ac5a1484` — `docs(busca): documentar Etapa 1b no README de deploy e mapa da API (#346)`
  - `gamo-admin`:
    - `ac8fc5f` — `feat(catalogo): aba Uso na página Busca do catálogo (#346)`
    - `7e81c92` — `docs(admin): documentar aba Uso em Busca do catálogo (#346)`
- **Placar 60/60 no staging (2026-12-22, `f75e5be9`, conta `teste1@staging.gamo.games`, `search` permanece LIGADO até o fim da Etapa 6):**

  | Métrica | Postgres (`SEARCH_ENGINE=postgres`) | Meilisearch (`SEARCH_ENGINE=meili`) | Delta |
  |---|---|---|---|
  | **Top 1 geral** | 25/60 (41,7%) | **41/60 (68,3%)** | **+16** |
  | **Top 5 geral** | 30/60 (50,0%) | **45/60 (75,0%)** | **+15** |
  | **Latência média** | 171 ms | **51 ms** | **−120 ms (3,3× mais rápido)** |
  | `exact` (T1 / T5) | 13/14 / 14/14 | **14/14 / 14/14** | +1 / 0 |
  | `typo` (T1 / T5) | 0/12 / 0/12 | **8/12 / 10/12** | +8 / +10 |
  | `abbreviation` (T1 / T5) | 2/10 / 4/10 | 2/10 / 2/10 | 0 / −2 |
  | `roman` (T1 / T5) | 3/8 / 4/8 | 2/8 / 4/8 | −1 / 0 |
  | `regional` (T1 / T5) | 4/6 / 5/6 | **5/6 / 5/6** | +1 / 0 |
  | `wordOrder` (T1 / T5) | 0/5 / 0/5 | **5/5 / 5/5** | +5 / +5 |
  | `accentPtEn` (T1 / T5) | 3/5 / 3/5 | **5/5 / 5/5** | +2 / +2 |
  | Grupo `games` (T1 / T5) | 16/40 / 21/40 | **23/40 / 27/40** | +7 / +6 |
  | Grupo `consoles` (T1 / T5) | 6/14 / 6/14 | **13/14 / 13/14** | +7 / +7 |
  | Grupo `accessories` (T1 / T5) | 3/6 / 3/6 | **5/6 / 5/6** | +2 / +2 |

  - **Melhoraram no Top 5 (19):** `zelda ocarian` (→T1), `chrono triger` (→T1), `residente evil 4` (→T1), `god of war ragnrok` (→T1), `holow knight` (→T1), `silente hill 2` (→T1), `donkey kong contry` (→T1), `crash bandicot` (→T2), `castlevania sinfony` (→T3), `playstaton 5` (→T1), `ps2 slim` (→T1), `gba sp` (→T1), `playstation 2 slim` (→T1), `slim playstation 2` (→T1), `switch oled` (→T1), `oled switch` (→T1), `memory card ps2` (→T1), `zelda breath of the wild switch` (→T1), `joy-con switch` (→T1). Subiram para Top 1 (2): `Donkey Kong Country` (T2→T1), `sekiro` (T2→T1).
  - **Pioraram — saíram do Top 5 (4, todas `abbreviation/games`):** `gta sa` (T2→MISS), `gta vice city` (T1→MISS), `mk3` (T1→MISS), `sotn` (T2→MISS). **Caiu de Top 1 mantendo Top 5 (1):** `final fantasy 7` (T1→T3).
  - **Causa confirmada no banco `gamo_staging`:** os 4 jogos têm `keywords = {}` e `0` aliases; `sotn` está no `slug` (`castlevania-sotn`, fora de `searchableAttributes` na Etapa 1a), enquanto `gta sa`, `gta vice city` e `mk3` só casavam no Postgres via `Game.description` (excluída do Meilisearch na Etapa 1a por ruído/tamanho). Todos são alvo direto da **Etapa 2 (Sinônimos)** (e avaliar incluir `slug` em `searchableAttributes` com typo desligado).
  - Nota: `SearchUsage` no `gamo_staging` ficou com 0 linhas porque `api-staging` roda com `DISABLE_BACKGROUND_JOBS=true` (o flush de 60 s não dispara no staging).

### Etapa 2 — Sinônimos (pequena)

1. Tabela `SearchSynonym` + tela no admin (Catálogo → Sinônimos): grupos como
   `ff = final fantasy`, `gta`, `sa = san andreas`, `re = resident evil`, `mk = mortal kombat`,
   `mega drive = genesis`, `snes = super nintendo`, `ps1 = psx = playstation`, e números romanos
   `2 = ii … 10 = x`. Salvar no admin manda para o Meilisearch na hora.
2. Lista inicial vem das "Buscas sem resultado" da Etapa 0.

**Andamento da Etapa 2 (2026-12-22, feita pelo Claude; o Antigravity ficou sem conta):**
- Adiantada para antes da 1c porque a 1b perdeu 4 siglas ("gta sa", "gta vice city", "mk3",
  "sotn") que o Postgres achava pela descrição do jogo.
- `SearchSynonym` (`terms String[]`, `note`) + migration `20261223000000_search_synonym` com 67
  grupos. A tabela "Buscas sem resultado" de produção estava vazia (seis horas de uso), então a
  lista saiu do placar e do conhecimento do catálogo: siglas de série, sigla colada a número
  (o Meilisearch não separa "mk3": precisa de grupo próprio), consoles e romanos 2–9.
  **`x`=10 e `i`=1 ficaram de fora**: "Mega Man X" acharia "Mega Man 10" e "Xbox" viraria
  "10box"; três buscas de proteção entraram no placar ("mega man x", "final fantasy x",
  "xbox one").
- Admin edita em Busca do catálogo → aba "Sinônimos" (Auditoria `SearchSynonym`). Cada escrita
  enfileira `search-apply-synonyms` no import-worker (nada de Meilisearch na requisição); setup e
  reindex completos já criam o índice com a lista e reaplicam se ela mudou no meio do reindex.
  Mudar sinônimo não reindexa documento: vale em segundos.
- Placar no staging (lista aplicada direto no Meilisearch do staging, que é só configuração do
  índice; a API não muda):

  | | Etapa 1b (sem sinônimos) | Etapa 2 (67 grupos) |
  |---|---|---|
  | Top 1 (60 originais) | 41/60 | **53/60** |
  | Top 5 (60 originais) | 45/60 | **57/60** |
  | abbreviation T1 / T5 | 2/10 / 2/10 | **10/10 / 10/10** |
  | roman T1 / T5 | 2/8 / 4/8 | **6/8 / 7/8** |
  | Com as 3 de proteção | — | Top 1 54/63, Top 5 60/63 |

  Nenhuma categoria piorou. Fora do Top 5: "metal ger solid" e "dualsok 4" (erro de digitação
  demais para a palavra) e "street fighter 2" (vem `street-fighter-2` e variações do II, mas o
  placar espera outros slugs).
- Achado do Mateus no mesmo dia: "transfer pack" não acha o "Transfer Pak" ao adicionar
  acessório. No Meilisearch já acha (testado em produção: também "rumble pack" e "expansion
  pack"); a tela de adicionar usa `GET /api/accessories`, que ainda é Postgres. Resolve na
  Etapa 1c (Prompt 5), que vira a próxima.

**Incidente 2026-12-22 (~22h–00h30 BRT): produção sorteando entre dois Meilisearch.** O serviço
do staging se chamava `search` e está na rede `gamo_default` da produção; o Compose registra o
nome do serviço como nome de rede (o alias `search-staging` não substitui). `search` passou a
resolver para os dois containers: metade das buscas da API e das tarefas do worker ia para o
Meilisearch do staging e levava `invalid_api_key`. Para o usuário a busca do topo não quebrou
(o disjuntor devolve para o Postgres), mas o Meilisearch ficou meio desligado e uma reindexação
de hardware falhou (a seguinte passou). Correção: staging parado, serviço renomeado para
`search-staging` (commit no gamo-api, compose copiado na VPS com backup), produção conferida
20/20. Regra no README do deploy: nenhum serviço do staging com nome igual a um da produção.

**Andamento da Etapa 1c (2026-12-22, execução autônoma noturna, sem push):**
- Implementado e validado:
  - `gamo-api`: `MAX_SEARCH_LIMIT`/`CATALOG_SEARCH_ID_LIMIT = 1000` e `orderByIds` compartilhado em
    `src/modules/searchIndex/searchIndex.query.ts` (reusado por `search.service.ts`).
  - `GET /api/games?search=`, `GET /api/consoles?search=` e `GET /api/accessories?search=`:
    `sort` opcional nos schemas; com texto e motor respondendo, filtra `id IN [ids]` com todos os
    demais filtros e visibilidade (`approved`/`createdBy`); `sort=relevance` ou omitido usa a ordem
    do Meilisearch (substituindo pool de 500 + `calculateRelevance`, inclusive com paginação
    `skip > 500` via `meiliPagination` em `game.repository.ts`); outros `sort` ordenam no Postgres
    dentro dos IDs; motor `null` → código Postgres atual sem mudança.
  - `GET /api/games/suggest` (`findPossibleGameDuplicates`): tenta `searchCatalogIds("games", name, { limit: 10 })` primeiro, mantendo fallback Postgres (`fuzzyFallback: true`).
  - `gamo-app`: debounce de 300 ms em `hooks/useCatalogSearch.ts` (atende `app/add-item/game.tsx`, `app/lists/editor.tsx`, `components/collectionSet/AddCollectionSetItemsModal.tsx` e todos os autocompletes) com limpeza ao apagar abaixo de `minLength`.
  - Testes: `catalogSearch.meili.test.ts` (11 testes), `search.service.test.ts` e `game.analyzeGameForManualRegistration.test.ts` atualizados; suíte inteira do `gamo-api` passou (**683/683 arquivos, 7.682 testes**, `tsc --noEmit` EXIT 0 com heap 8 GB). No `gamo-app`: Jest `hooks/useCatalogSearch.test.tsx` (5/5 PASS) e `tsc --noEmit` EXIT 0.
  - `/test-coverage-review`: sem bloqueadores (cobertura de ordem Meilisearch, paginação > 500, interseção de filtros/`ids`, item desaprovado filtrado, lista vazia, fallback `null` no catálogo e no suggest, e debounce/cancelamento no app).
  - Placar `search:score` (66 queries, incluindo `"transfer pack"`, `"rumble pack"`, `"expansion pack"` conferidos em `gamo_staging`) antes × depois no staging (`teste1@staging.gamo.games`):

    | Modo | Métrica | Antes (1c off) | Depois (1c on, `a257daf1`) | Delta |
    |---|---|---|---|---|
    | `global` | Top 1 / Top 5 | 57/66 (86,4%) / 63/66 (95,5%) | **57/66 (86,4%) / 63/66 (95,5%)** | 0 / 0 |
    | `global` | Latência média | 113 ms | **68 ms** | −45 ms |
    | `catalog` | Top 1 / Top 5 | **8/66 (12,1%) / 19/66 (28,8%)** | **57/66 (86,4%) / 63/66 (95,5%)** | **+49 / +44** |
    | `catalog` | Games (T1 / T5) | 1/42 / 5/42 | **35/42 / 40/42** | +34 / +35 |
    | `catalog` | Consoles (T1 / T5) | 7/15 / 12/15 | **14/15 / 15/15** | +7 / +3 |
    | `catalog` | Accessories (T1 / T5) | 0/9 / 2/9 | **8/9 / 8/9** | +8 / +6 |
    | `catalog` | Latência média | 194 ms | 202 ms (1 outlier: `fifa 98` 8.304 ms) | +8 ms |

  - Conferência manual no staging (`a257daf1`, publicado com `./staging.sh api`):
    - `GET /api/games?search=zelda+ocarian&perPage=5` → `the-legend-of-zelda-ocarina-of-time` em 1º.
    - `GET /api/consoles?search=slim+playstation+2&perPage=5` → `ps2-slim` em 1º.
    - `GET /api/accessories?search=transfer+pack&perPage=5` → `n64-transfer-pak` em 1º.
    - `GET /api/games/suggest?name=zelda+ocarian` → `the-legend-of-zelda-ocarina-of-time` em 1º.
  - Commits locais (sem push):
    - `gamo-api`: `d2855b9e` (`feat(busca): integrar Meilisearch no catálogo e no suggest de jogos (#346)`), `a257daf1` (`feat(busca): adicionar acessórios ao placar e modo catalog no search:score (#346)`).
    - `gamo-app`: `bfa816f` (`feat(busca): adicionar debounce de 300ms no useCatalogSearch (#346)`).

**Andamento da Etapa 4 (2026-12-22/23, execução autônoma noturna, sem push):**
- Implementado e validado:
  - Banco/migration (`20261223120000_search_engine_monitoring`, fora da lista `catalog` do `seed-staging.sql`):
    - `SearchEngineSnapshot` (retratos periódicos de saúde/versão/docs/disco/fila/falhas 24h, retenção 30 dias);
    - `SearchEngineDaily` (ok, motivos de fallback `timeout`/`error`/`circuitOpen`/`authError`, `circuitOpens`, `latencySumMs`, `latencyMaxMs`);
    - `SearchSyncState.lastCheckedAt` (atualizado mesmo sem jogos alterados, evitando falso alerta na madrugada).
  - `import-worker`: tarefa `search-stats-snapshot` enfileirada a cada 15 min em `searchIndex.cron.ts` (`searchIndex.stats.ts`, único processo com `MEILI_MASTER_KEY`; grava `healthy=false` quando fora do ar e apaga snapshots > 30 dias).
  - API: `searchEngineMetrics.service.ts` (contadores em memória + janela móvel de 60 min + flush 60 s via `scheduleInterval` em `app.ts`), integrado em `searchIndex.query.ts`.
  - Interruptor: `searchEngineConfig.service.ts` (`SystemSettings.searchEngine` = `meili` | `postgres`, cache 30 s, trava geral `SEARCH_ENGINE=postgres` no env sempre vence).
  - Rotas admin em `/api/admin/search-engine`: `GET /status` (admin; calcula `alert.isRed` nas 5 regras), `POST /reindex` e `PUT /mode` (só `SUPER_ADMIN`, mesma `dedupeKey` do cron e Auditoria).
  - `gamo-admin`: card `SearchEngineCard.tsx` integrado em `pages/dashboard/SystemStatusSection.tsx` (status, versão, modo efetivo, texto fixo `"limite 512 MB / 1 CPU"`, docs, disco, fila, última sync, % quedas hoje/7d/1h, latência, gráficos 30d de disco e % queda, ações `SUPER_ADMIN` com `<Dialog>` MUI sem `window.confirm`). Commit `2e64e86` (`SearchEngineCard.test.tsx` 4/4, `tsc -p tsconfig.app.json` e `eslint` EXIT 0).
  - Catálogo de funcionalidades: ficha **#224** ("Busca (Meilisearch) — monitoramento e controle") criada via `node tools/gamo-admin.mjs features create`.
  - Suíte inteira do `gamo-api` passou (**684/684 arquivos, 7.691 testes**), `tsc --noEmit` EXIT 0, `eslint` EXIT 0.
  - Fix pós-conferência no staging: `GET /api/admin/search-engine/status` acusou `WorkerTask.lastError` inexistente no schema Prisma (o campo real é `error`). Corrigido em `searchEngine.admin.service.ts` (`4a6b7289`), revalidado com `tsc --noEmit` EXIT 0 e suíte inteira (**685/685 arquivos, 7.697 testes**).
  - Staging publicado: `admin-staging` (`2e64e86`, bundle `index-BL0yOiVF.js`, HTTP 200 conferido) e `api-staging` (`4f12f1ac`, `healthy`, com o fix `4a6b7289`, Etapa 1d `fc8e9429` e correções `698df11d` + `4f12f1ac`; `search-staging` `healthy`).
  - Conferência manual no staging (2026-12-23, `4f12f1ac`, `SUPER_ADMIN` em `gamo_staging`):
    - `GET /api/admin/search-engine/status` → **HTTP 200**, `configured: true`, `envMode: "meili"`, `effectiveMode: "meili"`, `containerLimitLabel: "limite 512 MB / 1 CPU"`, `syncState` (`games: 229065`, `hardware: 2582`, sem erro), `pendingTasksCount: 0`, `failedTasksCount: 0`. `alert.isRed: true` com motivos esperados no staging (sem `import-worker` e `DISABLE_BACKGROUND_JOBS=true`).
    - `https://admin-staging.gamo.games/` → **HTTP 200** com bundle `index-BL0yOiVF.js`.
  - Commits locais (sem push):
    - `gamo-api`: `8d7791cf` (`feat(busca): monitoramento, métricas diárias, interruptor e rotas admin do Meilisearch (#346)`), `fff78577` (`docs(busca): documentar Etapa 4 no mapa da API e README de deploy (#346)`), `4a6b7289` (`fix(busca): usar campo error de WorkerTask no status do Meilisearch (#346)`).
    - `gamo-admin`: `2e64e86` (`feat(dashboard): card Busca (Meilisearch) com monitoramento, reindex e interruptor (#346)`).

**Andamento da Etapa 1d (2026-12-22/23, execução autônoma noturna, sem push):**
- Implementado e validado:
  - `market.repository.ts`: `resolveMarketCatalogSearchIds(search, itemTypes)` consulta `searchCatalogIds(..., { limit: 1000 })` em paralelo apenas para os tipos pedidos (`GAME`, `CONSOLE`, `ACCESSORY`), substituindo busca textual em `fetchUserGames`/`Consoles`/`Accessories` e `countUserGames`/`Consoles`/`Accessories` (`UserConsole.consoleVariantId` obrigatório; `UserAccessory.accessoryId` nullable → `OR` com `variant.accessoryId`). **Kits e serviços permanecem 100% no Postgres.**
  - `publicProfile.repository.ts` (`getUserGamesPublic`, `getUserConsolesPublic`, `getUserAccessoriesPublic`) e `publicProfile.service.ts` (`listUserGamesPlatformsSummary`): mesma troca por IDs do catálogo; vazio retorna `{ items: [], total: 0 }` / `{ items: [] }`; motor `null` → código Postgres atual.
  - Rotas `/mine` (`userGame.repository.ts`, `userConsole.repository.ts`, `userAccessory.repository.ts`): mesma troca por IDs do catálogo com fallback Postgres quando `null`.
  - Testes: `src/modules/search/__tests__/stage1d.meili.test.ts` (6 testes cobrindo `market`, `publicProfile`, resumo de plataformas, `/mine`, kits/serviços no Postgres, lista vazia e fallback `null`). Suíte inteira do `gamo-api`: **685/685 arquivos, 7.697 testes PASS**, `tsc --noEmit` EXIT 0, `eslint` EXIT 0.
  - `/lgpd-review`: **sem achados bloqueantes** — nenhum anúncio, coleção ou dado pessoal vai para o índice do Meilisearch (somente IDs do catálogo retornados; filtros de privacidade, bloqueio, moderação e status continuam no Postgres). `SearchEngineSnapshot` e `SearchEngineDaily` não guardam dado pessoal nem texto buscado e ficaram fora da lista `catalog` de `deploy/staging/seed-staging.sql`.
  - `/test-coverage-review`: **sem achados bloqueantes**.
  - Commits locais (sem push):
    - `gamo-api`: `fc8e9429` (`feat(busca): integrar IDs do Meilisearch no marketplace, perfis e rotas /mine (#346)`).

**Correções da revisão (2026-12-23, sem push):**
- **1. `matchingStrategy: "all"` nos usos de filtro (`gamo-api`: `698df11d`):**
  - `SearchCatalogIdsOptions` em `searchIndex.query.ts` ganhou `matchAll?: boolean` (envia `matchingStrategy: "all"` ao Meilisearch mantendo erros de digitação e sinônimos; omitido no padrão `"last"`).
  - Aplicado `matchAll: true` em `market.repository.ts` (`resolveMarketCatalogSearchIds`), `publicProfile.service.ts`, `publicProfile.repository.ts`, `/mine` (`userGame`, `userConsole`, `userAccessory`) e nos catálogos (`game.repository.ts`, `console.service.ts`, `accessory.service.ts`) quando `sort` existe e é diferente de `"relevance"`.
  - Mantido o padrão `"last"` em `searchGlobal`, catálogo por relevância/omitido e checagem de duplicado (`findPossibleGameDuplicates`).
  - Validação: `tsc --noEmit` EXIT 0, `eslint` EXIT 0, `685/685` arquivos unitários (`7.712` testes PASS; único erro foi `stories.active.db.test.ts` porque o Postgres local `127.0.0.1:5432` está desligado com Docker Desktop parado).
- **2. Itens não aprovados não somem (`gamo-api`: `4f12f1ac`):**
  - No marketplace (`fetch*` e `count*` de jogos, consoles e acessórios), perfil público (e resumo de plataformas), rotas `/mine` e `searchMarketplace`, a busca por IDs do Meilisearch passou a fazer `OR` com o critério antigo do Postgres restrito a não aprovados (`Game.approved = false`, `ConsoleVariant`/`Console` — mais `Skin` no perfil — e `Accessory`/`AccessoryVariant`/`variant.accessory`). Com 0 IDs vindos do Meilisearch, roda apenas o ramo de não aprovados (guardando `words.length === 0` para nunca gerar `{ AND: [] }`).
  - No catálogo (`listGamesWithCount`, `listConsoleVariantsByMeiliOrder`, `listAccessoriesByMeiliOrder`) e em `findPossibleGameDuplicates`, quando há `userId`, itens não aprovados criados pelo próprio usuário entram no `OR` e são preservados na ordenação mesmo com 0 IDs. Em `console.service.ts`, `filters.ids` passou a ser mantido junto com `meiliIds`.
  - Validação: `tsc --noEmit` EXIT 0, `eslint` EXIT 0, `685/685` arquivos unitários (`7.716` testes PASS; único erro foi `stories.active.db.test.ts` sem Postgres local).
- **3. Latência de `"fifa 98"` no staging (3 rodadas seguidas, `SEARCH_SCORE_ROUTE=catalog`, 66 queries):**
  - Rodada 1: **53 ms** (TOP 1; média geral 122 ms; Top 1: 56/66, Top 5: 62/66).
  - Rodada 2: **47 ms** (TOP 1; média geral 58 ms; Top 1: 57/66, Top 5: 63/66).
  - Rodada 3: **44 ms** (TOP 1; média geral 52 ms; Top 1: 57/66, Top 5: 63/66).
  - Conclusão: bem abaixo de 1 s nas 3 rodadas; os 8.304 ms da rodada noturna foram um outlier isolado, sem necessidade de investigar plano SQL.
- **4. Conferência manual no staging (`4f12f1ac`, conta `teste1@staging.gamo.games`):**
  - `GET /api/market?search=borderlnds+2` → **HTTP 200**, `total: 2` (`Borderlands 2`, `Borderlands 2`).
  - `GET /api/market?search=2+half+life` → **HTTP 200**, `total: 2` (`Half-Life`, `Half-Life 2` — `Half-Life` casa `"2"` por plataforma).
  - `GET /api/public/profile/teste-1/games?search=tomb+raidr` → **HTTP 200**, `total: 1`.
  - `GET /api/public/profile/teste-1/games?search=grand+theft+auto+5` → **HTTP 200**, `total: 1` (sinônimo `5 = v`).
  - `GET /api/public/profile/teste-1/games/platforms-summary?search=tomb+raidr` → **HTTP 200**, `count: 1` (`PlayStation 3`).
  - `GET /api/user-games/mine?search=tomb+raidr` → **HTTP 200**, `total: 1` (`Tomb Raider`).
  - Nota de comportamento esperado de `matchAll: true`: `grand teft auto 5` deu `total: 0` em filtros (`matchAll: true`, tanto no perfil quanto em `/api/games?sort=name-asc`) porque `"teft"` tem 4 letras (abaixo do mínimo padrão de 5 letras para 1 erro de digitação no Meilisearch), enquanto `/api/games?search=grand+teft+auto+5` (padrão `"last"`) retorna `Grand Theft Auto V` em 1º (`total: 407`).

## Pendências para o Mateus (noite de 2026-12-22)

- **B6 — Central de avisos para alerta vermelho do Meilisearch:** a central "Para conferir" (`triageInbox.service.ts`) hoje é exclusiva para itens de triagem de catálogo (`game`/`hardware`/`platform` em `*AiReview`) e não suporta avisos operacionais/infraestrutura. Seguindo a regra do pedido, não foi criado e-mail novo e o alerta ficou apenas no card vermelho do Dashboard. Se quiser ver quedas do Meilisearch também na central, vale criar uma seção/tabela de alertas operacionais lá.

### Etapa 3 — Pessoas (índice `users`; `listings` descartado)

**Decisão (2026-12-23):** o índice de anúncios (`listings`) **não entra** — o marketplace já busca pelos IDs do catálogo desde a Etapa 1d.

**Andamento da Etapa 3 (2026-12-23, sem push):**
- **Implementado e validado:**
  - Migration `20261223160000_search_users_index`: adiciona `SearchEngineSnapshot.usersDocs` (`Int @default(0)`) e índice `User_updatedAt_id_idx` (`@@index([updatedAt, id])`). `SearchEngineSnapshot` e `SearchSyncState` permanecem fora da lista `catalog` do `seed-staging.sql`.
  - Índice `users` (`searchIndex.client.ts` / `searchIndex.documents.ts`):
    - Documento mínimo (LGPD): **apenas** `{ id, nickname, slug }` (se `nickname` vazio, usa `slug`); sem nome civil, e-mail, telefone, cidade/UF, foto, nível ou XP. `searchableAttributes: ["nickname", "slug"]`.
    - **Sem sinônimos do catálogo** (`withSynonyms` nunca se aplica a `users`; `applySearchSynonyms` só toca `games` e `hardware`).
    - Fora do índice: `deletedAt` preenchido (inclui anonimizada), `SUPER_ADMIN`, `blocked=true`, `blockedUntil` futuro e `shadowbannedAt` preenchido. `requiresModeration` continua filtrado no Postgres.
    - `setupSearchIndexes` cria nova chave `gamo-api-search-only` cobrindo `["games", "hardware", "users"]` quando a chave existente só cobre `games`/`hardware` (sem apagar a antiga).
  - Sincronização no `import-worker` (`searchIndex.sync.ts`, `searchIndex.cron.ts`, `workerTaskHandlers.ts`):
    - `search-sync-users-incremental` a cada 60 s por `(updatedAt, id)` (para novos apelidos);
    - `search-reindex-users-full` a cada 15 min (`users_tmp` + `swapIndexes`);
    - `search-remove-user` (payload só `{ userId }`) enfileirada na hora (sem `MEILI_URL` não enfileira; erro só loga) em `user.service.anonymizeUser`, `admin.service.deleteUser`, `userRestrictions.suspendUser`, `userRestrictions.setUserShadowban(true)`, `admin.controller.updateSellerSettings(blocked=true)` e `childSafety`.
  - Motor e rotas: `kind: "users"` e atalho `searchUserIds` em `searchIndex.query.ts`.
    - `user.repository.searchUsers` (busca do topo e menções): padrão `"last"` + `orderByIds`, mantendo `deletedAt: null`, `PUBLIC_AUTHOR_WHERE` e `notIn` bloqueados no Postgres; `search.service.ts` propaga `useMeili`.
    - `getCollectors`, `countCollectors` e `getCollectorsForMap`: `matchAll: true` e `u.id = ANY(${ids}::int[])` no SQL cru (`0` IDs = vazio/0; `null` = `ILIKE` atual); `user.service.getCollectors` resolve os IDs uma única vez para página e total.
    - **Aceito:** busca por pedaço no meio da palavra deixa de funcionar (prefixo e erro de digitação passam a funcionar).
  - `gamo-admin` (`9434562`): card **Busca (Meilisearch)** (`SearchEngineCard.tsx`) exibe contagem de usuários (`usersDocs`), última sincronização de usuários e botão **"Reindexar usuários"** (`SUPER_ADMIN`, diálogo MUI).
  - Testes: `tsc --noEmit` EXIT 0, `eslint` EXIT 0, `gamo-api` `685/687` arquivos (`7.730` testes PASS na rodada cheia + `15/15` em `searchUsers`/`collectorsPrivacy` + `23/23` nos 4 testes reforçados); `gamo-admin` `tsc`, `eslint` e `SearchEngineCard.test.tsx 4/4` PASS.
  - `/lgpd-review`: **sem achados bloqueantes** (8/8 conformes; 2 observações pré-existentes `BAIXO` e 1 informativa sobre revogar a chave `search-only` antiga após a troca em produção).
  - `/test-coverage-review`: reforçados `userRestrictions.test.ts`, `childSafety.test.ts`, `admin.updateSellerSettings.blockInfluencer.test.ts` e `searchEngine.monitoring.test.ts` (`688cf21a`); `admin.service.deleteUser` permanece como gap conhecido em `TESTING_GAPS.md`.
  - Catálogo de funcionalidades: ficha **#224** atualizada via `node tools/gamo-admin.mjs features update 224`.
- **Conferência no staging (`c6324cf5` API + `9434562` admin, contas `teste1..teste10`):**
  - `search-setup.js` criou nova chave `gamo-api-search-only` (`uid=0ede67f3-...`) cobrindo `games`, `hardware` e `users` e atualizou `/opt/gamo/staging/api-staging.env` (backup `api-staging.env.bak-users`).
  - `search-reindex.js --direct users` → **`indexed=10, durationMs=1275`**.
  - Chaves dos documentos em `/indexes/users/documents`: **`[['id', 'nickname', 'slug']]`**; `/indexes/users/settings/synonyms`: **`{}`**.
  - `GET /api/search?q=teste1` → HTTP 200 (`teste-1` em 1º); `q=tste10` → HTTP 200 (`['teste-10']`); `q=teste-3` → HTTP 200 (`teste-3` em 1º).
  - `GET /api/user/search?q=teste2` → HTTP 200 (`teste-2` em 1º); `q=tste10` → HTTP 200 (`['teste-10']`); `q=teste-4` → HTTP 200 (`teste-4` em 1º).
  - `GET /api/user/collectors?search=teste1` → HTTP 200 (`total=10`); `search=tste10` → HTTP 200 (`total=1`, `['teste-10']`); `search=teste-5` → HTTP 200 (`total=1`, `['teste-5']`); `search=zzzznaoexiste` → HTTP 200 (`total=0`).
  - `GET /api/user/collectors/map?...&search=teste1` → HTTP 200 (`count=10`); `search=tste10` → HTTP 200 (`count=1`, `['teste-10']`).
  - `GET /api/admin/search-engine/status` → HTTP 200 (`syncState.users.lastDocCount=10`, `lastError=null`).
  - `https://admin-staging.gamo.games/` → HTTP 200 (`index-BqGMXFkV.js`).
- **Commits locais (sem push):**
  - `gamo-api`: `3dad93a4` (`feat(busca): índice users sem sinônimos, sync, remoção imediata e snapshot (#346)`), `ee2314ca` (`feat(busca): integrar índice users em searchUsers, busca do topo e collectors (#346)`), `c6324cf5` (`docs(busca): documentar índice users e passos de deploy da Etapa 3 (#346)`), `688cf21a` (`test(busca): reforçar testes de remoção imediata e monitoramento de users (#346)`).
  - `gamo-admin`: `9434562` (`feat(dashboard): exibir contagem de usuários e reindex de users no card Meilisearch (#346)`).

### Etapa 4 — Admin e operação (pequena)

Card no admin → Sistema: Meilisearch no ar, tamanho dos índices, fila pendente, botão "Reindexar".
Documentar no `deploy/README.md` e no `gamo_api_map.md`.

## Decisões para o Mateus

1. **Meilisearch** (recomendado) ou ficar no Postgres com texto completo?
2. **Começar pelo catálogo** (jogos + consoles + acessórios, Etapas 0–2) e deixar anúncios/pessoas
   para depois? (recomendado: é onde está a maior parte dos erros e não tem dado pessoal)
3. ~~**Memória da VPS:** reduzir o builder do deploy ou ir para um plano com mais RAM antes?~~
   **Respondida no estudo de 2026-12-21:** reduzir o builder (Etapa -1); plano maior só se o teste no
   staging mostrar indexação bem acima de 512 MB.

## Regras

- Português nos comentários/docs, inglês no código; sem `any`; testes Vitest para a fila, o
  fallback para o Postgres (Meilisearch fora e lento) e o placar de buscas.
- Staging primeiro (`./staging.sh api`), produção só com ok. Commits seletivos, sem push.
- Nada de reindexação pesada dentro da API; nada de IA paga.

## Estudo de capacidade da VPS (2026-12-21)

Feito para responder "a VPS aguenta ou fica arriscado?". Medido na produção em 2026-12-21 ~08:20
(horário de Brasília), com tudo no ar (produção + staging), sem build rodando.

### Memória e máquina

VPS Hostinger KVM 2: **7,7 GB de RAM, 2 CPUs**, swap de 2 GB (`/swapfile`), disco 96 GB (67 GB
livres). `free -m`: 4,4 GB usados, **3,5 GB disponíveis**, **980 MB de swap em uso** (sinal de que a
máquina já passou aperto — os builds de 2026-12-20/21).

`docker stats --no-stream` (uso / limite):

| Container | Memória | Limite |
|---|---|---|
| `buildx_buildkit_gamo-limited0` (builder do deploy, **parado**) | **2,05 GB** | 5 GB |
| `postgres` | 618 MB | sem limite |
| `api` | 457 MB | sem limite |
| `web` | 294 MB | sem limite |
| `import-worker` | 220 MB | 512 MB |
| `world` | 155 MB | 768 MB |
| `caddy` | 58 MB | sem limite |
| staging (`api`/`world`/`web`) | 54 + 85 + 18 MB | 768/384/768 MB |
| `coturn`, `dozzle` | 16 + 10 MB | — |

O maior consumidor é o **builder do deploy**, mesmo parado: cresce a cada build e não devolve a
memória. Durante um build pode ir a 5 GB. Foi isso (não o tráfego) que derrubou os deploys da API.

### Os builds que estouraram (contexto)

- 2026-12-20: `tsc` completo no build da imagem da API usou ~3,6 GB → VPS sem memória, exit 137,
  runner da API caiu.
- 2026-12-21 06:40: `tsc --noCheck` (tentativa de correção) ainda usou **3,8 GB** (medido localmente
  com `--extendedDiagnostics`: 1 milhão de linhas de definições, a maior parte do client do Prisma) →
  "JavaScript heap out of memory" com limite de 2,5 GB. Produção não caiu (build quebra antes da troca).
- Correção (gamo-api 02a99c55, em prod 2026-12-21 07:08): `build:docker` = `scripts/transpile-build.mjs`
  (`ts.transpileModule` arquivo por arquivo): **~0,5 GB e ~20 s**, JS idêntico byte a byte ao do tsc
  (1.711 `.js`; 10 `.json` com o mesmo conteúdo). Checagem de tipos ficou só no pre-push.
- Ainda NÃO medido: o build do site (Next.js), que é hoje o que mais pede ao builder.

### Tamanho do que vai para o índice (produção, 2026-12-21)

| Tabela | Linhas |
|---|---|
| `Game` | **228.400** |
| `GameAlias` | 11.065 |
| `ConsoleVariant` | 333 |
| `Accessory` | 2.293 |

O plano original falava em "catálogo" sem número; 228 mil jogos é bem mais do que a estimativa
de ~150–400 MB supunha.

### Quanto o Meilisearch pediria

- **Busca:** leve — ~200–500 MB residentes para esse catálogo, CPU quase zero, poucos ms por busca.
  O banco dele é mapeado em memória (LMDB); parte do "uso" é cache de página que o kernel devolve.
- **Indexação:** é o pico. Indexar os 228 mil de uma vez usa muita CPU e memória; sem limite ocupa os
  2 núcleos (mesmo tipo de problema da planilha de 2026-10-22). Controle: limite do container
  (512 MB / 1 CPU), `MEILI_MAX_INDEXING_THREADS=1`, `MEILI_MAX_INDEXING_MEMORY=256Mb`, reindexação
  completa só de madrugada (02h–05h, menor uso; atenção ao reinício automático do SO às 03:00 quando
  há atualização pendente). No dia a dia só entram as poucas mudanças do catálogo pela `SearchOutbox`.
- Disco: índice de alguns GB no máximo; há 67 GB livres.

### Conclusão e ordem recomendada

1. **Etapa -1** (reduzir o builder) antes de tudo — é o risco real, com ou sem Meilisearch.
2. **Etapa 0** (buscas sem resultado): custo de memória zero e mostra o tamanho do problema.
3. **Etapa 1 no staging** com os limites acima, medindo o pico da indexação completa; se passar
   bem de 512 MB ou travar a máquina, reavaliar (aí sim plano com mais RAM). Parar o do staging depois.
4. **Produção** com o fallback para o Postgres (timeout de 300 ms + `SEARCH_ENGINE=postgres`).

Sem o passo 1, a soma (builder até 5 GB + Meilisearch indexando + produção) pode esgotar a memória
durante um deploy. Com o passo 1, **não precisa de plano maior de VPS agora**.

### Como repetir as medições

```bash
ssh -i ~/.ssh/gamo_staging_rsa deploy@179.198.100.200 'free -m; swapon --show; nproc; df -h /;
  docker stats --no-stream --format "{{.Name}}\t{{.MemUsage}}\t{{.CPUPerc}}" | sort -k2 -h'
# tamanho do catálogo (o usuário do banco NÃO é postgres; </dev/null por causa do exec)
cd /opt/gamo && docker compose exec -T postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -At \
  -c "select count(*) from \"Game\""' </dev/null
```

Para medir o pico de um build: `docker stats` do `buildx_buildkit_gamo-limited0` durante o job, ou
`--extendedDiagnostics` localmente para o TypeScript.

## Como retomar

1. Responder as decisões em aberto ("Decisões para o Mateus": 1 e 2; a 3 já foi respondida).
   Recomendação registrada: Meilisearch, começando só pelo catálogo (Etapas 0–2).
2. Refazer as medições de "Como repetir as medições": o catálogo cresce e a memória livre muda.
3. Seguir a ordem da "Conclusão": Etapa -1 (builder) → Etapa 0 → Etapa 1 no staging → produção.
   A Etapa -1 e a Etapa 0 valem a pena mesmo se o Meilisearch for descartado.
4. Mover a #346 para "Fazendo" e comentar na tarefa o que foi decidido.


### Etapa 3 em produção (2026-12-23)

- Deploy da API com `f897c524` (disjuntor separado para `users`: falha no índice de pessoas não
  desvia a busca do catálogo para o Postgres). Migration `20261223160000_search_users_index` às 10:40.
- `search-setup.js --print-search-key` criou a chave `gamo-api-search-only` nova (uid `1b28e252-…`,
  cobre games, hardware e users); gravada em `/opt/gamo/api.env` sem exibir o valor (backup
  `api.env.bak-20261223-1050-users-key`) + `swap.sh api`.
- `search-reindex.js users` → DONE, `SearchSyncState.users.lastDocCount = 3060`.
- Teste por dentro da VPS (só contagens): busca do topo devolve pessoas; `SearchEngineDaily` sem
  `fallbackAuthError` nem disjuntor aberto.
- Pendente: apagar a chave search-only antiga no Meilisearch depois de 1–2 dias estável; trocar a
  `MEILI_MASTER_KEY` do staging (apareceu num traceback do Antigravity).
- **Ajuste (2026-12-23, `gamo-api` `d3888aec`):** `SUPER_ADMIN` volta a ser indexado em `users` e
  encontrável em `searchUsers` (`GET /api/user/search` para menções, convites e privacidade, e na
  busca do topo), como era antes da Etapa 3. Continuam escondendo `SUPER_ADMIN` no Postgres:
  `getCollectors`, `countCollectors`, `getCollectorsForMap` e a lista "recentes/em alta"
  (`isRecent`) do `searchGlobal`. **Depois do deploy da API, o reindex automático de 15 min do
  `users` coloca as contas `SUPER_ADMIN` de volta sozinho; não precisa de passo manual.**

### Andamento da #363 — Busca do topo em blocos e chips + `/busca` (2026-12-23)

- **Commits locais (sem push):**
  - `gamo-api`: `fea57fa6` (resposta aditiva completa + testes), `a69138a6` (filtros LGPD em
    `isRecent` e `searchUsers`, `resolveUserCount` paginado e `gamo_api_map.md`), `d3888aec`
    (`#346`: `SUPER_ADMIN` de volta em `users`/`searchUsers`), `64b1c8fa` (`limit: 0` + contagem
    dos chips com `matchAll: true`, nits de `bestMatch`).
  - `gamo-web`: `aee12e99` (`useGlobalSearch`, `SearchChips`, `SearchResultsView`, `SearchModal`,
    página `/busca` com `noindex`, i18n PT+EN e testes), `4f0dbed5` (E2E `global-search.spec.ts`
    atualizado, teste de `signal` abortado em `api-client.test.ts`, cobertura de `consoleSlug`/
    leilão/`isTooShort`/paginação e `gamo_functionality_map.md`).
  - `gamo-app`: `fb598df` (`useGlobalSearch` com `AbortSignal` + `GlobalSearchModal` em
    `SectionList`/chips horizontais, i18n PT-BR+EN e testes Jest), `b98bc89`
    (`gamo_app_feature_map.md`).
- **API (`GET /api/search`, aditiva):**
  - Campos legados (`games`, `consoles`, `accessories`, `collectors`, `marketplace`, limite 5 sem
    `type`) preservados para app antigo e `kit.service.ts`.
  - Novos campos: `catalog` (jogos/consoles/acessórios intercalados por `_rankingScore` do
    Meilisearch ou round-robin no Postgres, sem duplicar `bestMatch`), `bestMatch`, `counts`,
    `blocks` (`market`: 3, `catalog`: 4, `users`: 2), além de `type` + `page` (limite 20, `items`,
    `page`, `hasMore`). Leilões ativos anexados em 1 query (`auctionBid` em reais).
  - **Regra do `bestMatch` (`isStrongBestMatch`):** busca normalizada ≥ 3 letras e 1º item do
    catálogo com nome normalizado exatamente igual, **ou** começando com a busca inteira em
    fronteira de palavra com 2+ palavras (ex.: `"super mario 64"` → `"Super Mario 64 DS"`) ou
    cobertura ≥ 65% (ex.: `"mario"` NÃO bate em `"Mario Kart 64"`, `"zelda"` NÃO bate em
    `"Zelda Ocarina of Time"`, `"chrono"` bate em `"Chrono"`). `listingCount`/`minPrice`/`currency`
    vêm de `groupBy` por moeda sem conversão.
  - **Contagem dos chips (`counts`):** `games`, `consoles`, `accessories` e `users` usam consultas
    dedicadas `{ limit: 0, matchAll: true }` (só `estimatedTotalHits`) em paralelo, para não inflar
    o chip com acertos parciais; as listas seguem no padrão `"last"` para manter relevância.
    Marketplace usa teto `51` (UI exibe `"50+"`). Observação: em buscas com erro ou múltiplas
    palavras soltas, o chip pode mostrar `5` enquanto a lista paginada (`"last"`) traz mais itens
    parciais (comportamento esperado da combinação `"last"` na lista + `matchAll` na contagem).
- **Medição no staging (2026-12-23, `api-staging` `64b1c8fa`, `web-staging` `4f0dbed5`):**

| Busca | Fria (ms) | Aquecida (ms) | `bestMatch` | `counts` (M/G/C/A/U) |
|---|---:|---:|---|---|
| `super mario 64` | 302 | 122 | `game:Super Mario 64` | 0 / 5 / 0 / 0 / 0 |
| `mario` | 66 | 53 | `null` | 0 / 701 / 0 / 42 / 0 |
| `zelda ocarian` | 101 | 67 | `null` | 0 / 5 / 0 / 0 / 0 |
| `ps2 slim` | 56 | 96 | `null` | 0 / 0 / 1 / 5 / 0 |
| `transfer pack` | 50 | 57 | `null` | 0 / 0 / 0 / 0 / 0 |
| `final fantasy 7` | 64 | 54 | `null` | 0 / 26 / 0 / 0 / 0 |
| `gta sa` | 86 | 40 | `null` | 0 / 4 / 0 / 0 / 0 |
| `chrono trigger` | 109 | 58 | `game:Chrono Trigger` | 0 / 1 / 0 / 0 / 0 |
| `teste1` | 69 | 63 | `null` | 0 / 10 / 0 / 1 / 10 |
| `mega drive` | 145 | 148 | `null` | 0 / 1000 / 7 / 99 / 0 |

  - **Resumo:** fria `p50=69 ms`, `p95=302 ms`, `max=302 ms` (1ª chamada ainda aqueceu o pool);
    **aquecida `p50=58 ms`, `p95=148 ms`, `max=148 ms`** (meta `p95 < 300 ms` atendida).
  - **Conferência `SUPER_ADMIN` após `reindexUsersFull` no staging (`13` usuários em `1.3 s`):**
    `GET /api/user/search` (`status=200, count=1, foundExactSlug=true`), busca do topo
    (`status=200, collectorsCount=1, foundInTop=true`), `GET /api/user/collectors`
    (`status=200, total=0, foundInCollectors=false`).
  - **Conferência `/pt/busca?q=super+mario+64`:** `HTTP=200`, `<meta name="robots" content="noindex, nofollow"/>`.
- **Revisões:**
  - `/lgpd-review`: zero vazamento de nome civil, e-mail, telefone, endereço, cidade/UF ou CPF;
    `/busca` com `noindex`; sem impacto em `seed-staging.sql`; `SearchUsage`/`SearchMiss` limpos.
    Achado ALTO em `isRecent` de `users` e filtros em `searchUsers` já corrigidos em `a69138a6`
    (e `SUPER_ADMIN` restaurado em `d3888aec`). Pendência transversal fora desta tarefa: alinhar
    `blocked`/`blockedUntil`/`shadowbannedAt` em `market.repository.ts` e `search.service.ts`
    (anúncios de contas banidas/shadowban).
  - `/test-coverage-review`: E2E `global-search.spec.ts` atualizado (`4f0dbed5`), `signal` abortado
    coberto em `api-client.test.ts`, `resolveUserCount` paginado corrigido e coberto (`a69138a6`).
- **Suítes inteiras:**
  - `gamo-api`: `688 passed | 2 skipped (690)` / `7.751 passed | 4 skipped (7.755)` (+ eslint + tsc).
  - `gamo-web`: `447 passed (447)` / `2.745 passed (2.745)` (+ tsc).
  - `gamo-app`: `404 passed (404)` / `2.808 passed (2.808)` (+ tsc; 4 arquivos com timeout sob
    contenção paralela re-rodados isolados: 47/47).
- **Catálogo de funcionalidades:** ficha `#1` ("Busca global") atualizada com `webPath: "/busca"`.

### Andamento do Prompt 10 — Pendências menores da busca (2026-12-23)

- **Commits locais (sem push, com hooks passando):**
  - `gamo-api`: `d7914435` — `fix(busca): oculta anuncios de vendedor banido ou em shadowban para terceiros (#363)`
    (`activeListingSellerWhere` compartilhado em `market.repository.ts`, `search.service.ts` e
    `auction.repository.ts`, com `optionalAuthMiddleware` em `GET /api/auctions` para que o próprio
    dono continue vendo seus itens; `SUPER_ADMIN` segue visível; `deletedAt: null` sempre exigido;
    `gamo_api_map.md` atualizado).
  - `gamo-web`: `a9af6128` — `feat(busca): exibe 1000+ no teto dos chips de catalogo e soma com + em Tudo (#363)`
    (`CATALOG_COUNT_CAP = 1000`, `formatSearchChipCount` e `SearchChips.tsx`).
  - `gamo-app`: `6dd0dbb` — `feat(busca): exibe 1000+ no teto dos chips de catalogo e soma com + em Tudo (#363)`
    (`CATALOG_COUNT_CAP = 1000`, `formatSearchChipCount` e `GlobalSearchModal.tsx`).
  - `gamo-admin`: `2c4484b` — `feat(busca): exibe aviso vermelho do Meilisearch na central de triagem (#346)`
    (`SearchEngineAlertBanner.tsx` no topo de `AiTriagePanel.tsx`, só quando `configured && alert.isRed`,
    linkando `/#search-engine-card`; `gamo_admin_map.md` atualizado).
- **Suítes inteiras + `tsc` + `eslint`:**
  - `gamo-api`: `689 passed | 2 skipped (691)` arquivos / `7.757 passed | 4 skipped (7.761)` testes.
  - `gamo-web`: `447 passed (447)` arquivos / `2.745 passed (2.745)` testes.
  - `gamo-app`: `404 passed (404)` suítes / `2.808 passed (2.808)` testes.
  - `gamo-admin`: `84 passed (84)` arquivos / `328 passed (328)` testes (`eslint` 0 erros/0 avisos).
- **Revisões do Item 1:**
  - `/lgpd-review` e `/test-coverage-review`: achado crítico (`blockedFilter`/TDZ em
    `buildMarketplaceWheres`) e achado alto (`optionalAuthMiddleware` ausente em `GET /api/auctions`)
    corrigidos antes do commit, além de `moderationVisibility.test.ts`.
  - Follow-ups médios opcionais (fora do escopo do Prompt 10): aplicar `activeListingSellerWhere`
    nas rotas de detalhe de leilão (`getAuctionById`, `getAuctionByItem`, `getAuctionBidHistory`) e
    adicionar `Cache-Control: private, no-store` nas listagens com auth opcional (`/api/auctions`,
    `/api/market`, `/api/market/map`, `/api/search`).
- **Conferência no staging (`./staging.sh api web admin`):**
  - **Cenário 1 — vendedor banido/shadowban (`gamo_staging`, `teste-2` id `253`, anúncio `16` `Half-Life 2`):**
    - Baseline (`blocked=false, shadowbannedAt=null`): `anon`, `teste-1` e `teste-2` veem o anúncio
      (`market_has_teste2=true`, `search_has_teste2=true`, `search_market_count=1`).
    - `blocked = true`: oculto para `anon` e `teste-1` (`market_has_teste2=false`,
      `search_market_count=0`, `search_has_teste2=false`) e visível para o próprio `teste-2`
      (`market_has_teste2=true`, `search_market_count=1`, `search_has_teste2=true`).
    - `shadowbannedAt = NOW()` (`blocked = false`): mesmo resultado — oculto para `anon` e
      `teste-1`, visível para `teste-2`.
    - Estado restaurado (`blocked=false, shadowbannedAt=null`) e baseline revalidado.
  - **Cenário 2 — `"mega drive"` no teto do Meilisearch:**
    - API `GET /api/search?q=mega%20drive`: `counts = {"marketplace":0,"games":1000,"consoles":7,"accessories":99,"users":0}`.
    - Navegador (`https://staging.gamo.games/pt/busca?q=mega+drive`): chips exibem `Tudo 1106+`,
      `À venda 0`, `Jogos 1000+`, `Consoles 7`, `Acessórios 99`, `Pessoas 0`.
  - **Cenário 3 — aviso vermelho na central de triagem (`admin-staging`):**
    - `GET /api/admin/search-engine/status` no staging retornou `HTTP 200`, `configured: true`,
      `alert.isRed: true` (4 motivos, pois o staging não roda os crons de retrato/sync); bundle
      `2c4484b` publicado no ar; testes de componente (`SearchEngineAlertBanner.test.tsx` e
      `AiTriagePanel.test.tsx`) cobrem exibição no vermelho e ocultação no verde/não configurado.


