# Prompts — #346 (busca com Meilisearch)

Para o Mateus colar no Antigravity, **um prompt por conversa, na ordem**. Cada um termina com
commit sem push. O Claude revisa antes do push. Plano completo: `docs/planos/2026-12-20-busca-meilisearch.md`
(ler a seção "Revisão de 2026-12-22", que muda partes do plano original).

Escopo decidido em 2026-12-22: Meilisearch, começando só pelo **catálogo** (jogos, consoles,
acessórios). Anúncios e pessoas (Etapa 3 do plano) ficam para depois.

---

## Prompt 1 — Etapa -1: builder do deploy devolver a memória

```
Monorepo Gamo. Leia AGENTS.md da raiz e gamo-api/AGENTS.md antes de tudo, e o plano
docs/planos/2026-12-20-busca-meilisearch.md inteiro (principalmente "Estudo de capacidade da VPS"
e "Revisão de 2026-12-22"). Responda e comente em português; código em inglês. Nunca pule hooks do
git (nada de --no-verify). Commit seletivo (git add <arquivo>, nunca -A): outras conversas mexem
nos mesmos repos. Não faça push. Nunca imprima arquivos *.env nem variáveis de ambiente da VPS.

Tarefa: Etapa -1 da #346. O builder buildx `gamo-limited` (docker-container) fica parado segurando
~2 GB de RAM entre deploys e pode ir a 5 GB num build. Antes de pôr o Meilisearch na VPS ele
precisa devolver essa memória.

1. Em gamo-api/.github/workflows/deploy-vps.yml e gamo-web/.github/workflows/deploy-vps.yml: ao fim
   do job (sucesso OU falha, `if: always()`), rodar `docker buildx stop gamo-limited`. O cache fica
   no volume do builder e o próximo build religa sozinho. Faça isso DENTRO da trava entre repos que
   já existe (comentário "Trava entre repos" no workflow da API): parar o builder no meio de um
   build do outro repo quebraria esse build. Leia como a trava funciona e garanta isso.
2. Medir (só leitura, por SSH: ssh -i ~/.ssh/gamo_staging_rsa deploy@179.198.100.200):
   `free -m` e `docker stats --no-stream` antes. NÃO dispare deploy: o Mateus faz o push.
3. Docs: gamo-api/deploy/README.md › "Runner self-hosted" (por que o builder é parado ao fim) e o
   plano (Etapa -1: o que foi feito, commits, e que a medição do pico do build do site e a redução
   do teto de 5 GB ficam para depois do próximo deploy do site).

Não mexa em deploy/buildkitd.toml nem recrie o builder agora. Commits pequenos, mensagem em
português com "(#346)". Ao final, liste os commits e o que o Mateus precisa fazer (push nos dois
repos e conferir `free -m` depois do deploy).
```

---

## Prompt 2 — Etapa 0: buscas sem resultado + placar

```
Monorepo Gamo. Leia AGENTS.md da raiz, gamo-api/AGENTS.md e gamo-admin/AGENTS.md, e o plano
docs/planos/2026-12-20-busca-meilisearch.md inteiro ("Etapa 0" e "Revisão de 2026-12-22").
Português nos comentários/docs, inglês no código. Nunca use `any`. Nunca pule hooks do git.
Commit seletivo (git add <arquivo>, nunca -A). Não faça push.

Tarefa: Etapa 0 da #346 — medir o problema antes de trocar o motor de busca.

1. gamo-api: model `SearchMiss { normalized String @id; count Int @default(0); lastAt DateTime }`
   com migration Prisma. Em src/modules/search/search.service.ts (searchGlobal), quando a busca
   não é "recente" (query >= 2) e games, consoles e accessories voltam TODOS vazios, registrar o
   texto. Regras:
   - normalizar (minúsculas, sem acento, espaços colapsados; reaproveite src/shared/normalize.ts),
     cortar em 60 caracteres, ignorar < 3 caracteres;
   - LGPD: nada de usuário, IP ou viewerId. Descartar texto que pareça e-mail (@), telefone ou CPF
     (8+ dígitos seguidos) — gente busca pessoas e pode digitar dado pessoal;
   - NÃO gravar a cada busca: fila em memória (Map texto → contagem) descarregada a cada 60 s com
     um upsert em lote (`INSERT ... ON CONFLICT DO UPDATE count = count + x`), usando
     scheduleInterval de src/core/backgroundJobs (respeita DISABLE_BACKGROUND_JOBS). Teto de
     2.000 chaves na fila (descarta o resto até o próximo descarregamento).
   - kit.service.ts também chama searchGlobal: não deve registrar falta (passe uma opção
     `{ recordMiss: false }` ou equivalente).
   - Faxina: apagar linhas com lastAt > 90 dias (no mesmo intervalo, 1x por dia basta).
2. Rota admin GET /api/admin/search-misses?limit=100 (top por count, depois lastAt), no padrão das
   rotas admin existentes (controller → service, middleware de admin).
3. gamo-admin, Catálogo: aba "Buscas sem resultado" (tabela texto / vezes / última vez). Siga o
   padrão de abas do Catálogo e o i18n do admin. Sem prettier no admin (não tem config).
4. Placar: gamo-api/src/modules/search/__fixtures__/queries.ts com ~60 buscas reais e o slug
   esperado no top 5 (ex.: "zelda ocarian" → zelda-ocarina-of-time; "ff7" → final-fantasy-vii;
   "final fantasy 7"; "gta sa"; "mega drive"/"genesis"; "playstation 2 slim"; nomes em PT/EN).
   Confira os slugs no banco de STAGING (só leitura) — não invente slug. Script
   `pnpm search:score` que roda as buscas contra a API indicada por SEARCH_SCORE_URL (padrão
   staging) e imprime acertos no top 1 e top 5. Este é o placar Postgres hoje × Meilisearch depois.
5. Testes Vitest: normalização/descartes, fila com teto, descarregamento em lote, kit sem registro.
6. Rode /lgpd-review (guarda texto digitado pelo usuário) e /test-coverage-review.
7. Docs: plano (Etapa 0 feita, commits, placar de hoje), gamo-api/gamo_api_map.md (rotina nova)
   e gamo-admin/gamo_admin_map.md (aba nova).

Commits pequenos, mensagem em português com "(#346)". Ao final, liste os commits, o placar atual
do staging e o que o Mateus precisa fazer.
```

---

## Prompt 3 — Etapa 1a: container + índice + sincronização (staging)

