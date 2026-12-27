# Plano — Vendedor no Japão vendendo para compradores no Brasil

Data: 2026-12-26. Situação: **rascunho para decisão** (nada implementado). Origem: um usuário que mora
no Japão quer vender na Gamo, com o preço em iene, para compradores no Brasil, e receber sem
converter nada ele mesmo.

## Resumo em 5 linhas

1. **O vendedor anuncia em iene e recebe em iene. O comprador vê e paga em real** (Pix ou cartão,
   como hoje). A Gamo converte uma vez só, no checkout, pela cotação do dia mais uma margem.
2. **Não dá para usar o Stripe Connect com a conta dele.** O Stripe não repassa dinheiro de uma
   plataforma brasileira para uma conta no Japão. O PayPal Payouts do Brasil também é só nacional.
   O repasse em iene sai da Gamo, pelo Wise (no começo o admin faz à mão).
3. **O comprador paga o imposto de importação ao receber**: hoje são 60% mais ICMS, porque a Gamo
   não está no Remessa Conforme. O checkout precisa mostrar essa estimativa antes do pagamento.
4. **Antes de programar, falar com o contador** (câmbio, IOF, responsabilidade da Gamo, Lei
   15.502/2026) e confirmar com o Wise que a rota real → iene funciona para empresa.
5. **Piloto só para vendedores liberados pelo admin**, compra direta apenas (sem leilão, oferta ou
   carrinho), com prazos maiores e repasse só depois que o comprador confirmar o recebimento.

## O que existe hoje (conferido no código em 2026-12-26)

| Ponto | Hoje | Onde |
|---|---|---|
| País do usuário | `User.country` livre; fora do BR, sem CPF e endereço livre | `user.service.ts` |
| Moedas | Só `BRL`, `USD` e `EUR`; preço sempre na moeda do dono, **sem conversão em lugar nenhum** | `prisma/schema.prisma:66`, `currency.service.ts` |
| Compra entre países | **Bloqueada** (`CROSS_COUNTRY_PURCHASE_NOT_ALLOWED`) em 5 pontos | `user/country.service.ts`; chamadas em `purchase.service.ts:1330, 6816, 7013`, `offer.service.ts:840`, `order.service.ts:325` |
| Gateway fora do BR | Sempre o Stripe **da Gamo**, cobrando na moeda do vendedor | `getActiveCardGateway(sellerCountry)` |
| Valor enviado ao Stripe | Sempre em centavos (`amountInCents`). **Errado para iene**, que não tem centavos: ¥5.000 viraria ¥500.000 | `purchase.service.ts:775` |
| Saque | Carteira em real, **só por Pix** | `wallet.service.ts:382` |
| Crédito Gamo | Bloqueado fora do BR | `wallet.service.ts:1002` |
| Frete | SuperFrete/Correios, só nacional. `DeliveryType` = `SHIPPING`, `IN_PERSON`, `COURIER` | `shipping.service.ts` |

## O que a pesquisa mostrou (dezembro de 2026)

**Repasse ao vendedor**
- **Stripe Connect:** o repasse para outro país só funciona entre plataformas e contas nos EUA, no
  Reino Unido, na Europa (EEE), no Canadá e na Suíça. Nos outros casos, a plataforma e o vendedor
  precisam estar na mesma região. Brasil → Japão está fora. O Global Payouts do Stripe também só
  atende plataformas dos EUA e do Reino Unido.
- **PayPal Payouts (conta do Brasil):** só paga em real, para contas no Brasil. Não serve.
- **Wise:** transferência real → iene para banco japonês funciona e costuma chegar no mesmo dia.
  Falta confirmar com o Wise duas coisas: se a **API de pagamentos para empresa** atende essa rota
  a partir de uma empresa brasileira, e se exige contrato corporativo. Até lá, o admin faz o
  repasse à mão pelo painel do Wise.

**Imposto do comprador** (confirmar com o contador, porque as regras mudaram duas vezes em 2026)
- A Gamo **não é certificada no Remessa Conforme**. Para compra de site não certificado, a pessoa
  física paga **60% de imposto de importação sobre qualquer valor**, mais **ICMS de 17% a 20%**,
  conforme o estado. Paga ao receber, pelos Correios ("Minhas Importações"), com a taxa de despacho
  postal.
- Só em site certificado vale alíquota zero até US$ 50 (desde 12/05/2026) e 60% com desconto de
  US$ 30 entre US$ 50 e US$ 3.000.
- A **Lei 15.502/2026** (em vigor desde 10/09/2026) autoriza o Ministério da Fazenda a baixar essa
  faixa para 30%, mas depende de portaria, e não achei portaria publicada. Segundo as notícias, a
  lei também **cria deveres para plataformas**. Precisa de leitura jurídica antes de abrir a venda.

