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

## Prompt 4 — Etapa 1b: a busca usa o Meilisearch, com volta para o Postgres

Só depois da Etapa 1a medida e revisada.

```
Monorepo Gamo. Leia AGENTS.md da raiz, gamo-api/AGENTS.md e o plano
docs/planos/2026-12-20-busca-meilisearch.md inteiro (Etapa 1a feita; "Revisão de 2026-12-22").
Português nos comentários/docs, inglês no código. Nunca use `any`. Nunca pule hooks do git.
Commit seletivo. Não faça push.

Tarefa: Etapa 1b da #346 — searchGlobal (src/modules/search/search.service.ts) passa a buscar
jogos, consoles e acessórios no Meilisearch. Pessoas e anúncios continuam no Postgres.

1. Interruptor SEARCH_ENGINE=meili|postgres (padrão postgres). Com meili:
   - o Meilisearch devolve só IDs na ordem de relevância; a API carrega as linhas do Postgres com
     `id in [...]` + os MESMOS filtros de hoje (approved, console aprovado…) e mantém a ordem do
     Meilisearch. Assim item apagado/desaprovado que ainda está no índice some sozinho e a
     resposta de /search fica IDÊNTICA (mesmos campos, mesmos 5 por grupo);
   - tempo limite de 300 ms por consulta (AbortSignal); erro ou demora → a parte daquele grupo cai
     no código Postgres de hoje (extraia o código atual para funções, sem mudar o comportamento);
   - disjuntor: 5 falhas seguidas → pular o Meilisearch por 30 s (não pagar 300 ms em toda busca
     com ele fora). Logar uma linha por abertura do disjuntor, não por busca;
   - busca "recente" (query < 2) continua no Postgres.
2. kit.service.ts (escolhe automaticamente o 1º resultado para montar kit) continua no Postgres:
   tolerância a erro de digitação ali pode escolher o item errado sem ninguém ver.
3. Testes Vitest: com Meili (ordem preservada, item desaprovado filtrado), Meili fora, Meili lento
   (> 300 ms), disjuntor abre e fecha, SEARCH_ENGINE=postgres igual a hoje, kit sem Meili.
4. Placar: rode `pnpm search:score` no staging com SEARCH_ENGINE=postgres e =meili e anote os
   dois no plano (linha de base de 2026-12-22: Top 1 26/60, Top 5 30/60). Use SEARCH_SCORE_TOKEN
   de uma conta de teste (teste1@staging.gamo.games; login feito NA VPS com a senha de
   /opt/gamo/staging/.env, sem imprimir a senha nem o token) — anônimo leva 429 na ~25ª busca. Meili tem de ganhar no top 5 sem perder buscas que hoje acertam; liste as que
   pioraram.
5. Rode /test-coverage-review. Docs: plano (Etapa 1b, placar), gamo_api_map.md, README do deploy
   (como desligar: SEARCH_ENGINE=postgres + restart da api).

Commits pequenos, mensagem em português com "(#346)". Ao final: commits, placar antes/depois e o
que o Mateus precisa fazer para ligar em produção.
```

---

## Prompt 5 — Etapa 2: sinônimos

Depois de alguns dias de "Buscas sem resultado" em produção.

```
Monorepo Gamo. Leia AGENTS.md da raiz, gamo-api/AGENTS.md, gamo-admin/AGENTS.md e o plano
docs/planos/2026-12-20-busca-meilisearch.md inteiro (Etapa 2). Português nos comentários/docs,
inglês no código. Nunca use `any`. Nunca pule hooks do git. Commit seletivo. Não faça push.

Tarefa: Etapa 2 da #346 — sinônimos editáveis no admin.

1. gamo-api: model SearchSynonym { id, terms String[] (grupo equivalente), createdAt, updatedAt }
   + migration; CRUD admin com Auditoria; ao salvar, enfileirar tarefa no worker que manda TODOS
   os grupos para os índices games e hardware (updateSynonyms). Nada de chamada ao Meilisearch
   dentro da requisição do admin.
2. Lista inicial por migration de dados: ff = final fantasy; gta = grand theft auto;
   sa = san andreas; re = resident evil; mk = mortal kombat; mega drive = genesis;
   snes = super nintendo; ps1 = psx = playstation; números 2=ii … 10=x. Mais o que aparecer no
   topo de admin → Catálogo → "Buscas sem resultado" (consulte em produção só leitura, ou peça ao
   Mateus a lista).
3. gamo-admin, Catálogo → aba "Sinônimos": lista, criar, editar, apagar. i18n do admin.
4. Testes Vitest (CRUD, tarefa enfileirada, payload enviado). Placar `pnpm search:score` antes e
   depois no staging, anotado no plano.
5. Docs: plano, gamo_api_map.md, gamo_admin_map.md; ficha no catálogo de funcionalidades
   (node tools/gamo-admin.mjs features ...) se a chave existir, senão a ficha pronta no resumo.

Commits pequenos, mensagem em português com "(#346)". Ao final: commits, placar e ações do Mateus.
```
