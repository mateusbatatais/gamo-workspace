# Prompt para o Copilot: tarefa #373 (etapa 3a do plano de custo de IA)

Plano completo: `docs/planos/2026-12-27-reduzir-custo-ia.md`. As etapas 1 (#371) e 2 (#372) já estão
commitadas: trabalhe em cima delas.

---

Leia antes: `AGENTS.md` (raiz) e `gamo-api/AGENTS.md` (seção "IA (Gemini): custo sob controle").
Responda e comente em português; código em inglês. Sem `any`. Só gamo-api.

## Contexto

`verifyPlatformExistsForGame` (`gamo-api/src/modules/integration/ai/ai.service.ts`) pergunta ao Gemini,
**com busca no Google**, se um jogo saiu numa plataforma. Foram 268 chamadas e R$ 21,71 em 30 dias
(feature `triage-game-platform`). Ela é chamada em dois lugares de
`gamo-api/src/modules/catalogAiTriage/catalogAiTriage.service.ts`:

1. `processPendingPlatformReviews` (~linha 1615): fila `GamePlatformReview`. O usuário cadastrou um
   jogo do catálogo numa plataforma que o jogo ainda não lista. Veredito "yes" → `AUTO_ADDED` +
   `addPlatformToGame`; "no" → `AUTO_REJECTED`; "unsure" → `NEEDS_REVIEW`. Em 30 dias: 128 incluídas,
   98 rejeitadas, 3 em revisão.
2. A mesclagem de jogo pendente duplicado que traz plataforma nova (~linha 497, `match` = jogo do
   catálogo, `newPlatformIds` = plataformas que ele ainda não tem). "yes" → mescla.

O IGDB, gratuito e já integrado, responde a maior parte disso: ele lista as plataformas de cada jogo,
incluindo ports e reedições, e trata remake/remaster como jogo separado.

## Regra de ouro

**O IGDB só confirma; nunca rejeita.** Ele falha em lançamentos brasileiros, retrô obscuros e
reedições regionais. Se o IGDB não confirmar **todas** as plataformas pedidas, ou se der qualquer
erro, segue para a IA exatamente como hoje.

## O que fazer

### 1. Função nova: confirmar plataformas pelo IGDB

Arquivo novo `gamo-api/src/modules/catalogAiTriage/igdbPlatformCheck.ts`:

```ts
export interface IgdbPlatformConfirmation {
  igdbId: number;
  igdbName: string;
}

/**
 * Confirma pelo IGDB que o jogo saiu em TODAS as plataformas pedidas.
 * null = não deu para confirmar (não achou, ambíguo, plataforma ausente ou erro).
 * Nunca lança.
 */
export async function confirmPlatformsByIgdb(
  game: { name: string; igdbId: number | null; year: number | null },
  platformIds: number[],
): Promise<IgdbPlatformConfirmation | null>;
```

Como achar o jogo no IGDB:
- **Com `igdbId`:** `fetchIgdbGameById(igdbId)`.
- **Sem `igdbId`:** `searchGamesOnIgdb(searchTitle(name))`. Fica só com os candidatos cujo
  `normalizeTitle(...)` é **igual** ao do jogo, ou ao de um dos `alternative_names`. `searchTitle` e
  `normalizeTitle` já existem em `modules/igdbAlignment/igdbAlignment.match.ts`: reaproveite e não crie
  outra normalização.
  - Se o jogo tem `year`, descarte candidatos com ano de lançamento (`first_release_date`) a mais de 1
    ano de distância.
  - Precisa sobrar **exatamente um** candidato. Zero ou mais de um → `null`. Exemplo do motivo:
    "Tomb Raider" de 1996 e de 2013 têm o mesmo nome; sem o ano, o PS4 do de 2013 aprovaria errado o
    de 1996.

Como conferir as plataformas:
- Converter as plataformas do IGDB para ids do Gamo com
  `mapIgdbPlatforms(igdb.platforms ?? [], await getPlatformRegistry())`
  (`integration/igdb/igdbMap.ts` e `shared/platformRegistry.ts`, como `igdbAlignment.service.ts` já faz).
- Todas as `platformIds` pedidas estão na lista convertida → devolve a confirmação. Senão, `null`.

Detalhes:
- `fetchIgdbGameById` hoje pede `platforms.name` sem `platforms.id`. Acrescente `platforms.id` nos
  campos: o mapeamento por id é o confiável, e o nome é só reserva. Confira que os outros usos da
  função continuam compilando.
- Qualquer erro (rede, token, timeout) → `console.warn` curto com o id do jogo e `null`.

### 2. Usar nos dois lugares, antes da IA

**a) `processPendingPlatformReviews`:** antes de `verifyPlatformExistsForGame`, chamar
`confirmPlatformsByIgdb`. O `include` da `game` precisa trazer também `igdbId` e `year`. Se confirmar:
- `addPlatformToGame(...)`, status `AUTO_ADDED`;
- `reasoning`: `Confirmado pelo IGDB: "<igdbName>" (IGDB #<igdbId>) lista <plataforma>. Sem IA.`
  O texto precisa começar com "Confirmado pelo IGDB", para dar para contar depois quantas foram
  resolvidas sem IA.