```
Monorepo Gamo. Leia AGENTS.md da raiz e gamo-api/AGENTS.md (principalmente "Trabalho pesado no
processo da API"), gamo-api/deploy/README.md (Staging, Runner self-hosted) e o plano
docs/planos/2026-12-20-busca-meilisearch.md inteiro — a seção "Revisão de 2026-12-22" SUBSTITUI a
SearchOutbox do plano original. Português nos comentários/docs, inglês no código. Nunca use `any`.
Nunca pule hooks do git. Commit seletivo. Não faça push. Nunca imprima *.env da VPS.

Tarefa: Etapa 1a da #346 — subir o Meilisearch e manter o índice do catálogo em dia. A busca do
site ainda NÃO usa o Meilisearch nesta etapa.

1. Dependência: cliente oficial `meilisearch` (npm) no gamo-api — confira antes que não há
   equivalente no package.json. Módulo novo src/modules/searchIndex/ (client, documentos, sync).
   Variáveis: MEILI_URL, MEILI_MASTER_KEY (só o worker), MEILI_SEARCH_KEY (só a API, chave com
   permissão apenas de search, criada pelo comando de setup). Sem MEILI_URL = tudo desligado.
2. docker-compose (gamo-api/deploy/docker-compose.yml e o do staging): serviço `search`, imagem
   `getmeili/meilisearch:v1.X.Y` com tag EXATA (última 1.x estável; nada de latest), sem porta
   publicada, volume próprio, MEILI_ENV=production, MEILI_NO_ANALYTICS=true,
   MEILI_MAX_INDEXING_THREADS=1, MEILI_MAX_INDEXING_MEMORY=256Mb, cpus 1.0, mem_limit 512m,
   healthcheck em /health. O compose NÃO é sincronizado pelo deploy: só edite o arquivo e escreva
   no README os passos manuais (copiar, backup, `docker compose up -d search`).
3. Índices:
   - `games`: { id, name, aliases[] (GameAlias), slug, platformNames[], year, series, isPopular }.
     Só approved=true. NÃO indexe description (ruído e tamanho). searchable: name, aliases,
     platformNames; filterable: platformNames; ranking padrão + `isPopular:desc` no fim.
   - `hardware`: variações de console e acessórios num índice só, { uid ("cv-12"/"acc-7"), kind,
     id, name_pt, name_en, aliases[], consoleName_pt/en }. Só aprovados (e console aprovado).
   - Typo: desligar em slug e em números (verifique na doc da versão escolhida a opção de não
     tolerar erro em números, para "FIFA 98" não achar "FIFA 99"); se não existir, documente.
   - O documento guarda só o necessário para buscar e ordenar. A resposta ao usuário continua
     vindo do Postgres (ver Etapa 1b).
4. Sincronização — FORA do processo da API, pela fila de src/shared/workerTasks.ts (executa no
   import-worker):
   - Jogos por marca d'água: `Game.updatedAt > último sync` (guardado no banco, ex. tabela
     SearchSyncState), em lotes de 500 a cada 60 s; aprovado → upsert, não aprovado → delete.
     Motivo: são 19+ arquivos que escrevem em Game; uma outbox em cada um deixaria buracos.
   - GameAlias não tem updatedAt: em gameAlias.service.ts, gameMerge.ts e gameTriageUndo.ts, ao
     criar/apagar alias, tocar o updatedAt do jogo dono (mesma transação).
   - src/modules/gamePopularity/gamePopularity.service.ts tem UPDATE cru em "Game" (não mexe no
     updatedAt): incluir `"updatedAt" = now()` nessas linhas.
   - Hardware (~2,6 mil itens): reindexação completa a cada 15 min, é barata.
   - Jogos apagados/mesclados não aparecem na marca d'água: reindexação COMPLETA diária às 04:30
     (depois do backup das 04:00 e do reinício das 03:00) num índice novo `games_tmp` +
     swapIndexes, sem deixar a busca vazia durante a troca.
   - Comandos: `pnpm search:setup` (cria índices, configurações, chave de busca) e
     `pnpm search:reindex [games|hardware]` — enfileiram tarefa no worker, nunca indexam na API.
5. Saúde: o /health do import-worker passa a mostrar { meili: ok/erro, lastSyncAt, pendentes }.
6. Testes Vitest com o cliente mockado: documento montado, marca d'água (só o que mudou),
   desaprovado vira delete, alias toca o jogo, troca de índice, tudo desligado sem MEILI_URL.
7. Staging (o banco do staging tem o catálogo completo): publique com `./staging.sh api` SÓ o que
   está commitado, suba o `search` no staging, rode setup + reindex completo e MEÇA com
   `docker stats` a cada 5 s: pico de memória e CPU do `search` e do `import-worker`, tempo total.
   Anote no plano. Se passar de 512 MB ou a VPS entrar em swap pesado, PARE e reporte. No fim,
   `docker compose stop search` no staging (não deixar dois Meilisearch na VPS).
8. Docs: plano (Etapa 1a, medições), gamo-api/deploy/README.md (serviço novo, variáveis, passos
   manuais, como reindexar), gamo-api/gamo_api_map.md (rotinas novas).

Commits pequenos, mensagem em português com "(#346)". Ao final: commits, medições do staging e o
que o Mateus precisa fazer (variáveis no api.env de produção, subir o serviço).
```


---

## Escopo ampliado (decisão do Mateus, 2026-12-22)

"Onde tiver busca no site, usar o Meilisearch", começando pelas mais usadas: barra do topo,
marketplace e os autocompletes de jogo/console/acessório. Mapa completo das buscas (web e app)
levantado em 2026-12-22 e resumido no plano, seção "Mapa das buscas".

Ideia central: o Meilisearch **traduz texto em IDs do catálogo** (jogos, variações de console,
acessórios). Quem busca coisa ligada ao catálogo (marketplace, coleção de um perfil, "meus itens")
filtra no Postgres por esses IDs. Assim não precisamos indexar anúncio nem coleção (nada de dado
pessoal no índice, nada desatualizado) e todas as buscas ganham erro de digitação, ordem das
palavras, nomes alternativos e sinônimos de uma vez.

Ordem: Prompt 4 (motor central + barra do topo + contador de uso) → 5 (catálogo e autocompletes)
→ 6 (marketplace e coleções) → 7 (sinônimos) → 8 (pessoas). Fica no Postgres, de propósito:
grupos, listas, fórum/comentários, eventos, troféus, "meus anúncios", crews (pouco volume, texto
livre que não é catálogo).

