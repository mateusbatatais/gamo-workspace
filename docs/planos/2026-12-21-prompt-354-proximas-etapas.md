# Prompts — #354 (triagem por IA com mais autonomia): próximas etapas

Para o Mateus colar em outra IA (Kiro, Antigravity, Copilot ou Claude), **um prompt por conversa, na
ordem**. Cada um termina com commit sem push. O Claude revisa antes do push.

Contexto que vale para todos (já vai dentro de cada prompt):
- Plano completo e decisões do Mateus: `docs/planos/2026-12-21-triagem-mais-autonomia.md`. Ler inteiro.
- Já feito (2026-12-21): etapa 0 (igdbId pela capa) e etapa 1 dos **jogos** (classificação
  `itemKind` na IA, regras R4 e R5 em simulação, botão "Reavaliar com a IA" no admin).

---

## Prompt 1 — Etapa 1, hardware em simulação (R1, R2, R3)

```
Monorepo Gamo. Leia AGENTS.md da raiz e gamo-api/AGENTS.md antes de tudo, e o plano
docs/planos/2026-12-21-triagem-mais-autonomia.md inteiro (regras R1–R3 e "Decisões do Mateus").
Responda e comente em português; código em inglês. Nunca use `any`. Nunca pule hooks do git
(nada de --no-verify). Commit seletivo (git add <arquivo>, nunca -A): outras conversas mexem
nos mesmos repos. Não faça push.

Tarefa: etapa 1 da #354 para HARDWARE — as regras R1, R2 e R3 SÓ EM SIMULAÇÃO (nada muda no
catálogo). O resultado de cada item vira NEEDS_REVIEW com o motivo começando por "[Simulação] "
e dizendo o que a IA faria, no mesmo padrão já usado em
gamo-api/src/modules/catalogAiTriage/hardwareAiTriage.service.ts › resolutionOutcome e nos jogos
(catalogAiTriage.service.ts › describeKindAction).

Arquivos: gamo-api/src/modules/catalogAiTriage/hardwareAiTriage.service.ts (analyze,
processPendingHardware), hardwareAiTriage.cascade.ts (planos de mesclagem console → variação →
skin), hardwareAiTriage.catalog.ts (loadHardware, approveHardware, campo `complete`),
triageMode.ts (readResolutionMode: off | report | auto; sem variável = report), e a IA em
gamo-api/src/modules/integration/ai/ai.service.ts (analyzeHardwareSubmission,
pickExistingConsoleVariant).

Regras (cada uma com a sua variável de ambiente, padrão "report"; "auto" por enquanto também só
simula; "off" = comportamento de hoje):
1. R1 — Pacote (TRIAGE_HARDWARE_BUNDLE): console/acessório novo + as variações e skins criadas
   junto (mesmo criador, pai pendente) são avaliados como UM pacote. Variação "Padrão" nunca é
   avaliada sozinha: segue o pai. O pacote só "passaria" se todas as peças passassem; se uma
   falha, o motivo do pacote diz qual peça travou e por quê. Hoje os filhos são avaliados antes
   do pai ser aprovado e caem em "Dados incompletos (... vínculo pai aprovado)".
2. R2 — Duplicata confirmada (TRIAGE_HARDWARE_DUPLICATE_CONFIRM): hoje findDuplicate usa só
   texto (rankTitleMatches/isAcronymMatch) e um "Controle com fio PowerA Switch" virou duplicata
   de "Controle Super Nintendo". Passa a ser só candidato: uma chamada de IA confirma se é o MESMO
   produto (marca, modelo, plataforma). Não sendo, segue a avaliação normal. Dois PENDENTES iguais
   entre si (ex.: dois "Tiger LCD", dois "PocketGo"): simular "mesclaria o mais novo (#id) no mais
   antigo (#id)" e avaliar só o que sobra.
3. R3 — Dados incompletos (TRIAGE_HARDWARE_INCOMPLETE): data de lançamento deixa de travar
   (muito acessório não tem data). Sem foto: simular "a IA sugeriria uma foto" (decisão D2; a
   busca de foto em si é da etapa 3, aqui só o texto da simulação).

Também:
- Botão no gamo-admin igual ao dos jogos (gamo-admin/src/pages/games/list.tsx › "Reavaliar com
  a IA os parados em Revisar" e gamo-api/src/modules/catalogAiTriage/gameAiReviewRequeue.ts):
  rota POST /api/admin/hardware-ai-reviews/requeue (limite 1–200, padrão 50) que apaga só os
  HardwareAiReview em NEEDS_REVIEW de itens ainda pendentes, com Auditoria; o cron avalia de
  novo. Arquivo próprio (não importar o service inteiro no controller do admin: isso já quebrou
  testes por import transitivo). No admin, na tela de revisão de hardware, com o aviso de custo
  (1 chamada de IA por item, ~R$ 0,10–0,30, dentro do teto diário de R$ 5).
- Custo: no máximo 1 chamada de IA a mais por item (R2). Não rode IA de verdade em massa: só
  testes com mock.

Testes (Vitest, padrão de gamo-api/src/modules/catalogAiTriage/__tests__/): um teste por regra
mostrando o texto da simulação e que nada é gravado (approve/merge/update não chamados), mais o
"off" mantendo o comportamento antigo. Rode: npx vitest run src/modules/catalogAiTriage e
npx tsc --noEmit no gamo-api; no gamo-admin, npx tsc --noEmit -p tsconfig.app.json (sem rodar
prettier no admin: ele não tem config e reformata o arquivo inteiro).

Docs: atualize o plano (etapa 1, parte do hardware, com os commits) e
gamo-api/docs (se houver doc da triagem de hardware). Commits pequenos, mensagem em português com
"(#354)". Ao final, liste os commits e o que o Mateus precisa fazer.
```

