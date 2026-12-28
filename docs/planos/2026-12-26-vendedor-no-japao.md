# Plano — Venda do Japão para o Brasil pelo Remessa Conforme

Data: 2026-12-26. Situação: **rascunho para decisão** (nada implementado). Origem: um usuário que mora
no Japão quer vender na Gamo, com o preço em iene, para compradores no Brasil.

**Decisão do Mateus (2026-12-26):** o caminho é o **Programa Remessa Conforme (PRC)**. O comprador
precisa ver o preço **já com os impostos** antes de comprar. Sem isso, muitos compradores cancelam
ou deixam o pacote parado nos Correios.

## Resumo

- **O comprador paga tudo de uma vez no checkout, em real:** item, frete, imposto de importação,
  ICMS, IBS e CBS. O pacote chega e é entregue, sem cobrança na porta.
- **Quem recolhe o imposto:** a Gamo recebe os tributos e os repassa à transportadora (courier ou Correios). **A transportadora
  registra a declaração de importação (DIR) e paga a Receita e o estado.** A Receita não recebe
  nada direto do comprador nem da Gamo.
- **O preço do anúncio é em reais; o iene é só referência** (decisão de 2026-12-28). O vendedor
  digita em iene, vê a conversão e o anúncio é salvo em reais. Ele recebe em reais por Pix numa
  conta brasileira e leva ao Japão pela Wise pessoal dele. O Stripe Connect e o PayPal Payouts
  não atendem a rota Brasil → Japão.
- **Vantagem do PRC para o comprador:** imposto de importação **zero até US$ 50**. Acima disso, 60%
  com desconto de US$ 30 (a Lei 15.502/2026 permite baixar para 30%, mas depende de portaria). Fora
  do PRC, são 60% sobre qualquer valor.
- **O maior trabalho não é o código, é a certificação.** É preciso pedir à Receita, ter contrato
  com a transportadora e cumprir as regras de monitoramento de vendedores. O código pode avançar em
  paralelo.

## Como o Remessa Conforme funciona (pesquisa de dezembro de 2026)

**Quem pode participar:** empresas de comércio eletrônico, nacionais ou estrangeiras, inclusive
marketplaces que intermediam vendedores do exterior (o Mercado Livre, por exemplo). A adesão é
voluntária: pede-se a certificação no e-CAC, serviço "Certificação no Programa Remessa Conforme".
Ter CNPJ não basta: a empresa precisa provar que consegue cumprir as obrigações.

**O que a Receita exige** (Portaria Coana 130/2023, alterada pela 193/2026):
- Adesão ao Domicílio Tributário Eletrônico (DTE).
- **Política de admissão e monitoramento de vendedores.**
- Para passar a "Certificada, implementada": **contratos com os Correios (ECT), com couriers e/ou
  com empresas intermediárias**, com as obrigações do art. 8º, inciso I. Falta ler o texto exato.
- **Selo do PRC na etiqueta do pacote**, na etiqueta do remetente ou numa etiqueta separada.
- **Mostrar ao comprador, em detalhe:** frete, seguro, descontos, cada tributo (II, ICMS, IBS e
  CBS), o valor total e o **câmbio usado**. É exatamente a tela que queremos.
- **Índice de conformidade:** a avaliação é anual (o primeiro ciclo vai de julho de 2026 a junho
  de 2027). **Abaixo de 98% começa a exclusão.** Os selos ouro, prata e bronze exigem 100 mil
  remessas por ciclo, mas a certificação em si não exige.
- Também é motivo de exclusão: **remessa fora do fluxo do PRC**, por exemplo um vendedor que envia
  sem a etiqueta ou sem declarar.

**Lei 15.502/2026** (em vigor desde 10/09/2026), deveres das plataformas:
- Validar os dados de cada vendedor (documento e meio de pagamento).
- Ter canal de denúncia, remover ofertas irregulares e suspender quem descumprir.
- Fazer auditorias periódicas e identificar subfaturamento e divisão artificial de remessas.
- Sanções: advertência, multa, suspensão e até proibição de operar.
- Pelo entendimento do Idec, a plataforma também responde junto com o vendedor perante o
  consumidor (CDC).

**O caminho do dinheiro**

