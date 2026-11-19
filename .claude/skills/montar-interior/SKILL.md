---
name: montar-interior
description: Como montar (ou refazer) um interior/mapa do gamo-city com peças do LimeZu e ficar bonito de primeira — piso certo, cômodos cheios como na referência, kits modulares (bancada, tapete), escada lateral pronta, tudo alinhado pela base, prévia conferida cômodo a cômodo. Use sempre que for construir ou mexer num mapa/casa/cômodo do City (gerador em scripts/maps, planta em art-src, Tiled), inclusive quando o usuário mandar uma referência de interior. Nasceu da casa de Julia (2026-11-11), que o Mateus achou fraca na 1ª versão e "outro nível" na 2ª.
---

# /montar-interior

Interior do Gamo City montado com o LimeZu (Modern Interiors / Modern Office). A regra 12 do
`gamo-city/AGENTS.md` vale sempre: **só peça original em 1:1** (recortar e colar pode; desenhar,
esticar ou redimensionar não). Faltou peça → procurar mais (folha geral!) e, se não existir,
perguntar ao Mateus. Base técnica (paredes, portas, faixas, estações) em `gamo-city/AGENTS.md` ›
"Interiores: como construir"; exemplo completo em `scripts/maps/build_julia_house.py` +
`art-src/julia-house-layout.json` + `scripts/houseDesign.ts`.

## O que fez a diferença (casa de Julia, v1 → v2)

A 1ª versão foi recusada por: poucos itens de cozinha, mesas pobres, sem banheiro, escada "subindo
para o nada", tapetes feios, recortes errados, piso manchado, porta desalinhada. A 2ª foi aprovada.
O que mudou é a lista abaixo — siga toda vez.

### 1. Piso

- Cada bloco **3×2** do `Room_Builder_Floors_16x16` é **UM piso**: (cx,cy) = canto de sombra,
  (cx+1,cy) = sombra da parede de cima, (cx,cy+1) = sombra da parede da esquerda, **(cx+1,cy+1) = piso
  limpo**. Repetir o bloco inteiro deixa o piso manchado (era o erro). Use `shadedFloor` (cômodo:
  sombra em cima e à esquerda) e `plainFloor` (passagens: só o limpo) de `scripts/houseDesign.ts`.
- Um piso por cômodo, escolhido entre as várias texturas bonitas da folha (madeira, xadrez da
  cozinha, ladrilho do banheiro) — conferir a prancha da folha antes de escolher.
- **Sem camada de chão** no `.tmj` por cima do cenário (ela cobria o piso desenhado).
- Passagens (corredor → cômodo, vãos de porta) desenhadas **depois** das paredes, senão aparecem
  como parede e o boneco "atravessa a parede" (parecia porta desalinhada).

### 2. Cômodo cheio como na referência

Antes de montar, liste por cômodo o que a referência tem e procure cada item. Mínimo que funcionou:
- **Cozinha:** geladeira (2 portas, `12_Kitchen` 097, encostada e com a base alinhada às bancadas),
  bancadas do kit modular com pia, torradeira, escorredor, panela de arroz, micro-ondas; fogão
  **embaixo da coifa**; potes e panelas na parede; mesa posta com toalha, cadeiras e tapete.
- **Banheiro:** banheira, vaso, pia com espelho em cima, máquina de lavar, prateleira, tapete.
- **Sala/quarto/escritório:** estantes, tapete oriental embaixo do grupo de móveis, poltronas,
  abajur, quadros/janela na parede, plantas nos cantos, criado-mudo com abajur, globo, etc.
- **Entrada:** capacho, sapatos, espelho de pé, ganchos, aparador.

### 3. Onde estão as peças boas

- Não fique só nas folhas de tema: a **folha geral `Interiors_16x16.png`** tem os tapetes
  orientais (inteiros e modulares), poltronas (linhas ~374–381), passadeira, e a **escada lateral**.
- Biblioteca do editor (`public/assets/library/<pacote>/`): peças avulsas já recortadas
  (`int-3-bathroom`, `int-12-kitchen`, `int-20-japanese-interiors`, `int-26-condominium`...).
