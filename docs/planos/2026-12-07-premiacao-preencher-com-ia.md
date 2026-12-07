# Plano: premiação do evento preenchida pela IA (2026-12-07)

> Plano para executar no Antigravity. O Claude conferiu o código em 2026-12-07 e vai **revisar**
> a entrega. Tarefa no admin: **#292**. **Tem prazo:** o The Game Awards 2026 acontece na próxima semana, então a Etapa 1
> precisa ir para produção antes do evento. A Etapa 2 (vencedores) pode ir depois, até a noite da
> premiação.

## Contexto

No admin, em **Eventos → (evento) → Resolver palpites/premiação**, o Mateus cadastra **à mão**
cada categoria da premiação e cada indicado (o TGA tem ~30 categorias com ~6 indicados cada).
Os dados estão no site oficial, na Wikipedia e em vários portais. O pedido é: **um botão que
monta tudo, o Mateus confere numa prévia e salva de uma vez.**

## Como está hoje (conferido)

1. **Banco** (`gamo-api/prisma/schema.prisma`, ~linha 5266): `GamingEventAwardCategory`
   (`eventId`, `name`, `position`) → `GamingEventAwardNominee` (`itemType` + `gameId` /
   `consoleVariantId` / `accessoryId`, **ou** `placeholderName` quando não está no catálogo;
   `isOfficialWinner`, `position`) → `GamingEventAwardVote` (1 voto por usuário por categoria).
   **Nada muda no banco.** Sem migration.
2. **API** (`gamo-api/src/modules/gamingEvent/`):
   - rotas admin em `gamingEvent.admin.routes.ts` (montadas em `/api/admin/gaming-events`, com
     `authMiddleware` + `requireAdmin` no router pai);
   - `POST /:id/award-categories` já cria a categoria **com a lista de indicados numa chamada só**
     (`GamingEventAwardCategoryCreateSchema` em `gamingEventAward.schema.ts`;
     `repository.createCategory` faz `nominees.create`);
   - `PATCH /award-nominees/:nomineeId/winner` marca o vencedor oficial (desmarca os outros da
     categoria numa transação, `repository.setWinner`).
3. **IA**: `gamo-api/src/modules/integration/ai/ai.service.ts`.
   - `runGeminiText(prompt, feature, { grounded })` → `generateWithBudget`: confere o teto diário
     (`assertAiBudgetAvailable`), tenta os modelos fixos, registra custo (`recordAiUsage`).
   - Exemplo bem parecido: `analyzeGamingEventTitle` (~linha 1066), chamado por
     `gamingEvent.service.ts › adminAnalyzeTitle` com `assertAIUsageWithinLimit` /
     `incrementAIUsage` (`ai.usage.ts`). É o botão "Usar IA" do formulário do evento.
   - `extractJson<T>` já existe para ler o JSON da resposta.
   - `AiFeature` (~linha 65) é uma união de strings: precisa ganhar `"event-awards"`.
4. **Achar o jogo no catálogo**: `findPossibleGameDuplicates(name)` em
   `gamo-api/src/modules/game/game.service.ts` (~linha 924) devolve candidatos ordenados
   (`CatalogDuplicateCandidate`: `id`, `slug`, `name`, `imageUrl`, `year`). A comparação "é o mesmo
   jogo" da triagem é `isStrongMatch` em `catalogAiTriage/catalogAiTriage.service.ts` (~linha 95):
   `normalizeGameTitle` igual dos dois lados. Ela é **privada**: mover para
   `src/shared/utils/gameTitleMatch.ts` e exportar (a triagem passa a importar de lá, sem mudar o
   comportamento).
5. **Admin** (`gamo-admin/src/pages/gaming-events/resolve/`):
   - `ResolveGuessesAwardsPage.tsx` renderiza `<AwardsSection eventId slug />`;
   - `AwardsSection.tsx` lista as categorias (`GET /api/gaming-events/:slug/awards?locale=pt`),
     tem o formulário "Nova categoria" e `CategoryCard` (renomear, apagar, add/remover indicado,
     marcar vencedor);
   - `NomineeFields.tsx` é o seletor de indicado (tipo + busca no catálogo ou "placeholder");
     reaproveitar na prévia para trocar um indicado.

## Regras (obrigatórias)