---

## Prompt 4 — Etapa 1b: motor central + barra do topo + contador de uso

Só depois da Etapa 1a em produção (serviço `search` no ar e reindex feito).

```
Monorepo Gamo. Leia AGENTS.md da raiz, gamo-api/AGENTS.md e o plano
docs/planos/2026-12-20-busca-meilisearch.md inteiro (Etapa 1a feita; "Revisão de 2026-12-22" e
"Mapa das buscas"). Português nos comentários/docs, inglês no código. Nunca use `any`. Nunca pule
hooks do git. Commit seletivo. Não faça push.

Tarefa: Etapa 1b da #346. Esta etapa cria o motor que as próximas vão reaproveitar.

1. Motor central em src/modules/searchIndex/searchIndex.query.ts:
   `searchCatalogIds(kind: "games" | "consoleVariants" | "accessories", query, { limit })`
   → `{ ids: number[] (ordem de relevância) } | null`. null = "use o Postgres".
   - usa o cliente de busca (MEILI_SEARCH_KEY, createMeiliSearchClient);
   - interruptor SEARCH_ENGINE=meili|postgres (padrão postgres) → postgres devolve null;
   - tempo limite de 300 ms (AbortSignal); erro ou demora → null;
   - disjuntor: 5 falhas seguidas → null direto por 30 s; uma linha de log ao abrir, não por busca;
   - query < 2 caracteres → null.
   Toda busca futura passa por aqui; nenhuma outra parte do código fala com o Meilisearch.
2. searchGlobal (GET /api/search, barra do topo do site e do app): jogos, consoles e acessórios
   pedem IDs ao motor (limit 50) e carregam as linhas do Postgres com `id in [...]` + os MESMOS
   filtros de hoje (approved, console aprovado…), mantendo a ordem do Meilisearch. Sem resposta
   do motor → código Postgres de hoje (extraia para funções, sem mudar o comportamento). A
   resposta de /search fica IDÊNTICA (mesmos campos, mesmos 5 por grupo). Pessoas continuam no
   Postgres (Etapa 8). A parte "marketplace" do /search: em vez do `contains` na frase inteira,
   usar os IDs de jogos/variações/acessórios do motor (gameId/variantId/accessoryId in [...]),
   com o código de hoje como volta.
3. kit.service.ts continua no Postgres (escolhe o 1º resultado sozinho; erro de digitação ali
   escolheria item errado sem ninguém ver).
4. SearchMiss passa a registrar também quando o Meilisearch respondeu vazio (comportamento igual).
5. Contador de uso, para saber quais buscas são mais usadas: tabela
   `SearchUsage { day DateTime @db.Date, surface String, count Int, @@id([day, surface]) }` +
   migration, mesma fila em memória + upsert a cada 60 s do SearchMiss (sem usuário, sem IP, sem
   o texto buscado). `surface` = rota: search, games, consoles, accessories, games-suggest, market,
   profile-collection, mine, user-search, collectors (contar só quando o parâmetro de busca vem
   preenchido). Registrar já em TODAS essas rotas nesta etapa. Admin: na página "Busca do
   catálogo", aba "Uso" com uma tabela dos últimos 30 dias por surface.
6. Testes Vitest: motor (meili ok, fora, lento > 300 ms, disjuntor abre/fecha, postgres),
   searchGlobal com Meili (ordem preservada, item desaprovado filtrado) e sem Meili (igual a
   hoje), kit sem Meili, contador.
7. Staging: suba de novo o `search` do staging (pode ficar ligado até o fim da Etapa 6; anote no
   plano), configure MEILI_URL/MEILI_SEARCH_KEY/SEARCH_ENGINE=meili no api-staging, publique com
   `./staging.sh api` e rode o placar `pnpm search:score` com SEARCH_ENGINE=postgres e =meili.
   Linha de base de 2026-12-22: Top 1 26/60, Top 5 30/60. Use SEARCH_SCORE_TOKEN de uma conta de
   teste (teste1@staging.gamo.games; login feito NA VPS com a senha de /opt/gamo/staging/.env,
   sem imprimir a senha nem o token) — anônimo leva 429 na ~25ª busca. Meili tem de ganhar no
   top 5 sem perder buscas que hoje acertam; liste as que pioraram.
8. Rode /test-coverage-review. Docs: plano (Etapa 1b, placar), gamo_api_map.md,
   gamo_admin_map.md, README do deploy (ligar: MEILI_SEARCH_KEY + SEARCH_ENGINE=meili no api.env
   e recriar a api; desligar: SEARCH_ENGINE=postgres).

Commits pequenos, mensagem em português com "(#346)". Ao final: commits, placar antes/depois e o
que o Mateus precisa fazer para ligar em produção.
```

---

## Prompt da noite (2026-12-22) — Etapas 1c, 4 e 1d em sequência, sem o Mateus

Substitui os Prompts 5 e 6 separados: o Mateus foi dormir e pediu para o Antigravity avançar o
máximo possível.

