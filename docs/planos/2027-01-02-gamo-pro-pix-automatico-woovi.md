# Plano — Gamo PRO por Pix Automático (Woovi)

Data: 2027-01-02. Situação: **plano, nada implementado**. Tarefa: admin → Tarefas #38.
Decisão do Mateus: usar a **Woovi**, que já faz o Pix das compras. O cartão continua no Asaas.
Plano geral: [2026-12-29-gamo-pro.md](./2026-12-29-gamo-pro.md).

## Resultado esperado

Na página dos planos do site, a pessoa escolhe **Cartão** ou **Pix**. No Pix, lê um QR Code, autoriza uma vez no banco e as cobranças seguintes saem sozinhas. Os 30 dias grátis continuam, sem pagar nada na hora. O PRO vale no site e no app.

## O que a Woovi oferece (documentação lida em 2027-01-02)

| Ponto | O que diz |
|---|---|
| Criar | `POST /api/v1/subscriptions`, `type: PIX_RECURRING`, `frequency: MONTHLY` ou `ANNUALLY` |
| 30 dias grátis | `journey: ONLY_RECURRENCY` com `dayGenerateCharge` em data completa; mínimo de 3 dias à frente |
| Cobrar na hora | `journey: PAYMENT_ON_APPROVAL`; `dayGenerateCharge` é hoje |
| Cobrança seguinte | Criada 4 dias antes da data |
| Recusa | `retryPolicy: THREE_RETRIES_7_DAYS`, até 3 novas tentativas em 7 dias |
| Cancelar | `PUT /api/v1/subscriptions/{id}/cancel` |
| Mudar valor | `PUT /api/v1/subscriptions/{id}/value`, só se criada com `minimumValue` |
| Mudar frequência | Não encontrado |
| Dados da pessoa | Endereço completo, além de nome e CPF |
| Teste | Ambiente próprio, com rotas para simular aprovação, cobrança e pagamento. Não há rota para simular recusa |

## Regras

1. **Só vira PRO com a autorização confirmada** (`PIX_AUTOMATIC_APPROVED`). Pagamento da primeira parcela sozinho não prova a autorização: os dois avisos chegam em qualquer ordem, e a parcela pode ser paga com a autorização recusada. Nesse caso a pessoa recebe o período que pagou, sem renovação, e é avisada.
2. **Com período grátis ou dias de PRO sobrando:** `ONLY_RECURRENCY`. **Sem:** `PAYMENT_ON_APPROVAL`. Se a cobrança cairia amanhã ou depois de amanhã, passa para o terceiro dia, com acesso até lá.
3. **Desistir do QR Code não prende ninguém.** O pedido aguardando autorização é descartado se a pessoa escolher cartão ou gerar outro. Hoje, um pedido sem resposta bloqueia novas tentativas: isso não serve para o Pix.
4. **O período grátis do CPF só é gasto quando a autorização é aprovada.**
5. **Tolerância:** 7 dias no Pix, para cobrir as tentativas do banco (5 no cartão).
6. **Trocar entre mensal e anual, ou entre cartão e Pix:** exige nova autorização, que começa no fim do período atual. A antiga só é cancelada depois que a nova é aprovada.
7. **Autorização cancelada no banco:** para de renovar e vale até o fim do período pago, como no cancelamento pelo site.
8. **Desistência em 7 dias:** devolve por Pix. Sem saldo na Woovi, ou se a devolução falhar, a equipe é avisada.
9. **Endereço incompleto:** preenchido ali mesmo, na janela de assinar, com busca pelo CEP.

## O que muda em cada projeto

### API
- `WOOVI` em `SubscriptionSource` e um grupo "assinou no site" (Asaas + Woovi). Revisar todo ponto que hoje compara com `ASAAS`: `subscription.billing.*`, `subscription.admin.*`, `subscription.store.service.ts`, `subscription.repository.ts` e `subscription.plans.ts`. Migration.
- Situação própria para "aguardando autorização", com QR Code e validade, separada do `INCOMPLETE` do cartão.
- `infra/wooviSubscriptions.ts`: criar, consultar, listar parcelas e cancelar.
- `POST /api/subscriptions/webhook-pix`, em `RAW_BODY_WEBHOOK_PATHS`, com a assinatura que `infra/woovi.ts` já confere. O aviso só dispara a consulta: a situação gravada é a lida na Woovi. Aviso repetido não muda nada.
- Rotina de hora em hora: confere pedidos sem resposta, vencidas, canceladas e devoluções também na Woovi.

