# Plano — Nome de console sem "Padrão"/"Original" e sem repetir o console (#365)

Data: 2026-12-23. Executor: Copilot. Revisão: Claude (cada etapa vira commit separado e é revisada
antes da próxima).

## O problema

O nome exibido de um console é sempre `console + variante`, montado em cada tela de um jeito
(" - ", espaço, parênteses). Com o catálogo atual isso gera:

| Hoje | Deveria ser |
|---|---|
| Sega Mega Drive - Mega Drive Modelo 3 | Sega Mega Drive Modelo 3 |
| Super Nintendo Modelo Original | Super Nintendo |
| GameCube Modelo Padrão | GameCube |
| Wii Original | Wii |
| Game Boy Advance Game Boy Advance | Game Boy Advance |
| Game Boy Game Boy Color | Game Boy Color |
| Super Nintendo Super Famicom | Super Famicom |
| Filtro do marketplace: **Padrão** / ModRetro M64 | **ModRetro M64** / ModRetro |

Retrato do catálogo de produção (2026-12-23, 330 variantes públicas): ~150 com nome genérico
("Padrão", "Standard", "Modelo Padrão", "Original", "Modelo Original", "Original (Clássico)",
"PC Padrão", "Steam Machine Padrão"); muitas repetem o console ("Game Boy Color", "Atari 2600
Junior", "Mega Drive Modelo 3", "3DS XL"); algumas são nome próprio ("PS One", "TurboGrafx-16",
"Panasonic Q"); o resto é sufixo ("Slim", "Pro", "Lite", "OLED", "Modelo 2").

## Decisão do Mateus (2026-12-23)

Regra única de nome de exibição + campo novo na variante **"nome próprio"** (não repetir o console),
marcável no admin, + migration que marca os casos de hoje e corrige nomes errados.

## O que já existe (aproveitar, depois apagar a cópia antiga)

- API `src/modules/favorite/favorite.service.ts` — `isDefaultVariantName` / `isRedundantVariantName`
  / `joinName` (versão parcial da regra). Passa a usar a função nova.
- API `src/modules/catalogExport/catalogExport.service.ts` — `buildConsoleTitle` (título do feed da
  Meta). Passa a usar a função nova.
- API `src/modules/kit/kitShippingSuggestion.ts:147` — `includes` caseiro.
- Web `hooks/filters/useConsoleVariantOptions.ts` — `consoleVariantLabel`; app
  `hooks/useConsoleVariantOptions.ts` — cópia igual. Substituir pela função nova.
- Criação de console pelo usuário: web `CreateConsoleModal.tsx` usa `t("defaultVariantName")`
  ("Padrão") — continua igual; a regra esconde.

## A regra (função `formatConsoleDisplayName`)

Assinatura (mesma nos três projetos):

```ts
interface ConsoleDisplayNameInput {
  consoleName: string;
  variantName?: string | null;
  brandName?: string | null;
  variantHasOwnName?: boolean | null;
}
export function formatConsoleDisplayName(input: ConsoleDisplayNameInput): string;
```

Normalização para comparar (nunca para exibir): minúsculas, sem acento, dividir em palavras por
qualquer caractere que não seja letra/dígito. "Fora de parênteses" = depois de apagar `(...)`.

Palavras genéricas (`GENERIC_WORDS`): `padrao, standard, original, modelo, model, base`.
**Não** incluir `classic`/`classico` (quebra "PlayStation Classic").

Ordem (a primeira que bater decide):

1. **Sem variante, ou variante igual ao console** (normalizado, parênteses incluídos) → console.
   Ex.: "Dynavision (Famiclone)" / "Dynavision (Famiclone)".
2. **Variante vazia de sentido**: palavras da variante (fora de parênteses) menos `GENERIC_WORDS`,
   menos palavras do console (fora de parênteses), menos palavras da marca → nada sobrou → console.
   Ex.: "Modelo Padrão" → GameCube; "Original (Clássico)" → Xbox; "PC Padrão" → PC;
   "Game Boy Original" → Game Boy; "Série S" (console "Xbox Série S") → Xbox Série S.
3. **Nome próprio** (`variantHasOwnName`) → variante.
4. **Variante contém o console inteiro** (sequência de palavras, console fora de parênteses) →
   variante. Ex.: "New Nintendo 3DS", "Atari 2600 Junior", "Game Boy Advance SP".
