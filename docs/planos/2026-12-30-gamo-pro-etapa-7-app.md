# Plano — Gamo PRO, etapa 7: compra no app e abertura

Data: 2026-12-30. Situação: **aprovada em 2026-12-30; 7.1 (API) e 7.2 (benefícios no app) feitas, sem push**. Tarefa: admin → Tarefas #38.
Plano geral: [2026-12-29-gamo-pro.md](./2026-12-29-gamo-pro.md).

## Resultado esperado

A pessoa assina pelo site **ou** pelo app, e o PRO vale nos dois. Só depois disso o PRO abre para todos.

## Por que precisa vender dentro do app

- **Apple:** assinatura comprada no site só pode liberar função digital no app se também estiver à venda por compra no app (3.1.3(b)).
- **Google:** função digital vendida no app usa a cobrança do Google Play.
- Não vamos pôr no app link nem texto mandando assinar no site. No Brasil a Apple permite, mas exige permissão especial, relatório mensal e iOS 26.5, e a comissão continua.

## Quanto sobra de cada venda (antes de impostos)

| Onde assina | Mensal R$ 9,90 | Anual R$ 99 |
|---|---|---|
| Apple, no programa de pequenas empresas (10% + 5%) | R$ 8,42 | R$ 84,15 |
| Apple, fora do programa (21% + 5%) | R$ 7,33 | R$ 73,26 |
| Google (15%) | R$ 8,42 | R$ 84,15 |

A soma da Apple é conta nossa a partir das duas taxas publicadas. O Google anunciou taxas novas por região; o Brasil não é citado no calendário lido.

## Escolha técnica: RevenueCat

Serviço que fica entre o app e as duas lojas: confere a compra e avisa a nossa API num formato só.

| | RevenueCat (recomendado) | Direto com Apple e Google |
|---|---|---|
| Expo SDK 58 | Compatível, declarado na documentação | Bibliotecas mudaram de repositório em nov/2026; compatibilidade não confirmada |
| Avisos de renovação, recusa e reembolso | Um só, com assinatura e repetição | Dois sistemas diferentes, feitos por nós |
| Custo | Grátis até US$ 2.500 por mês em vendas; depois 1% | Sem mensalidade |
| Contra | Mais um fornecedor, que recebe dado da conta | Mais código que mexe com dinheiro para manter |

- US$ 2.500 por mês equivalem a mais de mil assinantes mensais pelo app.
- O RevenueCat recebe um código aleatório por pessoa. Nunca e-mail, CPF nem o id do Gamo.
- Quem decide se a pessoa é PRO continua sendo `getUserPlan`, na nossa API.

## Regras novas

1. **Preço igual** no site e no app: R$ 9,90 e R$ 99, 30 dias grátis.
2. **Uma assinatura por pessoa.** A tela do app pergunta à API antes de abrir a compra. Quem já assina no site vê "Você já é PRO" e onde gerir. O mesmo no site para quem assinou no app.
3. **A compra fica presa à conta Gamo que comprou.** "Restaurar compra" em outra conta não transfere (opção "Keep with original App User ID").
4. **Cancelar é na loja.** O app abre a tela de assinaturas da Apple ou do Google. O botão de cancelar do admin some para essas assinaturas.
5. **Reembolso é da loja.** Na Apple quem decide é a Apple; a regra de 7 dias continua valendo para o site. Os Termos precisam dizer isso.
6. **Troca entre mensal e anual** é feita pela loja, com as regras dela.
7. **Influencer não assina**, como no site.
8. **Excluir a conta Gamo** não cancela a assinatura da loja. O app avisa e leva para o cancelamento antes de excluir.
9. **Pagamento recusado:** a tolerância é a configurada na loja. A API segue o fim de período que a loja informar, sem somar os nossos 5 dias.
10. **PRO ganho no ranking:** assinante de loja recebe em Saldo Gamo, como hoje.

## O que muda em cada projeto

### API
- Origens novas `APPLE` e `GOOGLE` em `SubscriptionSource`, código aleatório por pessoa e ambiente da compra. Migration.
- Rota de avisos do RevenueCat: confere a assinatura do aviso, ignora repetido e busca a situação atual antes de gravar.
- Rota para o app conferir a compra logo depois de pagar, sem esperar o aviso.
- Rotina diária que confere assinaturas de loja fora de sincronia.
- **Compra de teste em produção só vale para conta marcada como Testador.** O revisor da Apple usa compra de teste no app de produção, então ele precisa de uma conta assim.
- `getMine`, cancelamento, reembolso, resumo e exclusão de conta passam a separar site e loja. Todo ponto que hoje compara com `ASAAS` precisa ser revisto.

