# Plano — Onda 2E: restringir vendedor com nota baixa (2026-11-28)

> Plano para executar no Antigravity. Levantado no código pelo Claude em 2026-11-28.
> Desenho de origem: `gamo-api/docs/PAYMENTS_ALERTS_REPUTATION_PLAN.md`, seção 4 (linhas ~97-125).
> Tarefa de origem em **admin → Tarefas**: #35 "Reputação: restringir vendedores com nota baixa
> automaticamente".
>
> Fica **fora**: #54 reputação de quem dá lance em leilão (outro assunto).

## Antes de começar (obrigatório)

Valem as regras da Onda 1 (`docs/planos/2026-11-27-onda-1-rapidas.md` › "Antes de começar"):
- uma etapa por vez, com teste junto;
- commit seletivo, sem `--no-verify` e **sem push**;
- português nos textos;
- sem `any`.

Mais estas:
- Migration Prisma **só adiciona**.
- Isso é decisão automatizada sobre o usuário (LGPD art. 20): revisão LGPD obrigatória no fim de cada
  etapa.
- **Mostre o desenho ao Mateus antes de cada etapa** e espere o ok. A Etapa 3 (ligar de verdade) só
  depois de ele ver a simulação.

## Como está hoje

- **Nota:**
  - `User.sellerScore` é a média das 3 notas da avaliação de compra;
  - `sellerReviewCount` conta só as avaliações verificadas;
  - a nota fica `null` com menos de 3 verificadas, e aí aparece o selo "Vendedor novo";
  - regras em `gamo-api/src/modules/reputation/reputation.service.ts`;
  - recálculo ao avaliar ou editar, numa rotina às 03:30 que não varre todos, e quando o admin mexe
    no nível de confiança.
- **Restrição por nota: nada existe.**
- **Restrições que já existem:**
  - `blocked`/`blockedUntil` (suspensão, Onda 2A);
  - `riskRestrictedAt` (risco: bloqueia também compra, recarga e saque);
  - `canSellOnline` (liberação manual da equipe);
  - `shadowbannedAt` (só feed e comentários).
  O plano de origem proíbe shadowban por nota e proíbe travar compra e saque.
- **Não existe limite de anúncios ativos.**
- **Criação e ativação de anúncio** acontece em vários lugares:
  - UserGame, UserConsole, UserAccessory, Kit, ServiceListing;
  - criação de leilão;
  - importação por planilha/CLZ (`src/shared/listingReadiness.ts`);
  - integrações Steam, PSN, Xbox, Epic, GOG e RetroAchievements;
  - venda online em massa (`onlineSale.service.ts`).
  Em 2026-11-28 o Claude unificou nesses pontos a checagem de suspensão (`isUserBlockedNow`). Ainda
  assim, `riskRestrictedAt` **não impede anunciar** (só o checkout falha).

---

## Etapa 1 — Serviço único de "pode vender?" (sem mudar regra)

Criar `gamo-api/src/shared/sellerEligibility.ts` com uma função que diz se o usuário pode criar ou
ativar anúncio e vender online, e por quê:
- bloqueio ou suspensão;
- restrição de risco;
- (Etapa 3) restrição por reputação.

Trocar as checagens espalhadas por essa função em todos os pontos acima. **Comportamento igual ao de
hoje**, com uma exceção já decidida pelo Mateus: `riskRestrictedAt` passa a impedir criar e ativar
anúncio (hoje o vendedor restrito anuncia e só o checkout falha).

**Testes:** cada ponto de criação usa a função; mensagens e códigos de erro iguais aos atuais.

## Etapa 2 — Simulação (não restringe ninguém)

1. **Política** em um arquivo de configuração (constantes), com estes valores padrão para confirmar
   com o Mateus:
   - **mínimo de 5 avaliações verificadas** para entrar na regra (vendedor novo nunca é restringido
     por nota);
   - **nível "aviso":** nota abaixo de 3,5;
   - **nível "restrito":** nota abaixo de 3,0. Bloqueia **anúncio novo, reativação, venda online e
     leilão novo**. Mantém anúncios já ativos, vendas em andamento, compras, chat, mediação e saque;
   - **recuperação:** sai do "restrito" com nota 3,3 ou mais (histerese, para não ficar entrando e
     saindo);
   - **isentos:** contas HIGH e Lojas Verificadas não são restringidas automaticamente; geram só
     alerta para a equipe.
2. **Cálculo:**
   - rotina noturna nova que avalia **todos** os vendedores com avaliações (a de 03:30 não varre
     todos);
   - grava o nível calculado numa tabela nova, por exemplo `SellerReputationStatus`: usuário, nível,
     nota e contagem usadas, desde quando, e `simulated: true`;
   - **não** muda permissão nenhuma.
3. **Admin:**
   - relatório "Reputação (simulação)" com a distribuição (quantos em cada nível) e a lista dos que
     seriam afetados, com nota e contagem;
   - no detalhe do usuário, o nível calculado aparece no cartão Reputação.