5. **Variante começa onde o console termina**: maior `k ≥ 1` em que as últimas `k` palavras do
   console (fora de parênteses) são as primeiras `k` da variante → as palavras do console *antes*
   da sobreposição + " " + variante (ou só a variante, se não sobrar nada antes). Ex.:
   "Sega Mega Drive" + "Mega Drive Modelo 3" → Sega Mega Drive Modelo 3; "Nintendo 3DS" + "3DS XL"
   → Nintendo 3DS XL; "Xbox Série X" + "Série X Digital" → Xbox Série X Digital; "PSP" + "PSP-3000"
   → PSP-3000; "NES (FAMICOM)" + "NES Classic Edition" → NES Classic Edition; "The C64 (Commodore
   64)" + "The C64 mini" → The C64 mini.
6. **Variante já é nome completo**: a 1ª ou a 2ª palavra da variante está entre as palavras do
   console (inclusive dentro dos parênteses) ou da marca → variante. Ex.: "Nintendo DSi XL",
   "New Nintendo 2DS XL (LL)", "Super Famicom" (console Super Nintendo), "Game Boy Micro" (console
   Game Boy Advance), "Famicom" (console "NES (FAMICOM)"), "Sega Nomad", "PlayStation Classic".
7. Senão → console + " " + variante. Ex.: Nintendo Switch Lite, PlayStation 2 Slim,
   Sega Mega Drive Modelo 1, Xbox 360 E (Super slim), PlayStation 5 Pro.

**Implementação de referência** (validada pelo Claude contra as 330 variantes de produção em
2026-12-23; traduza para TS tipado, sem mudar o comportamento):

```js
const GENERIC = new Set(["padrao", "standard", "original", "modelo", "model", "base"]);
const norm = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const words = (s) => norm(s).split(/[^a-z0-9]+/).filter(Boolean);
const outside = (s) => s.replace(/\([^)]*\)/g, " ");
const containsSeq = (hay, needle) => {
  for (let i = 0; i + needle.length <= hay.length; i++)
    if (needle.every((w, j) => hay[i + j] === w)) return true;
  return false;
};
function formatConsoleDisplayName({ consoleName, variantName, brandName, variantHasOwnName }) {
  const c = consoleName.trim();
  const v = (variantName ?? "").trim();
  if (!v || words(v).join(" ") === words(c).join(" ")) return c;              // 1
  const cw = words(outside(c));
  const call = new Set(words(c));
  const bw = new Set(words(brandName ?? ""));
  const vw = words(v);
  if (words(outside(v)).filter((w) => !GENERIC.has(w) && !cw.includes(w) && !bw.has(w)).length === 0)
    return c;                                                                 // 2
  if (variantHasOwnName) return v;                                            // 3
  if (containsSeq(vw, cw)) return v;                                          // 4
  for (let k = Math.min(cw.length, vw.length); k >= 1; k--) {                 // 5
    if (cw.slice(-k).join(" ") === vw.slice(0, k).join(" ")) {
      const lead = outside(c).trim().split(/\s+/).slice(0, cw.length - k).join(" ");
      return lead ? `${lead} ${v}` : v;
    }
  }
  if (vw.slice(0, 2).some((w) => call.has(w) || bw.has(w))) return v;         // 6
  return `${c} ${v}`;                                                         // 7
}
```

Nunca usar " - " entre console e variante.

**Tabela de teste obrigatória** (mesmos casos nos três projetos; gerar a partir de um único array
`CASES` em cada teste): todas as linhas dos exemplos acima, mais:
- `("Nintendo 64", "Modelo Padrão")` → Nintendo 64
- `("PlayStation 1", "PlayStation Classic")` → PlayStation Classic
- `("Nintendo 3DS", "New Nintendo 3DS XL")` → New Nintendo 3DS XL
- `("NES (FAMICOM)", "NES Classic Edition")` → NES Classic Edition
- `("Nintendo DS", "Nintendo DSi XL")` → Nintendo DSi XL
- `("Game Boy", "Game Boy Original")` → Game Boy
- `("Nintendo 3DS", "3DS Original")` → Nintendo 3DS
- `("Game Boy Advance", "Game Boy Advance")` → Game Boy Advance
- `("PlayStation 1", "PS One", ownName=true)` → PS One
- `("PlayStation 1", "PS One")` (sem a flag) → PlayStation 1 PS One (prova que a flag é necessária)
- `("Super Nintendo", "Modelo 2 (Snes Jr)")` → Super Nintendo Modelo 2 (Snes Jr)
- `("Sega Master System", "Master System 2")` → Sega Master System 2
- `("ROG ALLY ", "Rog Ally")` → ROG ALLY (trim)
- `("ModRetro M64", "Padrão", brand "ModRetro")` → ModRetro M64
- `("ModRetro M64", null)` → ModRetro M64
- `("Game & Watch", "Multi Screen")` → Game & Watch Multi Screen
- `("Sega Mega Drive", "Mega Jet")` → Mega Jet
- `("Dynavision (Famiclone)", "Dynavision (Famiclone)")` → Dynavision (Famiclone)
- `("NES (FAMICOM)", "Famicom")` → Famicom (o parêntese do console não esvazia a variante na regra 2)
- `("Atari 2600", "Atari 2600 4 Switch")` → Atari 2600 4 Switch
- `("PC Engine", "Duo / TurboDuo")` → PC Engine Duo / TurboDuo

