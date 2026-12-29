# Plano — Ranking semanal + mensal, agenda de prêmios e post do campeão

Data: 2026-12-29. Situação: **decisões fechadas; etapas 1 a 6 feitas (2026-12-29), sem push**. O prêmio em PRO só aparece na agenda depois da etapa 7 do
[Gamo PRO](./2026-12-29-gamo-pro.md) (tarefa #38).

## Como fica

| | Semanal | Mensal (novo) |
|---|---|---|
| Período | segunda 00:00 a domingo 23:59 (Brasília) | dia 1º 00:00 ao último dia 23:59 (Brasília) |
| Prêmio | algumas semanas: 3 meses de Gamo PRO; nas outras, só o título | R$ 50 de Saldo Gamo |
| Quem ganha | 1º lugar | 1º lugar |
| Post automático | sim | sim, fixado |

O mesmo XP conta nos dois. A mesma pessoa pode ganhar a semana e o mês.

**Custo em dinheiro:** de cerca de R$ 108 por mês (R$ 25 por semana) para R$ 50, mais o uso do PRO
pelos ganhadores (taxa menor, frete e IA).

## Decisões (Mateus, 2026-12-29)

1. Prêmio mensal de R$ 50 em Saldo Gamo.
2. Só o 1º lugar ganha.
3. Conquistas semanais já ganhas ficam; entram conquistas mensais novas (1, 3 e 6 meses no top 10).
4. O semanal continua, com Gamo PRO grátis em algumas semanas.
5. Prêmio em PRO: 3 meses.
6. Semana sem PRO: só título, conquista e post (sem R$ 25), a partir de 04/01/2027. A agenda permite exceção.
7. O post sai sozinho às 10h; a equipe pode cancelar antes.
8. Tudo começa em **04/01/2027** (segunda), e não mais em 01/02. O site e o app **não avisam nada antes**:
   a comunicação formal é da equipe, em 30/12/2026.

## Regras

1. **Agenda de prêmios:** cada semana e cada mês tem o seu prêmio, ou nenhum. Sem linha na agenda,
   vale o padrão do tipo (semanal: nenhum; mensal: R$ 50).
2. **Prêmio travado:** quando o período começa, o prêmio dele não muda mais. Hoje
   `confirmWeeklyRanking` paga o que estiver configurado na hora da confirmação; passa a pagar o que
   foi travado.
3. **Semana sem prêmio fecha normalmente:** tem campeão, conquista e post. Hoje, prêmio desligado
   significa que a semana não fecha (`PRIZE_DISABLED`) e o site esconde o campeão.
4. **Prêmio em PRO:** começa na confirmação, não pede cartão, não vira cobrança, termina sozinho e
   não gasta o período grátis da pessoa.
   - Já tem PRO manual: soma os dias ao fim atual.
   - Já é assinante pago: adia a próxima cobrança pelo mesmo tempo. Até isso existir, recebe Saldo Gamo.
   - Tem PRO sem data para acabar: recebe Saldo Gamo no valor equivalente.
   - É influencer (não pode ser PRO): recebe Saldo Gamo no valor equivalente.
5. **Antitrapaça:** as mesmas regras de elegibilidade e revisão valem para o mensal. O tempo mínimo
   de conta segue 7 dias, contado até o fim do período.
6. **Sem retroativo:** o primeiro mês é janeiro de 2027, contado de 04/01 a 31/01. XP de 01 a 03/01 vale só
   para a semana 2026-W53.

## Quando o PRO pode ser prêmio

Só depois da **Etapa 7 do Gamo PRO** (compra no app e abertura para todos):
- antes disso o app não pode mostrar convite para o PRO nem liberar os benefícios digitais;
- a chave geral em `OFF` ignora qualquer concessão, então o campeão receberia algo sem efeito.

A opção "Gamo PRO" só aparece na agenda com a chave em `ON`.

## Como o prêmio é avisado

1. **Página do ranking (site e app):** abas Semana, Mês e Geral, cada uma com seu prêmio e contador.
2. **`/xp`, `/missions` e chamada na home:** prêmio da semana e do mês.
3. **Post do campeão:** termina anunciando o prêmio do período que começou.
4. **Reta final do mês:** post oficial 3 dias antes do fim.
5. **Sem e-mail em massa** (cota do Brevo).

Semana com prêmio especial ganha destaque: "Nesta semana, o 1º lugar leva Gamo PRO".

## Posts

- Criados na confirmação do campeão (automática ou manual), como `ScheduledFeedPost`, para as 10h de
  Brasília do mesmo dia. Confirmou depois das 10h: publica em seguida.
- Aparecem em admin → Posts oficiais → Agendados: a equipe pode editar ou cancelar.
- Um post por período (`postCreatedAt` no fechamento). Falha no post nunca desfaz nem trava o prêmio;
  o admin mostra o botão "Criar post" se faltar.
- Mensal fixado com `1W`. Semanal com `1D`.
- **Fim de semana e de mês no mesmo dia** (ex.: segunda, 01/03/2027): mensal às 10h, semanal às 15h.
- Menção: `@apelido` se casar com a regra de menção do feed (`/@(\w+[\w-]*)/`); senão, `@slug`.
- Sem campeão: sem post.
- Chave liga/desliga no admin; nasce desligada.

Textos de exemplo:

> 🏆 Temos campeão da semana! Parabéns, @fulano, que fez 1.305 XP. O ranking já zerou: quem leva a
> próxima?

> 🏆 @fulano é bicampeão: 2ª semana seguida no topo, com 1.305 XP! Nesta semana, o 1º lugar ganha
> Gamo PRO.

> 👑 @fulano é o campeão de fevereiro, com 6.226 XP, e levou R$ 50 de Saldo Gamo! Março já começou, e
> o 1º lugar do mês ganha mais R$ 50.

## Etapas

### Etapa 1 — Base (API) (feita)
- Até a etapa 2, o prêmio do mês é fixo em `MONTHLY_PRIZE` (R$ 50) e o semanal segue a configuração atual do admin. **A etapa 2 precisa subir antes de 04/01/2027**, senão a semana continua pagando R$ 25.
- `XPTransaction.monthKey` e tabela `MonthlyXp`, gravados em `processXP` junto do semanal. O estorno
  sai do mês em que o XP foi ganho, como já acontece com `weekKey`. XP sem `monthKey` não mexe no mês.
- Fechamento único para os dois tipos: campo `period` (`WEEKLY`/`MONTHLY`) em `WeeklyRankingWeek`, com
  a chave do mês no formato `2027-02`. Funções de limite do período em `shared/saoPauloTime.ts`.
- Filtrar por `period` tudo o que hoje assume só semanas: `getLastWeeklyResult`, lista do admin e a
  métrica `WEEKLY_RANK_WEEKS` (senão um mês contaria como semana nas conquistas).
- Job de hora em hora fecha também o mês anterior.
- `GET` do ranking aceita `monthly`. O semanal mantém o formato atual, para não quebrar app antigo.

### Etapa 2 — Agenda de prêmios (API + admin) (feita, falta publicar)
- Tabela `RankingPrize` guarda só as exceções; travada no início do período. Forma `PRO` entra na
  etapa 6. O padrão é código (`gamo-api/src/modules/leaderboard/rankingPrize.ts`), sem migração de
  dados: mês R$ 50; semana só o título a partir de `2027-W01`; antes disso, os R$ 25 já configurados.
- A chave geral desliga todos os prêmios ainda não pagos, semanais e mensais. O período fecha com
  campeão mesmo assim, e o site passa a mostrar o último campeão também sem prêmio.
- Admin: "Campeões do ranking", com abas Semana e Mês e a agenda. Alterar é só SUPER_ADMIN, com
  Auditoria. O detalhe mostra o prêmio do próprio período.
- **Publicar a API antes do admin, e as duas antes de 04/01/2027.**

### Etapa 3 — Post automático (API + admin + regra no site) (feita, falta publicar)
- Código em `gamo-api/src/modules/leaderboard/championPost.ts`. Chave `ranking_champion_post`, desligada.
- No lugar de `postCreatedAt`, o período fica em `rankingKey`, único no agendamento e no post: um por
  período, e é por ele que a exclusão da conta apaga o post e os comentários.
- Menção no formato `[@apelido](/user/slug)`, que vira link no site e no app. Usa o slug quando o
  apelido não serve para menção ou também é de outra conta.
- Só o último período fechado ganha post. Conta bloqueada ou restringida não é anunciada.
- `/xp` e a Política de Privacidade citam o post. **Publicar o site antes de ligar a chave.**
- Menores de 18 anos podem ser anunciados (decisão do Mateus, 2026-12-29).
- Na etapa 5, a arte precisa ser apagada junto: `deleteChampionPosts` já devolve as imagens do post.

### Etapa 4 — Site e app
**Feita (2026-12-29), sem push.** API antes do site e do app; o app precisa de OTA antes de 04/01.
- `GET /leaderboard/weekly-prize` ganhou o prêmio do mês em `month`; semana e mês sem prêmio não são anunciados, mas o campeão aparece.
- Contrato já aceito por site e app para a etapa 6: `kind: "PRO_SUBSCRIPTION"` com `months`. Outro `kind` vira "prêmio especial".
- XP das conquistas: 40, 100 e 250 (1, 3 e 6 meses no top 10) e 200 (campeão do mês). Não contam no ranking.
- Aba Mês, prêmio por período, campeão mesmo sem prêmio, textos pt/en em `GamoXP`, `/xp`,
  `/missions` e home.
- O app já aprende a mostrar "sem prêmio" e "Gamo PRO" nesta etapa: versões sem isso mostrariam o
  prêmio como cupom. OTA antes de 04/01.
- Antes de 04/01 a API manda `month: null` e site e app escondem a aba, o prêmio e as regras do mês. Depois disso aparecem sozinhos.
- Conquistas novas: `monthly_top10` (1, 3 e 6 meses) e `monthly_champion`.

### Etapa 5 — Arte do campeão
**Feita (2026-12-29), sem push.** O site precisa estar publicado antes de ligar o post, senão ele sai sem imagem.
- Cartão 1080×1080 com foto (ou a inicial), apelido, XP, datas e marca Gamo.
- O site desenha (`GET /api/og/champion?key=`, só o último campeão confirmado); a API busca, guarda no Cloudinary e anexa ao post.
- Arte falhou: o post sai só com texto. Cancelar, trocar a imagem ou excluir a conta apaga o arquivo.
- Privacidade e regras do ranking citam a foto de perfil no post.

### Etapa 6 — Gamo PRO como prêmio
**Feita (2026-12-29), sem push.** Fica escondida até a chave do PRO ir para `ON`.
- Opção "Gamo PRO" na agenda, de 1 a 12 meses (3 por padrão). Equivalente em saldo: R$ 9,90 por mês (3 meses = R$ 29,70).
- Se o PRO for fechado depois de agendado, o período passa a valer o equivalente em saldo.
- No admin, o usuário aparece com a origem "Prêmio do ranking", e dá para tirar o PRO.
- **Falta, e depende da etapa 5 do PRO (cobrança):** adiar a cobrança do assinante pago, com teste no sandbox do Asaas. Hoje ninguém paga assinatura, e quem pagar recebe saldo.

Desenho original:
- Função no módulo `subscription` para conceder por prêmio, com as regras acima.
  `grantManualSubscription` não serve direto: recusa quem já tem PRO (`ALREADY_SUBSCRIBED`) e exige um
  admin.
- Nova origem (ex.: `PRIZE`), para separar no relatório de assinantes.
- Adiar a cobrança no Asaas precisa de teste no sandbox.

**Em toda etapa:** testes, `/test-coverage-review`, AGENTS.md da API e catálogo de Funcionalidades.

## Datas

| Data | O quê |
|---|---|
| 30/12/2026 | comunicação formal da mudança, feita pela equipe |
| até 03/01/2027 | semanal segue com R$ 25 (última semana premiada: 2026-W53); API, site, admin e OTA do app no ar |
| 04/01 (segunda) | começa o ranking do mês e o novo formato semanal |
| 11/01 (segunda) | primeiro campeão da semana só com título |
| 01/02 (segunda) | primeiro campeão do mês (janeiro, de 04 a 31) |
| após a Etapa 7 do PRO | primeira semana valendo Gamo PRO |

## A conferir antes de divulgar

- **Jurídico:** promoção com prêmio pode exigir autorização no Brasil, principalmente se ligada a
  compras, e hoje `ITEM_BOUGHT` e `ITEM_SOLD` dão XP no ranking. Confirmar com advogado. Se for
  problema, incluir as duas em `WEEKLY_EXCLUDED_ACTIONS`: seguem valendo para o nível.