- Oficina Vilar (2026-11-12): telefone de disco (`1_Generic` px 167,633), TV de tubo com antena e
  chiado (`animated/animated_old_tv*.png`, 6 quadros: use como peça animada `anim`), painel de
  ferramentas (`1_Generic` px 2,877 e 34,877), portas de madeira inteiras de 16×28 (`1_Generic`
  px 64,643 e 80,643), estantes com potes (`2_LivingRoom` px 160,390), gaveteiro de aço
  (`Modern_Office` px 5,373), caixas de papelão (`1_Generic` px 192,947), armários-balcão
  (`1_Generic` px 0,1072 e 0,1120, 64×40), gráfico de parede (`Modern_Office` px 145,199).
- Gerador novo: use `scripts/maps/interior_kit.py` (classe `Interior`) com a planta em
  `art-src/<mapa>-layout.json` e `interiorFromLayout` no `houseDesign.ts` — exemplo:
  `build_vilar_workshop.py`. Não copie o gerador da casa de Julia.
- **Neve e Natal:** o LimeZu não tem. Use o **Asset Pack 6** (PhantomCooper, comprado em 2026-11-16,
  `gamo-city/assets-src/phantomcooper-aesthetic-6/`): tiles de **24 px** em 1:1 (nunca redimensionar;
  ficam 1,5× maiores). **Chão de neve = carimbos 3×3** (`scripts/maps/snow_stamps.py` → tileset
  `snow-stamps`): duas peças de 24 px = 48 px = 3 tiles nossos, então cada carimbo é um bloco 2×2 do
  pacote, montado em 1:1 e cortado em 3×3 tiles. No Tiled: ligar a "grade maior" a cada 3×3 tiles
  (Preferências → Interface), selecionar o bloco 3×3 inteiro no tileset e pintar encaixando nas
  linhas fortes (x e y múltiplos de 3); fora delas a emenda aparece. Famílias: platô com paredão
  vermelho (NW/N/NE/W/C/E, borda de pingentes, pé do paredão com a metade de baixo vazia), miolo com
  variação, escada e caverna (esquerda/centro/direita), mancha de neve sobre a grama, laguinho
  congelado com buraco de água. Platô mais alto (crista) vai numa camada acima (`snow-upper`).
  Faltou peça: acrescente o carimbo em `snow_stamps.py` (LAYOUT) e rode de novo.
  **Erro já cometido (2026-11-17, outra IA):** recortar o pacote em células de 24 e reduzir cada uma
  para 16 px (`resize`) para "caber na grade". Pixel deformado, neve fora de escala com os iglus e
  árvores (que estavam em 1:1). Nunca reduzir: use os carimbos.
- **Bunker / estação de rádio / sala técnica** (Central dos Primeiros Sinais, 2026-11-18,
  `build_q04_corridor.py`): base militar do Modern Exteriors (`ext-23-military-base`: estantes com
  equipamentos `Military_Tent_Shelf_1..3`, armários `Military_Tent_Locker_1/2`, quadros com mapa
  `Military_Tent_Whiteboard_1/2`, papéis, caixas, porta dupla `Dormitory_Double_Entrance_*`, placa
  `Warning_Sign`), escritório (`office` 176 rack, 174 painel, 171/172 quadros com gráfico), hospital
  (`int-19-hospital` 110 armários verdes, 230 monitor de sinal, 280/281 mesa com terminal, 288
  relógio), tapete cinza `int-1-generic` 037. As singles do `office` têm margem transparente grande:
  recorte pelo conteúdo (`trimmed()` no gerador). **Não servem:** `14_Basement` (é sala de jogos),
  balcões brancos do estúdio de TV, caixas de som de banda, grade de prisão — erro de outra IA.
- **Contorno de cômodo visto de cima** (`Room_Builder_borders`, retângulo branco (6..8, 6..8) ou bege
  (6..8, 1..3)): a peça é meio transparente; por baixo dela ponha o que está fora do cômodo (rocha,
  gelo, chão), senão aparece uma faixa preta.
- **Pack 6, recortes que pegam a vizinha:** `Ice caves` coluna 3, linhas 9–11 (espeto) traz um
  pedaço da estátua; (13, 12) parece uma máquina quebrada. Conferir na prancha antes de usar.
- Exteriores: tema **Camping** do Modern Exteriors (pinheiros, árvores secas, barracas, trailer,
  fogueira) e o platô/paredão do `1_Terrains_and_Fences` (linhas 42–46, colunas 8–10).