**Envio do Japão**
- Pelo Japan Post (EMS ou pacote registrado), com código de rastreio internacional (ex.:
  `EJ123456789JP`), que também aparece no rastreio dos Correios depois que o pacote chega.
- **Bateria de lítio:** aparelho com bateria embutida (portáteis, controles sem fio) só pode ir
  para alguns países, com limite de quantidade. A página por país do Japan Post só existe em
  japonês: conferir se o Brasil está na lista. Carregador portátil (power bank) é proibido.
  Cartucho, disco e console de mesa sem bateria não têm essa restrição.
- A declaração de alfândega precisa ter o valor real. Declarar como "presente" ou com valor menor é
  irregular, e a Gamo não pode orientar isso.

## Decisões que são do Mateus (antes de qualquer código)

| # | Decisão | Recomendação |
|---|---|---|
| D1 | Abrir para quem? | Piloto **só com vendedores liberados no admin** (campo novo, como o nível de confiança) e, no começo, só esse usuário |
| D2 | Em que moeda o comprador paga? | **Em real**, com Pix e cartão como hoje. Cobrar em iene no cartão tira o Pix e faz o comprador pagar IOF de cartão internacional |
| D3 | Quem assume a variação do câmbio? | A Gamo, com uma **margem de câmbio** na cotação (sugestão: 4%) e repasse logo depois da confirmação. O vendedor recebe exatamente os ienes que pediu, menos a comissão |
| D4 | Cotação usada | **PTAX do Banco Central** (API oficial e grátis), travada por 30 minutos no checkout |
| D5 | Quem paga a tarifa do Wise? | Descontada do repasse e mostrada ao vendedor antes de ele anunciar, ou embutida na comissão dele |
| D6 | Quais tipos de venda no piloto? | Só **compra direta**. Leilão, oferta e carrinho com vários vendedores ficam para depois |
| D7 | Devolução | Só por "não chegou" ou "veio diferente do anúncio". Nesses casos, o estorno sai da reserva da compra, antes do repasse. Devolver o item ao Japão custa caro: decidir se o vendedor paga ou se o item fica com o comprador |
| D8 | Remessa Conforme | **Fora do piloto.** Rever se o volume crescer: com a certificação, o imposto é cobrado no checkout e o comprador sabe o custo total |

## Riscos a validar com o contador ou o advogado (Etapa 0)

- **Câmbio e IOF:** a Gamo recebe real de um brasileiro e envia ienes para o exterior. Que tipo de
  operação é essa, qual IOF incide e como registrar? A comissão da Gamo vira receita de exportação
  de serviço?
- **Papel da Gamo:** os deveres que a Lei 15.502/2026 cria para plataformas valem para um
  marketplace brasileiro que intermedeia uma venda do exterior entre pessoas físicas? E o Código de
  Defesa do Consumidor?
- **LGPD:** o endereço do comprador vai para alguém no Japão. Isso é transferência internacional de
  dado pessoal (art. 33): precisa constar na política de privacidade e ser avisado no checkout. Os
  dados bancários japoneses do vendedor também são dado pessoal. Rodar `/lgpd-review` nas Etapas 2
  e 4.

## Etapas

### Etapa 0 — Sem código (Mateus)
- Contador e advogado: os riscos acima.
- Wise: abrir a conta empresa (se ainda não houver) e perguntar sobre a API na rota real → iene.
- Conferir no Japan Post se o Brasil aceita aparelho com bateria de lítio.
- Fechar as decisões D1 a D8.

### Etapa 1 — Iene como moeda (pequena)
- `Currency` ganha `JPY` (migration). Formatação de preço no site e no app (`¥5.000`, sem casas
  decimais), inclusive nos campos de preço e no modal de confirmação de moeda.
- **Moeda sem centavos:** uma função única `toGatewayMinorUnits(amount, currency)` (iene = valor
  inteiro, real/dólar/euro = ×100) em todo lugar que monta valor para gateway ou estorno. Teste para
  os dois casos.
- O preço médio já separa as séries por moeda: só conferir que o iene entra sem quebrar nada.
- Sozinha, esta etapa já permite vender em iene para quem mora no Japão.

### Etapa 2 — Compra do Brasil com cotação no checkout (média)
- `User.crossBorderSeller` (booleano, editável só por SUPER_ADMIN, aparece na Auditoria).
- `assertSameCountryTransaction` passa a liberar **comprador BR + vendedor liberado + compra
  direta**. Oferta, leilão e carrinho continuam bloqueados (D6).
- Anúncio internacional: o vendedor informa o **frete para o Brasil em iene** (valor fixo dele) e
  o prazo de envio. Itens com bateria de lítio ficam bloqueados se a Etapa 0 disser que o Brasil
  não aceita.