### App (exige versão nova nas lojas)
- **Tela dos planos:** preço vindo da loja, duração do período grátis, valor depois dele, renovação automática, como cancelar, Termos, Privacidade, "Restaurar compra" e botão de fechar visível.
- **Tela "Meu Gamo PRO":** economia, uso de IA, situação e gestão.
- **Benefícios:** coroa no avatar, gráficos avançados, vídeo de 60 s, 15 fotos por importação e cotas de IA vindas da API, no lugar dos números fixos "10 por dia" e "5 fotos".
- **Aviso do limite do plano grátis** (`upcoming`).
- `proLimits` só é anunciado pela versão que vende. As antigas seguem com os limites do grátis.
- A tela só aparece para quem pode assinar: equipe e testadores agora, todos na abertura.
- Campeonatos e Arena não têm tela no app hoje. A lista de benefícios do app marca os dois como "no site".
- Os textos de cota das versões antigas saem por OTA, porque o limite mensal do grátis também vale nelas.

### Site
- "Meu Gamo PRO" mostra "assinado pela App Store / Google Play" e como gerir.
- Termos de Uso e Política: compra pelas lojas, reembolso e RevenueCat como fornecedor.
- Página `/features` com o PRO, no dia da abertura.

### Admin
- Coluna "Onde assinou" (site, Apple, Google), filtro e recebido já sem a comissão da loja.

## Como a 7.1 ficou (o que o app precisa saber)

- Antes de abrir a compra: `POST /api/subscriptions/me/store`. Só vende com `canPurchase: true` e entra no RevenueCat com o `appUserId` devolvido.
- Depois de comprar ou restaurar: `POST /api/subscriptions/me/store/sync`, que devolve o mesmo `getMine`. `502 STORE_UNAVAILABLE` = mostrar "em alguns minutos", nunca "falhou".
- Ao abrir a tela, se o RevenueCat diz que há assinatura e a API não, chamar `sync` de novo.
- `getMine().subscription.store` = `APPLE`, `GOOGLE` ou `null` (site): decide para onde vai o "Gerir assinatura".
- Ao sair, excluir a conta ou receber 401: encerrar a sessão do RevenueCat no aparelho, senão o cadastro apagado pode nascer de novo. Testar na 7.5 excluindo pelo site com o app aberto.
- Nunca preencher e-mail, nome ou telefone no RevenueCat.
- Na 7.4, a Política cita o RevenueCat e diz que o período grátis da loja também guarda o código do CPF por 5 anos.
- Produtos: Apple `gamo_pro_monthly` e `gamo_pro_yearly`; Google `gamo_pro` com `monthly` e `yearly`.

## Como a 7.2 ficou

- **Trava das lojas:** `gamo-app/utils/proFeatures.ts` (`PRO_IN_APP`). Coroa, gráficos, item no menu, tela e `proLimits` só existem em desenvolvimento ou com a API do staging. A 7.3 troca essa regra pela do app que vende.
- **Vale para todos, já na próxima OTA:** cotas de IA lidas de `/ai-usage`, com mensagem própria para o limite do mês, e aviso no kit quando a análise não roda. Sem a rota na API, continuam as 5 fotos. Subir a API antes da OTA.
- **Esconder a coroa esconde também os gráficos** dos visitantes, no site e no app (regra na API). O dono continua vendo.
- A tela "Meu Gamo PRO" pausa a gravação de sessão (Clarity).
- Conferido em navegador, com dados de exemplo. **Falta ver em aparelho** (7.5).

## Como a 7.4 ficou

- **Site:** quem assinou pelo app vê em Meu Gamo PRO o plano, a loja e o link "Gerir na loja". Cartão, troca de plano, cancelamento e reembolso só aparecem na assinatura feita no site.
- **Excluir conta no site** avisa que a loja continua cobrando, com o link para cancelar. **O app precisa do mesmo aviso na 7.3.**
- **Admin:** coluna e filtro "Onde assinou", marca "Compra de teste", e recebido e sobra já sem a comissão das lojas.
- **Termos e Política** (pt e en) falam da compra no aplicativo de forma condicional, porque ela ainda não existe. Vale uma leitura de alguém do jurídico antes da 7.7.

## Para ver no final: assinatura por Pix (pedido do Mateus em 2026-12-30)

O recurso se chama Pix Automático: a pessoa autoriza uma vez no banco e as próximas cobranças saem sozinhas. Os dois têm:

| | Asaas (já cobra o cartão no site) | Woovi |
|---|---|---|
| Integração | API documentada; aproveita a nossa | Fornecedor novo no fluxo da assinatura |
| Como a pessoa autoriza | QR Code que paga a primeira cobrança e autoriza | QR Code com ou sem a primeira cobrança, ou aviso no app do banco |
| Novas tentativas | Até 3 em 7 dias, se configurado na criação | Até 3 em 7 dias |
| Exigências | CNPJ ativo há 6 meses, conta aprovada | Não confirmado |
| Preço | Não confirmado | Planos citam 0,80% (mín. R$ 0,50) ou R$ 0,85; falta confirmar se vale para o recorrente |

