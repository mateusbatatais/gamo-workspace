# Plano — Onda 4A: tarefas rápidas (2026-12-02)

> Plano para executar no Antigravity. Conferido no código pelo Claude em 2026-12-02.
> Tarefas em **admin → Tarefas**: #180, #51, #65, #204 e #6.
>
> Fica **fora**: #50 (porcentagem na compressão de vídeo). Ela troca uma parte nativa do app e só
> chega aos usuários com build novo nas lojas. O Mateus está gerando o build 1.0.102 agora; a #50
> entra no próximo build.

## Antes de começar (obrigatório)

Valem as regras das ondas anteriores:
- ler os `AGENTS.md`;
- uma etapa por vez, com teste junto;
- **suíte inteira** de cada repositório mexido ao fim de cada etapa;
- commit seletivo, sem `--no-verify`, **sem push** e `git log origin/<branch>..HEAD` antes de qualquer
  push;
- português nos textos, i18n em pt e en;
- sem `any`;
- testes do admin a partir de `C:\` maiúsculo;
- no app, nunca `.test.tsx` dentro de `app/`.

Mais estas:
- **App: nada de módulo nativo novo nesta onda** (o próximo OTA tem de rodar no build 1.0.102).
- **Nenhum OTA** até o Mateus avisar que o build 1.0.102 está aprovado nas duas lojas.
- Mostre o desenho de cada etapa ao Mateus e espere o ok.
- Tarefas do admin: concluir pelo comando `node tools/gamo-admin.mjs tasks done <id> --note "..."` (ver
  `AGENTS.md` da raiz). Use só depois do push e da conferência do Claude.

---

## Etapa 1 — #180 Admin: avisar antes de sair de uma edição sem salvar (gamo-admin)

- Hoje o `<Refine>` já tem `options.warnWhenUnsavedChanges: true` (`src/App.tsx` ~833), mas o
  componente que mostra o aviso **não está montado**: falta o `UnsavedChangesNotifier` de
  `@refinedev/react-router`. Montar uma vez, dentro do `<Refine>` e dentro do Router, como pede a
  documentação do Refine. Isso cobre as telas que usam `useForm` do `@refinedev/core` (criar e editar
  jogos, consoles, acessórios e marcas) ao trocar de página e ao fechar a aba.
- Telas de edição que **não** usam o `useForm` do Refine (ex.: cartões do detalhe do usuário,
  formulário de tarefa, catálogo de funcionalidades): listar quais são. Para as que têm formulário
  grande, criar um hook pequeno (`useUnsavedChangesPrompt(isDirty)`) com `useBlocker` do react-router
  e `beforeunload`. Não reescrever formulários.
- Texto do aviso em português.
- **Testes:** formulário com alteração pede confirmação ao sair; sem alteração sai direto; salvar
  libera a saída.

## Etapa 2 — #51 App: plataformas da API em vez da lista fixa (gamo-app)

- `PLATFORM_FAMILIES` é uma lista fixa em `constants/GameFilterOptions.ts`. Ela é usada em
  `components/market/PlatformFamilyPicker.tsx`, `utils/favoriteFilters.ts` e
  `components/profile/UserKitDetailModal.tsx`.
- Montar a lista a partir de `GET /games/platforms`, o mesmo que o site usa, com um hook e cache do
  React Query. A lista fixa fica só como reserva se a API falhar (sem tela vazia).
- Plataforma com id sintético (Switch 2, 9900001) precisa continuar aparecendo.
- Filtros salvos com ids antigos continuam funcionando.
- **Testes:** usa a lista da API; cai na reserva se a API falhar; filtro salvo antigo continua válido.

## Etapa 3 — #65 XP: recalcular o XP de coleção (gamo-api + gamo-admin)

O que já foi decidido (descrição da tarefa):
- recalcular **só o XP de coleção**: tirar conquistas e checklists que a pessoa não cumpre mais;
- comunidade, vendas e missões **não** mudam;
- excluir item por item continua sem tirar XP.

O que fazer:
1. **API:** função `recalculateCollectionXp(userId)` que, para conquistas da categoria de coleção e
   XP de checklist (`collectionSet.xp.ts`), confere se a condição ainda vale e, se não valer, estorna
   o XP com `revertXP`, no mesmo padrão que já existe. Ela é idempotente: rodar duas vezes não estorna
   duas vezes. Devolve o resumo (o que saiu e quanto de XP).
2. **Admin:** botão "Recalcular XP de coleção" no detalhe do usuário, só para SUPER_ADMIN. Primeiro
   mostra uma **prévia** (o que sairia), depois confirma. Grava no `AuditLog`.
3. **O caso de 2026-10-25** (coleção do CLZ apagada): **não rodar em produção**. Entregar ao Mateus a
   prévia de quem seria afetado para ele decidir.
4. A parte (b) da tarefa, "automático na futura exclusão em massa", fica para quando essa exclusão
   existir.
- Pesado? Uma pessoa por vez, sob demanda, nunca em lote (`AGENTS.md`: trabalho pesado no processo da
  API).
- **Testes:** conquista que não vale mais sai; a que ainda vale fica; checklist; idempotência; só
  SUPER_ADMIN; prévia não grava nada.

## Etapa 4 — #204 Notificações: "saiu para entrega" e aniversário (gamo-api + web + app)

1. **"Saiu para entrega":**
   - O webhook da SuperFrete já recebe `out_for_delivery`
     (`purchase.service.ts` ~5625), mas trata igual a "enviado". Quando chegar `out_for_delivery`,
     avisar o comprador uma vez por compra (in-app, push e e-mail conforme as preferências), com link
     para a compra.
   - Conferir também a Entrega Rápida (Uber), se ela tiver um status parecido.
   - Tipo novo de notificação nos dois mapas (`NOTIFICATION_TYPE_CATEGORY_MAP` e
     `TYPES_BY_CATEGORY`).
2. **Aniversário:**
   - **LGPD:** a data de nascimento foi pedida para conferir idade. Usar para dar parabéns é uma
     finalidade nova. Mostrar ao Mateus antes de codar:
     - **(a)** incluir na Política de Privacidade (pt e en);
     - **(b)** ligado só para quem marcar uma opção nas preferências.
     - Sugestão do Claude: (a) mais respeitar a preferência de notificações "Comunidade/Lembretes", que já
       existe.
   - Rotina diária às 9h (Brasília), sem passar pela cota de reengajamento. Mandar uma vez por ano
     (deduplicar pelo ano). Texto simples e opcionalmente um pouco de XP. Não usar a idade da pessoa no
     texto.
- **Testes:** `out_for_delivery` avisa uma vez; repetir o webhook não duplica; aniversário manda uma vez
  por ano; preferência desligada não manda.

## Etapa 5 — #6 Coleção: acessórios que vêm com o console (gamo-api + admin + web + app)

Hoje não existe no catálogo a informação "vem na caixa"; só existe a ligação console ↔ acessórios
compatíveis.

1. **Desenho para o Mateus aprovar antes de codar:**
   - na ligação console ↔ acessório (catálogo do admin), uma marca **"vem com o console"**;
   - ao adicionar um console na coleção (web e app), mostrar **"Este console costuma vir com: Controle
     X. Adicionar também?"** com caixas marcadas. Sugestão, nunca automático sem perguntar.
2. Migration só adiciona (campo booleano na tabela da ligação).
3. **Conteúdo:** quem marca o "vem com o console" é a equipe no admin. Sem a marca, nada aparece.
- **Testes:** marca no admin; sugestão aparece só com marca; adicionar cria os acessórios ligados ao
  console; recusar não cria nada.

---

## Quando terminar

Entregue ao Mateus:
1. commits por repositório;
2. o que precisa de OTA (só depois do build 1.0.102 aprovado);
3. a prévia do recálculo de XP do caso de 2026-10-25;
4. as fichas do catálogo de funcionalidades (aviso de entrega, aniversário, acessórios que vêm com o
   console);
5. pendências novas.

O Claude confere antes do push e conclui as tarefas no admin.