### Site
- Escolha Cartão ou Pix na janela de assinar; QR Code, copia e cola e espera da confirmação na mesma tela.
- "Meu Gamo PRO": "Pix Automático" no lugar do cartão, sem "trocar cartão"; troca para cartão; aviso de cobrança recusada.
- Termos e Política (pt e en): Pix Automático, 7 dias de tolerância e endereço enviado à Woovi.

### Admin e e-mails
- "Site (Pix)" na coluna e no filtro "Onde assinou"; taxa da Woovi no Resumo.
- E-mails que falam em cartão ganham a versão do Pix.

### App
- Nada para comprar. Quem assinou por Pix vê o PRO e "Assinado pelo site".

## Etapas

| Etapa | O que é | Depende de |
|---|---|---|
| P1 | Ensaio no ambiente de teste da Woovi, só com script: responde às dúvidas abaixo | Chave de teste da Woovi |
| P2 | API | P1 |
| P3 | Site | P2 |
| P4 | Admin, e-mails, Termos e Política, `/lgpd-review` e `/test-coverage-review` | P2 |
| P5 | Teste no staging | P3 e P4 |
| P6 | Webhook de produção e uma assinatura real do Mateus em modo Em teste | P5 |

Não depende das lojas: pode andar junto com a compra no app.

## Dúvidas que a P1 ou o suporte respondem

- [ ] Preço por cobrança. Os planos citam 0,80% (mínimo de R$ 0,50) ou R$ 0,85 por Pix, sem dizer se valem para o automático.
- [ ] A conta de produção precisa de liberação ou de permissão nova na chave?
- [ ] Devolução de parcela: o endpoint documentado é o de cobrança comum.
- [ ] Qual aviso chega quando a pessoa cancela no banco depois de aprovar?
- [ ] Validade do QR Code de autorização.
- [ ] A assinatura dos avisos do ambiente de teste usa a mesma chave pública?
- [ ] Aumento de preço futuro: vale criar com `minimumValue`, ou o texto no banco confunde?

## Por que o Pix fica só no site

Dentro do app **é possível**, mas não compensa agora:

- **Apple (iOS 26.5 ou mais novo, só no Brasil):** exige permissão especial, a compra da Apple ao lado com destaque igual ou maior, e relatório mensal. A comissão é de 21% (10% no programa de pequenas empresas); cai só a taxa de processamento de 5%. O provedor precisa ser PCI nível 1.
- **Google:** o Brasil está no piloto de escolha de cobrança para apps que não são jogos. Exige conta de empresa, as duas opções na tela e aviso ao Google em 24 horas. O desconto na comissão é de 4%.

Não substitui a compra pela loja: seria trabalho a mais, além dela. Rever quando houver assinantes no app.

## Fontes (2027-01-02)

- Woovi: [como criar](https://developers.woovi.com/docs/pix-automatic/pix-automatic-how-to-create), [tipos de autorização](https://developers.woovi.com/docs/pix-automatic/pix-automatic-how-to-choose-journey), [avisos](https://developers.woovi.com/docs/pix-automatic/webhooks/pix-automatic-webhooks), [situações](https://developers.woovi.com/docs/pix-automatic/pix-automatic-state-machine), [ambiente de teste](https://developers.woovi.com/docs/test-environment/pix-automatic-in-sandbox), [devolução](https://developers.woovi.com/docs/refund/charge-refund-create-api), [preços](https://woovi.com/planos-e-precos/).
- [Apple no Brasil](https://developer.apple.com/br/support/payment-options-on-the-app-store-in-brazil/), [Google, escolha de cobrança](https://support.google.com/googleplay/android-developer/answer/12570971?hl=pt-BR).