---

## Prompt 2 — Etapa 3, ligar as regras dos jogos (R4, R5) e plataforma (R6)

Só depois do Mateus conferir as simulações dos jogos no admin.

```
Monorepo Gamo. Leia AGENTS.md da raiz, gamo-api/AGENTS.md, gamo-web/AGENTS.md, gamo-app/AGENTS.md
e o plano docs/planos/2026-12-21-triagem-mais-autonomia.md (R4, R5, R6 e "Decisões do Mateus").
Português nas respostas/comentários, código em inglês, sem `any`, sem pular hooks, commit
seletivo, sem push.

Tarefa: etapa 3 da #354 — o modo "auto" das regras de jogos passa a APLICAR (hoje só simula).
Arquivo central: gamo-api/src/modules/catalogAiTriage/catalogAiTriage.service.ts
(describeKindAction, getKindResolutionMode, getOfficialNameMode, handleNoDuplicateCase). Com a
variável em "report" continua só simulando; "auto" aplica:

- R4 itemKind "UNLICENSED" (decisão D1): aprovar só para a coleção de quem cadastrou. JÁ EXISTE no
  admin: rota PATCH /api/admin/games/:id/approve-personal (adminController.approveGameForOwnerOnly).
  Reaproveite a mesma função de service (não duplique), e registre na Auditoria.
- R4 itemKind "VIDEO" (D3): aprovar com o nome terminando em "(UMD Movie)" (PSP) ou "(Filme)";
  slug novo pelo slugify, só se livre; capa: manter a do cadastro (sugestão de capa é outra regra).
- R4 itemKind "HARDWARE" (D4): mover para acessório (ou console) PENDENTE com o mesmo nome, foto e
  plataforma, levando o item da coleção do usuário para o novo cadastro, e apagar o jogo
  pendente (deleteGameInternal). Precisa de mensagem ao usuário (D4/D5): notificação no app/site
  "**{nome}** é um acessório, não um jogo. Já cadastramos ele como acessório na sua coleção e a
  equipe vai revisar." com o link "Não concorda? Reportar um problema" abrindo o modal de denúncia
  que já existe (procure o componente de report no gamo-web e no gamo-app; não crie outro).
  Textos por i18n (messages/*.json no web, locales/*.json no app).
- R5 (nome oficial): aprovar com o nome do IGDB e gravar o digitado como alias
  (gameAlias.service › upsertGameAliases, origem "TRIAGE"). Nunca renomear jogo já aprovado.
- R6 (TRIAGE_PLATFORM_REMAKE, padrão report; processPendingPlatformReviews): se o IGDB mostra
  outro jogo com o mesmo nome naquela plataforma (remake/reboot), rejeitar a plataforma com o
  motivo e, se o outro jogo existir no catálogo, sugerir ao usuário trocar (mesma notificação).
  Primeiro em simulação, depois auto.

Segurança: na dúvida, nada; tudo na Auditoria; nada de chamada de IA a mais além de 1 por item.
Testes Vitest para cada regra em report e em auto (o que é gravado), e testes no web (Vitest) e
app (Jest, nunca .test.tsx dentro de gamo-app/app/) para o aviso com o link de report. Rode
/test-coverage-review e /lgpd-review (o aviso usa dado do usuário) antes de concluir. Atualize o
plano, gamo-web/gamo_functionality_map.md e gamo-app/gamo_app_feature_map.md. Liste os commits e
o que o Mateus precisa fazer (push da API/web, OTA do app, e quais variáveis ligar no api.env da
VPS: ele mesmo faz).
```