```
Monorepo Gamo. O MATEUS ESTÁ DORMINDO: trabalhe sozinho a noite inteira e avance o máximo que
conseguir nas três partes abaixo, NA ORDEM (A → B → C). Não pare para perguntar. Se algo travar
(dúvida de produto, teste que não passa depois de 3 tentativas, ferramenta fora do ar), registre
no plano na seção "Pendências para o Mateus (noite de 2026-12-22)" com o que tentou, e siga para
o próximo item ou para a próxima parte. Ao fim de CADA parte, atualize o plano e faça commit,
para nada se perder se a sessão cair.

Leia antes: AGENTS.md da raiz, gamo-api/AGENTS.md, gamo-app/AGENTS.md, gamo-web/AGENTS.md,
gamo-admin/AGENTS.md e o plano docs/planos/2026-12-20-busca-meilisearch.md inteiro ("Mapa das
buscas", "Andamento da Etapa 1b", "Andamento da Etapa 2" e o "Incidente 2026-12-22").

Regras (valem a noite toda):
- Português nos comentários/docs, inglês no código. Nunca use `any`. Nunca pule hooks do git.
- Commit seletivo (nunca git add -A: há arquivos de outras conversas). Commits pequenos, em
  português, com "(#346)". NÃO FAÇA PUSH em nenhum repo.
- Antes de CADA commit na API: suíte INTEIRA (pnpm test) e `npx tsc --noEmit`. No app:
  `npx tsc --noEmit` + testes Jest afetados. No admin: testes rodando a partir de `C:\` com C
  maiúsculo (de `c:\` o vi.mock falha), `npx tsc --noEmit -p tsconfig.app.json` e eslint.
- PRODUÇÃO É SÓ LEITURA: não mexa em /opt/gamo (fora de /opt/gamo/staging), não reinicie
  container de produção, não grave no banco de produção, não rode reindex em produção.
- NUNCA teste contra api.gamo.games ou www.gamo.games em sequência: a proteção contra robôs
  bloqueia o IP do PC do Mateus por 24 h (aconteceu em 2026-12-22). Produção só de dentro da
  VPS e só leitura.
- Staging: Docker Desktop já está ligado no PC. `./staging.sh api` (ou web/admin) publica só o
  que está commitado. O Meilisearch do staging é o serviço `search-staging`; NUNCA crie serviço
  no staging com nome igual a um da produção. Placar `pnpm search:score` com token da conta
  teste1@staging.gamo.games (login feito NA VPS com STAGING_PASSWORD de
  /opt/gamo/staging/.env, sem imprimir senha nem token). Nunca imprima arquivos *.env.
- Nada de IA paga (Gemini) em lote. Não mexa no gamo-city.
- NÃO comece a Etapa 3 (busca de pessoas): precisa de decisão do Mateus e revisão LGPD.

======================================================================
PARTE A — Etapa 1c: páginas de catálogo e todos os autocompletes
======================================================================
Situação: o motor `searchCatalogIds` (gamo-api/src/modules/searchIndex/searchIndex.query.ts) já
atende a barra do topo em produção, com sinônimos (tabela SearchSynonym); consoles e acessórios
já saem separados do índice `hardware` (filtro `kind`). Motor devolve null (desligado, lento,
disjuntor, erro) → o chamador usa o código de hoje.
Problema real: ao adicionar acessório, "transfer pack" não acha o "Transfer Pak" (a tela usa
GET /api/accessories, ainda Postgres com palavra exata). No Meilisearch já acha.

A1. GET /api/games?search= (game.service.ts getGames / game.repository.ts listGamesWithCount),
    GET /api/consoles?search= (console.repository.ts) e GET /api/accessories?search=
    (accessory.repository.ts listAccessories e o count):
    - motor respondendo: até 1.000 IDs (aumente MAX_SEARCH_LIMIT só o necessário); WHERE vira
      `id in [ids]` + TODOS os outros filtros de hoje; total = count do Postgres com o mesmo WHERE;
    - sort=relevance (ou sem sort com texto) usa a ordem do Meilisearch e substitui o "pool de
      500 + calculateRelevance"; os outros sorts continuam, dentro dos IDs encontrados;
    - paginação depois de filtrar; motor null → código de hoje, sem mudança;
    - leia as rotas antes e mantenha a resposta idêntica (formato, campos).
A2. GET /api/games/suggest (checagem de duplicado ao cadastrar jogo): motor primeiro; null →
    código de hoje.
A3. gamo-app: app/add-item/game.tsx, app/lists/editor.tsx e
    components/collectionSet/AddCollectionSetItemsModal.tsx (via hooks/useCatalogSearch.ts)
    passam a esperar 300 ms (debounce no hook). Confira antes se já existe. Sem arquivo de teste
    dentro de gamo-app/app/.
A4. Testes Vitest por rota, com motor (ordem, filtros sobre os IDs, total, paginação, item
    desaprovado ainda no índice não aparece) e sem motor (igual a hoje). Jest do debounce.
A5. Placar: acrescente "transfer pack", "rumble pack", "expansion pack" (grupo accessories; slugs
    conferidos em gamo_staging SÓ LEITURA). Crie no script um modo que mede também as rotas de
    catálogo (SEARCH_SCORE_ROUTE=catalog) e rode os dois modos antes e depois.
A6. Staging: publique e confira à mão: catálogo de jogos "zelda ocarian", consoles "slim
    playstation 2", adicionar acessório "transfer pack", autocomplete de adicionar jogo.
A7. /test-coverage-review. Docs: plano (Etapa 1c, placar), gamo_api_map.md,
    gamo-app/gamo_app_feature_map.md. Commit.

======================================================================
PARTE B — Etapa 4: card "Busca (Meilisearch)" no admin, para o Mateus controlar
======================================================================
O Meilisearch roda na nossa VPS (sem cota paga). Os limites são: container com 512 MB de RAM e
1 CPU, disco da VPS, fila de tarefas. O Mateus quer ver uso, saúde e poder agir sem SSH.
A API NÃO tem a chave mestra (só MEILI_SEARCH_KEY, que só busca) e assim deve continuar.

B1. Retrato periódico (no import-worker, que tem a chave mestra): tarefa
    `search-stats-snapshot` enfileirada a cada 15 min pelo searchIndex.cron.ts. Lê GET /health,
    /version, /stats (databaseSize, usedDatabaseSize, numberOfDocuments e isIndexing por índice)
    e /tasks (enfileiradas/processando; falhas nas últimas 24 h). Grava em tabela nova
    `SearchEngineSnapshot` (takenAt, healthy, version, databaseSize, usedDatabaseSize, gamesDocs,
    hardwareDocs, enqueuedTasks, failedTasks24h). Sem dado pessoal; faxina > 30 dias. Fora da
    lista catalog do seed do staging. Se o Meilisearch não responder, grava healthy=false.
B2. Contadores da API (em memória, descarregados a cada 60 s como o SearchUsage, com
    scheduleInterval): por dia, quantas consultas o motor respondeu, quantas caíram para o
    Postgres (por motivo: timeout, erro, disjuntor aberto, chave recusada), quantas vezes o
    disjuntor abriu e tempo médio/máximo de resposta do Meilisearch. Tabela `SearchEngineDaily`.
    Isso teria mostrado o incidente de hoje (metade das buscas com `invalid_api_key`).
B3. Interruptor no admin: hoje ligar/desligar exige editar SEARCH_ENGINE no api.env pela SSH.
    Acrescente em SystemSettings (ou na tabela de config já usada pelo admin para isso; procure o
    padrão existente) um valor "searchEngine" = meili | postgres, lido com cache curto (30 s).
    O env SEARCH_ENGINE continua sendo a trava geral: env=postgres → sempre postgres; env=meili →
    vale o do admin. Só SUPER_ADMIN muda, com Auditoria.
B4. Rotas admin: GET /api/admin/search-engine/status (último retrato, série de 30 dias,
    contadores diários, SearchSyncState com última sincronização/último reindex/último erro,
    tarefas search-* pendentes e falhas, modo atual efetivo). POST para reindexar jogos ou
    hardware (só SUPER_ADMIN, Auditoria, enfileira com a mesma dedupeKey do cron) e PUT do
    interruptor.
B5. gamo-admin: card "Busca (Meilisearch)" na seção de status do sistema do dashboard
    (pages/dashboard/SystemStatusSection.tsx; siga o padrão dos cards de lá) com:
    no ar/fora; versão; documentos de jogos e hardware; disco usado; fila; última sincronização;
    % de buscas que caíram para o banco hoje e nos últimos 7 dias; gráfico de 30 dias (disco e
    % de queda para o banco); botões Reindexar e o interruptor (só SUPER_ADMIN, com confirmação
    em diálogo do MUI, nunca window.confirm). Fica VERMELHO quando: fora do ar, último retrato
    com mais de 30 min, sincronização parada há mais de 10 min, último erro preenchido, ou mais de
    10% das buscas caindo para o banco na última hora. RAM do container não dá para ler de
    dentro da API: mostre o texto fixo "limite 512 MB / 1 CPU" e use o card de saúde do servidor
    que já existe para a RAM da máquina.
B6. Aviso: quando ficar vermelho, use a central de avisos do admin se já existir (ver plano
    docs/planos/2026-12-21-triagem-mais-autonomia.md, seção "Notificação"); NÃO crie e-mail novo.
    Se a central não existir, só o card vermelho, e registre isso nas pendências.
B7. Testes Vitest (worker grava retrato; healthy=false sem Meilisearch; contadores; trava do
    env sobre o interruptor; rotas com 403 para ADMIN comum nas ações e Auditoria) e testes do
    card no admin. /test-coverage-review. Docs: plano (Etapa 4), gamo_api_map.md,
    gamo-admin/gamo_admin_map.md, gamo-api/deploy/README.md (como desligar pelo admin). Ficha no
    catálogo de funcionalidades com `node tools/gamo-admin.mjs features ...` se a chave existir;
    senão, a ficha pronta no resumo. Publique API e admin no staging e confira o card lá.
    Commit.

======================================================================
PARTE C — Etapa 1d: marketplace, coleções dos perfis e "meus itens"
======================================================================
Busca do marketplace e das coleções usa os IDs do catálogo vindos do motor. NÃO indexar anúncio
nem coleção no Meilisearch (dado de usuário).
C1. GET /api/market?search= (market.repository.ts listMarketItems): em fetchUserGames,
    fetchUserConsoles, fetchUserAccessories e nos counts, trocar a condição de palavras por
    `gameId in [ids]` / variação ou console nos IDs / `accessoryId in [ids]` (até 1.000 IDs por
    tipo, 3 consultas em paralelo). Kits e serviços têm texto próprio: continuam no Postgres.
    Manter as ordens de hoje. Motor null → código de hoje.
C2. Coleção de um perfil, GET /api/public/profile/:slug/{games,consoles,accessories}?search= e o
    resumo de plataformas: mesma troca por IDs.
C3. "Meus itens" para kits, GET /api/user-{games,consoles,accessories}/mine?search=: mesma troca.
C4. Testes Vitest por rota, com e sem motor; kits/serviços sem mudança.
C5. Staging: marketplace com erro de digitação e palavras fora de ordem; busca dentro de um
    perfil de teste.
C6. /test-coverage-review e /lgpd-review (confirmar que nenhum dado de usuário foi para o índice).
    Docs: plano (Etapa 1d), gamo_api_map.md. Commit.

======================================================================
NO FIM (ou quando a sessão estiver acabando)
======================================================================
Atualize o plano com o andamento e escreva o resumo final para o Mateus: o que ficou pronto em
cada parte, commits por repo (sem push), placar antes/depois, o que conferiu no staging, as
pendências, e as ações dele em ordem:
- push dos repos;
- a OTA do app (debounce);
- qualquer passo manual na VPS de produção.
```

