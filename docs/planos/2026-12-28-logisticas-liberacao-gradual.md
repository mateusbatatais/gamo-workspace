# Plano — Logísticas trocáveis com liberação gradual pelo admin

Data: 2026-12-28. Situação: **pronto para começar**. Junta duas frentes que mexem no mesmo lugar:
- **#377:** trocar a SuperFrete pelo Melhor Envio nos envios nacionais, porque a SuperFrete grava
  a Gamo como remetente em toda etiqueta.
- **Venda do Japão:** DHL Express agora; Correios quando forem liberados. Ver
  [2026-12-26-vendedor-no-japao.md](2026-12-26-vendedor-no-japao.md).

## O que o Mateus pediu (2026-12-28)

1. Começar com a DHL e **trocar para os Correios depois**, sem refazer o trabalho.
2. **Ligar e desligar cada logística pelo admin**: só para admins, para admins mais usuários
   escolhidos, ou para todos. Assim dá para testar em produção com calma.
3. **Devolução internacional manual:** o comprador envia o item para um endereço da Gamo no
   Brasil. A compra é finalizada normalmente e o reembolso é feito à mão, fora do admin.

## Situação (2026-12-28)

- **Etapa 1 (API):** `gamo-api` 86a30594 — provedores trocáveis; compra grava empresa e serviço.
- **Etapa 2 (API):** `gamo-api` 5ddfdf9d — módulo `rollout`, `shipping/logistics` (liberação por
  comprador, padrão nacional, endereço de devolução) e rotas `/api/admin/shipping/logistics`.
- **Antigravity:** web ff859cfa + eb8cf6de, app 9547445 + 658ee23, admin 467b854 + c602a6a.
  Revisados por Claude: testes e tipos verdes; contrato batendo.
- Tudo commitado, **sem push**. Com só a SuperFrete integrada, nada muda para ninguém.
- Ficha 226 no catálogo (PLANNED → LIVE no deploy).

Decisões tomadas na Etapa 2:
- "Todos" numa logística nacional = torná-la **padrão nacional** (a API recusa "Todos" fora disso
  e recusa fechar o padrão). Ao trocar o padrão, o anterior volta para "só admins"; para aposentar
  de vez, tirar a credencial dele do `api.env`.
- Falha ao ler a configuração: todo mundo na SuperFrete (nunca derruba o checkout).
- Endereço de devolução completo só para SUPER_ADMIN; ADMIN vê cidade/UF.

Avisos de LGPD para as próximas etapas (revisão de 2026-12-28):
- Ao mostrar o endereço de devolução ao comprador: só dentro de uma devolução internacional
  aprovada e do próprio comprador; usar "Gamo" (razão social) e telefone comercial, não o celular
  pessoal.
- DHL (Etapa 4) recebe nome, endereço e telefone do comprador fora do Brasil: incluir na Política de
  Privacidade (transferência internacional) antes de liberar além dos admins. Melhor Envio entra na
  lista de operadores na Etapa 3.
- Listas de testadores (`shipping.*.user_ids`, e a do City) não são limpas ao excluir conta. Não
  expõe nada (só contas ativas aparecem); decidir se limpa no `anonymizeUser`.

## Respostas diretas

**Dá para começar com a DHL e trocar para os Correios depois?** Sim, sem retrabalho de código. A
DHL entra como um provedor e os Correios entram depois como outro, atrás da mesma interface. Trocar
é mudar uma configuração no admin. Do lado do Remessa Conforme, a certificação lista os couriers e
os Correios contratados pela empresa. Incluir os Correios depois significa mandar o contrato novo à
Receita, sem refazer a certificação.

**Dá para testar em produção só com a equipe?** Sim. O padrão já existe no City (`world_access`:
`off` = só admins, `beta` = admins + lista, `all` = todos; o admin edita em Configurações, sem
deploy). Vamos usar o mesmo modelo por logística.

## Como está hoje (conferido no código)

- `gamo-api/src/modules/shipping/shipping.service.ts` (`shippingService`) é **só SuperFrete**:
  cotação, etiqueta, rastreio, cancelamento e saldo. É chamado em `order.service.ts` (cotação),
  `purchase.service.ts` (etiqueta, cancelamento, etiqueta reversa), `purchase.cron.ts` e
  `purchase.repository.ts` (rastreio) e `shippingBalance.service.ts` (saldo).
- A etiqueta **descobre o serviço pelo nome** gravado na compra (`shippingService`: "sedex" → 2,
  "mini" → 17, senão PAC). Com dois provedores isso quebra.
