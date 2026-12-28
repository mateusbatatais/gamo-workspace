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

## O que o Mateus precisa providenciar (em paralelo)
- **Melhor Envio:** conta no sandbox mais o token em `~/.gamo/melhorenvio-sandbox-token` (já está
  na #377). Depois, conta PJ, token no `api.env` e o primeiro saldo por Pix.
- **DHL Express:** pedir a proposta (conta de importação para empresa, Japão → Brasil, Remessa
  Conforme, acesso à API).
- **Endereço da Gamo para devoluções** (pode ser o seu, por enquanto).
