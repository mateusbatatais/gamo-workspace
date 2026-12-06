# Plano: triagem de jogos resolve sozinha o que hoje cai em "revisar" (2026-12-06)

> Plano para executar no Antigravity. O Claude conferiu o código em 2026-12-06 e vai **revisar**
> a entrega. Tarefa no admin: **#291** (inclui a antiga **#7**, "aplicar a sugestão da IA com
> 1 clique").

## Contexto

Muitos jogos cadastrados à mão vão para **admin → Jogos → Pendentes** com a IA marcando "Revisar",
e o Mateus mescla um por um. Exemplos reais:

| Digitado pelo usuário | Jogo do catálogo | O que falhou |
|---|---|---|
| Disney Infinity Nintendo Wii Pixar Lone Ranger Classic Media Avalanche Software - Good | Disney Infinity | a IA acertou, mas o modo era `report` (ver abaixo) |
| Os Cavaleiros do Zodíaco: Alma dos Soldados | Saint Seiya: Soldiers' Soul | idem; o nome brasileiro não fica guardado |
| Uncharted: Coleção Legado dos Ladrões / Ratchet & Clank: Em Uma Outra Dimensão | nome internacional | idem |
| Orbitals Nintendo Switch 2 / Kirby and the Forgotten Land Nintendo Switch | sem a plataforma | a limpeza não tira o nome da plataforma |
| Eternal Legend: Eien no Densetsu | nome em inglês ou japonês | nome alternativo do IGDB não é usado |
| The Legend of Zelda: Ocarina of Time (2026) / ...Ocarina of Time Remasterd | lançamento novo | ano, erro de digitação, vários pendentes do mesmo jogo |

## Como está hoje (conferido)

1. **Modo `report` em produção.** `TRIAGE_NAME_RESOLUTION` (`off`/`report`/`auto`) vem de
   `gamo-api/src/modules/catalogAiTriage/triageMode.ts`; sem a variável, vale `report`. Nesse modo
   a triagem só **simula** a mescla: `appendSimulation` (`catalogAiTriage.service.ts` ~linha 127)
   prefixa `[Simulação] Resolveria como ...` e o resultado vira `NEEDS_REVIEW` com
   `knownDuplicate`. Todos os exemplos com "[Simulação]" teriam sido mesclados em `auto`. A troca
   para `auto` é configuração do Mateus em `/opt/gamo/api.env` (Etapa 0b), **não código**.
2. **Fluxo de `processPendingGame`** (~linha 532): origem IGDB pela capa → correspondência exata
   com o nome original → nome limpo (`cleanGameSubmissionName`, primeiro sem estado/região/kit e
   depois sem selo) → IA (`analyzeNewGameSubmission`, Gemini com busca, devolve `canonicalName`,
   `alternateTitles` e `extras`) → `handleDuplicateCase` (mescla/rejeita) ou `handleNoDuplicateCase`.
   Uma correspondência só é forte quando `normalizeGameTitle` dos dois nomes é idêntico
   (`isStrongMatch`).
3. **A limpeza** (`src/shared/utils/gameSubmissionName.ts`) tira estado, completude, selo, região e
   kit. **Não** tira nome de plataforma, ano entre parênteses nem condição em inglês tipo
   "- Good" / "- Very Good".
4. **A busca exige todas as palavras.** `game.repository.ts` (linhas 19-35 em `listGames` e ~155
   em `countGames`) monta um `AND` em que **cada palavra** precisa estar em `name`/`slug`/
   `description` (ILIKE) ou em `keywords` (`has`, palavra exata). Com plataforma, ano, erro de
   digitação ou nome em português, a busca volta vazia. Ela é usada:
   - na busca do usuário (site e app), que então cadastra o jogo à mão;
   - por `findPossibleGameDuplicates` (`game.service.ts` ~linha 896), usada pela triagem e pela
     análise da foto no cadastro (`POST /games/analyze`, `game.service.ts` ~linha 988, que
     alimenta o aviso de duplicata do `CreateGameModal` (web) e do `CreateGameWizard` (app)).
   - Já existem índices trigram (`pg_trgm`) em `Game.name`, `slug` e `description` (migration
     `20261008230000_game_search_trgm_indexes`).
