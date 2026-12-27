# Prompt para o Copilot: tarefa #371 (etapa 1 do plano de custo de IA)

Plano completo: `docs/planos/2026-12-27-reduzir-custo-ia.md`. Esta etapa **não muda nenhuma chamada de
IA**: só corrige a conta e separa um recurso no contador.

---

Leia antes: `AGENTS.md` (raiz), `gamo-api/AGENTS.md` (seção "IA (Gemini): custo sob controle") e
`gamo-admin/AGENTS.md`. Responda e comente em português; código em inglês. Sem `any`.

## Contexto

O `gamo-api/src/modules/integration/ai/ai.budget.ts` estima o custo de cada chamada ao Gemini e
grava em `AiUsageDaily.costUsd`. Cada busca do Google (grounding) entra a US$ 0,014
(`SEARCH_QUERY_USD`), e o comentário diz que a franquia grátis é ignorada de propósito.

Pela página de preços do Google (aistudio.google.com/docs/pricing), o plano pago tem **5.000 buscas
grátis por mês, somadas entre todos os modelos Gemini 3 e mais novos**; depois, US$ 14 por 1.000. Usamos
~1.000 buscas/mês. Resultado: o card de IA do admin mostra ~R$ 92 em 30 dias, dos quais ~R$ 75 são
busca que não deve ser cobrada, e o teto diário (`assertAiBudgetAvailable`, padrão R$ 5) bloqueia a
triagem do cron por esse custo que não existe.

