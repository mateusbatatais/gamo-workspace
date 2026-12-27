# Plano — Venda do Japão para o Brasil pelo Remessa Conforme

Data: 2026-12-26. Situação: **rascunho para decisão** (nada implementado). Origem: um usuário que mora
no Japão quer vender na Gamo, com o preço em iene, para compradores no Brasil.

**Decisão do Mateus (2026-12-26):** o caminho é o **Programa Remessa Conforme (PRC)**. O comprador
precisa ver o preço **já com os impostos** antes de comprar. Sem isso, muitos compradores cancelam
ou deixam o pacote parado nos Correios.

## Resumo

- **O comprador paga tudo de uma vez no checkout, em real:** item, frete, imposto de importação,
  ICMS, IBS e CBS. O pacote chega e é entregue, sem cobrança dos Correios na porta.
- **Quem recolhe o imposto:** a Gamo recebe os tributos e os repassa aos Correios. **Os Correios
  registram a declaração de importação (DIR) e pagam a Receita e o estado.** A Receita não recebe
  nada direto do comprador nem da Gamo.
- **O vendedor anuncia em iene e recebe em iene,** pelo Wise, depois que o comprador confirma o
  recebimento. O Stripe Connect e o PayPal Payouts não atendem a rota Brasil → Japão.
- **Vantagem do PRC para o comprador:** imposto de importação **zero até US$ 50**. Acima disso, 60%
  com desconto de US$ 30 (a Lei 15.502/2026 permite baixar para 30%, mas depende de portaria). Fora
  do PRC, são 60% sobre qualquer valor.
- **O maior trabalho não é o código, é a certificação.** É preciso pedir à Receita, ter contrato
  com os Correios e cumprir as regras de monitoramento de vendedores. O código pode avançar em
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
   Gamo ──R$ tributos──▶ Correios ──▶ Receita (II, CBS) e estado (ICMS, IBS)   [Correios registram a DIR]
   Gamo ──(após a confirmação do recebimento) ¥ (item + frete − comissão)──▶ Vendedor, pelo Wise