4. **Testes:** regra de níveis, mínimo de avaliações, histerese, isenção de HIGH/Loja Verificada,
   rotina idempotente.

Entregue ao Mateus os números da simulação. **Ele escolhe os limites finais antes da Etapa 3.**

## Etapa 3 — Ligar (depois do ok)

- Variável `REPUTATION_ENFORCEMENT=false` por padrão. Com `true`, o nível "restrito" passa a valer no
  serviço da Etapa 1.
- **Aviso ao vendedor:**
  - ao entrar em "aviso" ou "restrito": notificação no app e e-mail, com o motivo (nota e quantidade
    de avaliações), o que fica bloqueado e como contestar (contato@gamo.games);
  - ao sair: aviso de liberação.
  - Sem shadowban e sem esconder anúncios.
- **Admin:**
  - override auditado (SUPER_ADMIN, com motivo) para liberar ou manter alguém;
  - registrar no `AuditLog`.
- **Telas:**
  - web e app mostram a mensagem do erro com o motivo ao tentar anunciar;
  - painel do vendedor com um aviso fixo enquanto estiver restrito.
- **Testes:** com a variável desligada nada muda; ligada, restrito não anuncia mas vende o que já tem;
  override funciona; aviso enviado uma vez por mudança de nível.

---

## Decisões do Mateus (2026-11-28): seguir as recomendações deste plano

1. **Limites:**
   - mínimo de 5 avaliações verificadas;
   - aviso abaixo de 3,5;
   - restrito abaixo de 3,0;
   - sai da restrição com 3,3.
   Os números finais ainda podem mudar depois que ele vir a simulação (fim da Etapa 2).
2. **O "restrito" bloqueia:** anúncio novo, reativação, venda online e leilão novo. **Aceitar oferta
   continua liberado** (é venda de anúncio que já existe).
3. **Isenção:** contas HIGH e Lojas Verificadas não são restringidas; só geram alerta para a equipe.
4. **`riskRestrictedAt` passa a impedir criar anúncio** (Etapa 1).

## Quando terminar

Entregue ao Mateus:
1. commits por repositório;
2. a simulação;
3. a variável e o passo a passo para ligar;
4. a ficha do catálogo ("Bloqueio automático por reputação" já existe como planejada, #107: atualizar
   a situação);
5. pendências no formato da inclusão rápida.

O Claude confere antes do push.

---

## Situação em 2026-11-29: Etapas 1 e 2 em produção; Etapa 3 adiada

Em produção há 13 vendedores com alguma avaliação de compra e **só 1 com 5 ou mais avaliações
verificadas** (nota 4,93). Ligar a restrição hoje não afetaria ninguém e não dá para calibrar os
limites sem dados. **Decisão do Mateus: a Etapa 3 fica no roadmap** (tarefa #35 no admin).

**Gatilho para retomar:** cerca de 20 vendedores com 5 ou mais avaliações verificadas. A simulação
roda toda noite (04:00) e fica em admin → Financeiro → Reputação (simulação). Enquanto isso, a
suspensão manual (Onda 2A) cobre casos pontuais.

**Desenho da Etapa 3 já revisado (usar quando retomar):**
- `REPUTATION_ENFORCEMENT=false` por padrão. Desligado: tudo segue simulação, nada é enviado.
  Ligado: a rotina grava `simulated: false` e `sellerEligibility.ts` bloqueia criar/ativar anúncio,
  venda online e leilão novo para nível efetivo RESTRICTED (novo código 403
  `SELLER_REPUTATION_RESTRICTED`, depois de ACCOUNT_BLOCKED e ACCOUNT_UNDER_REVIEW).
- Override auditado em `SellerReputationStatus`: `overrideMode` (FORCE_ALLOW | FORCE_RESTRICT |
  null), `overrideReason` obrigatório, `overrideById`, `overrideAt`; mais `lastNotifiedLevel` e
  `lastNotifiedAt` para avisar uma vez por mudança de nível. Rota
  `PUT /api/admin/users/:id/reputation-override` (SUPER_ADMIN, AuditLog
  `SELLER_REPUTATION_OVERRIDE`).
- Avisos (só ligado): notificação + e-mail pt/en ao entrar em WARNING, ao entrar em RESTRICTED (nota,
  avaliações, o que fica suspenso, o que segue normal, nota de recuperação, contato@gamo.games) e ao
  sair. EXEMPT_ALERT avisa só a equipe.
- Telas: mensagem do 403 nos formulários; banner no painel de vendas (web `account/sales`, app
  `app/sales.tsx`); admin com nível efetivo, override e o estado do enforcement.
- Mantém liberado: tirar do ar, excluir, aceitar oferta em anúncio existente, compras, chat,
  mediação e saques. Sem shadowban.
- Revisão LGPD (art. 20) e ficha #107 do catálogo ao ligar.