---

## Prompt 7 — Etapa 2: sinônimos (adiantado para antes do 5, em 2026-12-22)

Adiantado porque a Etapa 1b (busca do topo no Meilisearch, em produção desde 2026-12-22) perdeu 4
siglas que o Postgres achava pela descrição do jogo.

```
Monorepo Gamo. Leia AGENTS.md da raiz, gamo-api/AGENTS.md, gamo-admin/AGENTS.md e o plano
docs/planos/2026-12-20-busca-meilisearch.md inteiro (Etapa 2 e "Andamento da Etapa 1b").
Português nos comentários/docs, inglês no código. Nunca use `any`. Nunca pule hooks do git.
Commit seletivo (nunca git add -A: há arquivos de outras conversas). Não faça push.
Antes de CADA commit rode a suíte INTEIRA do gamo-api (pnpm test) e `npx tsc --noEmit`.

Contexto: a busca do topo (/api/search) já usa o Meilisearch em produção (SEARCH_ENGINE=meili).
O placar do staging subiu para Top1 41/60 e Top5 45/60, mas PIOROU em 4 siglas que o Postgres
achava pela descrição: "gta sa", "gta vice city", "mk3", "sotn". Esta etapa precisa recuperá-las
sem perder nenhuma das 45 que acertam hoje.

Tarefa: Etapa 2 da #346 — sinônimos editáveis no admin. Valem para todas as buscas que passam
pelo motor central (searchCatalogIds).

1. gamo-api: model SearchSynonym { id, terms String[] (grupo equivalente, mínimo 2, normalizados
   em minúsculas sem acento), createdAt, updatedAt } + migration (na lista catalog do
   seed-staging.sql: é catálogo, sem dado pessoal). CRUD admin com Auditoria.
   Ao salvar, enfileirar tarefa no worker (workerTasks) que manda TODOS os grupos para os
   índices games e hardware (updateSynonyms; cada termo do grupo aponta para os outros).
   Nada de chamada ao Meilisearch dentro da requisição do admin. O reindex completo diário
   (games_tmp + swapIndexes) TEM de aplicar os sinônimos no índice novo antes da troca — senão
   eles somem todo dia às 04:30. O `search:setup` também aplica.
2. Lista inicial por migration de dados:
   - siglas: ff = final fantasy; gta = grand theft auto; sa = san andreas; re = resident evil;
     mk = mortal kombat; sotn = symphony of the night; botw = breath of the wild;
     totk = tears of the kingdom; oot = ocarina of time; mgs = metal gear solid;
     cod = call of duty; kh = kingdom hearts; dk = donkey kong.
   - token colado: o Meilisearch não separa "mk3" nem "ff7". Crie grupos explícitos para os
     casos do placar e os mais comuns (mk3 = mortal kombat 3; ff7 = final fantasy 7;
     re4 = resident evil 4; gta5 = gta v; gtasa = gta san andreas), ou normalize letras+dígito
     na consulta ("mk3" → "mk 3") no searchCatalogIds — escolha um, explique e teste.
   - consoles: mega drive = genesis; snes = super nintendo; ps1 = psx = playstation;
     dualshock = dual shock.
   - romanos: 2=ii … 9=ix. CUIDADO com "x" e "i": "Mega Man X" não é "Mega Man 10" e "Xbox"
     não pode virar "10box". Teste "mega man x", "final fantasy x" e "xbox one" antes de decidir
     se "x"=10 entra; se piorar qualquer uma, deixe 10/x de fora e registre no plano.
   - mais as buscas do topo de admin → Busca do catálogo → "Buscas sem resultado" em produção.
     Consulte SÓ LEITURA na VPS (tabela SearchMiss, top 50 por count) e só use as que forem
     claramente nome de jogo/console. Não copie texto que pareça nome de pessoa.
3. gamo-admin, página "Busca do catálogo" → aba "Sinônimos": lista, criar, editar, apagar,
   seguindo o padrão das abas "Buscas sem resultado" e "Uso". Aviso na tela de que a mudança
   leva até 1 minuto para valer.
4. Placar: acrescente ao queries.ts casos de proteção — "mega man x", "xbox one",
   "final fantasy x", "re:zero" (se existir no staging; confira o slug, não invente). Rode
   `pnpm search:score` no staging (search do staging já está ligado; token da conta teste1 com
   login feito NA VPS, sem imprimir senha nem token) ANTES e DEPOIS. Meta: recuperar as 4 siglas
   e não perder nenhuma das 45 que acertam hoje. Liste o que mudou, para cima e para baixo.
5. Testes Vitest: CRUD, normalização, tarefa enfileirada, payload enviado ao Meili, reindex
   completo aplica sinônimos, setup aplica.
6. Rode /test-coverage-review. Docs: plano (Etapa 2, placar), gamo_api_map.md,
   gamo_admin_map.md, deploy/README.md; ficha no catálogo de funcionalidades
   (node tools/gamo-admin.mjs features ...) se a chave existir, senão a ficha pronta no resumo.

Commits pequenos, mensagem em português com "(#346)". Ao final: commits, placar antes/depois e
o que o Mateus precisa fazer.
```

