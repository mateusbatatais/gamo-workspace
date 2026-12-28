# Prompt para o Antigravity — Logísticas trocáveis + iene (parte do site, app e admin)

> Copie tudo abaixo da linha e cole no Antigravity.

---

Você vai implementar a parte **de interface** de um trabalho dividido com outra IA (Claude), que
está fazendo a API ao mesmo tempo. Leia antes, nesta ordem:

1. `AGENTS.md` (raiz) e `COMECE-AQUI.md`.
2. `gamo-web/AGENTS.md`, `gamo-app/AGENTS.md` e `gamo-admin/AGENTS.md`.
3. O plano: `docs/planos/2026-12-28-logisticas-liberacao-gradual.md`. Contexto do iene:
   `docs/planos/2026-12-26-vendedor-no-japao.md`, Etapa 1.

## Regras desta divisão (obrigatórias)

- **Você só mexe em `gamo-web`, `gamo-app` e `gamo-admin`.** Não edite nada em `gamo-api` nem nos
  `docs/` da raiz: a outra IA está trabalhando lá agora. Se achar que a API precisa de algo
  diferente do contrato abaixo, **anote no relatório final**, não mude a API.
- A API nova ainda não existe enquanto você trabalha. Programe contra o **contrato abaixo**, e nos
  testes simule (mock) as respostas.
- **Compatibilidade:** o site e o app precisam continuar funcionando com a API de hoje. Campo novo
  na resposta é opcional: se `provider` ou `serviceId` não vier, mande só o que já é mandado hoje.
- Um commit por parte (A, B, C), em cada repositório que a parte tocar. **Sem push.** Nunca use
  `--no-verify`: o commit precisa passar no pre-commit.
- Textos visíveis sempre por i18n (pt e en no web; pt-BR e en no app). Nada de `any`. Chamadas à
  API só pelos hooks em `hooks/` (web e admin) ou pela camada já usada no app
  (`gamo-app/services/api/`).
- Testes do app **nunca** dentro de `gamo-app/app/`. Testes do admin rodam a partir de
  `C:\Users\Mateus\projetos\gamo\gamo-admin` (C maiúsculo; com `c:/` o `vi.mock` falha).
- Antes de terminar cada parte, rode typecheck, lint e testes do repositório tocado.

## Parte A — Iene (JPY) como moeda (web, app, admin)

A API vai aceitar `JPY` em `User.currency` (hoje: `BRL`, `USD`, `EUR`). O iene **não tem
centavos**.

- Inclua `JPY` nos tipos e na formatação:
  - web: `gamo-web/lib/currency.ts` e `gamo-web/types/chat.ts`;
  - app: `gamo-app/utils/currency.ts`, `gamo-app/utils/format.ts`, `gamo-app/types/profile.ts` e
    `gamo-app/types/priceStats.ts`;
  - admin: `gamo-admin/src/hooks/useAdminUserDetail.ts` e `pages/users/detail/OverviewTab.tsx`.
  - Procure outros lugares com `"BRL" | "USD" | "EUR"` ou listas dessas moedas.
- Formato: `¥5.000` em pt e `¥5,000` em en, **sem casas decimais**. Use `Intl.NumberFormat` com
  `currency: "JPY"`, que já usa zero casas.
- Campos de preço: com moeda JPY, **só número inteiro** (sem vírgula decimal). O símbolo do campo
  vira `¥`.
- Escolha de moeda nas Preferências/Conta (web e app): **mostrar JPY só para quem tem
  `country === "JP"`**. O modal de confirmação de moeda (`CurrencyConfirmModal`) precisa funcionar
  com JPY.
- Testes: formatação (pt e en, valor inteiro e grande), campo de preço inteiro com JPY, e opção JPY
  aparecendo só para país JP.

## Parte B — Checkout guarda a empresa de frete e o serviço (web e app)

**Por quê:** a API passa a ter mais de uma empresa de frete (SuperFrete hoje, Melhor Envio e DHL
depois). A etiqueta precisa ser gerada **na mesma empresa e no mesmo serviço** que o comprador
escolheu na cotação. Hoje a API adivinha pelo nome ("sedex" → 2), e isso não funciona mais.

**Contrato da cotação (resposta):** cada opção de frete que vem hoje (`id`, `name`, `price`,
`delivery_time`, `company { name, picture }`…) passa a trazer também:

```ts
provider?: "SUPERFRETE" | "MELHOR_ENVIO" | "DHL";
serviceId?: string; // identificador do serviço NA empresa (ex.: "1", "2", "17")
```

Isso vale para `POST /api/shipping/calculate` e para as cotações por vendedor do carrinho (resposta
de cotação do `order`).

**Contrato do checkout (requisição):** onde hoje se manda `shippingService` (nome) e
`shippingCost`, passe a mandar também:

```ts
shippingProvider?: "SUPERFRETE" | "MELHOR_ENVIO" | "DHL";
shippingServiceId?: string;
```