- A compra **não guarda qual provedor gerou a etiqueta**. Ao trocar de provedor, as compras em
  andamento perderiam o rastreio e o cancelamento.
- Liberação gradual existe em dois formatos: o do City (`world.access.ts`, no banco, editável no
  admin, card `WorldAccessCard.tsx`) e o do WhatsApp (`WHATSAPP_ALLOWED_USER_IDS` no `api.env`,
  exige mexer no servidor). **O do City é o certo para isso.**

## Desenho

### 1. Provedor de frete como peça trocável

Uma interface única em `gamo-api/src/modules/shipping/providers/`:

```ts
interface ShippingProvider {
  id: ShippingProviderId; // "SUPERFRETE" | "MELHOR_ENVIO" | "DHL" | (depois) "CORREIOS_INTL"
  scope: "DOMESTIC" | "INTERNATIONAL";
  quote(input: QuoteInput): Promise<ShippingQuote[]>; // cada cotação leva provider + serviceId
  buyLabel(purchase: LabelPurchase, box: Box, opts?: { reverse?: boolean }): Promise<LabelResult>;
  track(externalId: string): Promise<TrackingResult>;
  cancel(externalId: string): Promise<boolean>;
  balance?(): Promise<number>; // quem é pré-pago (SuperFrete, Melhor Envio)
}
```

- **A SuperFrete atual vira o primeiro provedor**, só movendo o código, sem mudar comportamento.
  Os testes atuais têm que passar sem alteração. Esse é o teste de que a refatoração não quebrou
  nada.
