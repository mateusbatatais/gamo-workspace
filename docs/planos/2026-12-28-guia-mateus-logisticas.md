# Guia do Mateus — o que fazer com DHL, FedEx, Correios, Receita, Wise e Melhor Envio

> 2026-12-28. Complementa `2026-12-28-logisticas-liberacao-gradual.md` (os textos prontos para
> enviar estão no fim daquele arquivo, seção "O que o Mateus precisa providenciar", e repetidos
> aqui onde cabe). Pesquisado nos sites oficiais nesta data; onde não achei a informação oficial,
> está escrito.

## Ordem recomendada

1. **Melhor Envio (sandbox)** — destrava a Etapa 3 do código (frete nacional). 10 minutos.
2. **DTE na Receita** — rápido, e é pré-requisito do Remessa Conforme.
3. **DHL** — abrir a conta de importação e pedir a API. É o que mais demora (dias/semanas).
4. **FedEx** — só como segunda cotação, em paralelo com a DHL.
5. **Wise** — conta empresa (o texto em inglês está abaixo).
6. **Receita: pedido de certificação no Remessa Conforme** — só depois de ter o contrato com a DHL
   na mão (é documento obrigatório). Os documentos escritos (política de vendedores etc.) eu faço.
7. **Correios** — depois que a DHL estiver rodando.

---

## 1. Melhor Envio

O app que você criou (Client ID e Secret) é para **login OAuth**: serve quando um sistema acessa a
conta de *outras* pessoas. Nós só usamos a conta da própria Gamo, então o caminho mais simples é o
**token pessoal** — e é com ele que vou integrar primeiro.

