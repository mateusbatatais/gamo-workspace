# Prompt para o Gemini: tarefa #360 (etapa 6 do plano de custo de IA)

Plano completo: `docs/planos/2026-12-27-reduzir-custo-ia.md`. As etapas 1, 2, 3a e 3b (#371 a #374)
já estão commitadas. **O Claude está trabalhando ao mesmo tempo nas etapas 4 e 5, na mesma pasta.**
Leia a seção "Trabalho em paralelo" antes de começar.

---

Leia antes: `AGENTS.md` (raiz), `gamo-api/AGENTS.md` (seção "IA (Gemini): custo sob controle") e
`gamo-admin/AGENTS.md`. Responda e comente em português; código em inglês. Sem `any`.

## Trabalho em paralelo: regras para não haver conflito

O Claude está editando, na mesma pasta, ao mesmo tempo que você:
`gamo-api/src/modules/integration/ai/ai.service.ts`, arquivos novos em `integration/ai/`, os serviços
da triagem e do preenchimento (`catalogAiTriage/*.service.ts`, `catalogAiFill/catalogAiFill.service.ts`),
os testes deles e o `gamo-api/AGENTS.md`.

1. **Você só edita os arquivos da lista "Seus arquivos" abaixo.** Se precisar mudar outro, pare e
   descreva a mudança no resumo final.
2. Em especial, **não edite `ai.service.ts`**. A chamada ao teto que fica lá
   (`await assertAiBudgetAvailable()` em `generateWithBudget`) será trocada pelo Claude depois do seu
   commit, usando a função nova que você vai criar.
3. **Commit só com os seus arquivos:** `git add <arquivo> <arquivo> ...`. Nunca `git add -A`, `git add .`
   nem `git commit -a`. Nunca `git stash`, `git checkout -- <arquivo>`, `git reset` nem `git restore`
   em arquivos que não são seus. Não rode Prettier ou ESLint `--fix` na pasta inteira, só nos seus
   arquivos.
4. O pre-commit roda os testes do projeto inteiro, inclusive o trabalho em andamento do Claude. Se um
   teste falhar **num arquivo que não é seu**, não tente consertar: espere alguns minutos e tente o
   commit de novo. Se continuar falhando, pare e diga no resumo qual teste falhou. Nunca use
   `--no-verify`.
5. Não inclua `gamo-api/src/modules/admin/admin.routes.ts` em nada: ele tem alteração local de outra
   tarefa.

### Seus arquivos

gamo-api:
- `src/modules/integration/ai/ai.budget.ts` e `__tests__/ai.budget.test.ts`
- `src/modules/integration/ai/ai.budget.admin.routes.ts` e `__tests__/ai.budget.admin.routes.test.ts`
- `src/modules/catalogAiTriage/catalogAiTriage.cron.ts` e `__tests__/catalogAiTriage.cron.test.ts`
- `src/modules/catalogAiFill/photoSuggestion.ts` (só `previewPhotoBackfill`) e
  `__tests__/photoSuggestion.test.ts`

gamo-admin:
- `src/pages/dashboard/AiUsageCard.tsx`
- `src/pages/catalog-ai/PhotoSuggestionInline.tsx` (só `PhotoBackfillButton`)
- `src/hooks/usePhotoSuggestions.ts` (só o tipo `PhotoBackfillEstimate`)
- testes desses arquivos, se existirem

## Contexto

O teto diário de IA (`ai.budget.ts`, ajuste `ai.dailyBudgetBrl`, padrão R$ 5) é um só para tudo. Em
2026-12-22, um lote do admin (foto sugerida) somado à triagem do cron consumiu o teto às ~10h, e as
análises por foto dos usuários no site e no app (`photo-accessory`, `photo-console`, `photo-game`,
`photo-collection`) deram erro 503 até a meia-noite. O usuário nunca pode ficar sem IA por causa de
tarefa de fundo.

Além disso, o plano pago tem 5.000 buscas grátis no Google por mês (a etapa 1 já conta isso em
`recordAiUsage`). Tarefa de fundo não pode passar da franquia: depois das 5.000, cada busca custa
~R$ 0,08.

## O que fazer

### 1. Teto do fundo e reserva para o usuário (gamo-api, `ai.budget.ts`)

- Lista de recursos de fundo, exportada:
  ```ts
  export const BACKGROUND_AI_FEATURES: ReadonlySet<string> = new Set([
    "triage-game", "triage-game-platform", "triage-hardware",
    "catalog-fill", "photo-suggestion", "cover-check",
  ]);
  ```
  Comentário: tem de bater com os recursos de tarefa de fundo do `AiFeature` em `ai.service.ts`.
- Novo ajuste `ai.backgroundBudgetShare` em `SystemSettings`: a fração do teto diário que o fundo pode
  usar. Padrão **0,6** (60%), aceita de 0 a 1. Funções `getBackgroundBudgetShare()` e
  `setBackgroundBudgetShare(value, userId)` no mesmo padrão de `getDailyBudgetBrl` e
  `setDailyBudgetBrl` (validação, `AppError(400)` fora da faixa, `updatedBy`).
- Nova função exportada:
  ```ts
  /**
   * Confere o teto antes de uma chamada paga.
   * - Recurso de fundo: bloqueia quando o gasto de hoje dos recursos de fundo chegou a
   *   teto × fração do fundo, ou quando a chamada usa busca e as buscas pagas do mês já
   *   chegaram a MONTHLY_FREE_SEARCHES.
   * - Recurso do usuário: bloqueia só quando o gasto TOTAL de hoje chegou ao teto (como hoje).
   * Lança AppError(503, "AI_UNAVAILABLE") como assertAiBudgetAvailable.
   */
  export async function assertAiBudgetAvailableFor(
    feature: string,
    opts: { grounded: boolean },
  ): Promise<void>;
  ```
  Para o "gasto de hoje dos recursos de fundo", somar `costUsd` das linhas de hoje cujo `feature` está
  em `BACKGROUND_AI_FEATURES`. A soma das buscas pagas do mês já existe (`paidSearchesThisMonth`):
  reaproveite.
- `assertAiBudgetAvailable()` e `isAiBudgetAvailable()` **continuam existindo e funcionando** como
  hoje: o `ai.service.ts` ainda chama a antiga até o Claude trocar.
- Nova `isBackgroundAiBudgetAvailable(): Promise<boolean>`: verdadeiro quando o fundo ainda tem saldo
  no teto de hoje (sem olhar busca; o cron decide se roda a rodada inteira).
- Mensagens em `console.warn` distintas para "teto do fundo" e "franquia de buscas do mês esgotada
  para o fundo".

### 2. Cron da triagem (`catalogAiTriage.cron.ts`)

Trocar `isAiBudgetAvailable()` por `isBackgroundAiBudgetAvailable()` e ajustar a mensagem do log
("Teto do fundo atingido, triagem adiada"). O resto do cron não muda.

### 3. Relatório e rotas (gamo-api)

- `getAiUsageReport` ganha:
  `background: { share: number; budgetBrl: number; todayCostBrl: number }`
  (fração, teto do fundo em R$ = teto × fração, gasto de hoje do fundo em R$).
- `ai.budget.admin.routes.ts`: `PUT /background-share` com body `{ share: number }`, só SUPER_ADMIN
  (igual à rota do teto), responde o relatório atualizado. Body inválido → 400.

### 4. Lote manual de foto avisa o impacto no teto (gamo-api + admin)

- `previewPhotoBackfill` (`photoSuggestion.ts`) passa a devolver também
  `backgroundLeftBrl` (quanto ainda resta hoje do teto do fundo, em R$, nunca negativo) e
  `searchesLeft` (`MONTHLY_FREE_SEARCHES` menos as buscas pagas do mês, nunca negativo).
  Exporte de `ai.budget.ts` o que precisar para isso, sem lógica duplicada.
- `PhotoBackfillButton` (`PhotoSuggestionInline.tsx`): no diálogo, depois do custo, uma frase como
  "Hoje ainda restam R$ X do teto das tarefas de fundo e Y buscas grátis neste mês. O que passar disso
  espera o dia seguinte; as fotos dos usuários não são afetadas." Se `limit` for maior que
  `searchesLeft`, mostrar em destaque (cor de aviso do tema): "Só Y itens cabem nas buscas grátis deste
  mês." Atualizar o tipo `PhotoBackfillEstimate` (campos opcionais, para não quebrar se o admin for
  publicado antes da API).