## Etapa 1 — API (commit próprio)

1. **Schema**: `ConsoleVariant.hasOwnName Boolean @default(false)` com comentário `///` explicando
   ("nome próprio: exibir só o nome da variante, sem o console na frente — ex.: PS One").
   Migration Prisma.
2. **Função**: `src/utils/consoleDisplayName.ts` (veja se já existe pasta de utils de domínio e siga
   o padrão) + `consoleDisplayName.test.ts` com a tabela acima.
3. **Respostas**: toda resposta que hoje manda `consoleName` + nome da variante passa a mandar também
   `displayName` (string pronta) e `hasOwnName`. Não remover os campos antigos (app antigo usa).
   Lista de partida (confirme com `grep -rn "consoleName" src`): `console.service.ts` (`GET /consoles`
   e detalhe), `userConsole.repository.ts:424` (já monta `name`; usar a função, mantendo o sufixo da
   skin), `publicProfile.repository.ts`, `favorite.service.ts`, `search.service.ts:430`,
   `kit/kitShippingSuggestion.ts:147`, `kit.service.ts`, `gamingEvent/gamingEventAward.service.ts:109`,
   `userConsole.powerOn.service.ts:69`, `catalogExport.service.ts` (`buildConsoleTitle` vira a
   função nova), `infra/email.ts`, `arena/*` (nome do console na fila/sala),
   `admin.service.ts` (listas do admin).
4. **Feed** (`feed.repository.ts:679` e `:739`): hoje junta no SQL
   `COALESCE(ct.name, c.nickname) || COALESCE(' - ' || cvt.name, '')`. Trocar por colunas separadas
   (nome do console, nome da variante, `hasOwnName`, nome da marca) e montar o nome com a função no
   service, depois da consulta. Não aumentar o número de consultas.
5. **Busca/autocomplete**: a busca continua casando pelo nome do console **e** da variante (não
   mudar o `where`); só o texto devolvido muda.
6. **Admin (API)**: criar/editar variante aceita `hasOwnName` (schema Zod + service + repository).
7. **Migration de dados** (mesma pasta de migrations, nome `..._console_variant_display_names`;
   SQL idempotente, por id — os ids abaixo são de produção):
   - `hasOwnName = true` nas variantes: 2 (PS One), 417 (PS one Combo), 24 (PocketStation),
     22 (PlayStation TV), 205 (Mark III), 359 (Samsung Gam*Boy), 94 (SC-3000), 113 (TurboGrafx-16),
     270 (Haitai Vistar 16), 42 (Panasonic Q), 32 (SNES Classic Edition (mini)),
     185 (X Mega Game Fun (Polystation 3)), 384 (Digiplay).
   - Corrigir nomes (`ConsoleVariantTranslation`): 196 pt "Vitual boy" → "Virtual Boy" (en também
     "Virtual Boy"); 55 pt/en "Wiiu" → "Wii U"; 229 en "DERS 7000" → "DESR 7000"; 214 en "Padrão" →
     "Standard".
   - Variantes sem tradução `en`: inserir `en` copiando o `pt` (`INSERT ... SELECT ... WHERE NOT
     EXISTS`). Hoje: 384, 362–367, 234, 275, 258, 266, 271, 269, 360, 263.
   - Cada `UPDATE` com `WHERE id = X AND name = '<valor antigo>'`, para não sobrescrever se alguém
     já editou pelo admin. Staging tem ids diferentes: lá a migration simplesmente não acha as linhas
     (ok).