Passo a passo no sandbox (https://sandbox.melhorenvio.com.br):
1. Entrar na conta → menu do usuário → **Integrações** → **Permissões de acesso** (ou "Tokens").
2. **Gerar novo token**. Nome: `gamo-api-sandbox`. Marcar todas as permissões (cotação, carrinho,
   compra, geração, impressão, cancelamento, rastreio, saldo, dados do usuário, webhooks).
3. Copiar o token e salvar num arquivo de uma linha só em
   `C:\Users\Mateus\.gamo\melhorenvio-sandbox-token`. Não precisa colar no chat.
4. No sandbox, adicionar **saldo fictício** (Carteira → Adicionar saldo; no sandbox o pagamento é
   simulado) para conseguir "comprar" etiquetas de teste.

Sobre o Secret que apareceu no print: é do sandbox (sem dinheiro real), mas como ficou no chat,
quando der, clique em **regenerar o secret** nesse app. Não vou gravar ele em lugar nenhum.

Se o painel não mostrar a opção de token, me avise e faço pelo OAuth: aí preciso que você cadastre
no app a URL de callback que eu passar.

---

## 2. Receita Federal — DTE e Remessa Conforme (o "item 7", em detalhe)

### O que é cada coisa
- **DTE (Domicílio Tributário Eletrônico):** a caixa postal oficial da empresa na Receita. Toda
  intimação/aviso chega ali. Desde 2026 várias fontes dizem que virou **obrigatório/automático para
  todo CNPJ** — a página oficial ainda fala em "optar". Na prática: entre e confira se já está
  ativo; se não estiver, faça a opção.
- **Certificação no Programa Remessa Conforme (PRC):** é o pedido formal para a Gamo ser uma
  "empresa de comércio eletrônico certificada". Com ela, o comprador paga os impostos no nosso
  checkout e a mercadoria passa mais rápido na alfândega. Voluntária e gratuita. Prazo de análise:
  a Receita diz "não estimado".

### O que você precisa antes
- **Conta gov.br nível Prata ou Ouro** de quem é responsável pelo CNPJ (sócio/administrador), ou o
  **certificado digital e-CNPJ** da Gamo. Com gov.br do sócio, a empresa aparece em "Alterar
  perfil de acesso" se ele for o responsável no CNPJ.

### Passo A — DTE (pode fazer já)
1. Acessar o e-CAC: https://cav.receita.fazenda.gov.br → entrar com gov.br ou e-CNPJ.
2. Se entrou com o CPF, clicar em **Alterar perfil de acesso** → informar o CNPJ da Gamo.
3. Procurar o serviço **"Domicílio Tributário Eletrônico — DTE"** (na busca do e-CAC ou em
   "Outros" → "Opção pelo Domicílio Tributário Eletrônico").
4. Se já constar como optante: tirar um **print/PDF da tela** — é o comprovante que vai no pedido
   do Remessa Conforme. Se não constar: ler o **Termo de Opção**, aceitar, cadastrar e-mail e
   celular para avisos e salvar o comprovante.
5. Atenção: a Gamo é do Simples Nacional? Se for, existe também o **DTE-SN** (do Simples), que é
   separado. O que o Remessa Conforme pede é o DTE da Receita Federal.

### Passo B — Pedido de certificação (depois do contrato com a DHL)
1. e-CAC → perfil da Gamo → **Meus Processos** (ou "Processos Digitais (e-Processo)").
2. **Solicitar serviço via processo digital**.
3. Área: **Assuntos Aduaneiros** → serviço: **Certificação no Programa Remessa Conforme**.
4. Anexar os documentos, **um arquivo PDF por documento**, classificados pelo tipo. Abrir **um
   processo só**. Documentos exigidos (gov.br, versão de 05/08/2026):

| # | Documento | Quem prepara |
|---|---|---|
| a | Formulário de Requerimento (Anexo I da Portaria Coana 130/2023) | Eu preencho, você assina |
| b | Contrato com a ECT (Correios) **ou** com courier (DHL) | Você, com a DHL |
| c | Modelo da página eletrônica (prints do checkout mostrando tributos) | Eu, quando a tela existir |
| d | Modelo da etiqueta com a marca do PRC | Eu, a partir do manual da marca |
| e | Programa de conformidade tributária/aduaneira e combate a descaminho, contrabando e falsificação | Eu escrevo, você revisa |
| f | Política de admissão e monitoramento de vendedores | Eu escrevo, você revisa |
| g | Comprovante de adesão ao DTE (empresa nacional) | Você (Passo A) |

5. Acompanhar em **Meus Processos** → "Processo em que sou o interessado principal", ou no app
   **e-Processo** (celular). O resultado chega em **Minhas Mensagens (Caixa Postal)** e sai um
   **ADE no Diário Oficial**.
6. Dúvida para a Receita: "Fale Conosco" em https://servicos.receitafederal.gov.br/servico/receita-atende/
   (há também o manual "Passo a Passo — Solicitação de Certificação via eProcesso" no site da
   Receita).

---

## 3. DHL Express

### O que é preciso entender
- Para usar a **API da DHL** (cotação, etiqueta, coleta, rastreio), é obrigatório ter uma **conta
  DHL Express** (número de 9 dígitos). Sem conta, o portal de desenvolvedor não libera produção.
- No nosso caso a conta é **de importação**: a Gamo, no Brasil, paga o frete; a DHL **busca o
  pacote na casa do vendedor no Japão** e entrega ao comprador no Brasil. O vendedor não paga nada
  e não precisa ter conta.
- A API se chama **MyDHL API** (DHL Express). Ambiente de teste:
  `https://express.api.dhl.com/mydhlapi/test`; produção: `https://express.api.dhl.com/mydhlapi`.
  Autenticação: chave (API key) + segredo.

### Passo A — Abrir a conta (comercial)
1. Site: https://www.dhl.com/br-pt/home/express.html → **"Abra uma conta"** / **"Solicitar uma
   conta"** (formulário para empresas; pede CNPJ, endereço, contato, volume estimado).
2. No campo de observações (ou quando o comercial ligar), colar o **texto pronto** abaixo. O ponto
   central: dizer que é **conta de importação com coleta no Japão** e que a empresa vai entrar no
   **Remessa Conforme** usando a DHL como courier.
3. O comercial vai mandar a **tabela de preços** e o **contrato**. Antes de assinar, me mande o
   contrato (PDF) que eu confiro se tem o que a Portaria exige (envio antecipado dos dados e repasse
   dos tributos). Esse contrato é o documento "b" da Receita.

Texto pronto:

> Assunto: Conta de importação DHL Express — envios Japão → Brasil (marketplace, Remessa Conforme)
>
> Olá, sou da Gamo (gamo.games), marketplace brasileiro de games colecionáveis. Vamos começar a
> intermediar vendas de vendedores pessoa física no Japão para compradores pessoa física no Brasil
> e queremos a DHL Express como transportadora. Gostaríamos de saber:
> 1. Abertura de **conta de importação** em nome da nossa empresa no Brasil, com o frete faturado
>    em reais, e **coleta no endereço do vendedor no Japão**.
> 2. **Tabela de preços** Japão → Brasil por faixa de peso (0,5 kg a 5 kg), prazo porta a porta e
>    custo do seguro.
> 3. Se a DHL atua como **courier contratado de empresa certificada no Programa Remessa
>    Conforme**: como enviamos os dados da remessa antes da chegada, como repassamos os tributos
>    recolhidos no checkout e quais obrigações entram no contrato (art. 8º, I, da Portaria Coana
>    130/2023).
> 4. Acesso à **API** (MyDHL API em developer.dhl.com) para cotação, etiqueta, agendamento de
>    coleta e rastreio.
> 5. Como funciona o envio de volta (Brasil → Japão), caso precise.
>
> Volume inicial pequeno (piloto com um vendedor), com crescimento previsto.

### Passo B — Acesso à API (técnico; pode fazer junto com o Passo A)
1. Criar usuário em https://developer.dhl.com → **Sign up** (e-mail da Gamo, não pessoal).
2. Menu **My Apps** → **+ Create App**. Nome: `Gamo`. Em APIs, escolher **"MyDHL API (DHL
   Express)"**. Salvar.