---

## Prompt 3 — Etapa 4, central de ações no admin + um e-mail por dia

```
Monorepo Gamo. Leia AGENTS.md da raiz, gamo-api/AGENTS.md, gamo-admin/AGENTS.md e o plano
docs/planos/2026-12-21-triagem-mais-autonomia.md (seções "Notificação: uma central, um e-mail",
"E-mail" e "Admin"). Português, código em inglês, sem `any`, sem pular hooks, commit seletivo,
sem push. Migration Prisma para qualquer campo novo.

Regra do Mateus: NUNCA vários e-mails. Uma central no admin com tudo que pede o olho dele, e um
único e-mail por dia só avisando quantos itens há lá (com link), e só se houver algo novo.

Tarefa:
1. Central de ações no admin (ex.: menu Catálogo → "Para conferir"): lista única do que a triagem
   por IA fez sozinha e pede conferência (aprovado só para o dono, nome trocado pelo oficial,
   jogo → acessório, foto sugerida, mesclagens) e do que ficou para decidir, inclusive as
   simulações. Cada linha: o que foi feito, por quê (reasoning), link para o item, botões
   "Ok" (marca conferido) e "Desfazer"/"Reabrir" (volta o item para pendente quando der;
   mesclagem não tem desfazer automático: só o link para a Auditoria). Fontes: GameAiReview,
   HardwareAiReview, GamePlatformReview (procure no schema.prisma) — prefira um campo
   "conferido em/por" nelas a uma tabela nova, se couber.
2. E-mail diário às 8h (cron no padrão de gamo-api/src/modules/catalogAiTriage/catalogAiTriage.cron.ts
   e scheduleCron) para o e-mail de admin já usado pela triagem: "Há N itens para conferir" +
   link para a central. Sem itens novos desde o último e-mail, não envia. Remover o e-mail atual
   por rodada da triagem (gamo-api/src/infra/email.ts, procure "Simulação — resolveria sozinho"
   e quem chama) — confirme antes que nenhum outro fluxo depende dele.
3. Testes (Vitest na API e no admin; no admin rode testes a partir de C:\ maiúsculo, de c:\ o
   vi.mock falha). Atualize gamo-admin/gamo_admin_map.md e o plano.
Ao final, liste os commits e o que o Mateus precisa fazer.
```

---

## Depois (o Mateus decide, não é prompt)

- Ligar `TRIAGE_HARDWARE_RESOLUTION=auto` e as chaves novas no `api.env` da VPS, uma de cada vez,
  depois de conferir as simulações na central.
- Etapa 5: "Reavaliar com a IA" sobre toda a fila (jogos e hardware) e acompanhar uma semana.
