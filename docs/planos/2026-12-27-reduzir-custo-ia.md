# Plano: reduzir bastante o custo de IA (Gemini)

Data: 2026-12-27. Executor: Copilot. Revisão: Claude. Cada etapa vira um commit separado, revisado
antes da próxima.

## Situação em 2026-12-27 (fim do dia): etapas 1 a 6 commitadas, sem push

| Etapa | Commits | O que ficou |
|---|---|---|
| 1 (#371) | api ec71fbc6, admin 4b3ed3c | Estimativa conta as 5.000 buscas grátis/mês; barra de buscas no card |
| 2 (#372) | api a5d65e14, admin 12a6bf0 | Sugestão de foto automática desligada por padrão (chave no card) |
| 3a (#373) | api 9bee8361 | IGDB confirma plataforma antes da IA (só confirma, nunca recusa) |
| 3b (#374) | api 6fdcd5fd, admin 5dc1caa | IGDB resolve jogo novo por nome exato/alternativo antes da IA |
| 4 (#375) | api 341823d8 | **Reduzida**: chave grátis só em chamada sem busca, flash-lite primeiro; 503 não pausa; busca tirada da escolha de variante |
| 5 (#376) | api 341823d8 | Fotos de jogo e de coleção tentam flash-lite antes do 3.8 |
| 6 (#360) | api 8e6ac633 + 341823d8, admin 0750a9d | Fundo usa no máximo 60% do teto diário (editável); fundo também respeita o teto total |

**Por que a etapa 4 encolheu:** no teste sem busca (15 itens de `catalog-fill`), 6 voltaram vazios e
houve erro de fato (DS "LL" com dados do DS Lite, cor do PS2 inventada). Com a franquia de 5.000
buscas, a busca na triagem e no preenchimento custa só tokens (~R$ 0,01 por chamada), então não vale
trocar qualidade por isso. A chave grátis ficou para o que já era sem busca.

**Ficou de fora:** alerta de 4.000 buscas no mês (a barra do card mostra, mas não avisa); visão de
console/acessório no flash-lite (4/6 e 5/6 no A/B, continuam no 3.8).

## O problema, com números

Fonte: tabela `AiUsageDaily` e tabelas de triagem da produção, últimos 30 dias (consulta de 2026-12-27).

- Gasto **estimado** de ~R$ 92 em 30 dias. Até 13/12 era ~R$ 1,50/dia; desde 14/12 está em R$ 5 a 8/dia.
- **~90% vem do cron da triagem (a cada 15 min)**, não de recurso que o usuário aciona. O usuário só
  entra quando cadastra um item que não está no catálogo:

| Recurso (`feature`) | Chamadas | Buscas Google | R$ | O que fez de útil |
|---|---|---|---|---|
| `triage-game` | 343 | 346 | 29,93 | 0 aprovações (as 49 aprovadas foram todas pelo IGDB, **sem IA**). ~82 rejeitadas como duplicata e 8 mescladas, graças ao nome oficial que a IA devolveu. 246 foram para revisão manual |
| `catalog-fill` | 311 | 313 | 26,18 | 229 hardwares (143 preenchidos, 86 "nada a preencher") **+ ~98 sugestões de foto, das quais 3 foram aprovadas e 47 não acharam nada** |
| `triage-game-platform` | 268 | 269 | 21,71 | 226 decididas sozinhas (128 incluídas, 98 rejeitadas). É a que mais funciona |
| `photo-collection` (usuário) | 621 | 0 | 8,41 | foto da coleção na importação |
| `triage-hardware` | 45 | 45 | 3,99 | 12 aprovadas; 216 em revisão (106 por "dados incompletos", sem IA) |
| outros (fotos, capa, kit, eventos) | ~400 | 1 | ~4 | |

- **~80% do valor estimado é busca no Google** (US$ 0,014 por busca, ~R$ 0,08). Os tokens são baratos.
- Não há reprocessamento: cada item passa pela IA uma vez só. O desperdício está em **usar IA com busca
  onde dados grátis ou a IA sem busca resolvem**.

### Três fatos que mudam o jogo

1. **O plano pago tem 5.000 buscas grátis por mês** (página de preços do Google, somadas entre todos os
   modelos Gemini 3+; depois disso, US$ 14 por 1.000 e teto de 1.500/dia). Usamos ~1.000/mês. O
   `ai.budget.ts` ignora essa franquia de propósito. Então a conta real provavelmente é bem menor que o
   card, e o teto diário de R$ 5 **trava a triagem** por um custo que talvez nem seja cobrado.
2. **A chave grátis (`GEMINI_FREE_API_KEY`) não faz busca.** O nível gratuito dá 429 com `googleSearch`
   em todos os modelos (testado em 2026-12-27). **Sem busca ela funciona** (o `gemini-3.1-flash-lite`
   respondeu; o `gemini-3.8-flash` deu 503 por excesso de demanda). Hoje, como todas as tarefas de fundo
   pedem busca, a chave grátis cobriu só 5 chamadas no mês.
3. **Em 2027-01-01 o `gemini-3.8-flash` dobra de preço** (US$ 1,50 / 7,50 por 1M tokens de entrada/saída).

## A estratégia em uma frase

**Dado grátis primeiro (catálogo, IGDB, regras) → IA grátis sem busca → IA paga com busca só para o
que sobrar difícil**, com contagem de busca abaixo da franquia de 5.000/mês.

Meta: estimativa de ~R$ 92/mês para **menos de R$ 20/mês**, e busca bem abaixo de 5.000/mês (custo de
busca real = R$ 0).

---

## Etapa 0: conferir a conta real (Mateus, 10 min, antes de tudo)

1. Google Cloud → Faturamento → Relatórios, dezembro, filtrar pelo produto Gemini API: quanto foi de
   "Grounding with Google Search" e quanto foi de tokens.
2. AI Studio → https://aistudio.google.com/rate-limit **no projeto da chave grátis**: anotar os limites
   RPM/RPD do `gemini-3.1-flash-lite` e do `gemini-3.8-flash` no Free tier. Esses números definem
   quanto do fundo cabe na chave grátis (etapa 4). Os limites são **por projeto**, não por chave, e zeram
   à meia-noite do Pacífico (5h/6h de Brasília).

## Etapa 1: medir certo (sem mudar comportamento)

Arquivos: `gamo-api/src/modules/integration/ai/ai.budget.ts`, `ai.service.ts`, `gamo-admin/src/pages/dashboard/AiUsageCard.tsx`.

- Somar `searchQueries` do mês corrente (UTC, como o Google fatura). As primeiras **5.000** custam
  US$ 0; só o excedente entra em `costUsd`. Constante `MONTHLY_FREE_SEARCHES = 5000`, com comentário
  apontando para a página de preços.
- Separar a sugestão de foto num recurso próprio, `photo-suggestion` (hoje usa `runCatalogFillPrompt` e
  aparece como "Preenchimento do catálogo"). Precisa de rótulo no card do admin e no e-mail
  (`infra/email.ts`).
- No card: mostrar "Buscas no mês: X de 5.000 grátis".
- Testes em `ai.budget.test.ts`: busca 4.999 → custo 0; 5.001 → só 1 cobrada; virada de mês.

Efeito: o card passa a mostrar perto do valor real e o teto diário para de travar a triagem à toa.

## Etapa 2: desligar o que não dá retorno

- **Sugestão de foto por IA (#354): desligar.** São ~98 chamadas com busca por mês para **3 fotos
  aprovadas**. Deixar atrás de um ajuste em `SystemSettings` (`ai.photoSuggestion.enabled`, padrão
  `false`), para religar se quiser. Economia: ~R$ 8/mês e ~100 buscas.
- ~~Preenchimento de hardware sem campo vazio~~: o código **já pula** esses itens sem chamar a IA
  (conferido em 2026-12-27). Os 86 "nada" foram a IA sem confiança, e o preenchimento rendeu dados em
  143 de 229 itens. Não mexer nele nesta etapa.
- Prompt da etapa: `docs/planos/2026-12-27-prompt-372-custo-ia-etapa2.md`. A etapa 1 foi feita em
  gamo-api `ec71fbc6` e gamo-admin `4b3ed3c` (2026-12-27, sem push).

## Etapa 3: IGDB antes da IA (grátis)

Já temos `searchGamesOnIgdb` e `fetchIgdbGameById` em `integration/igdb/igdb.service.ts`, e 133 dos
194 jogos cadastrados por usuários em 30 dias já vieram com `igdbId`. Conferir o mapeamento de
plataforma Gamo ↔ IGDB usado na sincronização das plataformas retrô e reaproveitar.

### 3a. Triagem de plataforma (`verifyPlatformExistsForGame`)

1. O jogo tem `igdbId` → `fetchIgdbGameById`. Senão → `searchGamesOnIgdb(nome)` e aceitar só nome igual
   ao do jogo (normalizado) ou a um `alternative_names`.
2. Plataforma pedida **está** na lista do IGDB → `AUTO_ADDED` sem IA, com o motivo "Confirmado pelo
   IGDB #id".
3. Não está ou não achou → segue para a IA como hoje. **O IGDB nunca rejeita sozinho**: ele falha em
   lançamentos brasileiros e retrô.

Economia esperada: metade a 2/3 das 128 inclusões passam sem IA → ~R$ 10–14/mês.

### 3b. Triagem de jogo novo (`analyzeNewGameSubmission`)

A IA é usada principalmente para achar o **nome oficial** e casar com o catálogo. O IGDB faz isso de
graça para a maioria:

1. Limpar o nome com o que já existe (o "cleaned" da triagem) e buscar no IGDB.
2. Resultado com nome exato (ou nome alternativo) **e** plataforma batendo → usar o nome do IGDB como
   `canonicalName` e os `alternative_names` como `alternateTitles`, e seguir o fluxo de casar com o
   catálogo **sem IA**.
3. Os extras (estado, completude, região, selo) saem das regras de texto que já existem. Só vão para a
   IA se sobrar texto não reconhecido.
4. Sem resultado confiável no IGDB → IA (etapa 4).

Economia esperada: 30–50% das chamadas → ~R$ 10–15/mês.

## Etapa 4: chave grátis sem busca, escalando para a paga só no difícil

Mudança em `generateWithBudget` (`ai.service.ts`): nas tarefas de fundo, **primeira tentativa na chave
grátis com `gemini-3.1-flash-lite` e sem busca**. O prompt pede para devolver `confidence: "low"`
quando não tiver certeza. Só então vai para a chave paga com busca.

| Tarefa | Sem busca, chave grátis | Quando escala para a paga com busca |
|---|---|---|
| `catalog-fill` (descrição, data, fabricante) | sempre primeiro | nunca no automático; o admin confere ao aprovar |
| `triage-game` (o que sobrou do IGDB) | primeiro | `confidence: low` ou `exists: false` |
| `triage-game-platform` (o que sobrou do IGDB) | primeiro | `unsure` |
| `pickExistingConsoleVariant` | sempre (o prompt já diz "se precisar") | nunca |
| `analyzeHardwareSubmission` | primeiro | `confidence: low` |

Cuidados:
- Contador diário de chamadas grátis (em `SystemSettings` ou memória) com o limite anotado na etapa 0;
  ao chegar perto, as tarefas de fundo **esperam a próxima rodada** em vez de cair na paga. Em fila, não
  é urgente.
- Hoje, quando a chave grátis dá 429, ela pausa 10 min e manda tudo para a paga. Trocar por: tarefa de
  fundo adia; recurso do usuário nunca usa a grátis.
- Sem busca não há `sources`. O `CatalogAiFill.sources` fica vazio e o admin vê "sem fonte (IA sem
  busca)".
- **Teste A/B antes de ligar** (regra de IA em massa do AGENTS.md): 20 itens já resolvidos, rodados sem
  busca na chave grátis, comparando o veredito com o que já se sabe. Custo: zero na grátis. Mostrar o
  resultado antes de ligar.

Economia esperada: o que sobrou das etapas 2 e 3 cai em ~70% → buscas abaixo de ~300/mês, bem dentro da
franquia.

## Etapa 5: recurso do usuário e virada de preço (antes de 2027-01-01)

- `photo-collection` (R$ 8,41, 621 chamadas) e as fotos de cadastro: testar o `gemini-3.1-flash-lite`
  (3x mais barato na entrada, 2,5x na saída) com 20 fotos reais já resolvidas. Se acertar igual, vira o
  modelo dessas tarefas. Com a virada de preço do 3.8-flash, isso é o que segura o custo do usuário.
- Conferir se o limite por usuário (`ai.usage.ts`) cobre a importação por foto.

## Etapa 6: freio de segurança

- Teto separado para tarefas de fundo (`ai.backgroundDailyBudgetBrl`, ex.: R$ 1/dia): estourou, o
  fundo espera o dia seguinte e o recurso do usuário continua.
- Alerta no admin (central de avisos, não e-mail novo) quando as buscas do mês passarem de 4.000.

## Reserva (só se a chave grátis não der conta)

O Cloudflare Workers AI tem cota grátis diária (já usamos Cloudflare). Daria para servir as chamadas
sem busca da etapa 4 com um modelo aberto. É integração nova: só avaliar se os limites da etapa 0
forem baixos demais.

## O que fica de fora

- Rodar modelo próprio na VPS: ela é a mesma máquina da produção, e um LLM local derrubaria o site.
- Desligar a triagem por IA: ela economiza trabalho manual do admin. A ideia é a mesma triagem, mais
  barata.

## Resumo da economia esperada (sobre os ~R$ 92 estimados por mês)

| Etapa | Economia estimada |
|---|---|
| 1. Contar franquia de 5.000 buscas | a estimativa cai ~R$ 70 (o custo real talvez já fosse esse) |
| 2. Desligar sugestão de foto | ~R$ 8 |
| 3. IGDB antes da IA | ~R$ 20–29 |
| 4. Chave grátis sem busca | ~70% do restante do fundo |
| 5. Flash-lite nas fotos | ~50–60% de ~R$ 11, e evita a virada de preço |