5. **Nomes alternativos não ficam guardados.** O sync do IGDB (`game/sync/gameSync.service.ts`,
   `upsertGameFromIgdb`) não pede `alternative_names`. O `igdbAlignment` e o `igdbOrigin.ts` já
   pedem e usam. Quando alguém mescla "Alma dos Soldados" em "Soldiers' Soul", o nome digitado se
   perde e a próxima pessoa cai no mesmo caminho (e paga outra chamada de IA).
6. **Pendentes não são comparados entre si.** `findPossibleGameDuplicates` sem `userId` só
   enxerga `approved: true`. Num lançamento novo, cada variação de nome vira um pendente separado.
7. **Admin**: `gamo-admin/src/pages/games/list.tsx`, aba Pendentes (`tab === 1`), coluna "IA" com
   tooltip (motivo, jogo envolvido, digitado, "resolveria como", nome sugerido). **Não tem ação
   rápida**: hoje é preciso abrir `games/edit.tsx` e usar o diálogo de mesclar (`toGameId`), que
   chama `DELETE /api/admin/games/:id` (`deleteGame`, só SUPER_ADMIN). A triagem usa
   `deleteGameInternal(id, toGameId, actor)` (`admin.service.ts`), que migra itens, preço,
   relações e listas.
8. **Fila de plataforma nova**: `GamePlatformReview` (upsert em `userGame.service.ts` ~linha 587),
   processada pela IA no mesmo cron.

## Regras (obrigatórias)