- Ler `AGENTS.md` (raiz), `COMECE-AQUI.md`, `gamo-api/AGENTS.md` (seções "IA (Gemini): custo sob
  controle" e "Trabalho pesado no processo da API") e `gamo-admin/AGENTS.md`.
- **Mostre o desenho de cada etapa ao Mateus e espere o ok.**
- **Custo de IA:** uma chamada por clique, nunca em lote ou laço. Modelo fixo (o de
  `modelsToTry()`), nunca `gemini-flash-latest`. Passa pelo teto diário e pelo limite por usuário,
  como `adminAnalyzeTitle`. Estimativa: < R$ 0,50 por clique (texto colado ~15 mil tokens; com
  busca no Google, + ~US$ 0,014 por busca).
- **A IA nunca grava direto.** Ela só devolve um rascunho; nada vai para o banco até o Mateus
  clicar em "Criar tudo" na prévia.
- **A API não baixa URL nenhuma** colada pelo admin (evita SSRF e scraping): o admin cola o
  **texto** da página. Sem texto, a IA usa a busca do Google (grounding).
- O laço de busca no catálogo (até ~200 indicados) roda **em sequência**, uma busca por vez,
  e só no clique do admin. Não usar `Promise.all` com 200 buscas (cada uma pode cair no
  `pg_trgm`). Se ficar lento (> 20 s), mostrar ao Mateus antes de otimizar.
- Sem `any`. Zod para validar a resposta da IA (descartar indicado/categoria malformado em vez de
  quebrar). Código em inglês, comentários e textos em português.
- API: `pnpm test` (vitest), `npx tsc --noEmit`, `pnpm lint`. Admin: `pnpm typecheck`, `pnpm test`
  (rodar a partir de `C:\...` com C maiúsculo, senão o `vi.mock` falha).
- Commit seletivo (nunca `git add -A`), sem `--no-verify`, **sem push**, sem deploy.
- Atualizar no mesmo commit `gamo-admin/gamo_admin_map.md` (seção de eventos) e o mapa da API
  (`gamo-api/gamo_api_map.md`, rotas novas). Ficha do catálogo de funcionalidades: ver o fim.

---

## Etapa 1: "Preencher com IA" (antes do TGA)

### API

**1a. Rascunho** — `POST /api/admin/gaming-events/:id/award-categories/ai-draft`

Corpo (Zod): `{ sourceText?: string (máx. 60.000 caracteres), mode: "nominees" }`.

1. Carrega o evento (404 se não existe). Usa o título (pt) e `startsAt` no prompt.
2. `assertAIUsageWithinLimit(userId)`.
3. Nova função em `ai.service.ts`: `extractAwardNominees({ eventTitle, eventYear, sourceText })`,
   feature `"event-awards"`.
   - Com `sourceText`: `grounded: false`. Prompt: "extraia SÓ o que está no texto; não complete
     de memória".
   - Sem `sourceText`: `grounded: true`. Prompt: "use a busca; só indicados oficiais anunciados
     para ESTA edição; categoria sem fonte confiável fica de fora".
   - Resposta JSON:
     ```json
     {
       "categories": [
         {
           "nameOriginal": "Game of the Year",
           "namePt": "Jogo do Ano",
           "nominees": [
             { "name": "Nome exato do jogo", "kind": "GAME" },
             { "name": "Nome do estúdio, pessoa ou série", "kind": "OTHER" }
           ]
         }
       ],
       "sources": ["https://..."]
     }
     ```
   - `kind: "OTHER"` para indicado que não é jogo (estúdio, diretor, criador de conteúdo,
     atleta de eSports, trilha sonora com nome de artista). Esses viram `placeholderName` direto,
     sem busca no catálogo.
4. `incrementAIUsage(userId)`.
5. Para cada indicado `GAME`, em sequência: `findPossibleGameDuplicates(name)`.
   - 1º candidato com `isStrongMatch` → `match: "STRONG"`, `gameId`.
   - senão, se houver candidatos → `match: "WEAK"`, até 3 sugestões, **sem** `gameId`.
   - senão → `match: "NONE"`.
6. Marca as categorias cujo nome (normalizado, sem acento e sem maiúsculas) **já existe** no
   evento: `alreadyExists: true`. Assim, clicar de novo não duplica.
7. Devolve (nada gravado):
   ```ts
   interface AwardDraftCategory {
     nameOriginal: string;
     namePt: string;
     alreadyExists: boolean;
     nominees: Array<{
       name: string;
       kind: "GAME" | "OTHER";
       match: "STRONG" | "WEAK" | "NONE";
       gameId: number | null;
       gameName: string | null;
       gameImageUrl: string | null;
       suggestions: CatalogDuplicateCandidate[]; // só em WEAK
     }>;
   }
   ```

**1b. Criar em lote** — `POST /api/admin/gaming-events/:id/award-categories/bulk`

Corpo: `{ categories: GamingEventAwardCategoryCreateSchema[] }` (máx. 60 categorias, máx. 20
indicados cada). Cria todas numa **transação**, respeitando a ordem (`position` continua do último
existente). Nova função no repository; não chamar `createCategory` 30 vezes fora de transação.

### Admin

Em `AwardsSection.tsx`, ao lado de "Nova categoria", um botão **"Preencher com IA"** abre um
diálogo (componente novo `AwardsAiDraftDialog.tsx` na mesma pasta):

1. **Passo 1:** campo de texto grande "Cole aqui a lista de indicados (site oficial, Wikipedia…)"
   e a observação "Se deixar vazio, a IA pesquisa no Google (pode errar mais)". Botão "Gerar
   rascunho" com carregando (a chamada leva de 10 a 40 s).
2. **Passo 2, prévia:** uma caixa por categoria, com:
   - caixa de seleção "Criar" (vem desmarcada e com o selo "já existe" quando `alreadyExists`);
   - nome editável (vem `namePt`; `nameOriginal` aparece pequeno embaixo);
   - indicados: capa + nome do catálogo quando `STRONG` (✓ verde); quando `WEAK`, ⚠️ amarelo com
     as sugestões para escolher com um clique ou "deixar só o nome"; quando `NONE` ou `OTHER`, só
     o nome (texto editável). Botão de remover indicado e, reaproveitando `NomineeFields`, trocar
     por outro jogo do catálogo;
   - no topo: "X categorias, Y indicados, Z ligados ao catálogo, W só com nome" + os links de
     `sources`.
3. **"Criar tudo"** → `bulk` com as categorias marcadas → fecha e chama `fetchCategories()`.

Tudo o que é texto do diálogo segue o padrão de i18n do admin (ver `gamo-admin/AGENTS.md`).

### Testes

- API (vitest), mockando `ai.service` e `findPossibleGameDuplicates`:
  - texto colado → `grounded: false`; vazio → `grounded: true`;
  - `STRONG` / `WEAK` / `NONE` e `OTHER` sem busca no catálogo;
  - resposta da IA quebrada (sem JSON, categoria sem nome, indicado vazio) → descarta e não
    quebra; nada válido → 422 com mensagem clara;
  - `alreadyExists`;
  - `bulk`: cria na ordem, transação (falha no meio = nada criado), limites de tamanho, evento
    inexistente = 404;
  - `isStrongMatch` movido: os testes da triagem continuam passando.
- Admin: teste do diálogo (gera rascunho mockado → desmarca uma categoria → troca um `WEAK` →
  "Criar tudo" manda o corpo certo).

---

## Etapa 2: "Marcar vencedores com IA" (até a noite do TGA)

Mesmo esquema, para depois da premiação:

- `POST /api/admin/gaming-events/:id/award-categories/ai-winners`, corpo `{ sourceText?: string }`.
  A IA recebe **as categorias e os indicados já cadastrados** (ids + nomes) e o texto colado (ou
  busca no Google) e devolve `[{ categoryId, nomineeId }]`. A API **valida** que o `nomineeId`
  pertence à `categoryId` e descarta o resto. Nada gravado.
- Prévia no admin: categoria → vencedor sugerido (trocável num select com os indicados);
  categorias sem resposta aparecem como "não encontrado".
- "Confirmar vencedores" → para cada um, a mesma lógica de `repository.setWinner` (numa transação
  só, rota `.../winners/bulk`).
- **Não muda nada no XP nem na pontuação:** só marca `isOfficialWinner`, exatamente o que o botão
  manual já faz hoje (conferido: `repository.setWinner` só atualiza a coluna, sem XP nem
  notificação).

---

## Decisões para o Mateus (responder antes de começar)

1. **Nome da categoria:** em português ("Jogo do Ano") ou o nome oficial em inglês ("Game of the
   Year")? Hoje a categoria tem um nome só, sem tradução. Sugestão: português, porque o público é
   brasileiro.
2. **Categorias que não são de jogo** (Criador de Conteúdo, Atleta de eSports, Melhor Direção com
   nome de estúdio): entram como "só nome" ou ficam fora por padrão (desmarcadas na prévia)?
   Sugestão: entram desmarcadas.

## Catálogo de funcionalidades

Depois do deploy, atualizar a ficha de eventos/premiação (admin → Funcionalidades) com
`node tools/gamo-admin.mjs features ...`: "Premiação do evento: preencher categorias e indicados
com IA (texto colado ou busca) e marcar vencedores com IA, sempre com prévia antes de salvar."