- **Decidido em 2027-01-02: Woovi.** Ela permite autorizar sem pagar na hora. Plano: [2027-01-02-gamo-pro-pix-automatico-woovi.md](./2027-01-02-gamo-pro-pix-automatico-woovi.md).
- **Ponto que decide:** os 30 dias grátis. O Asaas documenta só a autorização com pagamento na hora; a Woovi tem autorização sem pagamento.
- **Perguntar aos dois:** preço por cobrança recorrente, período grátis e plano anual.
- Vale só para o site. No app, a cobrança é da loja.
- Fontes, lidas em 2026-12-30: [Asaas](https://docs.asaas.com/docs/pix-automatico), [Woovi](https://woovi.com/pix/pix-automatico/).

## Etapas

| Etapa | O que é | Depende de |
|---|---|---|
| 7.0 | Contas e cadastros nas lojas e no RevenueCat | Mateus |
| 7.1 ✅ | API: compra de loja, avisos, travas e conferência diária | Feita em 2026-12-30 |
| 7.2 ✅ | App: benefícios, cotas da API e tela "Meu Gamo PRO" | Feita em 2026-12-30 |
| 7.3 | App: tela dos planos e compra | 7.0 e 7.1 |
| 7.4 ✅ | Site e admin: origem da assinatura, Termos e Privacidade | 7.1 |
| 7.5 | Teste com compra de mentira nas duas lojas, contra o staging | 7.2 a 7.4 |
| 7.6 | Versão nova enviada para revisão, com conta de revisor | 7.5 |
| 7.7 | Abertura para todos | 7.6 aprovada e lista abaixo |

7.1, 7.2 e 7.4 não dependem das lojas.

**Casos do teste 7.5:** assinar mensal e anual; período grátis virando cobrança; recusa e recuperação; cancelar; reembolso; restaurar em celular novo; restaurar em outra conta Gamo; assinar no site e tentar no app, e o contrário; excluir a conta; aviso repetido e fora de ordem.

## Antes de abrir para todos (7.7)

- [ ] Webhook de produção do Asaas: criado pelo Mateus em 2027-01-02; falta ver o primeiro aviso chegar.
- [ ] Teto geral de IA: em revisão (2027-01-02). Gasto de dezembro: cerca de R$ 20 no mês, pico de R$ 1,41 no dia; o preço do Gemini dobrou em janeiro. Proposta: R$ 10 na abertura, 30% para tarefas de fundo, parte reservada a assinantes e mais R$ 5 a cada 30 assinantes.
- [x] Termos e Política: ok do Mateus em 2026-12-31.
- [ ] Chamadas para o PRO no site e no app (hoje só há o item no menu da conta).
- [ ] Data do limite de IA do grátis marcada e avisada com antecedência.
- [ ] Versão nova aprovada nas duas lojas e a maioria das pessoas nela.
- [ ] Total conferido no cartão e no Pix quando o PRO vence entre a cotação e o pagamento.
- [ ] `/lgpd-review` e `/test-coverage-review`.
- [ ] Liberar `ON` na API, que hoje é recusado.
- [ ] `/features`, catálogo de funcionalidades e textos da loja.

## Decisões do Mateus

1. **RevenueCat ou direto?** Decidido: RevenueCat.
2. **Mesmo preço no app e no site?** Decidido: sim.
3. **Período grátis por CPF também no app?** As lojas controlam por conta da loja, não por CPF: quem já usou no site poderia ganhar mais 30 dias no app. Decidido: aceitar. Barrar exige produtos duplicados na Apple, e a trava ainda teria brecha.
4. **As contas de desenvolvedor estão em nome de quem?** Pessoa física ou empresa muda quem recebe e os dados fiscais. **Sem resposta ainda.**

## Fontes

- Apple: [pagamentos no Brasil](https://developer.apple.com/support/payment-options-on-the-app-store-in-brazil/), [regras](https://developer.apple.com/app-store/review/guidelines/), [pequenas empresas](https://developer.apple.com/app-store/small-business-program/), [assinaturas](https://developer.apple.com/app-store/subscriptions/), [envio da primeira assinatura](https://developer.apple.com/help/app-store-connect/manage-submissions-to-app-review/submit-an-in-app-purchase/).
- Google: [pagamentos](https://support.google.com/googleplay/android-developer/answer/9858738), [taxas](https://support.google.com/googleplay/android-developer/answer/112622), [calendário das taxas novas](https://support.google.com/googleplay/android-developer/answer/16954621), [assinaturas](https://support.google.com/googleplay/android-developer/answer/9900533), [ofertas](https://support.google.com/googleplay/android-developer/answer/140504).
- RevenueCat: [Expo](https://www.revenuecat.com/docs/getting-started/installation/expo), [preço](https://www.revenuecat.com/pricing), [avisos](https://www.revenuecat.com/docs/integrations/webhooks), [restaurar](https://www.revenuecat.com/docs/projects/restore-behavior).

**Não confirmado:** as opções de tolerância da Apple (as páginas lidas não batem; ver no App Store Connect) e o texto literal da regra 3.1.3(b), que veio de resumo. Conferir as duas antes da 7.6.