---

## Prompt 8 — Etapa 3: pessoas (barra do topo, menções, colecionadores)

Revisado em 2026-12-23, depois das Etapas 1c, 1d, 2 e 4 em produção. O índice de anúncios
(`listings`) previsto no plano saiu do escopo: o marketplace já busca pelos IDs do catálogo
(Etapa 1d), e um índice de anúncios poria cidade/UF e apelido de vendedor no Meilisearch sem
ganho de busca.

```
Monorepo Gamo. Leia AGENTS.md da raiz, gamo-api/AGENTS.md, a skill .claude/skills/lgpd-review e o
plano docs/planos/2026-12-20-busca-meilisearch.md inteiro. Português nos comentários/docs, inglês no
código. Nunca use `any`. Nunca pule hooks do git. Commit seletivo (nunca git add -A). NÃO faça push
e NÃO escreva em produção (nem rode reindex lá). Teste só no staging (./staging.sh api).

Tarefa: Etapa 3 da #346 — índice `users` no Meilisearch para buscar PESSOAS.
O índice de anúncios (`listings`) do plano NÃO entra: o marketplace já busca pelos IDs do catálogo
(Etapa 1d). Registre essa decisão no plano.

Contexto do código (confira, não confie cegamente):
- GET /api/user/search (menções, convites, grupos, privacidade):
  user.service.searchUsers → user.repository.searchUsers. Hoje: deletedAt null + PUBLIC_AUTHOR_WHERE
  (requiresModeration=false) + nickname/slug contains + notIn bloqueados; limite 5.
- Busca do topo (search.service.ts, parte "collectors"): usa o mesmo searchUsers com
  GLOBAL_GROUP_LIMIT e bloqueados.
- GET /api/user/collectors?search= e o mapa (getCollectors, countCollectors, getCollectorsForMap em
  user.repository.ts): SQL cru com ILIKE em slug/nickname; filtros requiresModeration=false,
  role != SUPER_ADMIN, deletedAt null, estado (UF) e ordenação própria (sortBy).
- Nome civil (User.name) NÃO é público desde 2026-12-21 (publicDb.ts). Só apelido e slug.
- Campos de exclusão: User.deletedAt, User.blocked/blockedUntil (banimento), User.shadowbannedAt,
  requiresModeration, role.

1. Índice `users` (searchIndex.documents.ts / settings):
   - documento: id, nickname (ou slug se vazio), slug. NADA além disso: sem nome civil, e-mail,
     telefone, cidade/UF, foto, nível, XP. searchableAttributes [nickname, slug].
   - SEM sinônimos do catálogo (withSynonyms não se aplica a este índice) — "gta" não pode virar
     apelido de ninguém.
   - fora do índice: deletedAt preenchido (inclui anonimizada), SUPER_ADMIN, blocked=true,
     shadowbannedAt preenchido. requiresModeration continua filtrado no Postgres (muda muito).
2. Sincronização no import-worker (nunca na API), mesmo padrão do hardware:
   - reindex completo do `users` a cada 15 min (users_tmp + swapIndexes) — a tabela é pequena e
     várias mudanças de banimento/exclusão são feitas por SQL/updateMany que não tocam updatedAt;
   - incremental por (updatedAt, id) a cada 60 s junto com o dos jogos (para apelido novo aparecer
     rápido);
   - remoção NA HORA: enfileire uma tarefa `search-remove-user` (WorkerTask, payload só o id) em
     user.service.anonymizeUser, no anonymizeUser do admin (admin.service.ts), no banimento e no
     shadowban do admin. Se MEILI_URL não existir, não enfileira. Falha ao enfileirar só loga
     (o reindex de 15 min corrige).
   - SearchSyncState com chave "users"; card do admin (Etapa 4) mostra a contagem de documentos
     de `users` (só o número) e o snapshot grava usersDocs (migration).
3. Motor: use o searchCatalogIds existente com um kind novo "users" (ou função irmã
   searchUserIds) — mesmas regras: 300 ms, disjuntor, contadores da Etapa 4, null = Postgres,
   interruptor do admin.
4. Uso — o Meilisearch só traduz texto em IDs; TODOS os filtros de hoje continuam no Postgres,
   exatamente como estão em cada rota (não unifique nem afrouxe nenhum):
   - searchUsers: `id in ids` + filtros atuais; ordem do Meilisearch (orderByIds); limite igual.
   - collectors e mapa: `u.id = ANY(${ids})` no SQL cru no lugar do ILIKE, com matchAll: true;
     mantém sortBy, UF, paginação e o count com a mesma condição. 0 IDs = lista vazia e total 0.
   - Meilisearch fora (null) = ILIKE de hoje, sem mudança.
   - Aceito: busca por pedaço no meio da palavra ("teus" achando "mateus") deixa de funcionar;
     prefixo e erro de digitação passam a funcionar. Registre no plano.
5. Testes Vitest:
   - documento não leva nenhum campo além de id/nickname/slug (teste que falha se alguém
     acrescentar campo);
   - excluído, anonimizado, SUPER_ADMIN, banido e shadowban ficam fora do índice;
   - anonimizar / banir / shadowban enfileira a remoção;
   - bloqueado por quem busca não aparece (filtro no Postgres);
   - moderação continua filtrada; sem Meilisearch = comportamento atual;
   - collectors: matchAll, ordenação e total com IDs; 0 IDs.
6. Staging: publique (./staging.sh api), rode o reindex do `users` NO STAGING e confira à mão com
   as contas teste1..10 (por apelido, com erro de digitação e por slug) na busca do topo, nas
   menções e em /collectors. Anote no plano. Não use nome de pessoa real em teste, fixture ou doc.
7. Rode /lgpd-review (obrigatório) e /test-coverage-review. Suíte inteira, tsc e lint.
8. Docs: plano (Etapa 3 + decisão sobre listings), gamo_api_map.md, deploy/README.md (índice
   novo, como reindexar, remoção na hora). Ficha do catálogo de funcionalidades #224: atualize
   com node tools/gamo-admin.mjs features ... se a chave existir; senão, texto pronto no resumo.

Commits pequenos, mensagem em português com "(#346)". Ao final: commits, resultado do
/lgpd-review, o que conferiu no staging e as ações do Mateus.
```

