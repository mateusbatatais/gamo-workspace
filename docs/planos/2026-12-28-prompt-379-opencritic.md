# Prompt para o Antigravity: tarefa #379 (OpenCritic sem estourar a cota)

> Copie tudo abaixo da linha e cole no Antigravity.

---

Leia antes: `AGENTS.md` (raiz), `gamo-api/AGENTS.md` e `gamo-web/AGENTS.md`. Responda e comente em português; código em inglês. Sem `any`. Você só mexe em `gamo-api` (partes A a D) e `gamo-web` (parte E).

## Contexto

As críticas da OpenCritic já ficam salvas (`ExternalReview`), mas hoje **cada visita** a uma página de jogo pode chamar a API (`gamo-api/src/modules/opencritic/opencritic.service.ts`). O plano grátis do RapidAPI tem cerca de 25 buscas por nome e 200 requisições por dia, e estoura sempre.

Problemas medidos em produção em 2026-12-28:
- 228 mil jogos, só 1.941 com `openCriticId`. O gargalo é a busca pelo nome.
- `syncGameReviews` grava `lastReviewSync` **antes** de baixar as críticas, e `fetchReviews` devolve `[]` em caso de cota ou erro. O jogo fica marcado como lido e vazio: 641 jogos têm ID e nenhuma crítica.
- Até 21/12/2026 a cota esgotada contava como "não encontrado", então as tentativas antigas não são confiáveis.
- A busca aceita jogo errado: Layers of Fear e Layers of Fear 2 ficaram com o mesmo ID.

O Wikidata liga o ID da OpenCritic (P2864) ao slug da IGDB (P5794) em 14.876 jogos. Pelo `Game.igdbId`, isso dá 1.927 IDs novos sem gastar busca.

## Parte A: a visita só lê o banco

1. `GET /api/games/:id/reviews/external` nunca chama a OpenCritic, direta ou indiretamente. Mantenha a ordenação e o limite de 6 críticas.
2. A resposta mantém `openCriticName` e `reviews`. `openCriticName` passa a usar `game.name` quando estiver vazio. Acrescente `openCriticUrl: string | null` (parte E).
3. Remova a rota `POST /:id/reviews/external/sync` e o controller dela. É pública e nenhum front usa.

## Parte B: sincronização correta e com orçamento

Separe a busca do ID e a leitura das críticas em duas operações independentes.

**Buscar o ID (gasta busca):**
- Achou: grava `openCriticId`, `openCriticName`, `openCriticAttempts: 0` e `lastReviewSync: null`. As críticas vêm numa rodada seguinte.
- Resposta válida sem jogo compatível: `openCriticAttempts + 1` e `lastReviewSync` = agora.
- Cota, erro de rede, 5xx ou chave ausente: **não grava nada** no jogo.

**Ler as críticas (não gasta busca):**
- `fetchReviews` precisa diferenciar sucesso (inclusive lista vazia) de falha. Lance erro na falha, não devolva `[]`.
- `lastReviewSync` só é gravado depois de resposta válida **e** de as críticas serem salvas. 404 conta como resposta válida sem críticas.
- Falha não apaga nem esconde as críticas já salvas.

**Compatibilidade do nome, mais rígida.** Um candidato só é aceito se:
- a confiança atual for >= 0,85;
- os números do título forem iguais, tratando romano e arábico como iguais ("Layers of Fear" ≠ "Layers of Fear 2"; "Final Fantasy VII" = "Final Fantasy 7");
- os anos, quando os dois existirem, tiverem no máximo 1 de diferença.

Antes de buscar e comparar, tire o parêntese do fim do nome ("Resident Evil 4 (2023 remake)" → "Resident Evil 4"). Ano do jogo: `releaseDate`; sem ela, `year`.