```

**O caminho do pacote**

1. O comprador paga. A Gamo gera a **etiqueta do PRC** e as instruções para o vendedor, em
   inglês e japonês.
2. O vendedor posta no **EMS do correio japonês**, cola as duas etiquetas, preenche a declaração com
   o valor do pedido e informa o código de rastreio na Gamo.
3. **A Gamo envia os dados da remessa aos Correios antes de o pacote chegar:** remetente,
   destinatário com CPF, itens com código fiscal (NCM), valores, tributos pagos e rastreio.
4. Os Correios registram a DIR com os tributos já pagos. O pacote passa pela alfândega sem
   cobrança e é entregue.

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
| Item (¥10.000) | R$ 370,00 |
| Frete EMS, 1 kg (¥5.100) | R$ 188,70 |
| Imposto de importação | R$ … |
| ICMS (SP) | R$ … |
| IBS e CBS | R$ … |
| **Total** | **R$ …** |
| Câmbio usado | ¥1 = R$ 0,0370 (cotação de 26/12, válida por 30 min) |
| Prazo estimado | 3 a 5 semanas |

Valores só de exemplo. As contas e as tabelas ficam no motor de tributos da Etapa 2.

## Decisões que são do Mateus

| # | Decisão | Recomendação |
|---|---|---|
| D1 | Quem pode vender assim | Só vendedores liberados no admin, com documento e conta verificados (a Lei 15.502 exige) |
| D2 | Quem assume a variação do câmbio | A Gamo, com **margem de câmbio** configurável (sugestão: 4%), cotação travada por 30 min e repasse logo depois da confirmação |
| D3 | Cotação | PTAX do Banco Central para o preço. Os tributos usam o câmbio fiscal que os Correios e a Receita informarem (confirmar na Etapa 0) |
| D4 | Tipos de venda no início | Só compra direta. Leilão, oferta e carrinho depois |
| D5 | Tarifa do Wise | Descontada do repasse e mostrada ao vendedor antes de anunciar |
| D6 | Cancelamento depois da postagem | Imposto já repassado aos Correios não volta fácil. Regra: estorno do item e do frete se não chegou ou veio diferente; o imposto segue a regra de restituição dos Correios e da Receita |
| D7 | Abrir antes da certificação? | **Não para o público.** Se quiser testar com esse vendedor antes, mostrar o preço com o imposto **estimado** (60% + ICMS, pago na chegada) e deixar claro que é estimativa. O código da Etapa 2 serve aos dois casos |

## Etapas

### Etapa 0 — Certificação e contratos (Mateus, contador e advogado; sem código)

1. **Contador e advogado:**
   - O CNPJ e a atividade da Gamo servem como plataforma certificada?
   - Adesão ao DTE.
   - Câmbio e IOF ao enviar ienes ao vendedor.
   - Tratamento da comissão.
   - Responsabilidade pelo CDC e pela Lei 15.502.
   - Leitura da Portaria Coana 130/2023 consolidada, principalmente o art. 8º (obrigações nos
     contratos).
2. **Correios (área comercial de importação):**
   - Contrato para o PRC com remessa postal vinda do correio japonês (EMS).
   - Como e quando os dados da remessa precisam chegar (API e formato).
   - Como a Gamo repassa os tributos: por remessa ou consolidado, e em que prazo.
   - Que câmbio é usado no cálculo.
   - Custo do serviço.
   - Perguntar também se existe **empresa intermediária** já integrada que faça essa ponte (a
     portaria prevê isso). Pode encurtar muito o caminho.
3. **Wise:** conta empresa e API na rota real → iene.
4. **Correio japonês:** conferir se o Brasil aceita aparelho com bateria de lítio.
5. **Escrever a política de admissão e monitoramento de vendedores** (exigida no pedido).
6. Pedir a certificação no e-CAC.

O código das Etapas 1 a 3 pode andar em paralelo. As Etapas 4 e 5 dependem do contrato com os
Correios.

### Etapa 1 — Iene como moeda (pequena)
- `Currency` ganha `JPY` (migration). Formatação de preço no site e no app, sem casas decimais.
- Função única `toGatewayMinorUnits(amount, currency)` em toda cobrança e estorno (iene = valor
  inteiro; real, dólar e euro = ×100), com teste.
- Conferir que o preço médio separa o iene das outras moedas.

### Etapa 2 — Motor de tributos e preço com imposto (média)
- Módulo `crossBorderTax` na API, só com funções puras e testadas. Entrada: valor do item, frete,
  seguro, câmbio e UF do comprador. Saída: cada tributo e o total.
  - **Regras configuráveis no admin, nunca fixas no código**, porque mudaram duas vezes em 2026:
    faixas do imposto de importação (0% até US$ 50; 60% − US$ 30 até US$ 3.000; teto de US$ 3.000),
    ICMS por estado e se é calculado "por dentro", alíquotas de IBS e CBS do ano, e a margem de
    câmbio.
  - Cada mudança de regra fica na Auditoria, com a data em que passa a valer.
- `fxQuote`: PTAX do Banco Central com cache, mais a margem.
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
- O checkout trava tudo em `PurchaseIntent`: câmbio, valores em iene e em real, cada tributo, NCM
  e UF. Cobrança, estorno e repasse usam só esses números.
- Tela do checkout com todos os itens que a portaria exige, mais o prazo e uma caixa de "li e
  concordo".
- Comprador sem CPF verificado não compra item internacional (a declaração exige o CPF).
- **Livro-razão separado:** o tributo recebido entra como "tributo a repassar" e nunca soma no
  saldo do vendedor nem na receita da Gamo.

### Etapa 4 — Remessa e envio aos Correios (grande; depende do contrato)
- Depois do pagamento: **etiqueta do PRC em PDF** com instruções ao vendedor (inglês e japonês) e o
  valor exato que ele deve declarar. Declarar um valor diferente é motivo de exclusão do PRC.
- O vendedor informa o código EMS (formato da UPU, ex.: `EJ123456789JP`) e a Gamo valida.
- **Integração com os Correios:** envio dos dados da remessa antes da chegada, retorno da DIR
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

### Etapa 5 — Repasse ao vendedor (média)
- Carteira por moeda: o vendedor internacional tem saldo em iene, sem somar com real.
- Dados bancários japoneses guardados como a chave Pix e mascarados no admin.
- Saque de vendedor fora do Brasil cai no pagamento manual: o admin transfere pelo Wise e registra
  o número da transferência. Automatizar pela API do Wise depois, se a rota for confirmada.
- Conciliação dos tributos: o que foi recebido, o que foi repassado aos Correios e o que ainda
  está pendente.

### Etapa 6 — Obrigações contínuas (Lei 15.502 e PRC)
- Verificação do vendedor estrangeiro (documento e conta de recebimento) antes de liberar.
- Canal de denúncia (reaproveitar a denúncia de anúncio e de usuário que já existe), remoção de
  oferta e suspensão.
- Detecção de subfaturamento (valor muito abaixo do preço médio do catálogo, que já temos) e de
  divisão de pedido para ficar abaixo de US$ 50.
- Relatório periódico para auditoria.

## Riscos
- **Prazo da certificação e do contrato com os Correios:** sem previsão. É o caminho crítico.
- **Volume:** os custos fixos do PRC (contrato, monitoramento, auditoria) para poucos vendedores.
  Uma empresa intermediária já certificada pode ser mais barata do que se certificar sozinho.
- **Exclusão do PRC:** um vendedor que não segue o fluxo derruba o índice da Gamo inteira. Por
  isso a liberação é por vendedor, com suspensão rápida.
- **Divergência de tributo:** se o valor da DIR divergir do cobrado, quem paga a diferença?
  Definir no contrato.
- **LGPD:** o endereço e o CPF do comprador vão para o vendedor no Japão e para os Correios, e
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