```
Comprador ──R$ (item + frete + tributos)──▶ Gamo
   Gamo ──R$ tributos──▶ Courier ──▶ Receita (II, CBS) e estado (ICMS, IBS)   [o courier registra a DIR]
   Gamo ──(após a confirmação do recebimento) ¥ (item + frete − comissão)──▶ Vendedor, pelo Wise
```

**O caminho do pacote**

1. O comprador paga. A Gamo gera pela API do courier a **etiqueta (com o selo do PRC)** e agenda a
   coleta na casa do vendedor, com instruções em inglês e japonês.
2. O vendedor embala e cola a etiqueta. O valor declarado sai pronto do pedido, e o rastreio é
   automático. (No caminho pelo EMS, ele posta na agência e informa o código.)
3. **A Gamo envia os dados da remessa ao courier (pela API) antes de o pacote chegar:** remetente,
   destinatário com CPF, itens com código fiscal (NCM), valores, tributos pagos e rastreio.
4. O courier registra a DIR com os tributos já pagos. O pacote passa pela alfândega sem
   cobrança e é entregue.

## Transportadora: não precisa ser só os Correios

> **Decisão de 2026-12-28:** começar com a **DHL Express** e trocar para os Correios quando
> forem liberados, pela configuração do admin. Desenho dos provedores e da liberação gradual em
> [2026-12-28-logisticas-liberacao-gradual.md](2026-12-28-logisticas-liberacao-gradual.md).

A lista oficial de empresas certificadas mostra, para cada uma, os **"Correios e couriers
contratados"**. **DHL Express (Brazil)** e **FedEx** aparecem como couriers de várias lojas
certificadas. A portaria também aceita **empresa intermediária**. Há três caminhos:

| | Correios + EMS do correio japonês | Courier expresso (DHL ou FedEx) |
|---|---|---|
| Quem registra a DIR e recolhe os tributos | Correios | o courier (DHL ou FedEx) |
| Como o vendedor envia | leva à agência do correio no Japão | **o courier busca na casa dele** |
| Quem paga o frete internacional | o vendedor no Japão (a Gamo repassa) | **a Gamo, numa conta de importação no Brasil, em real** (a DHL abre para empresa) |
| Frete e prazo no checkout | tabela fixa do EMS por peso | **calculados pela API do courier** |
| Etiqueta e rastreio | o vendedor informa o código à mão | **gerados pela API** |
| Prazo porta a porta | ~14-15 dias + alfândega | poucos dias (falta cotar) |
| Preço | menor (1 kg ≈ ¥5.100) | maior (o Japão fica na zona 5 da DHL; só a cotação da conta dá o valor) |

**Recomendação: começar com o courier (DHL Express, com a FedEx como segunda cotação).**
- É o único caminho em que frete, prazo, etiqueta, rastreio e envio dos dados da DIR saem
  **automáticos por API**, sem o vendedor digitar nada.
- O vendedor também **não paga frete nem converte nada**.
- O EMS fica como opção barata depois, para itens leves.

**O que não dá para descobrir pela internet:** o preço do contrato e as cláusulas do art. 8º. Só
saem na proposta comercial da DHL ou da FedEx (conta de importação mais Remessa Conforme). É o
primeiro passo da Etapa 0.

## Logística reversa

> **Decisão de 2026-12-28 (substitui a tabela abaixo no começo):** devolução **manual**. O
> comprador envia o item para um endereço da Gamo no Brasil, a compra é concluída normalmente e o
> reembolso é feito à mão, fora do admin. Sem arrependimento na venda internacional. Detalhes em
> [2026-12-28-logisticas-liberacao-gradual.md](2026-12-28-logisticas-liberacao-gradual.md). A
> tabela fica como referência para quando o volume justificar automatizar.

**Regras que valem para qualquer devolução internacional:**
- **O imposto pago no Brasil não volta pela Receita.** No Remessa Conforme o comprador pagou ao
  site, e a Receita manda pedir à plataforma. A Receita nega a restituição por desistência depois
  da liberação e também quando o item já voltou ao exterior. A Lei 15.071/2024 prevê restituição
  ao consumidor, mas ainda não foi regulamentada. **Na prática, quem devolve o imposto ao
  comprador é a Gamo**, e esse valor é perdido, salvo cobrança do vendedor.