**Orçamento diário**, usando a tabela `ExternalApiUsage`, que já existe (veja `game/barcode.service.ts`). Sem tabela nova.
- `provider: "opencritic-search"`: teto de 20 por dia (`OPENCRITIC_DAILY_SEARCHES`).
- `provider: "opencritic-request"`: teto de 150 por dia (`OPENCRITIC_DAILY_REQUESTS`). Toda chamada conta aqui, inclusive as buscas.
- Conte **antes** de chamar, porque chamada com erro também pode gastar cota.
- O 429 continua pausando por 1h, com pausas separadas: 429 na busca pausa só as buscas; 429 nas críticas pausa tudo.
- Defina um `timeout` (15 s) nas chamadas.

## Parte C: rotina de hora em hora

Crie `src/jobs/opencritic-sync.ts` e agende em `app.ts` com `scheduleCron("40 * * * *", ...)`, no padrão dos vizinhos. Isso já respeita `DISABLE_BACKGROUND_JOBS`.

Cada rodada faz, em sequência, com 1 s entre chamadas:
1. no máximo **1 busca** de ID;
2. no máximo **5 leituras** de críticas.

Não deixe duas rodadas se sobreporem no mesmo processo. Sem `RAPIDAPI_KEY`, sai sem fazer nada. Erro que não seja 429 nem 404 encerra a rodada. No fim, uma linha de log com buscas, achados, leituras e falhas.

**Escolha dos jogos: feita no banco, com `LIMIT`.** Não carregue o catálogo na memória. Sempre com `approved = true` e `personalOnly = false`.

*Leitura de críticas* (jogos com `openCriticId`), pela ordem: `lastReviewSync` nulo primeiro; depois os vencidos; empate por `GamePopularity.totalCount` maior. Jogo com lançamento no futuro fica fora. Prazos, em constantes num lugar só:

| Tempo desde o lançamento | Ler de novo após |
|---|---|
| até 30 dias | 1 dia |
| até 90 dias | 7 dias |
| até 1 ano | 30 dias |
| mais de 1 ano ou sem data | 180 dias |

*Busca de ID* (jogos sem `openCriticId`):
- só jogos com `releaseDate` entre 2013-01-01 e hoje. Os mais antigos entram pelo Wikidata ou pelo admin;
- ordem: `totalCount` maior, depois lançamento mais recente. Jogo sem linha em `GamePopularity` conta como 0;
- quem já teve "não encontrado" volta após 14 dias se foi lançado há menos de 90 dias, senão após 180 dias. Acaba a desistência definitiva com 2 tentativas;
- `lastReviewSync` anterior a 2026-12-22 em jogo sem ID = nunca consultado. Faça isso por **constante no código**, com comentário explicando. **Não** faça UPDATE em massa: são mais de 120 mil jogos.

**Migration de dados pequena:** `lastReviewSync = NULL` nos jogos com `openCriticId` preenchido e nenhuma `ExternalReview`. Na mesma migration, `openCriticId = ''` vira `NULL`. Não altere o schema.

**Admin (`updateGame` em `admin.service.ts`):** ao mudar o `openCriticId`, apague as `ExternalReview` do jogo na mesma transação, porque são do jogo errado. Texto vazio vira `null`, e valor que não seja só dígitos é recusado com erro 400 no padrão do projeto. Compare já normalizado: salvar o jogo sem mudar o ID não pode apagar nada.

## Parte D: IDs pelo Wikidata

Crie `src/modules/opencritic/openCriticWikidata.service.ts`:

1. Consulte `https://query.wikidata.org/sparql` (JSON, timeout de 60 s, `User-Agent` `GamoCatalogBot/1.0 (https://www.gamo.games)`):
   ```sparql
   SELECT ?openCriticId ?igdbSlug WHERE { ?g wdt:P2864 ?openCriticId; wdt:P5794 ?igdbSlug. }
   ```