3. A DHL libera primeiro o **ambiente de teste**. Em alguns casos a chave aparece na hora em "My
   Apps → Gamo → Show key"; em outros a equipe da DHL Express manda o usuário/senha de teste por
   e-mail (pode pedir o número da conta).
4. Salvar a chave e o segredo em `C:\Users\Mateus\.gamo\dhl-test-key` e
   `C:\Users\Mateus\.gamo\dhl-test-secret` (uma linha cada). Com isso eu faço e testo a
   integração.
5. Quando a conta de importação existir e eu terminar os testes: no mesmo app, **Request
   Production Access**. A DHL pode pedir amostras de etiqueta antes de liberar. As chaves de
   produção vão só para o `api.env` da VPS.

---

## 4. FedEx (segunda cotação, opcional)

Só para comparar preço com a DHL. Não precisa fazer a parte técnica se a DHL fechar.

1. **Conta:** https://www.fedex.com/pt-br → **Abrir conta** (empresa). Pedir também **conta de
   importação** com coleta no Japão. Mande o mesmo texto da DHL trocando "DHL" por "FedEx" e
   "MyDHL API" por "FedEx Developer API".
2. **API (só se for usar):** https://developer.fedex.com → criar usuário FedEx → **My Projects** →
   **Create API Project** → escolher **Rate**, **Ship**, **Track** e **Pickup** → ligar ao número
   da conta (9 dígitos) → recebe chaves de teste.
3. Diferença da DHL: para a **Ship API** a FedEx exige **certificação de etiquetas** (mandar
   etiquetas de teste para análise) antes de liberar as chaves de produção. Leva alguns dias.

---

## 5. Correios (depois)

Não achei página dos Correios específica para plataforma no Remessa Conforme (a antiga dá 404).
O que existe:
- O contrato que interessa se chama **"Termo de Condições de Prestação dos Serviços Internacionais
  de Importação"** (está publicado em correios.com.br → Enviar → Precisa de ajuda → Contrate os
  Correios). Ele já prevê que a empresa contratante informe se está no Remessa Conforme. Foi esse
  tipo de contrato que a Shein assinou em 2023.
- **Onde ir:** https://www.correios.com.br → **Enviar** → **Precisa de ajuda?** → **Contrate os
  Correios**. Com CNPJ, cadastra a empresa no **Meu Correios** e contrata online pelo **Correios
  Fácil**, ou vai a uma agência. Depois de ter o contrato básico, peça ao **gerente comercial** que
  o contrato traz (ou na agência) o **contrato de importação** para o Remessa Conforme, usando o
  texto pronto:

> Assunto: Contrato para o Programa Remessa Conforme — importação postal (Japão → Brasil)
>
> Olá, a Gamo (gamo.games) é um marketplace brasileiro e vai pedir a certificação no Programa
> Remessa Conforme. Queremos contratar os Correios como operador das remessas postais vindas do
> Japão (EMS do Japan Post) para compradores pessoa física. Gostaríamos de saber:
> 1. Requisitos e prazo para o contrato de importação no Remessa Conforme (Termo de Condições de
>    Prestação dos Serviços Internacionais de Importação).
> 2. Como enviamos os dados antecipados da remessa (API e formato) e como repassamos os tributos
>    recolhidos no checkout.
> 3. Custos do serviço (despacho e outros) e taxa de câmbio usada no cálculo dos tributos.
> 4. Se existe empresa intermediária já integrada que vocês indiquem.