---

## Prompt 9 — Busca do topo sem abas: blocos + chips + melhor resultado

Aprovado pelo Mateus em 2026-12-23 (reclamação de usuário: as abas escondem o resultado).
Fazer DEPOIS do Prompt 8 (Etapa 3 mexe na mesma busca do topo). Tarefa própria no admin.

```
Monorepo Gamo. Leia AGENTS.md da raiz, gamo-api/AGENTS.md, gamo-web/AGENTS.md, gamo-app/AGENTS.md e
docs/planos/2026-12-20-busca-meilisearch.md. Português nos comentários/docs/textos, inglês no código,
textos visíveis por i18n (web e app). Nunca use `any`. Cores só do preset do gamo-web (cor fora da
paleta = pare e pergunte). Reaproveite componentes existentes (Tabs/Chip/Badge/Skeleton, cards de
item do market, avatar) antes de criar novos. Nunca pule hooks do git. Commit seletivo. NÃO faça
push. Teste no staging (./staging.sh api web).

Tarefa: a busca do topo (web: components/organisms/Modals/SearchModal/SearchModal.tsx; app:
hooks/useGlobalSearch.ts e a tela que o usa) troca as 5 abas por UMA lista em blocos, com filtros
em chips. Hoje GET /api/search já devolve tudo numa chamada (games, consoles, accessories,
collectors, marketplace; 5 de cada).

Desenho aprovado:
- Chips no alto: Tudo (padrão) · À venda · Jogos · Consoles · Acessórios · Pessoas. Chip com número
  quando houver resultado; sem resultado fica apagado (não some, não clica).
- Em "Tudo", nesta ordem, blocos vazios somem:
  1. MELHOR RESULTADO (só com acerto forte — ver API): capa, nome, plataforma, ano e
     "N à venda a partir de R$ X" com botão para os anúncios daquele item.
  2. À VENDA (3): foto, nome, plataforma, estado/tipo, preço à direita (leilão: "lance R$ X").
  3. CATÁLOGO (4): jogos, consoles e acessórios MISTURADOS na ordem de relevância, cada linha com
     etiqueta discreta do tipo ("Jogo · NES", "Console", "Acessório").
  4. PESSOAS (2): avatar redondo, apelido, nível. NUNCA nome civil.
  Cada bloco com título + ícone e "Ver todos →" (leva ao chip correspondente).
- Clicar num chip mostra só aquele tipo, com até 20 itens (nova chamada com `type`).
- Carregando: esqueleto do tamanho de cada bloco; manter o resultado anterior na tela até chegar o
  novo (sem piscar vazio).
- Teclado (web): ↑/↓ percorre itens de todos os blocos, Enter abre o item; Enter no campo sem item
  selecionado abre a página de resultados /busca?q=... (gamo-web) com os mesmos chips e blocos e
  paginação por chip (`type` + `page`). Esc fecha. Acessível (role listbox/option, aria-selected).
- Campo vazio: recentes e "em alta" como hoje.
- Celular: tela cheia, chips rolando para o lado. App igual ao web.

API (gamo-api, src/modules/search):
1. Resposta ADITIVA em GET /api/search — mantenha games/consoles/accessories/collectors/marketplace
   como estão (app antigo e kit.service usam). Acrescente:
   - `catalog: SearchResultItem[]` (jogos+consoles+acessórios intercalados pela relevância do
     Meilisearch; com Meilisearch fora, intercale jogos, consoles, acessórios);
   - `bestMatch: { item: SearchResultItem; listingCount: number; minPrice: number | null;
     currency } | null` — só quando o 1º do catálogo bate forte com a busca (nome normalizado igual
     ou começa com a busca inteira e a busca tem ≥ 3 letras; documente a regra e teste "mario" sem
     melhor resultado vs "super mario 64" com). listingCount/minPrice: uma consulta agregada com
     índice nos anúncios ativos e visíveis daquele item, na moeda do vendedor sem converter;
   - `counts: { marketplace, games, consoles, accessories, users }` — catálogo e pessoas pelo
     estimatedTotalHits do Meilisearch (sem custo); marketplace com teto (conte até 51 e mostre
     "50+") para não varrer tabela.
2. Parâmetros `type` (market|games|consoles|accessories|users) e `page` (limite 20) para o chip e a
   página /busca. Sem `type`: limites 3 (À venda) / 4 (catálogo) / 2 (pessoas) / 1 (melhor
   resultado) nos campos NOVOS; os campos antigos ficam com 5.
3. Mesmos filtros de hoje (bloqueados, moderação, privacidade, PUBLIC_AUTHOR_WHERE, anúncio só
   ativo e visível). Nada de nome civil (publicDb).
4. Nada de CPU pesado: tudo com limite e índice; a contagem com teto. Meça no staging o tempo da
   chamada sem `type` para 10 buscas (anote no plano; meta p95 < 300 ms).
5. Testes Vitest: formato aditivo (campos antigos intactos), intercalação do catálogo, regra do
   melhor resultado, contagem com teto, `type`+`page`, filtros de bloqueio/moderação mantidos.

Web (gamo-web): hook em hooks/ (não fetch no componente), React Query com chave pela busca e
`type`, cancelamento da chamada anterior (signal), placeholderData = resultado anterior,
staleTime 60 s, debounce 300 ms (já existe), mínimo 2 letras. Imagens pequenas com lazy. Página
/busca (SSR leve, noindex). Testes: SearchModal.test.tsx atualizado (blocos, chips, teclado, Enter
→ /busca, bloco vazio some) e um teste da página /busca.

App (gamo-app): mesmo desenho em React Native (chips em ScrollView horizontal, SectionList para os
blocos), mesmo hook de dados com cancelamento. Teste Jest do hook/tela. Nada de .test.tsx dentro de
gamo-app/app/.

Fechamento: /test-coverage-review e /lgpd-review (tela mostra pessoas); suíte, tsc e lint dos três;
docs: gamo_functionality_map.md, gamo_app_feature_map.md, gamo_api_map.md e o plano; ficha do
catálogo de funcionalidades da busca atualizada (node tools/gamo-admin.mjs features ...).
Commits pequenos por repo, mensagem em português com "(#363)". Ao final: commits,
tempos medidos, prints/descrição do que conferiu no staging e ações do Mateus (push na ordem
api → web → app; OTA do app).
```