2. Valide o formato: ID só com dígitos; slug só com `[a-z0-9-]`. Descarte o resto, porque o dado é externo e o slug entra na consulta da IGDB.
3. Converta slug em ID numérico com `igdbQuery("games", ...)`, em lotes de 500 e pausa de 300 ms.
4. **Descarte os ambíguos nos dois sentidos:** jogo da IGDB com mais de um ID da OpenCritic, e ID da OpenCritic ligado a mais de um jogo da IGDB.
5. Grave em lotes de 500, com SQL parametrizado, casando **só por `Game.igdbId`** e **só onde `openCriticId IS NULL`**: `openCriticId`, `openCriticName = NULL`, `openCriticAttempts = 0`, `lastReviewSync = NULL`. Nunca sobrescreva um ID existente.
6. Menos de 5.000 pares válidos depois da etapa 4, ou falha em qualquer consulta: aborte sem gravar nada.

Agende uma vez por semana (`scheduleCron("50 5 * * 0", ...)`).

Crie também `scripts/opencritic-wikidata-report.ts`, **somente leitura**, que usa o mesmo service em modo simulação e mostra: pares, ambíguos, quantos jogos ganhariam ID e a lista de divergentes (nosso ID diferente do Wikidata: nome, nosso ID, ID do Wikidata, número de críticas). **Não corrija os divergentes.** Eu reviso a lista.

## Parte E: link da OpenCritic no site

Em `gamo-web/components/organisms/_game/ExternalReviews/ExternalReviews.tsx`, o selo "OpenCritic" vira link para `openCriticUrl`, em nova aba, com `rel="noopener noreferrer"` e texto acessível em pt e en. Sem `openCriticUrl` (API antiga), continua o selo de hoje. Atualize o tipo em `hooks/useGameExternalReviews.ts` com campo opcional.

A API monta a URL. Confira no navegador, com 2 jogos reais, qual formato abre (`https://opencritic.com/game/<id>` ou `/<id>/<slug>`) e diga no relatório qual usou.

## Testes (obrigatórios, Vitest)

Nunca chame OpenCritic, Wikidata ou IGDB de verdade nos testes.

- visita (GET) com jogo nunca lido, vencido ou sem ID → nenhuma chamada externa;
- 429 ou 500 ao ler críticas → `lastReviewSync` não muda e as críticas salvas continuam;
- lista vazia e 404 → `lastReviewSync` gravado;
- 429 na busca → não conta tentativa, e a leitura de críticas continua funcionando;
- teto de buscas atingido → não busca, mas lê críticas; teto de requisições atingido → nada é chamado;
- "Layers of Fear" × "Layers of Fear 2" → recusa; "Final Fantasy VII" × "Final Fantasy 7" → aceita; mesmo nome com 18 anos de diferença → recusa;
- cada faixa da tabela de prazos, no limite;
- rodada → no máximo 1 busca e 5 leituras; duas rodadas ao mesmo tempo → só uma roda;
- Wikidata: ambíguo nos dois sentidos descartado, slug inválido descartado, ID existente preservado, menos de 5.000 pares aborta sem gravar;
- admin: trocar o ID apaga as críticas; salvar sem trocar não apaga; vazio vira `null`; letra dá 400;
- web: com `openCriticUrl` mostra o link; sem ele, o selo.

Teste as duas consultas de seleção contra um Postgres local, se houver. Se não der, diga isso no relatório.

## Antes de commitar

- `gamo-api`: `pnpm lint`, `pnpm exec tsc --noEmit` e `pnpm test`. `gamo-web`: lint, typecheck e testes, conforme o `package.json`.
- Documente no mesmo commit: `gamo-api/AGENTS.md` (seção curta: visita só lê, orçamento, prazos, Wikidata), `gamo-api/gamo_api_map.md` e as duas variáveis no `.env.example`, se ele existir.
- Um commit por repositório, em português, citando #379. **Sem push** e nunca `--no-verify`. Inclua só arquivos desta tarefa: outra IA pode estar trabalhando no `gamo-api`.
- Não rode nada contra a produção.

## Fora do escopo

Plano pago, cópia em massa das críticas, tela nova no admin, app mobile e correção dos IDs divergentes.

## Relatório final

Liste: arquivos alterados, resultado de cada comando, formato da URL da OpenCritic, o que não conseguiu testar e qualquer ponto em que fez diferente deste texto, com o motivo.