- **Melhor Envio** (#377) e **DHL** são novos provedores. Os Correios internacionais entram depois.
- Uma enum nova `ShippingProvider` na compra e na cotação, mais `shippingServiceId`
  (migration). Compra antiga sem provedor é tratada como SuperFrete.
- **A cotação escolhida pelo comprador leva o provedor e o serviço até a etiqueta.** Nada de
  adivinhar pelo nome. O preço cotado precisa ser o da etiqueta.
- **Rastreio, cancelamento, webhook e etiqueta reversa** usam o provedor **gravado na compra**,
  não o ligado no momento. Desligar uma logística não afeta as compras em andamento.

### 2. Liberação por logística (admin)

Módulo pequeno e genérico, `gamo-api/src/modules/rollout/`, no molde do `world.access.ts`:

- No `SystemSettings`, para cada logística:
  - `shipping.<provider>.access`: `off` (só admins), `beta` (admins + lista) ou `all`;
  - `shipping.<provider>.userIds`: a lista de usuários, guardada por ID (o admin digita o
    apelido, e a API converte, como no City).
- Uma configuração `shipping.domestic.default` diz qual provedor nacional vale para quem não está
  em nenhum teste. Hoje: `SUPERFRETE`.
- Função única: `resolveShippingProvider({ scope, buyerId, sellerId })`.
  - **Nacional:** se o Melhor Envio está liberado para o **comprador**, usa o Melhor Envio. Senão,
    usa o padrão. Decidir pelo comprador porque é ele quem gera a cotação. A equipe testa
    comprando de contas de teste.
  - **Internacional:** o vendedor precisa estar liberado para vender para fora
    (`crossBorderSeller`) **e** a logística internacional precisa estar liberada para o comprador.
    Senão, o item internacional nem aparece como comprável.
- **Interruptor de emergência:** pôr uma logística em `off` tira todo mundo dela na hora (exceto
  admins), só para cotações novas.
- Cada mudança de acesso fica na Auditoria (já é assim no City).
- Reaproveitar o que der do `world.access.ts`: extrair o miolo (modo, lista por ID, conversão
  de apelido) para o módulo `rollout`. **O City não muda nesta etapa.** Migrar o City para o
  módulo novo fica para depois.

### 3. Tela no admin: Configurações → Logística

Um card por provedor, no padrão do `WorldAccessCard.tsx`:

| Campo | O que mostra / faz |
|---|---|
| Situação | Só admins / Admins + testadores / Todos |
| Testadores | lista por apelido (adicionar e remover) |
| Credencial | "configurada" ou "faltando". O token fica **só** no `api.env` e nunca aparece |
| Saldo | quando o provedor é pré-pago (o card de saldo da SuperFrete vira por provedor) |
| Padrão nacional | qual provedor vale para quem não está em teste |

O card de Infraestrutura e o alerta de saldo baixo passam a olhar o provedor nacional padrão (e os
que estiverem em teste).

## Etapas

Cada etapa vira um commit separado e passa nos testes sozinha.

**Etapa 1 — Provedores sem mudar comportamento**
- Interface, a SuperFrete movida para `providers/superfrete.ts` e o `shippingService` delegando a
  ela. Os testes atuais passam como estão.
- Migration: `Purchase.shippingProvider` e `Purchase.shippingServiceId` (o mesmo para
  `PurchaseIntent` e `OrderIntent`, onde a cotação é gravada).
- A cotação passa a devolver o provedor e o serviço; o checkout (web e app) guarda os dois e os
  reenvia. A etiqueta usa o `serviceId` gravado.
- Rastreio, cancelamento e etiqueta reversa leem o provedor da compra.

**Etapa 2 — Liberação e tela no admin**
- Módulo `rollout`, `resolveShippingProvider` e os endpoints do admin.
- Card "Logística" no admin, com testes.
- Com só a SuperFrete cadastrada, nada muda para ninguém. A etapa vai para produção já aqui.

**Etapa 3 — Melhor Envio (#377)**
- Provedor Melhor Envio: cotação e etiqueta em quatro passos (carrinho → compra → gerar →
  imprimir), com o **vendedor como remetente**, `non_commercial: true` e `company_document` quando
  é PJ. Também rastreio por webhook, cancelamento, saldo e `reverse: true`.
- Regras novas da #377: sem CPF ou CNPJ do vendedor não há etiqueta (mensagem clara); remetente e
  destinatário com o mesmo documento são bloqueados.
- Sandbox primeiro, staging com o token do sandbox, e depois **produção em `off`** (só admins). A
  equipe compra de contas de teste e confere o PDF (nome e CPF do vendedor). Depois `beta` com
  alguns vendedores e, por fim, Melhor Envio vira o **padrão nacional**. A SuperFrete fica
  cadastrada até a última compra feita com ela ser concluída.

**Etapa 4 — DHL (internacional)**
- Depende da Etapa 1 do plano do Japão (iene) e da proposta comercial da DHL (conta de
  importação + API).
- Provedor DHL: cotação com prazo, etiqueta com coleta no Japão, rastreio e dados da declaração.
  Sem etiqueta reversa (a devolução é manual, ver abaixo).
- Produção em `off`: a equipe compra do vendedor do Japão. **Enquanto a Gamo não estiver
  certificada, o imposto é cobrado na chegada.** Nos testes internos quem paga é a equipe. Não
  abrir para compradores antes da certificação.

**Etapa 5 — Correios internacional (quando liberar)**
- Novo provedor atrás da mesma interface (EMS do correio japonês + Correios no Remessa Conforme).
- Troca: liga em `off`, testa, passa a ser o internacional padrão. A DHL fica como opção ou é
  desligada.

## Devolução internacional (decisão de 2026-12-28): manual

- **Sem etiqueta reversa automática nem estorno pelo sistema** na venda internacional.
- Na tela da compra internacional, "Preciso devolver" mostra as instruções e o **endereço da Gamo
  no Brasil**. O endereço fica configurado no admin, não fixo no código. O pedido abre uma
  conversa de mediação com a equipe, que já existe.
- O motivo **"Arrependimento (7 dias)" não aparece** na venda internacional. Ficam: defeito,
  diferente do anúncio, item errado e outro.
- A compra **segue até "concluída"** normalmente. O reembolso ao comprador é feito à mão, fora do
  admin (Pix da Gamo).
- **Atenção:** a compra concluída libera o saldo do vendedor. Para não pagar o vendedor e o
  comprador ao mesmo tempo:
  - Devolução aberta em compra internacional **segura o repasse daquela venda**. O fluxo de
    devolução já impede a conclusão automática enquanto há devolução pendente; conferir na
    implementação.
  - Quando a culpa for do vendedor, a equipe lança um **ajuste negativo na carteira dele** (o tipo
    `ADJUSTMENT` já existe) com o valor reembolsado.
- O item que chega ao endereço da Gamo é decidido caso a caso (devolver ao vendedor, revender ou
  doar). Fora do sistema.

## Ao concluir cada etapa (AGENTS.md)
- `/test-coverage-review` em todas.
- `/lgpd-review` nas Etapas 3 e 4: o documento do vendedor passa a ir na etiqueta, e o endereço e
  o CPF do comprador vão para a DHL e para o vendedor no Japão.
- Catálogo de funcionalidades: "Logísticas (admin)" e "Venda internacional" em beta.
- Na #377, marcar o andamento por comentário; ao virar padrão nacional, concluir.

## Divisão do trabalho (2026-12-28)

Divisão **por repositório**, para ninguém mexer no mesmo arquivo:

| Quem | Repositório | O quê |
|---|---|---|
| **Claude** | `gamo-api` | Etapa 1 (provedores, provedor gravado na compra, compatibilidade com app antigo), Etapa 2 (liberação + endpoints do admin), Etapa 3 (Melhor Envio), iene na API (`Currency.JPY`, `toGatewayMinorUnits`, JPY só para país JP) |
| **Antigravity** | `gamo-web`, `gamo-app`, `gamo-admin` | Parte A (iene na tela), Parte B (checkout manda provedor e serviço), Parte C (card "Logística" no admin). Prompt: [2026-12-28-prompt-antigravity-logisticas.md](2026-12-28-prompt-antigravity-logisticas.md) |

O contrato entre as duas partes está no prompt. **App antigo** (sem OTA) não manda o provedor: a
API cai na SuperFrete pelo nome do serviço, como hoje. Claude revisa os commits do Antigravity antes
do push.

## O que o Mateus precisa providenciar

### Para a parte do Claude começar (Etapas 1 e 2)
- Nada. Pode começar agora.

### Para o Melhor Envio (Etapa 3)
1. Criar a conta em https://sandbox.melhorenvio.com.br. Em Configurações → Tokens, gerar um token
   com todas as permissões de frete: carrinho, compra, geração, impressão, cancelamento, rastreio,
   cotação, saldo/transações, webhooks e dados do usuário.
2. Salvar o token em `C:\Users\Mateus\.gamo\melhorenvio-sandbox-token` (só o token, uma linha). Não
   colar no chat.
3. Mais tarde, para produção: conta **PJ** da Gamo em https://melhorenvio.com.br, token no
   `api.env` da VPS (Claude passa o nome da variável) e o primeiro saldo por Pix. O webhook de
   rastreio é cadastrado no painel com o endereço que Claude informar.

### DHL Express (texto pronto para o comercial)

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

### FedEx (segunda cotação)
Mesmo texto, trocando "DHL" por "FedEx" e "MyDHL API" por "FedEx Developer API".

### Correios (para depois, quando a DHL estiver rodando)

> Assunto: Contrato para o Programa Remessa Conforme — importação postal (Japão → Brasil)
>
> Olá, a Gamo (gamo.games) é um marketplace brasileiro e vai pedir a certificação no Programa
> Remessa Conforme. Queremos contratar os Correios como operador das remessas postais vindas do
> Japão (EMS do Japan Post) para compradores pessoa física. Gostaríamos de saber:
> 1. Requisitos e prazo para o contrato de importação no Remessa Conforme.
> 2. Como enviamos os dados antecipados da remessa (API e formato) e como repassamos os tributos
>    recolhidos no checkout.
> 3. Custos do serviço (despacho e outros) e taxa de câmbio usada no cálculo dos tributos.
> 4. Se existe empresa intermediária já integrada que vocês indiquem.

Canal: a área comercial dos Correios (pelo site, "Correios para empresas" → fale com um
consultor).

### Receita Federal (depois do contrato com a DHL)
- Aderir ao **Domicílio Tributário Eletrônico (DTE)** no e-CAC da empresa. É rápido e já pode ser
  feito.
- O pedido de certificação no Remessa Conforme (e-CAC → "Certificação no Programa Remessa
  Conforme") vai com o contrato do courier e a política de admissão de vendedores, que Claude
  escreve.

### Wise
- Abrir a conta **empresa** e perguntar ao suporte se a **API de pagamentos** atende transferências
  em real para conta bancária no Japão (em iene) a partir de uma empresa brasileira.

### Vendedor no Japão (mensagem para ele)
> Vamos preparar a venda internacional. Pode me confirmar: (1) o seu usuário na Gamo; (2) o
> endereço onde a DHL buscaria os pacotes (só a cidade/província por enquanto); (3) que tipo de item
> você quer vender (jogos, consoles, portáteis, controles), porque item com bateria de lítio tem
> regra própria; (4) uma ideia de quantos itens por mês.
>
> Os dados bancários você vai cadastrar depois, direto no app. Não mande por mensagem.

### Endereço da Gamo para devoluções
- Definir o endereço (pode ser o seu, por enquanto) e cadastrar no card "Logística" quando ele
  estiver pronto.