---

## Prompt 10 — Pendências menores da busca (2026-12-23)

> Contexto: #346 concluída e #363 no ar (site). Leia `AGENTS.md` da raiz e de cada projeto que tocar. Commits separados por item, sem push, sem `--no-verify`. Rode as suítes dos projetos tocados, `tsc` e lint. Publique no staging e me mande o placar.

### Item 1 — Anúncios de vendedor banido/shadowban fora da busca pública (API) — PRIORIDADE
A `/lgpd-review` da #363 apontou: os itens à venda de conta excluída, bloqueada (`blocked`, `blockedUntil` no futuro) ou com `shadowbannedAt` ainda podem aparecer para outras pessoas.
- Em `gamo-api/src/modules/market/market.repository.ts`, nos montadores de filtro de listagem pública (jogos, consoles, acessórios e o 4º grupo, perto das linhas que já fazem `userId: { notIn: filters.blockedUserIds }`), acrescente a condição no dono: `user: { deletedAt: null, blocked: false, shadowbannedAt: null, OR: [{ blockedUntil: null }, { blockedUntil: { lte: now } }] }`. Cuidado: já existe `conditions.push({ user: {...} })` para o mapa; o Prisma aceita várias condições em `AND`, não sobrescreva uma com a outra.
- Faça o mesmo em `searchMarketplace` de `gamo-api/src/modules/search/search.service.ts` (lista e contagem do chip). Já existe `activeUserEligibilityWhere()` ali: reaproveite, mas **sem** o `role: SUPER_ADMIN` (anúncio de conta da equipe pode aparecer) — extraia uma versão sem o papel, num só lugar, e use nos dois arquivos.
- Exceção: quem é o dono vê os próprios itens (`/mine`, perfil próprio, rascunhos). Shadowban = o próprio usuário continua vendo; os outros não.
- Leilões e "procura-se" que passem por essas mesmas consultas entram junto; se houver consulta separada para leilão ativo na busca, aplique também.
- Testes: um por consulta tocada (dono banido some para terceiros; dono vê o próprio). Rode `/lgpd-review` e `/test-coverage-review` no fim.

### Item 2 — Chip mostra "1000+" no teto do Meilisearch (web e app)
O Meilisearch conta até 1000 (`estimatedTotalHits`). Hoje "mega drive" mostra "1000" no chip Jogos.
- `gamo-web/hooks/useGlobalSearch.ts` e `gamo-app/hooks/useGlobalSearch.ts`: constante `CATALOG_COUNT_CAP = 1000`; `formatSearchChipCount` devolve `"1000+"` para `games`/`consoles`/`accessories`/`users` quando `count >= 1000` (o `"50+"` do market continua).
- Chip "Tudo": se qualquer grupo bateu no teto (market ≥ 51 ou outro ≥ 1000), mostrar a soma com `+`.
- Testes nos dois hooks. Sem mudança na API.

### Item 3 — Alerta do Meilisearch na central "Para conferir" (admin) — antigo B6
Hoje o alerta vermelho só aparece no card do Dashboard (`gamo-admin/src/pages/dashboard/SearchEngineCard.tsx`).
- Na página da central "Para conferir" (a que usa `gamo-admin/src/hooks/useTriageInbox.ts`), mostre no topo um aviso quando o estado do motor de busca estiver vermelho, reaproveitando o mesmo hook/endpoint que o card usa (nada de tabela nova nem endpoint novo). Texto curto + link para o card no Dashboard. Sem aviso quando estiver verde/amarelo.
- **Nenhum e-mail novo** (regra: avisos à equipe ficam na central; no máximo o e-mail do resumo que já existe).
- Teste do componente (vermelho mostra, verde não mostra). Lembre: testes do admin rodam a partir de `C:\` maiúsculo.

### Fora deste prompt
- Sinônimos a partir das buscas sem resultado: o Claude faz com o Mateus olhando a produção.
- Meilisearch do staging continua ligado (o staging precisa espelhar a produção).