8. Testes Vitest: função (tabela), `GET /consoles` devolvendo `displayName`, feed montando o nome sem
   " - ", favoritos e catalogExport com a função nova (ajustar testes existentes que esperavam
   " - ").

## Etapa 2 — Admin (commit próprio, `gamo-admin`)

1. `src/pages/consoles/variants/create.tsx` e `edit.tsx`: caixa "Nome próprio (não repetir o nome do
   console)" com ajuda curta: "Marque quando a variante tem nome de produto próprio, como PS One ou
   TurboGrafx-16. Sem marcar, o nome aparece como console + variante (PlayStation 2 Slim)".
2. Prévia ao vivo abaixo do nome: "Vai aparecer como: …" usando a mesma função (cópia em
   `src/utils/consoleDisplayName.ts` com o mesmo teste).
3. Listas do admin que mostram console + variante: usar `displayName` da API.

## Etapa 3 — Web (commit próprio, `gamo-web`)

1. `lib/consoleDisplayName.ts` (cópia da função, com comentário "espelho de
   gamo-api/src/utils/consoleDisplayName.ts — mudou lá, mude aqui") + teste com a mesma tabela.
   Preferir sempre o `displayName` que vem da API; a função local só serve onde o dado não vem da
   API pronto (ex.: monta o nome de um item escolhido num seletor).
2. Trocar todas as montagens manuais. Ponto de partida (confirme com
   `grep -rnE "consoleName.*(variantName|\.name)" app components hooks lib`): `console/[slug]/page.tsx`
   (title, JSON-LD), `user/collection/consoles/add/page.tsx` (hoje "Console (Variante)"),
   `publicProfileService.ts`, `CatalogConsoleSelector.tsx`, `ConsoleVariantsSiblings.tsx`,
   `PublicConsoleDetailModal.tsx`, `PublicProfileConsoleCard/*` (Card, Compact, List, Table),
   `CollectionShelves.tsx`, `ConsoleDetailClient.tsx`, `ConsoleFormCatalogSection.tsx`,
   `ConsoleInfo.tsx`, os 6 `*ImportWizard.tsx` (hoje "Console (Variante)"),
   `PublicConsoleGamesPage.tsx`, `lib/gamingEventFormat.ts`, `ItemOrganizerTabs.tsx`.
   `alt`/`aria-label` também.
3. **Filtro do marketplace** (`ConsoleVariantFilter.tsx`, `MarketplaceQuickFilters.tsx`, a imagem do
   pedido): linha em negrito = `displayName`; linha de baixo = **marca**. Apagar
   `consoleVariantLabel`. Atualizar `ConsoleVariantFilter.test.tsx`.
4. Página do console (`ConsoleInfo`): título = `displayName`; se a variante não for genérica e o
   `displayName` não contiver o nome do console, mostrar o console como subtítulo pequeno (ex.:
   "PS One" / PlayStation 1), para não perder a família.
5. Lugares onde a variante aparece **sozinha** porque o console já está no contexto (ex.: lista de
   irmãs "Slim / Pro / Original" dentro da página do PS4): manter o nome curto, mas genérico vira o
   rótulo traduzido "Original" uma vez só, não "Modelo Padrão" (chave i18n nova
   `console.baseVariant` pt "Original" / en "Original").

## Etapa 4 — App (commit próprio, `gamo-app`)

1. `lib/consoleDisplayName.ts` (mesma cópia + teste Jest com a tabela).
2. Trocar as montagens: `app/add-item/console.tsx`, `app/add-item/kit.tsx`,
   `app/console-details/[id].tsx`, `components/profile/UserWishlist.tsx`, `UserMarket.tsx`,
   `UserKitDetailModal.tsx`, `UserConsolesList.tsx`, `UserConsolesCarousel.tsx`,
   `components/ui/MyConsoleAutocomplete.tsx`, `ConsoleAutocomplete.tsx`,
   `components/market/ConsoleVariantPicker.tsx`, `components/import/ConsoleImportMatchRow.tsx`,
   `hooks/useConsoleVariantOptions.ts` (apagar `consoleVariantLabel`). Confirme com grep.
3. Usar `displayName` da API quando vier; se não vier (API antiga), cair na função local com
   `consoleName` + nome da variante. Assim o OTA pode sair antes ou depois da API.

## Regras

- Português nos comentários/docs, inglês no código; sem `any`; i18n pt e en; nada de `fetch` em
  componente.
- Não mexer no `where` das buscas nem em slugs/URLs (só o texto exibido muda).
- Commits pequenos e seletivos, um por etapa (outras ferramentas trabalham na mesma pasta: nunca
  `git add -A`). **Sem push.** Pare ao fim de cada etapa e avise para revisão.
- Hooks do git valendo (nunca `--no-verify`). Testes da API rodando de `D:\` maiúsculo.
- Rodar `/test-coverage-review` ao fim. Atualizar `gamo_api_map.md`, `gamo_functionality_map.md`,
  `gamo_app_feature_map.md` e `gamo_admin_map.md` (campo "nome próprio").
- Ordem de publicação: API (com a migration) → admin → web → app (OTA).

## Fora deste plano (anotar, não fazer)

- Nome do console "NES (FAMICOM)" com o parêntese em maiúsculas: decidir à parte se vira "NES".
- Variantes duplicadas ("Master System Portatil" existe como console e como variante do Master
  System).
- "Dismac (Atari 2600 clone)": variante pt "dismac VJ-8900" e en "dismac VJ-9000" (minúscula e
  modelo diferente entre idiomas) — confirmar o modelo certo antes de corrigir.

## Andamento

- 2026-12-23 — Etapa 1 (gamo-api) no ar: commits c3a1af35, b17739cd, 5794d3d2 (push 1c13adba).
  Conferido no banco de produção: as 13 variantes com `hasOwnName = true` são as esperadas
  (PS One, PS one Combo, PocketStation, PlayStation TV, Mark III, Samsung Gam*Boy, SC-3000,
  TurboGrafx-16, Haitai Vistar 16, Panasonic Q, SNES Classic Edition, X Mega Game Fun, Digiplay);
  nomes corrigidos (Virtual Boy, Wii U, DESR 7000, Sup Game Box en). Staging: filtro, feed e
  atividades rodando num Postgres de verdade.
- Etapa 2 (gamo-admin 77cf163): devolvida — prévia usava `Console.nickname` (apelido interno) e
  as listas do admin não recebiam `displayName` da API.
- 2026-12-23 — Etapa 3 (gamo-web) no ar: 33d6bd20 + f043cd08 (teste de evento com variante não
  genérica). Correção da API no mesmo dia (6c5c2c69): o detalhe `GET /consoles/:slug` não devolvia
  `displayName`/`hasOwnName` e a página mostrava "PlayStation 1 PS One".
- 2026-12-23 — Etapa 4 (gamo-app) commitada e enviada: ef0e485 (iniciada pelo Copilot, terminada
  pelo Claude). Falta o OTA. Acrescentado `utils/consoleFamilySubtitle.ts` (subtítulo com o console
  e detecção da variante genérica pela regra, não por lista fixa).
- Acompanhamento: (1) a regra só reconhece letras a-z/0-9 — variante em outro alfabeto (ex.:
  japonês) vira "vazia" e some; trocar o split por `\p{L}\p{N}` nos 3 espelhos. (2) No web,
  `ConsoleVariantsSiblings` ainda detecta a genérica por lista fixa e mostra o nome completo; alinhar
  com o app (nome curto, genérica pela regra).
- 2026-12-23 — OTA do app publicado (update group 20feffb1, runtime 1.0.107, commit ef0e485).
- 2026-12-23 — Etapa 2 (admin) terminada pelo Claude (o Copilot ficou sem cota): API b0a46544
  (getConsoleById, getVariantById e listPendingVariants devolvem `displayName`) e admin 525c1c4
  (prévia com o nome pt do console, não o `nickname`; listas com displayName e o slug embaixo).
  O 77cf163 já tinha ido ao origin por um merge de outra máquina, com a prévia errada.
- Tarefa #365 concluída. Ficam os dois acompanhamentos acima (alfabeto não latino na regra;
  variantes irmãs do web).
- 2026-12-28 — Pontos esquecidos, achados por um duelo que mostrava só "Front Loader" x "Standard".
  API: duelo/enquete, marketplace, busca (à venda), chat, últimas avaliações, meus anúncios,
  emprestados, aviso de preço da wishlist, lembrete trimestral, checklists e referências de preço.
  Web: card do catálogo, kit público, formulário do console, organizador e os 6 assistentes de
  importação. App: importação de consoles e onboarding. Admin: indicados de premiação e exclusão de
  skin. Quem mostrar console em lugar novo: nunca usar o nome da variante sozinho.