- Sempre montar **prancha de conferência** (fundo roxo `(150,120,170)`, zoom 4–8×, nome embaixo) e
  recortar pelo **px exato** da peça: recorte com sobra pega a vizinha (a coifa veio com um cooktop).

### 4. Peças compostas (colar originais, nunca desenhar)

- **Bancada** = tampo de 10 px (ponta esq./meio/ponta dir.) + frente de 11 px (ponta, portas,
  gavetas, ponta) + pia/eletrodomésticos colados por cima (`counter()` no gerador da Julia).
- **Tapete modular** = ponta esquerda + N módulos do meio + ponta direita (`rug_wide()`): é o uso
  previsto do pacote; aprovado na casa de Julia.
- **Mesa posta**: itens **centralizados e sem passar da borda** da toalha (2 no máximo numa mesa
  estreita); "comida jogada" na mesa foi reclamação.
- **Escada lateral** (`Interiors_16x16` px 173,6057,35,45): a peça **já tem os degraus** (base em
  zigue-zague) e o corrimão. Não desenhar degraus atrás (a 1ª tentativa desenhou uma rampa amarela
  com `putpixel` — erro). Encostada na parede e **bloqueada** (`footprintRows`): não há 2º andar.
  O `generators.test.ts` barra `putpixel`/`ImageDraw`/`.resize(` no gerador.

### 5. Alinhamento (o que o olho pega)

- Tudo pela **base**: geladeira, fogão e bancadas terminam na mesma linha (`nudge` em px).
- Enfeite de parede (`on_wall`): base 1 px abaixo da faixa (`sortY`), senão some atrás dela; mais
  alto na parede → margem transparente embaixo (`raised()`), nunca subir a base.
- Porta centralizada no corredor (x com fração, ex. 16.3125).
- Cadeiras **encostadas** na mesa; mesa **centralizada** no tapete; tapete com `ground` e
  `footprintRows: 0`.
- Nada na frente de passagem ou porta; quadro não pendurado em cima de vão.
- Peça que ficou sem uso sai do `library-props` (ids só crescem; exceção documentada no AGENTS).

### 5b. Chão editável no Tiled

Nunca entregue o chão como uma imagem inteira: o Mateus precisa editar o chão no Tiled. O gerador
monta o fundo em imagem (é o jeito prático de compor piso + paredes) e grava como **camada de tiles**
"ground" (`Interior.write(..., ground=<imagem>)`, `scripts/maps/ground_tiles.py`: corta em 16 px e
junta os repetidos num tileset do mapa). Faixas de parede com `sortY` continuam imagem. Mapa antigo:
`py -3.12 scripts/maps/ground_tiles.py <mapa>`.

### 6. Conferir antes de mostrar

1. `python scripts/maps/<gerador>.py` e `node scripts/import-assets.ts --background=<mapa>`.
2. Prévia como o jogo desenha: `py -3.12 scripts/maps/interior_preview.py <mapa> <saida.png>`
   (`--crop x,y,w,h` em tiles para um cômodo, `--zoom 6`, `--markers` para as interações).
3. Olhar **cada cômodo ampliado**: piso liso; nada sumindo atrás da parede; bases alinhadas;
   nada flutuando, cortado ou passando da borda; passagens livres; parece a referência?
4. Prévia inteira na Área de Trabalho do Mateus (`Desktop/casa-...`) para ele avaliar.
5. Teste do mapa (`maps.test.ts`): cômodos e portas alcançáveis do nascimento, objetos de missão ao
   alcance; mudou posição de missão → os dois catálogos (City e API) + `docs/mapa-das-missoes.md`.
6. `/city-review` (o `city-reviewer` confere regra 12 e o checklist acima) e `pnpm verify`.

## Erros que já cometemos (não repetir)

- Repetir o bloco 3×2 do piso inteiro (piso manchado) — e a casa do jogador (`HOUSE_HOME`) ainda
  tem isso: só corrigir com ok do Mateus.
- Camada de chão do jogo por cima do cenário.
- Passagem desenhada antes da parede (virou parede).
- Escada desenhada em código; escada subindo para o nada no meio do cômodo.
- Bancada larga demais cobrindo o fogão; fogão fora da coifa; geladeira estreita mais baixa que a
  bancada.
- Lareira com a chaminé furando a parede de cima (recortar a ponta com `box`).
- Itens de mesa espalhados e saindo da toalha; cadeira longe da mesa; tapete descentralizado.