- **Voltar para o Japão também custa:** frete internacional mais a entrada no Japão. A isenção de
  reimportação japonesa só vale se o item estiver inalterado e identificável (número de série
  ajuda), fica a critério do fiscal, e o courier cobra uma taxa (a FedEx cobra ¥10.000 por envio).
- **O repasse ao vendedor só sai depois do fim da janela de devolução** (como já acontece). Então
  o item e o frete estão sempre na mão da Gamo para estornar.

**O que fazer em cada caso:**

| Caso | O que acontece | Quem arca |
|---|---|---|
| **Extraviou ou não chegou** | Reclamação ao courier pelo seguro. A Gamo estorna tudo ao comprador, inclusive os tributos | o seguro do courier (incluir seguro no frete) |
| **Ficou na alfândega e voltou ao Japão** (endereço errado, ausência repetida) | Estorno do item; o frete e os tributos só se a culpa for do vendedor ou do courier | quem causou o problema |
| **Defeito, diferente do anúncio ou item errado** (prova por foto, mediação) | **Até um teto de valor (ex.: R$ 500): estorno total sem devolver o item.** Acima: devolução ao Japão com etiqueta gerada pela conta da Gamo no courier (coleta na casa do comprador, declaração de exportação simplificada até US$ 1.000), e estorno quando o item chegar | **o vendedor:** item, frete de ida e volta e tributos saem do que ele receberia. O que faltar sai de uma **reserva do vendedor** (D8) |
| **Arrependimento (7 dias)** | **Não oferecer na venda internacional.** Avisar claramente no anúncio e no checkout: só defeito, diferença ou não recebimento. Validar com o advogado, porque a Gamo responde junto pelo CDC | — |

Por que estornar sem devolver até um teto: a devolução ao Japão custa o frete de volta, a taxa de
reimportação e semanas de espera, o que passa do valor de um jogo comum. Marketplaces
internacionais fazem o mesmo. O vendedor com muitos casos assim é suspenso.

**Reaproveitamento do que já existe:** fluxo de devolução (`requestReturn` e aprovação), motivos
`DEFECTIVE`, `NOT_AS_DESCRIBED`, `WRONG_ITEM` e `OTHER`, janela de `RETURN_WINDOW_DAYS`, mediação e
etiqueta reversa (`reverseLabelUrl`) em `purchase.service.ts`. Na venda internacional:
- O motivo `REGRET` sai da lista.
- A janela conta a partir da entrega (que vem do rastreio do courier).
- A etiqueta reversa vem do courier internacional em vez da SuperFrete.
- Opção nova "estornar sem devolver" na decisão da mediação.

## O que existe hoje (conferido no código em 2026-12-26)

| Ponto | Hoje | Onde |
|---|---|---|
| Moedas | Só `BRL`, `USD` e `EUR`, sem conversão | `gamo-api/prisma/schema.prisma:66` |
| Valor enviado ao gateway | Sempre em centavos. **Errado para iene**, que não tem centavos | `purchase.service.ts:775` |
| Compra entre países | Bloqueada em 5 pontos | `user/country.service.ts`; `purchase.service.ts:1330, 6816, 7013`, `offer.service.ts:840`, `order.service.ts:325` |
| Saque | Carteira em real, só por Pix | `wallet.service.ts:382` |
| Frete | SuperFrete/Correios, só nacional | `shipping.service.ts` |
| Peso do item | Sugestão de peso e medidas por IA (kit) | módulo `kit` |
| CPF do comprador | Já exigido e verificado no Brasil | `user.service.ts` |

## O que o comprador vê

**No anúncio e na busca:** selo "🌍 Enviado do Japão" e **"≈ R$ 1.080 com impostos e frete para
SP"**. O estado vem do CEP do perfil; para quem não está logado, usa-se SP com aviso.

**No checkout:**

| | |
|---|---|
| Item | R$ 370,00 |
| Frete EMS, 1 kg (¥5.100) | R$ 188,70 |
| Imposto de importação | R$ … |
| ICMS (SP) | R$ … |
| IBS e CBS | R$ … |
| **Total** | **R$ …** |
| Prazo estimado | 3 a 5 semanas |

