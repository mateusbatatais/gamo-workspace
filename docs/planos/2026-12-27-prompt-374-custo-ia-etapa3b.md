# Prompt para o Copilot: tarefa #374 (etapa 3b do plano de custo de IA)

Plano completo: `docs/planos/2026-12-27-reduzir-custo-ia.md`. As etapas 1, 2 e 3a (#371, #372, #373)
já estão commitadas: trabalhe em cima delas. Reaproveite o `igdbPlatformCheck.ts` da 3a.

---

Leia antes: `AGENTS.md` (raiz), `gamo-api/AGENTS.md` (seção "IA (Gemini): custo sob controle") e
`gamo-admin/AGENTS.md`. Responda e comente em português; código em inglês. Sem `any`.

## Contexto

Na triagem de jogo pendente (`processPendingGame`, `gamo-api/src/modules/catalogAiTriage/catalogAiTriage.service.ts`,
~linha 1040), depois de esgotar as tentativas grátis (IGDB pela capa, nome original, nome limpo,
apelidos, pendente mais antigo), o código chama `analyzeNewGameSubmission`
(`integration/ai/ai.service.ts`), que usa o Gemini **com busca no Google**. Foram 343 chamadas e
R$ 29,93 em 30 dias (feature `triage-game`).

A resposta da IA (`NewGameSubmissionAnalysis`) é usada assim pelo resto do fluxo, que **não deve
mudar**:
- `canonicalName` e `alternateTitles` → laço que procura o jogo no catálogo por esses nomes (~linha
  1235) → `handleDuplicateCase` (vias `ai-canonical` / `ai-alternate`);
- `itemKind` → regra R4 (hack, filme, hardware) em `handleNoDuplicateCase`;
- `exists` + `confidence: "high"` + capa e plataformas presentes → aprovação automática em
  `handleNoDuplicateCase` (~linha 903), que troca o nome pelo `canonicalName`;
- `extras` → somados aos do nome limpo (`combineExtras`).

Em 30 dias, das 343 chamadas, ~90 serviram para achar o duplicado no catálogo e o resto foi para
revisão manual. Nenhuma aprovação veio da IA: as 49 aprovadas foram todas pelo IGDB, no caminho da capa.

## A ideia

Antes de chamar a IA, procurar o jogo no IGDB pelo nome. Achando **um único** jogo com nome igual e
que saiu em **todas** as plataformas do cadastro, montar a partir dele uma `NewGameSubmissionAnalysis`
equivalente à da IA e seguir o fluxo existente com ela. Não achando, ou se houver dúvida, chamar a IA
como hoje.

## O que fazer

### 1. Busca no IGDB pelo nome (gamo-api)

Em `catalogAiTriage/igdbPlatformCheck.ts` (ou num arquivo vizinho `igdbNameMatch.ts`, se ficar mais
claro), uma função nova:

```ts
export interface IgdbNameMatch {
  igdbId: number;
  name: string;
  alternativeNames: string[];
  year: number | null;
}

/**
 * Um único jogo do IGDB com nome igual (ou nome alternativo igual) a um dos nomes testados,
 * do tipo aceito, lançado em TODAS as plataformas pedidas. null em qualquer dúvida ou erro.
 * Nunca lança.
 */
export async function findIgdbGameByName(
  names: string[],
  platformIds: number[],
  detectedYear: number | null,
): Promise<IgdbNameMatch | null>;
```

Regras:
- `names`: o nome original e, se o nome limpo mudou, `cleaned.name` (sem repetir). Para cada nome,
  usar `searchGamesOnIgdb(searchTitle(nome))` e parar no primeiro nome que der um resultado válido. No
  máximo 2 buscas por jogo.
- Igualdade de nome: a **mesma** função de título exato da 3a (`normalizeTitle` de
  `igdbAlignment.match.ts`, com `name` e `alternative_names`). Extraia o que for comum em vez de copiar.
- **Plataformas:** `platformIds` vazio → `null`. Converter com `mapIgdbPlatforms` +
  `getPlatformRegistry` e exigir **todas** as plataformas do cadastro no jogo do IGDB.
- **Tipo do jogo:** acrescentar `game_type` aos campos de `searchGamesOnIgdb` (e ao tipo
  `IgdbGameSearchResult`). Aceitar só `game_type` 0 (principal), 3 (bundle), 4 (expansão independente),
  8 (remake), 9 (remaster), 10 (edição expandida) e 11 (port). Mod (5), fork (12), DLC (1), expansão
  (2), episódio (6), temporada (7), pacote (13) e atualização (14) → descartar. `game_type` ausente →
  aceitar.
- **Ano:** `detectedYear` (de `cleaned.detectedYear`) presente → descartar candidatos com mais de 1 ano
  de diferença. Candidato sem data de lançamento só passa se for o único.
- Depois dos filtros, precisa sobrar **exatamente um**. Zero ou mais de um → `null`.
- Qualquer erro → `console.warn` curto e `null`.

### 2. Usar antes da IA em `processPendingGame`

Logo antes de `const analysis = await analyzeNewGameSubmission(...)` (~linha 1222):

- **Só rodar quando o jogo não veio da sugestão do IGDB**, ou seja, `igdbOrigin` é `null`. Quando a
  capa veio do IGDB, o caminho atual (R5 com `igdbMismatch`) continua dependendo da IA. Não mexer.
- Se `findIgdbGameByName` achar:
  1. **O id do IGDB já é de um jogo do catálogo** (`db.game.findFirst({ where: { igdbId, approved: true } })`
     ou a mesma consulta que `tryIgdbOriginApproval` já usa, ~linha 964) → é duplicado: chamar
     `handleDuplicateCase` com esse jogo e `resolution = { via: "igdb-canonical", name: <nome do IGDB>,
     extras: cleaned.extras, applyExtras: mode === "auto" }`. Respeitar o modo simulação do mesmo jeito
     que os outros caminhos fazem (em `mode !== "auto"`, guardar em `simulation` em vez de resolver).
  2. Senão, montar a análise:
     ```ts
     const analysis: NewGameSubmissionAnalysis = {
       exists: true,
       confidence: "high",
       canonicalName: match.name,
       alternateTitles: match.alternativeNames,
       extras: emptyExtras(), // os extras vêm do nome limpo, via combineExtras
       itemKind: "GAME",
       hardwareKind: null,
       reasoning: `Encontrado no IGDB: "${match.name}" (IGDB #${match.igdbId}), lançado em <plataformas>. Sem IA.`,
     };
     ```
     e seguir **o mesmo código** que hoje usa a resposta da IA (laço de nomes, pendente mais antigo,
     `handleNoDuplicateCase`). Nesse laço, a via passa a ser `igdb-canonical` / `igdb-alternate` em vez
     de `ai-canonical` / `ai-alternate` quando a análise veio do IGDB.
- Não achou → `analyzeNewGameSubmission` como hoje.

Para isso, carregar a origem junto da análise (ex.: `analysisSource: "igdb" | "ai"` e
`igdbId?: number`) até `handleNoDuplicateCase`, via `NoDuplicateOptions`. Não acrescente campo à
`NewGameSubmissionAnalysis` da IA.

### 3. Aprovação automática com o IGDB grava o `igdbId`

Em `handleNoDuplicateCase`, no bloco de aprovação automática (~linha 903): quando a análise veio do
IGDB, gravar também `igdbId` no jogo aprovado, desde que nenhum outro jogo já tenha esse id (a coluna é
`@unique`: conferir antes, para não estourar). O resultado vai com `resolvedWithoutAi: true`. Hoje é
fixo em `false`, então passe a usar a origem.

A troca de nome pelo `canonicalName` e a checagem de slug continuam iguais.

Isso evita o problema da #369 (jogo entrando sem `igdbId` quando existe no IGDB), neste caminho.

### 4. Novas vias no tipo e no admin

- `NameMatchedVia` (`catalogAiTriage.service.ts`, ~linha 52): acrescentar `"igdb-canonical"` e
  `"igdb-alternate"`. A coluna `GameAiReview.matchedVia` é texto: **sem migration**.
- `gamo-admin/src/pages/games/aiSuggestionLogic.ts`: acrescentar as duas vias no tipo (~linha 24) e nos
  rótulos (~linha 83): `"igdb-canonical": "nome oficial do IGDB"` e `"igdb-alternate": "nome
  alternativo do IGDB"`. Procure outros lugares do admin que listam as vias e trate igual.

## Cuidados

- **Hack, pirata e bootleg:** com nome exato, tipo aceito e todas as plataformas batendo no IGDB, o
  risco é baixo, mas a R4 fica sem a classificação da IA nesses casos. Por isso as regras acima são
  estritas: qualquer dúvida vai para a IA. Não afrouxe.
- **Não mudar** os caminhos anteriores (capa do IGDB, nome original, limpo, apelido, pendente mais
  antigo) nem o prompt da IA.
- Sem controle de taxa novo. Pior caso: 2 buscas no IGDB por jogo, mais 1 consulta ao banco.

## Testes (obrigatórios, Vitest)

Função de busca (arquivo de teste ao lado da 3a, com IGDB e registro mockados):
- 1 candidato de nome igual, tipo 0, plataforma presente → acha;
- nome só bate com `alternative_names` → acha;
- 2 candidatos válidos → `null`; com `detectedYear`, o ano desempata → acha o certo;
- `game_type` 5 (mod) ou 12 (fork) → `null`;
- falta uma das plataformas → `null`; `platformIds` vazio → `null`;
- 1º nome sem resultado e nome limpo com resultado → acha pelo 2º, com exatamente 2 buscas;
- erro do IGDB → `null`, sem lançar.

`catalogAiTriage.service.test.ts` (seguir os mocks existentes):
- IGDB acha e o id já é de um jogo do catálogo → `handleDuplicateCase` com via `igdb-canonical`, e
  **`analyzeNewGameSubmission` não é chamada**;
- IGDB acha, catálogo tem o jogo pelo nome do IGDB → resolve com via `igdb-canonical`, sem IA;
- IGDB acha, jogo novo, capa e plataformas presentes, modo auto → `AUTO_APPROVED`, grava `igdbId`,
  `resolvedWithoutAi: true`, sem IA;
- mesmo caso com `igdbId` já usado por outro jogo → não grava `igdbId` e não quebra;
- IGDB devolve `null` → chama a IA como antes (os testes atuais continuam passando);
- jogo com `igdbOrigin` (veio da capa do IGDB) → a busca por nome **não** roda;
- modo simulação → nada é mesclado nem aprovado; só o texto "[Simulação]".

gamo-admin: se houver teste de `aiSuggestionLogic`, cobrir os rótulos novos.

## Antes de commitar

- `gamo-api`: `pnpm lint`, `pnpm exec tsc --noEmit` e `pnpm test`.
- `gamo-admin`: `pnpm lint`, `pnpm typecheck` e `pnpm test`, rodados a partir de `C:` maiúsculo.
- Nunca `--no-verify`. Um commit por repo, em português, citando #374. **Não fazer push.** Não incluir
  `src/modules/admin/admin.routes.ts`, que tem alteração local de outra tarefa.
- `gamo-api/AGENTS.md`, seção de IA: uma frase dizendo que a triagem de jogo novo procura o nome no
  IGDB antes da IA (só com resultado único, nome igual e todas as plataformas), e que a aprovação por
  esse caminho grava o `igdbId`.
- No resumo, liste as situações em que a triagem ainda chama a IA depois desta mudança.

## Fora do escopo

Chave grátis sem busca (#375), corrigir jogos antigos sem `igdbId` (#369), teto separado (#360).