Se não confirmar, segue o fluxo atual sem mudança.

**b) Mesclagem de duplicado (`handleDuplicateCase`, ~linha 434; a chamada da IA fica em ~497):** antes de `verifyPlatformExistsForGame(match.name, ...)`,
chamar `confirmPlatformsByIgdb` com o `match` (acrescentar `igdbId` e `year` ao `select` do `match`
em ~linha 442) e `newPlatformIds`. Se confirmar, seguir o mesmo caminho do `verdict === "yes"` que já existe,
com o reasoning no mesmo formato acima. **Não duplicar** o bloco da mesclagem: reorganize para que
"IGDB confirmou" e "IA disse yes" caiam no mesmo código. Atenção ao `remakeTitle`: ele só existe na
resposta da IA. Com o IGDB confirmando, ele fica vazio, e isso está correto, porque o IGDB já separa
remake.

O modo simulação (`appendSimulation`) é decidido por quem chama `handleDuplicateCase`, não dentro
dela: não mexa nisso.

### 3. Sem custo novo e sem carga

- O IGDB tem limite de ~4 requisições por segundo. A triagem já processa em lote pequeno com
  `mapWithConcurrency` (`CONCURRENCY`): não aumentar a concorrência. Se `searchGamesOnIgdb` ou
  `getIgdbAuthToken` já tiverem controle de taxa, use; se não tiverem, não crie agora. Diga no resumo o
  que encontrou.
- Não gravar `igdbId` no jogo nesta etapa (o alinhamento IGDB já cuida disso).

## Testes (obrigatórios, Vitest)

Arquivo novo `catalogAiTriage/__tests__/igdbPlatformCheck.test.ts` (mockar `igdb.service` e
`getPlatformRegistry`):
- com `igdbId` e plataforma presente → confirma;
- com `igdbId` e uma das duas plataformas ausente → `null`;
- sem `igdbId`, 1 candidato de nome igual → confirma;
- sem `igdbId`, nome só bate com um `alternative_names` → confirma;
- sem `igdbId`, 2 candidatos de mesmo nome e jogo sem ano → `null`;
- sem `igdbId`, 2 candidatos de mesmo nome e o ano desempata → confirma o certo;
- nome parecido mas não igual → `null`;
- IGDB lança erro → `null`, sem lançar.

Em `catalogAiTriage.service.test.ts`, seguindo os mocks existentes:
- fila de plataforma: IGDB confirma → `AUTO_ADDED`, reasoning começa com "Confirmado pelo IGDB" e
  **`verifyPlatformExistsForGame` não é chamada**;
- fila de plataforma: IGDB devolve `null` → chama a IA como antes (os testes atuais continuam passando);
- mesclagem de duplicado: IGDB confirma → mescla sem chamar a IA;
- mesclagem de duplicado: IGDB devolve `null` → chama a IA como antes.

## Antes de commitar

- `gamo-api`: `pnpm lint`, `pnpm exec tsc --noEmit` e `pnpm test`.
- Nunca `--no-verify`. Um commit, em português, citando #373. **Não fazer push.** Não incluir
  `src/modules/admin/admin.routes.ts`, que tem alteração local de outra tarefa.
- `gamo-api/AGENTS.md`, seção de IA: uma frase dizendo que a confirmação de plataforma tenta o IGDB
  antes da IA, e que o IGDB só confirma, nunca rejeita.
- No resumo final, diga quantas chamadas ao IGDB cada pedido faz, no pior caso.

## Fora do escopo

Nome oficial do jogo novo pelo IGDB (#374), chave grátis sem busca (#375), teto separado (#360).
Não mudar o prompt nem o comportamento de `verifyPlatformExistsForGame`.
