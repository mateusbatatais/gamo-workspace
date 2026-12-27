# Prompt para o Copilot: tarefa #372 (etapa 2 do plano de custo de IA)

Plano completo: `docs/planos/2026-12-27-reduzir-custo-ia.md`. A etapa 1 (#371) já está commitada
(gamo-api `ec71fbc6`, gamo-admin `4b3ed3c`): trabalhe em cima dela.

---

Leia antes: `AGENTS.md` (raiz), `gamo-api/AGENTS.md` (seção "IA (Gemini): custo sob controle") e
`gamo-admin/AGENTS.md`. Responda e comente em português; código em inglês. Sem `any`.

## Contexto

A sugestão de foto por IA para hardware novo sem foto (#354,
`gamo-api/src/modules/catalogAiFill/photoSuggestion.ts`) roda sozinha: o cron da triagem
(`catalogAiTriage/catalogAiTriage.cron.ts`, a cada 15 min) chama `enqueuePendingPhotoSuggestions`,
que põe até 5 itens por rodada na fila do import-worker. Cada item é 1 chamada ao Gemini **com busca no
Google**.

Resultado nos últimos 30 dias (produção, 2026-12-27): ~98 sugestões, **3 aprovadas**, 47 sem foto
encontrada e o resto parado esperando o admin. É o recurso com pior retorno, e cada busca consome a
franquia mensal de 5.000.

Decisão: **a sugestão automática fica desligada por padrão**, com um interruptor no card de IA do admin
para religar. O botão manual de lote (`PhotoBackfillButton`, que mostra quantos itens e o custo antes)
**continua funcionando**: é uma ação explícita do admin. As sugestões que já existem continuam
aparecendo para aprovar ou recusar.

## O que fazer

### 1. Ajuste liga/desliga (gamo-api)

Em `photoSuggestion.ts`:
- Constante `AUTO_SETTING = "ai.photoSuggestion.auto"` em `SystemSettings`. Valor `"true"` = ligado;
  qualquer outra coisa ou ausente = **desligado**.
- `isPhotoSuggestionAutoEnabled(): Promise<boolean>` e
  `setPhotoSuggestionAutoEnabled(enabled: boolean, userId: number): Promise<void>`. Seguir o padrão
  de `getDailyBudgetBrl` e `setDailyBudgetBrl` em `integration/ai/ai.budget.ts` (upsert com
  `updatedBy`).
- Ao **ligar** (de desligado para ligado): regravar `MIN_IDS_SETTING` (`catalogAiPhoto.minIds`) com o
  maior id atual de cada tipo, como já é feito na primeira rodada (função `maxId`). Assim só os itens
  criados depois de religar entram sozinhos, e quem ficou para trás durante o período desligado vai
  pelo botão manual de lote, que mostra o custo antes. Sem isso, religar dispararia de uma vez todos os
  pendentes acumulados.
- Registrar na auditoria (`createAuditLog`, como `enqueuePhotoBackfill` já faz), com
  `payload: { action: "PHOTO_SUGGESTION_AUTO", enabled }`.
- `enqueuePendingPhotoSuggestions()`: primeira linha, se estiver desligado, `return 0` sem tocar em
  nada. Não mexer em `previewPhotoBackfill`, `enqueuePhotoBackfill`, `runCatalogAiPhoto` nem na
  curadoria (aprovar/recusar).
- Atualizar o comentário do topo do arquivo: entrada automática desligada por padrão desde 2026-12-27
  (#372), com os números acima e onde religar.

### 2. Rota e relatório (gamo-api)

Em `integration/ai/ai.budget.admin.routes.ts` (montado em `/api/admin/ai-usage`):
- `PUT /photo-suggestion-auto` com body `{ enabled: boolean }` (validar que é boolean; senão, 400).
  Só **SUPER_ADMIN**, igual à rota do teto que já existe ali. Responde o relatório atualizado, como a
  rota do teto.
- `getAiUsageReport` (`ai.budget.ts`) ganha `photoSuggestionAuto: boolean`. Para evitar import
  circular, a leitura do ajuste pode ficar numa função pequena em `ai.budget.ts` (mesma chave), ou o
  relatório pode ser montado na rota. Escolha a que não criar ciclo `ai.budget` ↔ `photoSuggestion`.

### 3. Interruptor no card de IA (gamo-admin)

`gamo-admin/src/pages/dashboard/AiUsageCard.tsx`:
- Espelhar `photoSuggestionAuto: boolean` no tipo `AiUsageReport` (campo opcional, para não quebrar se
  o admin for publicado antes da API).
- Abaixo do campo do teto, **só para SUPER_ADMIN** (mesmo `canEditBudget`): um `Switch` do MUI com o
  texto "Foto sugerida automática para hardware novo" e a legenda "Usa busca no Google em cada item. Em
  dez/2026 foram ~100 buscas para 3 fotos aprovadas. O botão de lote nas listas continua funcionando."
- Mudar o switch chama a rota nova e atualiza o card com a resposta (mesmo padrão do `saveBudget`:
  notificação de sucesso/erro, desabilitado enquanto salva).

## Testes (obrigatórios, Vitest)

gamo-api, em `catalogAiFill/__tests__/photoSuggestion.test.ts` (seguir os mocks existentes):
- sem o ajuste → `enqueuePendingPhotoSuggestions` devolve 0 e **não** chama `enqueueWorkerTask` nem
  consulta itens;
- com `"true"` → enfileira como antes;
- ligar → regrava `catalogAiPhoto.minIds` com o maior id de cada tipo e cria o registro de auditoria;
- ligar quando já estava ligado → não regrava `minIds`;
- desligado → `enqueuePhotoBackfill` (botão manual) continua enfileirando.

gamo-api, rota: teste da `PUT /photo-suggestion-auto` (body inválido → 400; ADMIN comum → 403;
SUPER_ADMIN → 200 com `photoSuggestionAuto` no relatório). Seguir o teste que existir para a rota do
teto; se não existir, criar no padrão dos testes de rotas admin do projeto.

gamo-admin: se houver teste do `AiUsageCard`, cobrir o switch (aparece só para SUPER_ADMIN; chama a
rota). Se não houver, não precisa criar.

## Antes de commitar

- `gamo-api`: `pnpm lint`, `pnpm exec tsc --noEmit` e `pnpm test`.
- `gamo-admin`: `pnpm lint`, `pnpm typecheck` e `pnpm test`, rodados a partir de `C:` maiúsculo
  (`C:\Users\...`), porque de `c:` o `vi.mock` falha.
- Nunca `--no-verify`. Um commit por repo, em português, citando #372. **Não fazer push.** Não incluir
  `src/modules/admin/admin.routes.ts`, que tem alteração local de outra tarefa.
- `gamo-api/AGENTS.md`, seção de IA: uma frase dizendo que a foto sugerida automática nasce desligada
  (`ai.photoSuggestion.auto`) e onde liga.
- Catálogo de funcionalidades: a ficha da foto sugerida por IA (#354), se existir, muda o resumo para
  "automática desligada por padrão; lote manual no admin". Se você não tiver a chave de automação, só
  me diga o texto.

## Fora do escopo

Chave grátis sem busca (#375), IGDB antes da IA (#373/#374), teto separado para o fundo (#360).
Não mexer no preenchimento de campos (`catalogAiFill.service.ts`): ele já pula itens sem campo vazio e
rendeu dados em 143 de 229 itens.