Além disso, a sugestão de foto do hardware (`gamo-api/src/modules/catalogAiFill/photoSuggestion.ts`,
linha ~218) chama `runCatalogFillPrompt` e por isso é contada como `catalog-fill` ("Preenchimento do
catálogo"). Não dá para ver quanto ela custa sozinha.

## O que fazer

### 1. Franquia mensal de buscas (gamo-api, `ai.budget.ts`)

- Constante `MONTHLY_FREE_SEARCHES = 5000`, com comentário citando a página de preços e a data
  (2026-12-27). Atualizar o comentário de `SEARCH_QUERY_USD` (não ignora mais a franquia).
- Em `recordAiUsage`, quando a chamada **não** é grátis (`free === false`) e tem `searchQueries > 0`:
  - somar `searchQueries` das linhas pagas do **mês corrente** (de `date >= primeiro dia do mês` no
    mesmo fuso de `saoPauloDay()`; linhas pagas = `model` que não termina em `FREE_MODEL_SUFFIX`);
  - as buscas desta chamada que ainda cabem nas 5.000 custam 0; só as que passarem entram no custo.
    Ex.: já usadas 4.999 e a chamada tem 2 → cobra 1.
  - tokens continuam cobrados normalmente.
- Implementar separando a parte de tokens da parte de busca: por exemplo
  `estimateCostUsd(model, usage, now, { billableSearches })`, ou uma função `estimateTokenCostUsd` +
  conta da busca à parte. `estimateCostUsd` é exportada e usada em testes: manter a assinatura antiga
  funcionando (o parâmetro novo é opcional, e o padrão continua cobrando todas as buscas).
- `searchQueries` continua sendo gravado inteiro (é o contador da franquia).
- A corrida entre API e import-worker gravando ao mesmo tempo pode errar por 1 ou 2 buscas na virada da
  franquia. Aceitável: deixar um comentário dizendo isso, sem lock.

### 2. Corrigir o histórico já gravado (migration de dados)

Migration Prisma só com SQL, no padrão das migrations de dados existentes (nome ex.:
`20261227120000_ai_usage_free_monthly_searches`). Para cada mês em que a soma de `searchQueries` das
linhas pagas foi **até 5.000**, tirar a busca do custo dessas linhas:

```sql
WITH months AS (
  SELECT date_trunc('month', "date") AS m
  FROM "AiUsageDaily"
  WHERE "model" NOT LIKE '% (grátis)'
  GROUP BY 1
  HAVING SUM("searchQueries") <= 5000
)
UPDATE "AiUsageDaily" u
SET "costUsd" = GREATEST(0, u."costUsd" - u."searchQueries" * 0.014)
FROM months
WHERE date_trunc('month', u."date") = months.m
  AND u."model" NOT LIKE '% (grátis)';
```

Comentário no topo da migration explicando o motivo. Meses que passaram de 5.000 ficam como estão (não
houve nenhum até hoje). Não mexer no schema.

### 3. Recurso próprio para a sugestão de foto

- `ai.service.ts`: adicionar `"photo-suggestion"` ao tipo `AiFeature` e ao `FREE_KEY_FEATURES` (é
  tarefa de fundo, igual ao `catalog-fill`). Criar `runPhotoSuggestionPrompt(prompt)` ao lado de
  `runCatalogFillPrompt`, com a mesma busca ligada.
- `photoSuggestion.ts`: usar `runPhotoSuggestionPrompt` em vez de `runCatalogFillPrompt`. Ajustar o
  mock em `catalogAiFill/__tests__/photoSuggestion.test.ts`.
- Rótulos:
  - `gamo-api/src/infra/email.ts` (`AI_FEATURE_LABELS`): `"photo-suggestion": "Catálogo: foto sugerida"`
    e `"catalog-fill"` passa a `"Catálogo: campos vazios"`.
  - `gamo-admin/src/pages/dashboard/AiUsageCard.tsx` (`FEATURE_LABELS`):
    `"photo-suggestion": "Foto sugerida do catálogo"`.
- O histórico antigo continua como `catalog-fill`: não tentar separar o passado.

### 4. Card de IA mostra a franquia (api + admin)

- `getAiUsageReport` ganha `searches: { month: number; freeMonthly: number }`: buscas pagas do mês
  corrente e `MONTHLY_FREE_SEARCHES`.
- `AiUsageCard.tsx`: espelhar o tipo e mostrar uma linha "Buscas no Google este mês: X de 5.000 grátis"
  com uma `LinearProgress` (mesmas cores e faixas de `budgetColor`). Texto de ajuda curto: "Depois de
  5.000 por mês, cada busca custa ~R$ 0,08."
- Corrigir o comentário do card que diz "Mesmo nível do e-mail de alerta da API (80%)": hoje o e-mail
  é aos 90% (`ALERT_FRACTION`). Só o comentário; não mexer nas cores.

## Testes (obrigatórios, Vitest)

Em `gamo-api/src/modules/integration/ai/__tests__/ai.budget.test.ts` (seguir os mocks que já existem):
- mês com 0 buscas e chamada com 3 → custo só de tokens;
- já usadas 4.999 e chamada com 2 → cobra exatamente 1 busca (US$ 0,014) + tokens;
- já usadas 5.000 → cobra todas;
- linhas `(grátis)` não contam na franquia;
- consulta da soma usa o primeiro dia do mês (virada de mês: dia 1 começa do zero);
- chamada grátis continua custando 0;
- `getAiUsageReport` devolve `searches.month` e `searches.freeMonthly`.

No admin, se houver teste do card, atualizar; se não houver, não precisa criar.

## Antes de commitar

- `gamo-api`: `pnpm lint`, `pnpm exec tsc --noEmit` e `pnpm test`.
- `gamo-admin`: `pnpm lint`, `pnpm typecheck` e `pnpm test`. Rodar os testes a partir de `C:` maiúsculo
  (`C:\Users\...`): de `c:` o `vi.mock` falha.
- Nunca `--no-verify`. Dois commits, um por repo (`gamo-api` e `gamo-admin`), mensagem em português
  citando #371. **Não fazer push.**
- Atualizar o comentário do topo de `ai.budget.ts` e a seção "IA (Gemini): custo sob controle" do
  `gamo-api/AGENTS.md` com uma frase sobre a franquia de 5.000 buscas/mês.

## Fora do escopo (são outras etapas, não fazer agora)

Desligar a sugestão de foto (#372), IGDB antes da IA (#373/#374), chave grátis sem busca (#375), troca
de modelo nas fotos (#376), teto separado para o fundo (#360).