Valores só de exemplo. As contas e as tabelas ficam no motor de tributos da Etapa 2.

## Decisões que são do Mateus

| # | Decisão | Recomendação |
|---|---|---|
| D1 | Quem pode vender assim | Só vendedores liberados no admin, com documento e conta verificados (a Lei 15.502 exige) |
| D2 | Quem assume a variação do câmbio | **Decidido (2026-12-28): ninguém no preço.** O preço é em reais; o iene é só referência para o vendedor. O equivalente em iene sobe e desce com a cotação, e ele é avisado disso ao anunciar |
| D3 | Cotação | PTAX do Banco Central, só para mostrar a referência. Os tributos usam o câmbio fiscal (dólar) que o courier e a Receita informarem (confirmar na Etapa 0) |
| D4 | Tipos de venda no início | Só compra direta. Leilão, oferta e carrinho depois |
| D5 | Tarifa do Wise | Não se aplica à Gamo: o vendedor recebe por Pix e usa a Wise pessoal dele |
| D6 | Cancelamento depois da postagem | Imposto já repassado ao courier não volta fácil. Regra: estorno do item e do frete se não chegou ou veio diferente; o imposto segue a regra de restituição da Receita (na prática, a Gamo devolve; ver "Logística reversa") |
| D8 | Reserva do vendedor (para cobrir devolução e tributos perdidos) | Reter uma parte de cada repasse (ex.: 10%) por 60 dias, além da janela normal |
| D9 | Teto do "estorno sem devolver" | R$ 500, configurável no admin |
| D7 | Abrir antes da certificação? | **Não para o público.** Se quiser testar com esse vendedor antes, mostrar o preço com o imposto **estimado** (60% + ICMS, pago na chegada) e deixar claro que é estimativa. O código da Etapa 2 serve aos dois casos |

## Etapas

### Etapa 0 — Certificação e contratos (Mateus, contador e advogado; sem código)

Respostas do Mateus (2026-12-26): o CNPJ troca se precisar; ele abre a conta no Wise; a política
de vendedores a gente escreve junto.

1. **Pedir proposta à DHL Express e à FedEx:** conta de importação (empresa), envios do Japão para o
   Brasil dentro do Remessa Conforme. Perguntar:
   - Preço por faixa de peso.
   - Prazo.
   - Seguro.
   - Acesso à API de cotação, etiqueta, rastreio e devolução.
   - Como repassar os tributos.
   - As cláusulas do art. 8º da Portaria 130/2023.
   É a única informação que não está na internet.
2. **Wise:** conta empresa (Mateus) e API na rota real → iene.
3. **Política de admissão e monitoramento de vendedores:** Claude escreve o rascunho a partir das
   regras da Lei 15.502 e da Portaria 193/2026.
4. Adesão ao DTE e pedido de certificação no e-CAC, com o contrato do courier em mãos.
5. **Advogado (uma consulta):** venda internacional sem arrependimento e "estorno sem devolver"
   perante o CDC.

O código das Etapas 1 a 3 pode andar em paralelo. As Etapas 4 e 5 dependem do contrato com o
courier.

### Etapa 1 — Preço em reais com referência na moeda do vendedor (pequena)

Decisão de 2026-12-28: o preço guardado é **em reais**. A moeda do vendedor é só uma ajuda para
ele entender.

- No cadastro do anúncio internacional, o vendedor pode digitar em iene (ou outra moeda de
  referência). A tela mostra "¥5.000 ≈ R$ 180,00 (cotação de hoje)" e salva **R$ 180,00**.
- Aviso claro na hora: "Seu preço é R$ 180,00. O valor em iene é só referência e muda com a
  cotação."
- Nas telas do vendedor (meus anúncios, venda, carteira), o valor em reais vem primeiro e o
  "≈ ¥ hoje" embaixo, menor.
- Cotação de referência: PTAX do Banco Central (tem iene, dólar, euro e outras), com cache
  diário. Serve só para exibir: não entra em cobrança, estorno nem repasse.
- Cobrança, estorno e repasse continuam em reais, como em qualquer venda nacional. Sem
  `toGatewayMinorUnits` para iene, porque nada é cobrado em iene.
