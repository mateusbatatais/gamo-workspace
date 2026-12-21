# Plano — Busca com motor de busca (Meilisearch) (#346)

Data: 2026-12-20. Executor: Claude (ou Antigravity/Copilot por etapa). Revisão: Claude.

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

**Custo:** zero em dinheiro. Memória: ~150–400 MB para o catálogo (jogos + hardware) e mais um
pouco com anúncios. **Atenção:** a VPS tem 7,7 GB e hoje sobra ~3 GB; o build da API morreu por falta
de memória em 2026-12-20 (exit 137). Antes de subir o Meilisearch em produção, reduzir o builder
(`gamo-limited`, hoje ~2 GB parado) ou o limite do container novo para 512 MB.

### Etapa 0 — Medir antes de mexer (pequena, 1 sessão)

1. Tabela `SearchMiss { normalized String @id, count Int, lastAt DateTime }`: a API soma +1 quando
   `/search` volta vazio (só o texto buscado, normalizado; **sem usuário, sem IP**). Fila em memória
   gravada a cada minuto para não escrever a cada tecla.
2. Admin → Catálogo: aba "Buscas sem resultado" (top 100), para alimentar sinônimos e o teste.
3. Lista de ~60 buscas reais de referência (`gamo-api/src/modules/search/__fixtures__/queries.ts`)
   com o resultado esperado. Vira o placar: Postgres hoje × Meilisearch depois.

### Etapa 1 — Container e índice do catálogo (média)

1. Serviço `search` (imagem oficial `getmeili/meilisearch` com versão fixa) no `docker-compose.yml`,
   staging primeiro: rede interna (sem porta pública), volume próprio, `MEILI_MASTER_KEY` e
   `MEILI_ENV=production` no env, limite 1 CPU / 512 MB. Sem backup: o índice é refeito do banco.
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

### Etapa 2 — Sinônimos (pequena)

1. Tabela `SearchSynonym` + tela no admin (Catálogo → Sinônimos): grupos como
   `ff = final fantasy`, `gta`, `sa = san andreas`, `re = resident evil`, `mk = mortal kombat`,
   `mega drive = genesis`, `snes = super nintendo`, `ps1 = psx = playstation`, e números romanos
   `2 = ii … 10 = x`. Salvar no admin manda para o Meilisearch na hora.
2. Lista inicial vem das "Buscas sem resultado" da Etapa 0.

### Etapa 3 — Anúncios e pessoas (média)

1. Índice `listings`: só anúncio ativo e visível; título, item, plataforma, estado, preço, moeda,
   cidade/UF, apelido do vendedor. **Sem** endereço, telefone, e-mail, CPF. Filtros: plataforma,
   estado, faixa de preço, UF.
2. Índice `users`: só apelido, nome público, foto e nível; fora quem pediu exclusão, está banido ou
   em shadowban. Bloqueios são por quem busca: filtro `ownerId NOT IN [...]` na consulta.
3. Sai do índice na hora em: exclusão de conta, anonimização, banimento, anúncio vendido/pausado.
4. `/lgpd-review` obrigatório nesta etapa.

### Etapa 4 — Admin e operação (pequena)

Card no admin → Sistema: Meilisearch no ar, tamanho dos índices, fila pendente, botão "Reindexar".
Documentar no `deploy/README.md` e no `gamo_api_map.md`.

## Decisões para o Mateus

1. **Meilisearch** (recomendado) ou ficar no Postgres com texto completo?
2. **Começar pelo catálogo** (jogos + consoles + acessórios, Etapas 0–2) e deixar anúncios/pessoas
   para depois? (recomendado: é onde está a maior parte dos erros e não tem dado pessoal)
3. **Memória da VPS:** reduzir o builder do deploy ou ir para um plano com mais RAM antes?

## Regras

- Português nos comentários/docs, inglês no código; sem `any`; testes Vitest para a fila, o
  fallback para o Postgres (Meilisearch fora e lento) e o placar de buscas.
- Staging primeiro (`./staging.sh api`), produção só com ok. Commits seletivos, sem push.
- Nada de reindexação pesada dentro da API; nada de IA paga.