- Ler `AGENTS.md` (raiz), `COMECE-AQUI.md`, `gamo-api/AGENTS.md` (seções da triagem: "Resolução de
  nomes na triagem de jogos", "IA (Gemini): custo sob controle", "Trabalho pesado no processo da
  API") e `gamo-admin/AGENTS.md`.
- **Uma etapa por vez, com teste junto. Mostre o desenho de cada etapa ao Mateus e espere o ok.**
- **Nenhuma chamada nova de IA em massa.** Nada de reprocessar a fila inteira pelo Gemini. Se
  alguma etapa precisar, pare e mostre quantas chamadas e quanto em R$ antes. Chamadas ao **IGDB**
  (grátis, ~4/s) em lote só por script manual, fora do processo da API, com relatório antes.
- Garantias que **não podem mudar**:
  - nunca renomear um jogo já aprovado no catálogo;
  - capa do IGDB + texto incoerente nunca vira `AUTO_APPROVED`;
  - selo SPECIAL tirado do nome nunca manda para o jogo-base ("Gears of War Ultimate Edition" não
    é "Gears of War");
  - "Remastered", "Definitive Edition" e "Director's Cut" continuam fazendo parte do nome;
  - correspondência só parecida (não idêntica) **nunca** mescla sozinha: vai para o botão rápido.
- Migration Prisma para todo campo/tabela nova. Sem `any`. Código em inglês, comentários e textos
  em português. Textos do site/app com i18n (pt e en).
- API: `pnpm test` (vitest), `npx tsc --noEmit`, `pnpm lint`. Admin: `pnpm typecheck`, `pnpm test`
  (rodar a partir de `C:\...` com C maiúsculo, senão o `vi.mock` falha). Web: testes do que mexer.
- Commit seletivo (nunca `git add -A`), sem `--no-verify`, **sem push**, sem deploy.
- Atualizar no mesmo commit a seção da triagem em `gamo-api/AGENTS.md` e o mapa do admin
  (`gamo-admin/gamo_admin_map.md`) quando mudar comportamento.

---

## Etapa 0: medir antes de mexer (sem código de produção)

**Quem roda a consulta em produção é o Claude ou o Mateus** (só leitura, só nomes de jogo, sem dado
pessoal). O Antigravity só prepara o SQL e lê o resultado:

```sql
-- Pendentes com veredito da IA, para classificar o motivo
SELECT g.id, g.name, r.status, r."matchedVia", r."resolvedName", r."suggestedName",
       m.name AS matched_name, left(r.reasoning, 200) AS reasoning, r."createdAt"
FROM "Game" g
JOIN "GameAiReview" r ON r."gameId" = g.id
LEFT JOIN "Game" m ON m.id = r."matchedGameId"
WHERE g.approved = false AND r.status = 'NEEDS_REVIEW'
ORDER BY r."createdAt" DESC;
```

Entregar ao Mateus uma tabela com a contagem por categoria:
- (a) `[Simulação]` em que o jogo do catálogo está certo / errado (amostra conferida à mão);
- (b) nome com plataforma; (c) nome em português/regional; (d) ano ou erro de digitação;
- (e) vários pendentes do mesmo jogo; (f) jogo novo de verdade; (g) outros.

Também conferir o caso do Zelda: o jogo de 2026 já está no catálogo? Está no IGDB? Quantos
pendentes têm variações desse nome?

### Etapa 0b (Mateus, configuração)

Se a categoria (a) estiver quase toda certa: configurar `TRIAGE_NAME_RESOLUTION=auto` em
`/opt/gamo/api.env` e recriar o container `api`. Isso já resolve os próximos casos iguais aos da
tabela. Os que já estão na fila são tratados na Etapa 1.

### Decisões para o Mateus responder nesta etapa

1. **D1. Onde guardar os nomes alternativos.** Recomendado: tabela nova `GameAlias` (Etapa 4), com a
   origem de cada nome. Alternativa: campo `alternativeNames String[]` no `Game`.
2. **D2. O nome alternativo aparece na página do jogo?** Recomendado: "Também conhecido como" só com
   nomes do IGDB e do admin (não com o que o usuário digitou).
3. **D3. O botão rápido mescla também a plataforma nova?** Recomendado: a plataforma do pendente que
   o jogo de destino não tem vai para a fila `GamePlatformReview`, que a IA já confere. O botão não
   adiciona plataforma direto.

---

## Etapa 1: botão rápido no admin + lote (cobre a tarefa #7)

### API (gamo-api)

- Novo serviço, no módulo `catalogAiTriage`: `applyAiSuggestion(pendingGameId, targetGameId,
  options, adminUser)`. Ele:
  1. confere que o pendente ainda está `approved: false` e que o destino está aprovado (senão,
     `AppError` claro);
  2. aplica os extras gravados em `GameAiReview.detectedExtras` ao item do criador, **reaproveitando
     `applyExtrasToCreatorItems`** (exportar ou mover para um arquivo do módulo; não duplicar);
  3. manda as plataformas que o destino não tem para a fila `GamePlatformReview` (D3), extraindo
     o upsert de `userGame.service.ts` para uma função compartilhada em vez de copiar;
  4. guarda o nome digitado como nome alternativo, se `options.saveAlias` (só depois da Etapa 4;
     até lá, a opção não existe);
  5. chama `deleteGameInternal(pendingId, targetId, { userId: admin.id })`;
  6. atualiza o `GameAiReview` para deixar registrado que foi resolvido pelo admin (ex.: campo
     `resolvedBy`/`resolvedAt`, com migration; proponha o desenho) e grava na Auditoria como o
     `deleteGame` já faz.
- Rotas (SUPER_ADMIN, como o `deleteGame`):
  - `POST /api/admin/games/:id/apply-ai-suggestion` com `{ targetGameId }` (o padrão é o
    `matchedGameId` da revisão, mas o admin pode trocar);
  - `POST /api/admin/games/apply-ai-suggestions` com `{ ids: number[] }` (até 50 por chamada,
    processa em sequência, devolve sucesso/erro por id; nada de `Promise.all` sem limite).
- **Sem IA**: tudo usa o que já foi gravado na revisão.
- Testes vitest: pendente mescla no destino; destino não aprovado recusa; pendente já aprovado
  recusa; extras aplicados só em campo vazio; plataforma nova vai para a fila; lote com um id
  inválido não para os outros; não SUPER_ADMIN recebe 403.

### Admin (gamo-admin)

- Na aba Pendentes, quando `aiReview.matchedGame` existe, a linha ganha o botão
  **"Mesclar em <nome do jogo>"** (com miniatura do destino no tooltip). Confirmação curta num
  diálogo do próprio admin (nada de `window.confirm`), mostrando digitado → destino e os extras.
- Opção "escolher outro jogo" no mesmo diálogo, reaproveitando o seletor de jogo do diálogo de
  mesclar de `games/edit.tsx` (extrair componente se for preciso; não copiar).
- Seleção em lote (checkbox) + botão **"Aplicar sugestão da IA nos marcados"**, com o resultado
  por linha.
- Filtro rápido na aba: "Com sugestão da IA".
- Para jogo novo com `suggestedName` (sem destino): botão **"Aprovar com o nome sugerido"**, que
  usa a edição normal de jogo (nome + aprovar). Só para pendente; nunca renomeia aprovado.
- Testes do que for lógica (montagem do payload, filtro). Hook em `hooks/`, sem `fetch` solto.

---

## Etapa 2: limpeza por regra, antes da IA

Em `gameSubmissionName.ts`, mantendo a função pura:

- `cleanGameSubmissionName(raw, options?: { platformNames?: string[] })`. A triagem passa os nomes
  e siglas da tabela de plataformas (`getPlatformNameMap` + siglas comuns que já existam no
  código; procurar antes de criar lista nova).
- Tirar nome de plataforma **só no fim do nome** ou depois de separador (`-`, `|`, `/`, `(`):
  "Kirby and the Forgotten Land Nintendo Switch" → "Kirby and the Forgotten Land". Testar
  primeiro o nome mais longo ("Nintendo Switch 2" antes de "Nintendo Switch"). Nunca tirar do
  começo nem do meio ("Wii Sports" continua "Wii Sports") e não tirar quando sobraria título vazio.
- Tirar ano entre parênteses no fim: "(2026)", "(1998)".
- Condição em inglês no fim depois de separador: "- Good", "- Very Good", "- Acceptable",
  "- Like New" → `USED`/`LIKE_NEW`. "Good" solto no meio do nome não conta.
- A plataforma tirada do nome **não** muda as plataformas do pendente.
- A triagem passa a guardar `via: "cleaned"` também nesses casos (o fluxo atual já resolve quando
  o nome limpo bate idêntico).
- Erro de digitação ("Remasterd") **não** é corrigido por regra: vira candidato parecido (Etapa 3)
  e vai para o botão rápido.
- Testes em `src/shared/utils/__tests__/gameSubmissionName.test.ts` com todos os exemplos da tabela
  do Contexto e com os contraexemplos ("Wii Sports", "Super Mario 3D World + Bowser's Fury",
  "Dark Souls Remastered", "Fallout New Vegas", "Pokémon Sword" etc.).

### Prompt da IA (`analyzeNewGameSubmission`, `ai.service.ts` ~linha 768)

Acrescentar ao texto (sem mudar o formato do JSON):
- o nome pode trazer plataforma, estúdio, distribuidora, franquia ou playset, ano e condição em
  inglês ("Good", "Very Good"); nada disso faz parte do `canonicalName`;
- títulos lançados oficialmente no Brasil com nome em português têm `canonicalName` = título
  internacional, e o título em português vai em `alternateTitles`;
- títulos japoneses romanizados: o título internacional em `canonicalName` quando existir, o
  japonês em `alternateTitles`.
- Atualizar o teste do prompt se existir. **Não** rodar a IA em lote para validar: no máximo 5
  chamadas manuais com os exemplos da tabela, e mostrar o resultado.

---

## Etapa 3: busca tolerante (usuário, cadastro por foto e triagem)

Objetivo: quem digita "Kirby and the Forgotten Land Nintendo Switch", "Ocarina of Time (2026)",
"Ocarina of Time Remasterd" ou "Os Cavaleiros do Zodíaco" acha o jogo, e o aviso "esse jogo já
existe" do cadastro aparece.

- Em `game.repository.ts` (`listGames` e `countGames` juntos, mesma regra; procurar também
  `search.service.ts` / `searchGlobal`, que usa a mesma busca):
  1. **Palavras ignoradas**: palavras que são nome/sigla de plataforma e anos de 4 dígitos saem da
     lista de palavras obrigatórias, desde que sobre pelo menos uma palavra. Uma função só,
     compartilhada com a limpeza da Etapa 2 (não duplicar a lista).
  2. **Nome alternativo** (depois da Etapa 4): o ramo do `OR` passa a incluir os aliases.
  3. **Segunda tentativa por semelhança**: se a busca normal voltar **zero** e o termo tiver 4+
     letras, uma consulta `$queryRaw` com `similarity(name, $termo)` / operador `%` do `pg_trgm`
     (usa o índice que já existe), limite pequeno (ex.: 20), ordenada por semelhança, respeitando o
     filtro de visibilidade (`approved` ou do próprio usuário) e os outros filtros. Medir com
     `EXPLAIN ANALYZE` no staging e mostrar: não pode virar varredura da tabela (~220 mil linhas;
     ver a queda de CPU de 2026-10 em `gamo-api/AGENTS.md`).
- `rankTitleMatches` (`gameTitleMatch.ts`) passa a considerar também os aliases do item, quando
  vierem.
- `findPossibleGameDuplicates` herda tudo isso, então o cadastro por foto também melhora. Conferir
  no `CreateGameModal` (web) e no `CreateGameWizard` (app) se existe aviso de duplicata **pelo
  nome digitado**, sem foto. Se não existir, propor (não fazer sem ok) um aviso "Você quis dizer?"
  com a busca existente, com debounce, antes de enviar o cadastro.
- Resultado parecido (segunda tentativa) **nunca** conta como correspondência forte na triagem:
  vira `weakCandidate` e vai para o botão rápido.
- Testes: `src/modules/game/__tests__/game.repository.test.ts` (palavra de plataforma ignorada,
  ano ignorado, segunda tentativa só com zero resultados, visibilidade respeitada) e da ordenação
  em `gameTitleMatch`.

---

## Etapa 4: nomes alternativos (o "treino" que fica)

Desenho recomendado (D1): tabela `GameAlias`.

```prisma
model GameAlias {
  id         Int             @id @default(autoincrement())
  gameId     Int
  game       Game            @relation(fields: [gameId], references: [id], onDelete: Cascade)
  name       String
  normalized String          // normalizeGameTitle(name)
  source     GameAliasSource // IGDB | TRIAGE | ADMIN
  createdAt  DateTime        @default(now())

  @@unique([gameId, normalized])
  @@index([normalized])
}
```

Mais um índice trigram em `name` (migration SQL à mão, como a de 2026-10-08) para a busca da
Etapa 3.

- **Na mescla de um pendente em outro jogo** (`deleteGameInternal` com destino), os aliases do
  pendente vão para o destino (ou somem, se repetidos).
- **De onde vêm os nomes:**
  1. **IGDB**: `upsertGameFromIgdb` passa a pedir `alternative_names.name` e grava com
     `source: IGDB`. Para os jogos que já têm `igdbId`: script manual em `scripts/` (não na API),
     em lotes, com `--dry-run` que mostra quantas chamadas ao IGDB e quantos nomes entrariam.
     Mostrar ao Mateus antes de rodar de verdade. (O `igdbAlignment` já sabe buscar esses nomes:
     reaproveitar o que der.)
  2. **Triagem**: quando ela mescla por `ai-canonical` ou `ai-alternate` (em `auto`), ou o admin
     usa o botão da Etapa 1 com "guardar como nome alternativo" marcado, grava o **nome limpo**
     (depois da Etapa 2) com `source: TRIAGE`, mas só se: o nome limpo não for igual ao do jogo,
     não sobrar extra nenhum (estado/kit/plataforma/selo), tiver até 8 palavras e não tiver dígito
     solto de ano. "Disney Infinity Nintendo Wii Pixar Lone Ranger Classic Media..." **não** vira
     alias; "Os Cavaleiros do Zodíaco: Alma dos Soldados" vira.
  3. **Admin**: lista editável de nomes alternativos na edição do jogo (`games/edit.tsx`),
     `source: ADMIN`; dá para apagar alias de triagem errado.
- **A triagem consulta os aliases antes da IA**: depois da etapa do nome limpo e antes de
  `analyzeNewGameSubmission`, procurar `GameAlias.normalized` igual ao normalizado do nome
  original ou do limpo. Achou → correspondência forte com `matchedVia: "alias"` (novo valor em
  `NameMatchedVia`, e o rótulo no admin em `matchedViaLabels`). **Sem chamada de IA** nesse caso.
- **Página do jogo (D2)**: se aprovado, "Também conhecido como" com até 3 nomes `IGDB`/`ADMIN`
  no site (`gamo-web`) e no app; i18n pt/en. Se o Mateus não quiser, a etapa fica só na busca.
- Testes: mescla leva os aliases; alias evita a chamada de IA (mock de `analyzeNewGameSubmission`
  não chamado); regra de quando gravar alias de triagem (exemplos positivos e negativos); sync do
  IGDB grava os nomes sem repetir.
- **LGPD**: nome de jogo não é dado pessoal, mas confirmar que o alias de triagem não guarda nada
  do usuário (nem id de quem digitou). Rodar `/lgpd-review` só se surgir dúvida.

---

## Etapa 5: pendentes do mesmo jogo (lançamentos novos)

- Em `processPendingGame`, quando nada aprovado bate: procurar **outro pendente mais antigo** com o
  mesmo nome normalizado (original, limpo ou `canonicalName` da IA). Busca pequena por ILIKE no
  nome (índice trigram) e comparação em JS com `normalizeGameTitle`, no máximo 20 linhas.
- Achou e o modo é `auto`: mesclar este pendente no mais antigo (`deleteGameInternal`), juntando
  as plataformas no mais antigo e aplicando os extras ao item do criador. O mais antigo continua
  no fluxo normal (aprovação pelo IGDB, revisão etc.). Em `report`: só simulação no motivo.
- Status no `GameAiReview`: usar `AUTO_MERGED` com `matchedGameId` = o pendente mais antigo, e
  dizer isso no motivo ("mesclado em outro cadastro pendente do mesmo jogo").
- Testes: dois pendentes iguais → o mais novo mescla no mais antigo; nomes só parecidos não mesclam;
  em `report` nada é apagado.

---

## Etapa 6: e-mail e docs

- E-mail da triagem (`sendCatalogAiTriageDigestEmail`): separar em "resolvidos pela regra/alias
  (sem IA)", "resolvidos pela IA" e "para revisar". Mostrar quantos foram resolvidos por alias
  (é o indicador de que o "treino" está funcionando).
- `gamo-api/AGENTS.md` (seção da triagem), `gamo-admin/gamo_admin_map.md` (botão rápido, lote,
  aliases), e o mapa do site se a página do jogo mudar.
- Catálogo de funcionalidades: atualizar a ficha da triagem de catálogo pelo
  `node tools/gamo-admin.mjs features ...` (ou entregar a ficha pronta, se não tiver a chave).

---

## Entrega

- Commits por etapa em cada repo (gamo-api, gamo-admin, gamo-web/gamo-app se a D2 for sim).
- Mensagem final ao Mateus com:
  - a tabela da Etapa 0 e quantos casos cada etapa resolve;
  - o resultado do `EXPLAIN ANALYZE` da busca por semelhança;
  - o `--dry-run` do script de nomes do IGDB (quantas chamadas, quantos nomes);
  - as migrations criadas (vão para produção no push do gamo-api);
  - como testar à mão no admin e na busca do site (com os exemplos da tabela do Contexto).
- **Não** concluir a tarefa no admin: o Claude revisa antes. Depois do ok, comentar o andamento com
  `node tools/gamo-admin.mjs tasks comment 291 "..."`.