### 5. Card de IA (gamo-admin, `AiUsageCard.tsx`)

- Espelhar `background` no tipo (opcional).
- Abaixo da barra do teto de hoje, uma linha "Tarefas de fundo hoje: R$ X de R$ Y (Z% do teto)" com
  uma `LinearProgress` (mesmas cores de `budgetColor`) e a legenda "O resto fica reservado para as
  análises por foto dos usuários."
- Só para SUPER_ADMIN (mesmo `canEditBudget`): campo "Parte do teto para o fundo" em % (0 a 100), com
  botão Salvar, chamando `PUT /api/admin/ai-usage/background-share` com a fração (ex.: 60 → 0,6).
  Mesmo padrão do `saveBudget`.

## Testes (obrigatórios, Vitest)

`ai.budget.test.ts`, seguindo os mocks existentes:
- fundo abaixo da fração → passa; fundo na fração → 503, mesmo com o total abaixo do teto;
- usuário com o fundo esgotado e o total abaixo do teto → passa;
- usuário com o total no teto → 503;
- fundo com `grounded: true` e buscas pagas do mês em 5.000 → 503; com `grounded: false` → passa;
- usuário com `grounded: true` e buscas em 5.000 → passa (o usuário pode pagar busca);
- `getBackgroundBudgetShare` sem ajuste → 0,6; `setBackgroundBudgetShare(1.5)` → 400;
- `getAiUsageReport` devolve `background` certo;
- `assertAiBudgetAvailable` antiga continua igual (os testes atuais passam).

`catalogAiTriage.cron.test.ts`: o cron pula a rodada quando `isBackgroundAiBudgetAvailable` é falso.

`ai.budget.admin.routes.test.ts`: `PUT /background-share` (inválido → 400; ADMIN comum → 403;
SUPER_ADMIN → 200 com `background.share`).

`photoSuggestion.test.ts`: `previewPhotoBackfill` devolve `backgroundLeftBrl` e `searchesLeft`.

gamo-admin: se houver teste do card ou do botão de lote, cobrir as partes novas.

## Antes de commitar

- `gamo-api`: `pnpm lint`, `pnpm exec tsc --noEmit` e `pnpm test`.
- `gamo-admin`: `pnpm lint`, `pnpm typecheck` e `pnpm test`, rodados a partir de `C:` maiúsculo
  (`C:\Users\...`), porque de `c:` o `vi.mock` falha.
- Um commit por repo, em português, citando #360, **só com os seus arquivos**. **Não fazer push.**
- **Não edite o `gamo-api/AGENTS.md`**. No resumo final, escreva a frase que deve entrar na seção de
  IA, e o Claude inclui.
- No resumo final, liste os arquivos commitados e o hash de cada commit.

## Fora do escopo

Chave grátis sem busca e escalonamento (#375) e modelo das fotos (#376): são do Claude. A central de
avisos do admin não muda: a barra de buscas do card já fica amarela aos 80% (4.000 buscas).