Os dois vêm da opção escolhida. Se a opção não tiver `provider`/`serviceId` (API antiga), não mande
os campos.

Lugares conhecidos:
- web: `hooks/checkout/useCreatePurchaseIntent.ts`, `useCreateOrderIntent.ts`, `useFeeQuote.ts`,
  `useAuctionCheckout.ts`, `components/organisms/Cart/CartCheckout.tsx` e
  `AuctionCheckoutModal/AuctionCheckoutForm.tsx`;
- app: `app/checkout.tsx`, `app/cart-checkout.tsx` e `services/api/order.ts`.
- Confira se não há outro lugar que manda `shippingService`.

**Na tela:** nada muda para o comprador, exceto mostrar o **nome da transportadora que vem em
`company.name`** (já vem hoje). Não mostre "SuperFrete", "Melhor Envio" nem o código do provedor
para o comprador.

**Tipos:** atualize os tipos da opção de frete (web e app) com os dois campos opcionais.

**Testes:**
- a opção escolhida leva `shippingProvider` e `shippingServiceId` na requisição;
- sem os campos na cotação, a requisição sai igual à de hoje.

Atualize o e2e de checkout do web (`tests/e2e/checkout/checkout.spec.ts`) só se ele conferir o
corpo da requisição.

## Parte C — Admin: card "Logística" em Configurações

No padrão do `gamo-admin/src/pages/settings/WorldAccessCard.tsx` (mesma estrutura, hooks e
estilo). Entra na página `gamo-admin/src/pages/settings/index.tsx`.

**Contrato da API (a outra IA implementa):**

```ts
type ShippingProviderId = "SUPERFRETE" | "MELHOR_ENVIO" | "DHL";
type LogisticsAccess = "off" | "beta" | "all"; // off = só admins; beta = admins + testadores; all = todos

interface LogisticsProvider {
  id: ShippingProviderId;
  scope: "DOMESTIC" | "INTERNATIONAL";
  access: LogisticsAccess;
  testers: { id: number; slug: string; name: string }[];
  credentialConfigured: boolean;  // token presente no servidor (o token nunca vem)
  balance: number | null;         // saldo em R$ quando a empresa é pré-paga; null se não se aplica ou falhou
  isDomesticDefault: boolean;
}

interface ReturnAddress {
  recipientName: string; zipCode: string; street: string; number: string; complement?: string;
  neighborhood: string; city: string; state: string; phone: string;
}

// GET    /api/admin/shipping/logistics
//        -> { domesticDefault: ShippingProviderId; providers: LogisticsProvider[]; returnAddress: ReturnAddress | null }
// PATCH  /api/admin/shipping/logistics/providers/:id   body { access?: LogisticsAccess; testerSlugs?: string[] }
//        -> LogisticsProvider
//        400 { code: "UNKNOWN_SLUGS", slugs: string[] } quando algum apelido não existe
// PUT    /api/admin/shipping/logistics/domestic-default   body { provider: ShippingProviderId }
//        400 se o provedor não é DOMESTIC ou não tem credencial
// PUT    /api/admin/shipping/logistics/return-address     body ReturnAddress -> ReturnAddress
// Ver: ADMIN e SUPER_ADMIN. Alterar: só SUPER_ADMIN (403 para os outros).
```

**Tela:**
- **Um bloco por provedor**, separado em "Nacional" e "Internacional". Cada bloco tem:
  - nome amigável (SuperFrete, Melhor Envio, DHL Express);
  - selo "Credencial configurada" ou "Credencial faltando";
  - saldo, quando houver;
  - seletor de acesso: "Só admins", "Admins + testadores", "Todos";
  - lista de testadores por apelido, com adicionar e remover, igual ao City.
  - Se a API responder `UNKNOWN_SLUGS`, mostre quais apelidos não existem.
- **"Padrão nacional":** escolha entre os provedores nacionais. **Diálogo de confirmação**
  explicando que as novas cotações de quem não está em teste passam a usar esse provedor e que as
  compras em andamento não mudam.
- **Mudar para "Todos":** diálogo de confirmação também.
- **"Endereço da Gamo para devoluções internacionais":** formulário com as validações básicas (CEP
  com 8 dígitos, UF com 2 letras).
- **Admin que não é SUPER_ADMIN:** vê tudo, com os controles desabilitados e o aviso "Só Super
  Admin altera".
- **Testes:** renderização com o mock do GET, PATCH de acesso, erro `UNKNOWN_SLUGS`, confirmação do
  padrão nacional e controles desabilitados para ADMIN.

## Relatório final (me devolva isto)

- Lista de commits por repositório (hash + mensagem).
- O que ficou de fora ou diferente do contrato, e por quê.
- Resultado de typecheck, lint e testes em cada repositório.
- Qualquer coisa que a API precise mudar para a tela funcionar.