- Cotação: serviço `fxQuote` (PTAX do Banco Central com cache de algumas horas, margem configurável
  em `SystemSettings`). O checkout trava a cotação em `PurchaseIntent` (`fxRate`, `fxQuotedAt`,
  valor em iene e valor em real). A partir daí, a cobrança, a comissão e o estorno usam esses
  números, nunca uma cotação nova.
- **O que o comprador vê antes de pagar:** "Item enviado do Japão", o preço em real com o valor em
  iene ao lado, o prazo estimado (3 a 6 semanas com a alfândega) e a **estimativa do imposto na
  entrega** (60% + ICMS do estado dele, com aviso de que quem calcula é a Receita). Ele marca uma
  caixa confirmando que leu. Selo "🌍 Enviado do Japão" no anúncio e na busca.
- Esta é a única quebra da regra "sem conversão em lugar nenhum": a conversão acontece só aqui e
  fica registrada na compra. A vitrine continua mostrando o preço na moeda do dono, com o valor
  aproximado em real ao lado, só como informação.

### Etapa 3 — Envio, prazos e mediação (média)
- Código de rastreio internacional aceito no "marcar como enviado" (formato da UPU). Rastreio pelo
  link dos Correios ou do Japan Post, ou por um agregador (17track), se o automático for necessário.
- Prazos próprios para compra internacional: prazo de envio maior, confirmação automática bem mais
  longa (ex.: 60 dias após o envio) e lembretes ajustados.
- Estado "retido na alfândega / aguardando imposto": o comprador avisa pelo pedido e o prazo pausa.
- Imposto não pago e pacote devolvido ao Japão: regra definida em D7.

### Etapa 4 — Repasse em iene (média)
- Carteira na moeda do vendedor: os lançamentos da compra internacional ficam em iene (o valor
  travado na Etapa 2) e o saldo é mostrado por moeda. Nada de somar real com iene.
- Dados para receber no Japão (banco, agência, tipo e número da conta, nome em katakana),
  guardados como a chave Pix e mascarados no admin. `/lgpd-review` obrigatório.
- O saque de vendedor fora do BR **cai sempre no pagamento manual**: o admin faz a transferência no
  Wise e clica em "Pagar", informando o número da transferência. Só automatizar pela API do Wise se
  a Etapa 0 confirmar que a rota existe e se o volume justificar.
- Cartão de infraestrutura e central de avisos do admin: alerta de saque internacional parado.

### Etapa 5 — Depois do piloto (não planejada)
Oferta, leilão e carrinho; outros países; Remessa Conforme com imposto cobrado no checkout; frete
calculado pela API do Japan Post ou de um agregador.

## Ao concluir cada etapa (AGENTS.md)
- `/test-coverage-review` (Etapas 1 a 4) e `/lgpd-review` (Etapas 2 e 4).
- Ficha no catálogo de funcionalidades ("Venda internacional", situação beta) e pendências no admin
  → Tarefas.
- A página `/features` do gamo-web **não** entra enquanto for piloto por convite.

## Fontes
- Stripe — [Connect cross-border payouts](https://docs.stripe.com/connect/cross-border-payouts.md), [Account capabilities](https://docs.stripe.com/connect/account-capabilities)
- PayPal — [Payouts: países e recursos](https://developer.paypal.com/docs/payouts/standard/reference/country-feature/), [Termos do Payouts (BR)](https://www.paypal.com/br/legalhub/paypal/paypal-payouts-agreement?locale.x=en_BR)
- Wise — [Enviar dinheiro para o Japão](https://wise.com/br/send-money/send-money-to-japan), [Payouts para empresas](https://wise.com/br/business/payouts), [Enterprise payouts (API)](https://docs.wise.com/guides/product/send-money/use-cases/enterprise-payouts)
- Receita Federal — [Perguntas e respostas: remessas](https://www.gov.br/receitafederal/pt-br/assuntos/aduana-e-comercio-exterior/manuais/remessas-postal-e-expressa/topicos/Perguntas_e_Respostas)
- Lei 15.502/2026 — [Fecomércio RS](https://www.fecomercio-rs.org.br/noticiadetalhe/2026/09/14/lei-n-155022026-altera-tributacao-das-remessas-internacionais-de-pequeno-valor/20d26f02-463f-4006-845e-992bf177c882), [Atlas Público](https://atlaspublico.com.br/noticias/presidente-sanciona-lei-que-muda-tributacao-de-remessas-86904), [Leles Magalhães Advogados](https://lelesmagalhaes.com/lei-15502-2026-imposto-importacao-remessas-internacionais/)
- Japan Post — [Restrições do correio internacional](https://www.post.japanpost.jp/int/use/restriction/index_pt.html), [Lista de itens restritos (PDF)](https://www.post.japanpost.jp/int/use/restriction/restriction02_en.pdf)