- O suporte a JPY que já entrou no site e no app (formatação sem casas decimais, commits
  eb8cf6de e 658ee23) continua servindo para a referência e para venda local/troca no Japão.

**Para o comprador (pedido do Mateus em 2026-12-28; o plano de moedas será retomado depois):**
o comprador vê todo preço na moeda ativa dele. Se essa moeda não for a do anúncio, o valor é
convertido e aproximado, avisado sem encher o marketplace de avisos:

- **Card e busca:** só o sinal "≈" antes do valor ("≈ US$ 36"). Nenhum texto extra.
- **Uma explicação, num lugar só:** no seletor de moeda e no rodapé da lista, uma linha discreta:
  "Valores convertidos pela cotação do dia, aproximados."
- **Detalhe do item:** "≈ US$ 36", com o valor original menor embaixo ("R$ 180,00"). Um toque
  (ou passar o mouse) no "≈" abre "Convertido de R$ 180,00 pela cotação de hoje. Você paga em
  reais."
- **Checkout:** o total cobrado na moeda real da cobrança (reais) em destaque, e "≈ US$" ao lado.
  É aqui que o comprador precisa saber exatamente quanto paga.
- Moeda ativa igual à do anúncio: sem "≈" e sem aviso.

### Etapa 2 — Motor de tributos e preço com imposto (média)
**Situação (2026-12-28):** motor e regras prontos na API (`gamo-api` 10eac9bb, módulo
`crossBorderTax`, sem push). Regras em SystemSettings `crossBorderTax.ruleSets`, cada conjunto com
data de início; só se cria ou troca conjunto a partir de amanhã (o de hoje e os passados são
histórico, na Auditoria como `CrossBorderTaxRules`). Câmbio: PTAX de venda do último dia útil antes
da compra (API Olinda do BCB), com a última cotação guardada como reserva por até 7 dias. Rotas do
admin: `GET/PUT/DELETE /api/admin/cross-border-tax` (+ `/rule-sets`, `/simulate`). Valores
iniciais (padrão do código, a conferir com o contador): imposto zero até US$ 50, 60% − US$ 30 até
US$ 3.000, ICMS 20% em AC, AL, BA, CE, MG, PB, PI, RN, RR e SE e 17% nos demais, por dentro;
IBS/CBS zerados. Falta: tela no admin (Antigravity), NCM por tipo de item e o "≈ com impostos"
no anúncio (junto com a Etapa 3).

- Módulo `crossBorderTax` na API, só com funções puras e testadas. Entrada: valor do item, frete,
  seguro, câmbio e UF do comprador. Saída: cada tributo e o total.
  - **Regras configuráveis no admin, nunca fixas no código**, porque mudaram duas vezes em 2026:
    faixas do imposto de importação (0% até US$ 50; 60% − US$ 30 até US$ 3.000; teto de US$ 3.000),
    ICMS por estado e se é calculado "por dentro", e alíquotas de IBS e CBS do ano.
  - Cada mudança de regra fica na Auditoria, com a data em que passa a valer.
- A faixa de US$ 50 usa o dólar fiscal do dia (o preço já está em reais; só a conversão para
  dólar entra na conta do imposto).
- **Código fiscal (NCM) por tipo de item:** console, jogo em mídia, cartucho, acessório. Tabela
  validada pelo contador e guardada no catálogo.
- Preço "≈ com impostos" no anúncio, na busca e no detalhe (site e app), pela UF do comprador.
- **Mesma conta na API, no site e no app:** o front pede à API e nunca recalcula.

### Etapa 3 — Checkout internacional (média)
- `User.crossBorderSeller` (só SUPER_ADMIN altera, fica na Auditoria). A trava entre países libera
  **comprador BR + vendedor liberado + compra direta**.
- Anúncio internacional: peso (sugerido pela IA do kit), **frete EMS calculado pela tabela da zona
  5** (tabela no admin; 500 g ¥3.600, 1 kg ¥5.100, 2 kg ¥8.100, 5 kg ¥17.100), prazo de postagem do
  vendedor, e aviso e bloqueio de item com bateria de lítio se o correio japonês não aceitar.