Quando a Receita certificar a Gamo com a DHL, trocar ou somar os Correios é um aditamento: manda o
novo contrato no mesmo processo.

---

## 6. Wise — resposta em inglês

> **Antes de pagar os R$ 250 (conferido em 2026-12-28 nas páginas da Wise):**
> - A taxa existe: **R$ 250, uma vez só, por Pix**, sem mensalidade. Se a Wise não conseguir
>   verificar a empresa, devolve.
> - **Trava:** a ajuda da Wise para empresa brasileira diz "There can only be 1 owner that owns
>   100% of the company" e que o dono precisa ser o mesmo da conta pessoal. A Gamo tem dois sócios,
>   então pela regra escrita **não seria aceita**.
> - Pagamento em lote ("Send Batch payments") **não está disponível** para conta brasileira, e não
>   achei confirmação de envio em iene para banco no Japão nem da API de pagamentos para o Brasil.
> - Por isso: **não pague ainda.** Mande ao suporte da Wise as 3 perguntas abaixo e só pague se as
>   três respostas forem "sim".
>
> Texto para o suporte (inglês):
> "Hi! Our company is a Brazilian LTDA with two partners (50/50). Before paying the account fee, we
> need to confirm: (1) Can a Brazilian company with two partners open a Wise Business account?
> (2) Can we send JPY from our BRL balance to individuals' bank accounts in Japan? (3) Is the Wise
> API (transfers/payouts) available for Brazilian business accounts, so we can automate these
> payments? Thank you!"
>
> Se a Wise não atender, as alternativas para pagar o vendedor em iene são o câmbio de remessa do
> próprio banco da Gamo ou empresas de remessa para empresas (ex.: Remessa Online/Ebanx). Eu
> pesquiso as opções quando chegarmos nessa etapa (repasse é a Etapa 5).


Campo "Tell us what your business does":

> Gamo (gamo.games) is a Brazilian online marketplace for collectible video games, consoles and
> accessories, available on web and mobile apps. We do not sell our own inventory: individual
> collectors list their items, buyers pay through our platform, and we release the payment to the
> seller after the buyer confirms delivery, keeping a commission of each sale. We also offer
> collection management, a community feed and online auctions.
>
> How we operate: buyers pay us in Brazilian reais by card or Pix. We hold the funds until the
> order is delivered, then pay out to the seller's bank account. Shipping labels are bought by us
> from carriers and the tax due on imports is collected at checkout under Brazil's "Remessa
> Conforme" program.
>
> Where our suppliers and customers are: our buyers are individuals in Brazil. Most sellers are
> individuals in Brazil; we are starting cross-border sales with sellers based in Japan, who will
> receive their payouts in Japanese yen to their bank accounts in Japan. That is why we need
> Wise: to send JPY payouts to Japanese bank accounts. Our carriers include DHL Express and
> Brazilian domestic carriers.

Se perguntarem volume: comece dizendo "pilot with one seller, expected under USD 2,000 per month in
the first months".

---

## 7. Mensagem para o vendedor no Japão

> Vamos preparar a venda internacional. Pode me confirmar: (1) o seu usuário na Gamo; (2) o
> endereço onde a DHL buscaria os pacotes (só a cidade/província por enquanto); (3) que tipo de item
> você quer vender (jogos, consoles, portáteis, controles), porque item com bateria de lítio tem
> regra própria; (4) uma ideia de quantos itens por mês.
>
> Os dados bancários você vai cadastrar depois, direto no app. Não mande por mensagem.

---

## Fontes consultadas
- Receita, serviço oficial: https://www.gov.br/pt-br/servicos/obter-certificacao-no-programa-remessa-conforme-da-receita-federal
- Receita, DTE: https://www.gov.br/pt-br/servicos/optar-pelo-domicilio-tributario-eletronico
- Correios, contratar: https://www.correios.com.br/enviar/precisa-de-ajuda/contrate-os-correios/
- Correios, termo de importação: https://www.correios.com.br/enviar/precisa-de-ajuda/arquivos/contratos-formalizados-a-partir-de-marco-de-2020/termo-de-condicoes-de-prestacao-dos-servicos-internacionais-de-importacao
- DHL: https://developer.dhl.com (MyDHL API)
- FedEx: https://developer.fedex.com
