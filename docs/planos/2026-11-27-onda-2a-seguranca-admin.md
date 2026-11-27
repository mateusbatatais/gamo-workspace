# Plano — Onda 2A: segurança do admin (2026-11-27)

> Plano para executar no Antigravity. Conferido no código pelo Claude em 2026-11-27.
> Tarefas de origem em **admin → Tarefas**:
> - "Admin: registrar quem viu CPF, Pix e endereço de usuários" (alta)
> - "Admin: segunda etapa de login (MFA) e limite de tentativas" (alta)
> - "Admin: suspender por prazo ou dar shadowban em usuário tóxico" (normal)
>
> Fica **fora**: "Admin: decidir papéis separados" (falta decisão do Mateus).

## Antes de começar (obrigatório)

Valem as mesmas regras da Onda 1 (`docs/planos/2026-11-27-onda-1-rapidas.md` › "Antes de
começar"):
- ler os `AGENTS.md`;
- uma etapa por vez, com teste junto;
- commit seletivo por etapa, sem `--no-verify` e **sem push**;
- português nos textos e comentários;
- sem `any`;
- testes do admin a partir de `C:\` maiúsculo.

Mais estas:
- **Toda migration Prisma só adiciona** colunas ou tabelas (nada de renomear ou apagar). O push da
  API roda a migration em produção.
- A API é um processo só: nada de trabalho pesado no request (ver `gamo-api/AGENTS.md`).
- Esta onda mexe com dado pessoal. Ao fim de cada etapa, rode a revisão LGPD (no Claude:
  `/lgpd-review`; no Antigravity: siga `.claude/skills/lgpd-review/SKILL.md` como checklist).
- **Antes de codar cada etapa, mostre ao Mateus o desenho**: endpoints, campos novos e telas.
  Espere o ok antes de começar.

## O que já existe (não recriar)

| Peça | Onde |
|---|---|
| Registro de auditoria | `model AuditLog` (`action`, `resource`, `resourceId`, `payload`, `ip`, `userAgent`). Service: `gamo-api/src/modules/admin/audit.service.ts` (`createAuditLog` e `createRequiredAuditLog`). Tela: admin → Auditoria. |
| Bloqueio de conta | `User.blocked`, `src/shared/accountBlock.ts` (`assertAccountNotBlocked`, `BlockedAction`) e `src/middleware/blockedAccount.middleware.ts` (`denyBlockedAccount`) |
| Restrição de risco | `User.riskRestrictedAt`, `User.requiresModeration` (moderação no cadastro, `ModerationCard` no admin) |
| Criptografia de segredo | `src/shared/utils/crypto.util.ts` (`encryptSecret` e `decryptSecret`) |
| Limite por usuário (memória) | `src/middleware/rateLimit.middleware.ts` (por `req.user.id`; o login precisa de chave por IP+e-mail) |
| Login | o admin usa o **mesmo** `POST /api/auth/login` do site (`gamo-admin/src/providers/authProvider.ts`) e o acesso é checado por `requireAdmin` (`src/middleware/adminMiddleware.ts`) |
| Máscara no admin (Onda 1) | `gamo-admin/src/components/RevealableValue.tsx` e `src/utils/maskPersonalData.ts` |

---

## Etapa 1 — Registrar quem viu CPF, Pix e endereço

**Problema:** a Onda 1 só esconde na tela. A API (`admin.service.ts` › detalhe do usuário: `identifier`,
`pixKey`, `address`; lista de saques: `pixKey`) ainda manda o valor completo para o navegador, e
ninguém registra quem viu.

1. **API:**
   - As respostas do detalhe do usuário e da lista ou detalhe de saques passam a trazer o dado **já
     mascarado** (mesma regra do `maskPersonalData` do admin, portada para
     `gamo-api/src/shared/maskPersonalData.ts`). Para o admin não perder o tipo, incluir
     `pixKeyType` também nos saques.
   - `POST /api/admin/personal-data/reveal` com `{ resource: "USER" | "WITHDRAWAL", resourceId,
     field: "identifier" | "pixKey" | "address" }`. Devolve o valor completo e grava um `AuditLog`:
     - `action: "REVEAL_PERSONAL_DATA"`;
     - quem pediu, IP e user agent;
     - `payload` com o campo, **sem o valor**.
     Exige `requireAdmin`. O motivo é opcional; não pedir agora.
   - Endereço: decidir com o Mateus o que fica visível sem revelar. Sugestão: cidade e estado
     visíveis; rua, número e CEP só revelando.
   - Testes: resposta mascarada, `reveal` grava o log, usuário sem papel de admin recebe 403 e o
     log não guarda o valor.
2. **Admin:**
   - `RevealableValue` ganha `onReveal: () => Promise<string>`. Ao clicar em "Mostrar", chama a
     API e exibe o que voltar.
   - O botão copiar dos saques chama o mesmo `reveal` antes de copiar (fica no log).
   - Na Auditoria, o filtro por `action` mostra os `REVEAL_PERSONAL_DATA` com nome legível.

**Pronto quando:** no navegador (aba Rede), a tela do usuário e a de saques não trazem CPF, Pix ou
endereço completos; cada "Mostrar" ou "Copiar" aparece na Auditoria; os testes passam.

## Etapa 2 — Limite de tentativas no login

Vale para **todos** os logins (site, app e admin usam o mesmo endpoint).

- Criar um limitador por **IP + e-mail** e outro por **IP**, em memória, no padrão do
  `rateLimit.middleware.ts`. Sugestão:
  - 5 erros por e-mail+IP em 15 min;
  - 30 erros por IP em 15 min.
  - **Login certo zera** o contador do e-mail.
- Estourou: `429` com `retryAfter` e mensagem em português (sem dizer se o e-mail existe).
- O IP real vem de `X-Forwarded-For` / `CF-Connecting-IP`: conferir como o projeto já lê (o
  `requestBudget.middleware.ts` faz isso) e reaproveitar.
- Gravar `AuditLog` `LOGIN_FAILED` só para contas com papel de admin. Para os outros, não gravar
  nada (evita encher o banco).
- Web, app e admin: mostrar a mensagem do 429 no formulário de login. Conferir que nenhum dos
  três trata 429 como "sessão expirada".

**Testes:** 5 erros bloqueiam, acerto zera, IPs diferentes não se misturam, mensagem não revela
se a conta existe.

## Etapa 3 — Segunda etapa de login (MFA) para o admin

**Decisão de desenho (confirmar com o Mateus):** MFA por app autenticador (TOTP: Google
Authenticator, 1Password etc.), **obrigatório só para entrar no admin**. O login do site e do app
continua igual, mesmo para quem é admin.

- **Banco:** em `User`, `mfaSecret String?` (gravado com `encryptSecret`) e `mfaEnabledAt
  DateTime?`. Mais uma tabela de códigos de recuperação (hash, usado em), 8 códigos.
- **Biblioteca:** checar o `package.json`. Não há biblioteca de TOTP hoje; propor uma pequena e
  mantida (ex.: `otplib`) e esperar o ok do Mateus antes de instalar. QR code: conferir se o admin
  já tem biblioteca de QR; se não, propor.
- **Fluxo:**
  1. O admin faz login normal e recebe o token de sempre.
  2. `requireAdmin` passa a exigir no token uma marca `mfa: true`. Sem ela responde `403
     MFA_REQUIRED` (ou `MFA_SETUP_REQUIRED` se a pessoa ainda não cadastrou).
  3. Rotas novas (com auth normal, sem `requireAdmin`):
     - `POST /api/auth/mfa/setup` → segredo e QR;
     - `POST /api/auth/mfa/enable` → confere o 1º código e devolve os códigos de recuperação
       (mostrados uma vez);
     - `POST /api/auth/mfa/verify` → confere o código e devolve um **token novo com `mfa: true`**
       (mesma validade do token normal).
  4. O admin, ao receber `MFA_REQUIRED` ou `MFA_SETUP_REQUIRED`, mostra a tela do código ou do
     cadastro do autenticador.
  5. Limite de tentativas no `verify` (mesma ideia da Etapa 2) e `AuditLog` de `MFA_ENABLED`,
     `MFA_FAILED` e `MFA_RECOVERY_USED`.
- **Saída de emergência:** o SUPER_ADMIN pode zerar o MFA de outro admin pela tela do usuário,
  com `AuditLog`. Se o próprio SUPER_ADMIN perder tudo, o caminho é SQL na VPS: documentar no
  `gamo-api/deploy/README.md`.
- **Ligar aos poucos:** variável `ADMIN_MFA_REQUIRED=false` por padrão. Com `false`, o admin
  oferece cadastrar mas não exige. O Mateus liga em produção depois de cadastrar o próprio
  autenticador. Documentar no `deploy/README.md`.
- **Gamo City:** conferir se algo do City ou do `world` usa `requireAdmin` com o token do site. Se
  usar, não pode quebrar.

**Testes:** setup, enable, verify, token sem `mfa` barrado com a variável ligada e liberado com ela
desligada, código errado, código de recuperação usado uma vez só, SUPER_ADMIN zerando o MFA.

## Etapa 4 — Suspensão por prazo e shadowban

**Decisões padrão (confirmar com o Mateus antes de codar):**
- **Suspensão:** como o `blocked` de hoje, mas com prazo. Campos em `User`: `blockedUntil
  DateTime?` e `blockedReason String?`. `assertAccountNotBlocked` passa a considerar
  `blocked || blockedUntil > agora`. Passou o prazo, volta sozinho, sem rotina.
  - A pessoa vê a mensagem com a data de volta (web, app e City já tratam `ACCOUNT_BLOCKED`:
    acrescentar a data).
  - Notificação/e-mail ao suspender: perguntar ao Mateus.
- **Shadowban:** campo `shadowbannedAt DateTime?`. Posts, comentários e respostas no fórum de
  quem está em shadowban aparecem **só para a própria pessoa**. Para os outros somem de feed,
  comentários, fórum e busca de posts. Não se aplica a anúncios, chat nem avaliações de compra.
  - Começar listando todos os lugares que montam essas listas (`feed.repository.ts`, comentários,
    fórum) e aplicar o filtro num helper único, no padrão do filtro de bloqueio entre usuários que
    o feed já usa.
- **Admin:** na tela do usuário, um cartão "Restrições" com:
  - suspender por 1, 7 ou 30 dias, ou data;
  - motivo obrigatório;
  - shadowban liga e desliga;
  - histórico pela Auditoria (`USER_SUSPENDED`, `USER_SHADOWBANNED` e as reversões).

**Testes:**
- suspenso com prazo é barrado e volta depois do prazo;
- conteúdo do shadowban some para os outros e aparece para o autor;
- feed, comentários e fórum cobertos;
- só admin aplica.

---

## Quando terminar

Entregue ao Mateus:
1. commits por repo;
2. as variáveis novas (`ADMIN_MFA_REQUIRED`) e o passo a passo para ligar;
3. o que ficou de fora;
4. as fichas do catálogo de funcionalidades (admin → Funcionalidades) para "MFA no admin",
   "Registro de acesso a dado pessoal" e "Suspensão/shadowban";
5. pendências novas no formato da inclusão rápida (`Título #tarefa !normal +admin`).

O Claude confere antes do push.