- Teto por pedido de US$ 3.000 (limite do regime).
- O checkout trava tudo em `PurchaseIntent`: valores em real, dólar fiscal usado, cada tributo,
  NCM e UF. Cobrança, estorno e repasse usam só esses números.
- Tela do checkout com todos os itens que a portaria exige, mais o prazo e uma caixa de "li e
  concordo".
- Comprador sem CPF verificado não compra item internacional (a declaração exige o CPF).
- **Livro-razão separado:** o tributo recebido entra como "tributo a repassar" e nunca soma no
  saldo do vendedor nem na receita da Gamo.

### Etapa 4 — Remessa e envio ao courier (grande; depende do contrato)
- Depois do pagamento: **etiqueta do PRC em PDF** com instruções ao vendedor (inglês e japonês) e o
  valor exato que ele deve declarar. Declarar um valor diferente é motivo de exclusão do PRC.
- O vendedor informa o código EMS (formato da UPU, ex.: `EJ123456789JP`) e a Gamo valida.
- **Integração com o courier (DHL ou FedEx):** envio dos dados da remessa antes da chegada, retorno da DIR
  registrada e da liberação, e repasse dos tributos conforme o contrato.
- Rastreio aparecendo no pedido.
- Prazos próprios: postagem em até X dias; confirmação automática bem mais longa (ex.: 45 dias
  depois da liberação na alfândega).
- Estados novos no pedido: postado no Japão, na alfândega, liberado, em entrega no Brasil.
- **Painel de conformidade no admin:**
  - Remessas sem rastreio no prazo.
  - Valor declarado diferente.
  - DIR com divergência.
  - O índice de conformidade do ciclo, com alerta bem antes de chegar a 98%.
  - Aviso na central de avisos do admin (um só e-mail).

### Etapa 5 — Repasse ao vendedor (pequena) — decisão de 2026-12-28: Pix em reais

O Stripe não serve: a Gamo é conta Stripe do Brasil e o Connect só paga conta de outro país
entre EUA, Canadá, Reino Unido, Europa e Suíça. Decisão do Mateus: o vendedor do Japão tem
**conta brasileira com Pix** e recebe como qualquer vendedor (carteira + saque Pix). Para levar
ao Japão, ele mesmo usa a Wise (conta pessoal) por conta própria.

- O preço já é em reais (Etapa 1). Na venda, o valor do item menos a comissão entra na carteira
  em reais, sem conversão nenhuma. O "≈ ¥" aparece só como referência do dia.
- Sem carteira em iene e sem pagamento manual pela Wise (o desenho anterior desta etapa caiu).
- Pix em nome dele, com o mesmo CPF da conta Gamo (a validação do saque automático já confere).
- Conciliação dos tributos continua: recebido, repassado ao courier e pendente.
- Para o vendedor saber: a remessa para o Japão paga IOF e a tarifa da Wise (por conta dele), e a
  situação fiscal dele (residente ou não) é com o contador dele.

Consequência na Etapa 3: o anúncio internacional é em reais e é **cobrado em reais** do comprador
brasileiro (Pix/cartão pelos gateways de hoje). A regra atual "vendedor fora do Brasil vende na
moeda dele pelo Stripe" continua valendo para venda dentro do país dele; não vale para a venda
ao Brasil.

**Outras moedas (EUA, Europa etc.):** mesma regra. Toda venda para comprador no Brasil é em reais,
com a moeda do vendedor só como referência. A PTAX cobre as moedas principais.

### Etapa 6 — Obrigações contínuas (Lei 15.502 e PRC)
- Verificação do vendedor estrangeiro (documento e conta de recebimento) antes de liberar.
- Canal de denúncia (reaproveitar a denúncia de anúncio e de usuário que já existe), remoção de
  oferta e suspensão.
- Detecção de subfaturamento (valor muito abaixo do preço médio do catálogo, que já temos) e de
  divisão de pedido para ficar abaixo de US$ 50.
- Relatório periódico para auditoria.

## Riscos
- **Prazo da certificação e do contrato com o courier:** sem previsão. É o caminho crítico.
- **Volume:** os custos fixos do PRC (contrato, monitoramento, auditoria) para poucos vendedores.
  Uma empresa intermediária já certificada pode ser mais barata do que se certificar sozinho.
