# Plano — Triagem por IA com mais autonomia, aprovação em conjunto e e-mail (#354)

Data: 2026-12-21. Executor: Claude. Revisão: Mateus (decisões) + simulação antes de ligar.

## Objetivo

Hoje quase tudo que a IA analisa cai em "Revisar" e o Mateus aprova à mão. Meta: a IA resolver sozinha
o que é seguro, sempre **em conjunto** (console + variações + skins; acessório + variações) e **na
dúvida, nada**; e um e-mail por dia contando o que ela fez e o que ficou para revisar.

## Diagnóstico (produção, 2026-12-21)

115 itens esperando: 47 jogos, 8 consoles, 14 variações, 22 skins, 11 acessórios, 13 plataformas
novas em jogos. Últimos 30 dias: jogos 224 "Revisar" × 92 resolvidos pela IA; hardware 165 "Revisar"
× 10 aprovados. A triagem de hardware ainda está em **simulação** (`TRIAGE_HARDWARE_RESOLUTION` não
está no `api.env` = `report` desde 2026-11-04); a de jogos está em `auto` desde 2026-12-06.

Por que cada grupo parou (motivo gravado pela IA):

| Grupo | Qtd | Por que parou | O que a IA já sabe |
|---|---|---|---|
| Jogos: cartucho multijogos / pirata ("4 em 1", Dactar, "Super 7 in 1", "Sonic 4" de SNES, "Ronaldinho Soccer 98") | ~27 | Não é jogo "oficial" | Identifica certo, com plataforma |
| Jogos: filme em UMD de PSP ("Casino Royale", "Triplo X") | 5 | Não é jogo | Certo |
| Jogos: flashcart (Everdrive NES/SNES/N64/Master) | 4 | É acessório, não jogo | Certo |
| Jogos: nome diferente do oficial ("Activision hits" → "Activision Hits Remixed", "American Baseball" = "Reggie Jackson Baseball", "Prinny Presents NIS Classics") | ~8 | Nome ≠ IGDB | Acha o nome oficial no IGDB |
| Jogos: combinação errada ("Airforce delta 3" de Xbox, "Batalha do Santuário" de NES) | ~3 | Não existe assim | **Dúvida real: fica para o Mateus** |
| Hardware: "Padrão" (variação/skin criada junto com console/acessório novo) | 17 | Avaliada sozinha, com o pai ainda pendente | Deveria seguir o pai |
| Hardware: "Dados incompletos" (sem foto, data ou pai aprovado) | ~20 | Regra exige foto + data | A IA de preenchimento (`CatalogAiFill`) às vezes não acha |
| Hardware: "possível duplicata" errada ("Controle com fio PowerA Switch" ≈ "Controle Super Nintendo") | ~4 | Parecido por texto, sem conferir | Comparação só por nome |
| Hardware: dois pendentes iguais entre si (Tiger LCD #285/#286, PocketGo #289/#290, estojo Game Boy #2345/#2346) | 6 | Um aponta para o outro e nenhum anda | — |
| Hardware: simulação que acertou ("PS one Combo" → PS One; "Fat" → Modelo Original do PS2) | 2+ | Modo simulação | Já resolveria |
| Plataforma nova: remake/reboot com o mesmo nome (GoldenEye Wii, Gran Turismo PSP, Lemmings PSP) | 13 | Regra "remake é outro jogo" + dúvida | Explica certo |

## Regras novas (todas começam em simulação, uma chave por regra)

### R1 — Conjunto ou nada (hardware)

- Um cadastro novo é avaliado como **um pacote**: o console (ou acessório) e as variações e skins
  criadas com ele. "Padrão" nunca é avaliado sozinho: segue o pai.
- O pacote só é aprovado (ou mesclado) se **todas** as peças passarem. Se uma falhar, nada muda e o
  admin mostra **um** cartão para o pacote, com o motivo da peça que travou.
- Mesclar no existente: o console/variação/skin do usuário vai para o que já existe (cascata atual
  `hardwareAiTriage.cascade.ts`), e as coleções seguem junto. Vínculos (anúncio, post, preço) continuam
  barrando a mesclagem.

### R2 — Duplicata só com confirmação

"Possível duplicata" por texto passa a ser só um candidato: a IA confirma se é o **mesmo produto**
(marca, modelo, plataforma). Se não for, segue a avaliação normal. Dois **pendentes** iguais entre
si: mescla o mais novo no mais antigo e avalia o que sobrou.

### R3 — Dados incompletos

- Data de lançamento deixa de travar a aprovação (muito acessório não tem data conhecida).
- Foto: ver decisão D2.
- Pai pendente: resolvido pelo R1 (o pacote anda junto).

### R4 — Jogos: tipos que não são "jogo oficial"

- **Cartucho multijogos / pirata / hack:** ver decisão D1.
- **Filme em UMD:** ver decisão D3.
- **Flashcart (Everdrive e parecidos):** ver decisão D4.

### R5 — Jogos: nome oficial

Se o jogo pendente bate com um jogo do IGDB na mesma plataforma, com confiança alta:
- já existe aprovado no catálogo → mescla (já acontece);
- não existe → **aprova com o nome oficial** e guarda o nome digitado como "também conhecido como"
  (`GameAlias`). Só vale para item **pendente**; aprovado nunca é renomeado (regra antiga mantida).

### R6 — Plataforma nova que é remake/reboot

Se o IGDB mostra que naquela plataforma saiu **outro jogo** com o mesmo nome (remake/reboot), a
plataforma não entra no jogo original: rejeita sozinho com o motivo e, se o outro jogo existir no
catálogo, sugere ao usuário trocar (ver D5).

### Travas que continuam

Nunca renomear aprovado; parecido nunca mescla sem confirmação; trava de ano e de edição especial
(SPECIAL); vínculos barram mesclagem; na dúvida, nada; tudo na Auditoria.

## E-mail

Trocar o e-mail por rodada por **um resumo por dia** (8h), para `contato@gamo.games`:
1. O que a IA fez sozinha (aprovou, mesclou, rejeitou), agrupado por pacote, com link para o admin.
2. O que ficou para revisar, uma linha por pacote com o motivo.
3. Simulações: o que as regras ainda em simulação teriam feito (para o Mateus conferir antes de ligar).
Sem e-mail quando não houve nada.

## Admin

- Aba "Decididos pela IA" (últimos 30 dias) com **Reabrir** para aprovação e rejeição (volta para
  pendente). Na central "Para conferir", junções que permitem reversão (`canUndo`) têm botão
  **Desfazer**, com confirmação e link para o jogo recriado; edição e região do item não são
  restauradas.
- Cartão por pacote na fila de pendentes, com o motivo de quem travou.

## Etapas

0. **igdbId** (ver "igdbId" abaixo): cadastro envia o id; preenchimento em lote pela capa no worker.
   ✅ Código pronto em 2026-12-21; falta o push e rodar o alinhamento "todos".
1. **Simulação das regras novas sobre os 115 de hoje** (sem mudar nada): tabela no admin/e-mail com
   "a IA faria X" para cada pacote. O Mateus confere por amostragem.
   **Jogos feito em 2026-12-21** (gamo-api `24fa209f` parte da IA, `9cfd1b12`, `46045c26`; admin
   `be74cd4`; sem push): a IA classifica o item na mesma chamada (jogo, não licenciado, filme,
   hardware). R4 (`TRIAGE_GAME_KIND_RESOLUTION`) e R5 (`TRIAGE_OFFICIAL_NAME_RESOLUTION`) só simulam:
   o motivo começa com "[Simulação]" e diz o que a IA faria. Botão no admin (Games → Pendentes)
   "Reavaliar com a IA os parados em Revisar" devolve 50 por clique à triagem. Hardware (R1–R3) é a
   próxima parte desta etapa.
   **Hardware R1 e R2 feito em 2026-12-21** (gamo-api `7835d673`, sem push): `TRIAGE_HARDWARE_BUNDLE`
   (filho de pai pendente "segue o pai") e `TRIAGE_HARDWARE_DUPLICATE_CONFIRM` (IA confere a
   duplicata de texto; pendentes iguais "mesclaria o mais novo no mais antigo"), só simulação.
   R3 (`missing` em `hardwareAiTriage.catalog.ts`) e o botão "Reavaliar" do hardware: Copilot.
2. **Hardware** (R1, R2, R3) e ligar `TRIAGE_HARDWARE_RESOLUTION=auto` depois da conferência.
3. ✅ **Jogos** (R4, R5) e **plataformas** (R6), com chaves próprias. R4 usa
   `TRIAGE_GAME_KIND_RESOLUTION`; R5 usa `TRIAGE_OFFICIAL_NAME_RESOLUTION`; R6 usa
   `TRIAGE_PLATFORM_REMAKE`. Sem valor, R5/R6 ficam em `report`; `off` preserva o comportamento
   anterior. Não alterei variáveis de ambiente.
   **R4 — Copilot (#354):** piratas/multijogos são aprovados apenas para a coleção de quem cadastrou
   (`personalOnly`); filmes são aprovados com `(UMD Movie)` no PSP ou `(Filme)` nas outras
   plataformas, sem duplicar o sufixo. Hardware permanece em simulação. Commits admin `9fadf6a`,
   API `9d10a593`.
   **R5/R6 — Copilot (#354, sem push):** R5 aprova com o nome oficial do IGDB apenas quando só o
   nome difere e a IA concorda, gravando o nome digitado como alias; slug ocupado permanece para
   revisão. R6 captura `remakeTitle` na chamada existente da IA e, em `auto`, só move o pendente
   para um candidato forte que tenha a plataforma nova; a junção mantém o retrato para desfazer.
   A lógica e os testes da triagem ficaram no commit API `31d3bcd6` (junto com trabalho de hardware
   da etapa 2); parser da IA e mapa da API no commit `0a603ac4`.
4. ✅ **Central de ações no admin + e-mail diário só com o aviso** (ver "Notificação"; implementação
   entregue nesta tarefa). Commits: API central/migration `1371d230`, admin `9dfc50a` e API do
   aviso diário `8452d5da`.
5. Rodar uma vez sobre a fila atual (com o ok) e acompanhar uma semana.

Estimativa: dos 115 de hoje, **cerca de 85 a 95** sairiam sozinhos; ficam os de dúvida real.

## Custo de IA

Cada item já passa pela IA hoje; as regras novas pedem no máximo **1 chamada a mais por item**
(confirmar duplicata, nome oficial ou remake). Rodar uma vez sobre os 115: estimativa de **R$ 5 a
R$ 15** (busca do Google ligada), a confirmar rodando 10 itens antes. No dia a dia (~5 a 15 cadastros
novos) fica dentro do teto diário de R$ 5 que já existe na API.

## Decisões do Mateus (2026-12-21) — valem sobre as D1–D6 abaixo

- **D1 Multijogos/pirata/hack:** aprovar **só para a coleção do usuário** (não entra no catálogo
  público de busca/vitrine) e avisar o Mateus para conferir.
  → R4 usa `approved: false, personalOnly: true` pelo fluxo owner-only existente: aparece na coleção
  de quem cadastrou, sem aprovação pública; a decisão entra na central para conferência.
- **D2 Hardware sem foto:** a IA **sugere a foto** (busca de imagem com fonte) e aprova; o Mateus
  só confere se ficou muito errado (item na central de ações, ver abaixo).
- **D3 Filme em UMD:** aprovar, com a capa sugerida pela IA e o nome terminando em
  **"(UMD Movie)"** para ficar claro que não é jogo.
- **D4 Hardware cadastrado como jogo (Everdrive etc.):** a IA leva para o lugar certo (acessório ou
  console pendente) e o usuário recebe um aviso, sem opção de manter como jogo:
  > "**Everdrive N64** é um acessório, não um jogo. Já cadastramos ele como acessório na sua
  > coleção e a equipe vai revisar." · *Não concorda? Reportar um problema* (abre o modal de
  > denúncia/report que já existe, com o item preenchido).
  Como a IA pode errar, a troca entra na central de ações para o Mateus conferir.
- **D5:** avisar o usuário quando a IA muda ou rejeita algo (mesmo padrão do D4).
- **D6:** explicado ao Mateus em 2026-12-21; recomendação: ligar o automático do hardware depois de
  uma rodada de simulação com as regras novas.

### Notificação: uma central, um e-mail

Nada de vários e-mails. Admin ganha uma **central de ações** (ex.: Catálogo → "Para conferir"):
lista única do que a IA fez e pede um olho (multijogos aprovados só para o dono, fotos sugeridas,
trocas jogo → acessório, simulações) e do que ficou para decidir. Cada linha mostra o que foi feito,
por quê e o link do item. Além de **Ok** / **Ok nos marcados**, junções reversíveis podem ser
desfeitas quando `canUndo` está ativo; o diálogo informa que edição e região não voltam. O e-mail
diário só diz quantos itens novos há lá e leva o link — e só sai se houver novidade. O e-mail por
rodada foi removido; a triagem continua rodando a cada 15 min.

### igdbId (pergunta do Mateus: "capa do IGDB sem igdbId, quando acontece?")

Medido em 2026-12-21: de 228 mil jogos, **só 17 mil têm `igdbId`**; **167 mil têm capa do IGDB e
nenhum id** (nem `externalId`). Duas causas:
1. A coluna `igdbId` só existe desde 2026-10-26 (`2a518b3f`); as importações em massa anteriores
   gravaram nome e capa, não o id.
2. Cadastro feito pelo usuário a partir da sugestão do IGDB (web `CreateGameModal`, app
   `CreateGameWizard`): o formulário aplica nome, descrição e capa, **mas não envia o id**. A
   triagem descobre a origem pela capa (`igdbOrigin.ts` › `fetchIgdbGameByCoverImageId`).

O `igdbId` é a forma mais segura de achar duplicata (dois jogos com o mesmo id = mesmo jogo). Entra
no plano como **Etapa 0**:
- cadastro (web/app/API) passa a enviar e gravar o `igdbId` quando vem da sugestão do IGDB;
- preenchimento em lote pela capa, **no worker** (não na API): consulta `covers` do IGDB com até 500
  `image_id` por chamada (~340 chamadas, API do IGDB é gratuita; respeitar 4 req/s). Como `igdbId`
  é único, dois jogos que caírem no mesmo id **não** são gravados: viram lista de "possível
  duplicata" na central de ações.

**Feito em 2026-12-21 (gamo-api `999f5e23` + `3122953c` + `8df053cd`, sem push):**
- Correção da causa 2: web e app já enviavam o id da sugestão desde 2026-11-18 (`c2b14223`,
  `917fe86`). O que faltava era o **cadastro por foto (IA)**, que traz a capa do IGDB mas não o id,
  e os apps antigos. Agora `createGame` (`game.service.ts` › `igdbIdFromCover`) descobre o jogo dono
  da capa e grava o id quando o nome bate e o id está livre. Vale para tudo, sem OTA.
- Lote: o alinhamento do IGDB que já existia (admin → Jogos → IGDB, módulo `igdbAlignment`, roda no
  worker) ganhou o **passo da capa** antes do slug e da busca: 1 consulta a `covers` por 500 jogos;
  nome igual e sem conflito de ano/plataforma grava o id (método `cover`); id já usado por outro
  jogo vai para a fila do admin como `igdb_id_taken` (possível duplicata); o resto segue para slug e
  busca com o jogo da capa como candidato.
- **Falta (Mateus):** depois do push e do deploy, rodar o alinhamento com o escopo **"todos"**
  (só ~8 mil jogos tinham passado por ele). Sem IA paga; o IGDB é grátis. A capa resolve rápido; os
  que sobram vão para a busca, 1 por jogo (~0,3 s cada), por isso pode levar horas, no worker.

## Decisões para o Mateus (texto original)

- **D1 — Cartucho multijogos / pirata / hack** (~27 hoje): (a) aprovar como item próprio com a marca
  "Não licenciado" visível (recomendado: é item de coleção real, principalmente os nacionais),
  (b) rejeitar, ou (c) sempre manual.
- **D2 — Foto obrigatória para aprovar hardware?** (a) aprovar sem foto oficial (mostra o ícone
  padrão e a foto entra depois), (b) usar a foto do usuário como foto do catálogo (precisa de aviso no
  cadastro — LGPD/direito de imagem), (c) continuar exigindo foto (fica manual).
- **D3 — Filme em UMD**: rejeitar sozinho (recomendado) ou criar um tipo "filme/vídeo".
- **D4 — Flashcart cadastrado como jogo**: (a) virar acessório pendente sozinho (recomendado),
  (b) rejeitar com aviso ao usuário.
- **D5 — O que acontece com o item do usuário quando a IA rejeita** (jogo, plataforma): hoje é o
  mesmo que a rejeição manual. Manter, ou avisar o usuário com a sugestão (remake, acessório)?
- **D6 — Ligar a triagem de hardware em modo automático** depois da simulação da etapa 1? (está em
  simulação desde 2026-11-04).