- **Exclusão do PRC:** um vendedor que não segue o fluxo derruba o índice da Gamo inteira. Por
  isso a liberação é por vendedor, com suspensão rápida.
- **Divergência de tributo:** se o valor da DIR divergir do cobrado, quem paga a diferença?
  Definir no contrato.
- **LGPD:** o endereço e o CPF do comprador vão para o vendedor no Japão e para o courier, e
  os dados bancários do vendedor ficam com a Gamo. Rodar `/lgpd-review` nas Etapas 3, 4 e 5 e
  atualizar a política de privacidade (transferência internacional, art. 33).

## Ao concluir cada etapa (AGENTS.md)
- `/test-coverage-review` em toda etapa com código.
- Ficha no catálogo de funcionalidades ("Venda internacional (Japão)", beta) e pendências no admin
  → Tarefas.
- Página `/features` só quando abrir para o público.

## Fontes
- Receita Federal — [Pagamento dos impostos](https://www.gov.br/receitafederal/pt-br/assuntos/aduana-e-comercio-exterior/manuais/remessas-postal-e-expressa/preciso-pagar-impostos-nas-compras-internacionais/pagamento-dos-impostos-correios), [Vantagens do Remessa Conforme](https://www.gov.br/receitafederal/pt-br/assuntos/aduana-e-comercio-exterior/manuais/remessas-postal-e-expressa/quais-as-vantagens-de-comprar-no-remessa-conforme), [Tributação](https://www.gov.br/receitafederal/pt-br/assuntos/aduana-e-comercio-exterior/manuais/remessas-postal-e-expressa/topicos/tributacao), [Perguntas e respostas](https://www.gov.br/receitafederal/pt-br/assuntos/aduana-e-comercio-exterior/manuais/remessas-postal-e-expressa/topicos/Perguntas_e_Respostas)
- Portaria Coana 193/2026 — [texto no DOU (PDF)](https://www.contadorperito.com/files/PORTARIA%20COANA%20N%C2%BA%20193,%20DE%2013%20DE%20MAIO%20DE%202026.pdf), [resumo: ciclo, selos e exclusão](https://publicador.vertikon.com.br/normas-tributarias/receita-federal/portaria/2026/monitoramento-remessa-conforme-portaria-coana-193-2026), [transparência ao consumidor (TAGD)](https://tagdlaw.com.br/receita-federal-amplia-exigencias-de-transparencia-para-compras-internacionais/)
- Lei 15.502/2026 — [Atlas Público](https://atlaspublico.com.br/noticias/presidente-sanciona-lei-que-muda-tributacao-de-remessas-86904), [Fecomércio RS](https://www.fecomercio-rs.org.br/noticiadetalhe/2026/09/14/lei-n-155022026-altera-tributacao-das-remessas-internacionais-de-pequeno-valor/20d26f02-463f-4006-845e-992bf177c882), [deveres dos marketplaces (Sincovaga)](https://www.sincovaganoticias.com.br/marketplaces-terao-de-identificar-vendedores-e-retirar-produtos-irregulares-veja-o-que-mudou/)
- Correios — [Remessa Conforme explicado (Canaltech)](https://canaltech.com.br/governo/remessa-conforme-correios-explica-a-isencao-em-compras-de-ate-us-50-257600/), [Novas regras das DIR](https://www.correios.com.br/central-de-informacoes/boletim-aos-clientes/novas-regras-declaracoes-de-importacoes-de-remessas)
- Correio japonês — [EMS por zona (JEPRA)](https://jeprajp.com/2026/10/09/ems-rates-from-japan/), [Serviços por país](https://www.post.japanpost.jp/service/send/oversea/information/overview_en.html), [Prazos do EMS](https://www.post.japanpost.jp/send/oversea/date/ems/tokai_en.html), [Restrições](https://www.post.japanpost.jp/int/use/restriction/index_pt.html)
- Repasse — [Stripe Connect cross-border](https://docs.stripe.com/connect/cross-border-payouts.md), [PayPal Payouts por país](https://developer.paypal.com/docs/payouts/standard/reference/country-feature/), [Wise enterprise payouts](https://docs.wise.com/guides/product/send-money/use-cases/enterprise-payouts)
