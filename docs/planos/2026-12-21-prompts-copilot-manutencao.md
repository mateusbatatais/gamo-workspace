# Prompts para o Copilot — tarefas de manutenção (2026-12-21)

Uma conversa nova do Copilot por prompt. Depois de cada um, o Claude revisa os commits.

Regras que valem para todos (já estão dentro de cada prompt):
- ler `AGENTS.md` da raiz e o do projeto antes de mexer;
- commits pequenos e seletivos (`git add` só dos arquivos da tarefa; nunca `git add -A`), sem
  `--no-verify`, **sem push**;
- comentários e docs em português, código em inglês, sem `any`.

---

## 1. #324 — Node 24 na API e no CI

```
Tarefa #324 do Gamo: subir a API e o CI para o Node 24 LTS.
Leia antes: AGENTS.md (raiz) e gamo-api/AGENTS.md, e gamo-api/deploy/README.md (seções "Runner
self-hosted" e "Staging").

Fazer:
1. gamo-api/deploy/api.Dockerfile (é o que a produção usa) e gamo-api/Dockerfile: trocar
   node:22-bookworm-slim por node:24-bookworm-slim nos dois estágios. Não mexa no comando de build
   (pnpm run build:docker).
2. CI: .github/workflows de cada repo — eas-build.yml (gamo-app, hoje Node 20), playwright.yml
   (gamo-web, Node 20) e arena-image.yml (gamo-api, Node 22) para node-version 24. Não mude
   runs-on nem nada além da versão.
3. package.json de cada projeto: se houver "engines", ajustar para ">=24".
4. Rodar localmente na API: pnpm test e pnpm build. Se algum teste depender da versão do Node,
   corrija e explique.
5. NÃO publique nada: o Mateus publica no staging (./staging.sh api) para conferir api, world e
   import-worker antes da produção.

Entregue: um commit por repo, sem push, e um resumo do que mudou e do que precisa ser conferido no
staging.
```

## 2. #307 — Teste E2E do link curto do influencer

```
Tarefa #307 do Gamo: teste Playwright do link curto do influencer.
Leia antes: AGENTS.md (raiz), gamo-web/AGENTS.md e os testes existentes em gamo-web/tests/e2e (siga o
padrão de lá, inclusive como o seed do E2E é carregado).

Cenário: abrir /<slug de um influencer> sem login e conferir que o perfil abre com o modal
"te convidou" e a faixa "Criar conta"; e que o código de indicação fica guardado (o mesmo que o
ReferralCodeCapture guarda) para o cadastro.
1. Se o seed do E2E não tiver um influencer ativo (referralCommissionEnabled = true, que faz o perfil público devolver acceptsReferralLink), acrescente um no
   seed do E2E (nunca em produção), sem dado pessoal real.
2. Teste também o link com ?ref= para garantir que o redirecionamento não perde o parâmetro.
3. Rode o teste localmente até passar. Não use waitForTimeout fixo; espere pelos elementos.

Entregue: commit no gamo-web (e no gamo-api se mexer no seed), sem push, com o comando para rodar o
teste.
```

## 3. #355 — Laço de requisições do app (~2.700/min)

```
Tarefa #355 do Gamo: achar o laço de requisições do app.
Leia antes: AGENTS.md (raiz), gamo-app/AGENTS.md e gamo-api/src/middleware/requestBudget.middleware.ts.

Contexto: em 17/12, contas recém-criadas no app passaram de 300 requisições/minuto no grupo "other"
da API (pico do grupo ~2.700/min). Uso humano não faz isso: deve ser um useEffect/useQuery que
refaz a chamada em laço (dependência que muda a cada render, refetchInterval curto, invalidação
dentro de onSuccess, polling sem parar).

Fazer:
1. Procurar no gamo-app, começando pelo fluxo de conta nova (onboarding, primeira tela, importação,
   notificações, stories, presença online): useEffect com objeto/array/função criados no render nas
   dependências, refetchInterval, invalidateQueries dentro de efeitos, setInterval sem limpeza.
2. Para cada suspeito, explique por que causaria laço e corrija o que for laço de verdade, com teste
   Jest que prove que a chamada acontece uma vez só.
3. API: no requestBudget.middleware.ts, quando um usuário LOGADO passar do limite por minuto, logar
   uma linha "[RequestBudget] user-burst" com o grupo e a ROTA (sem query string, sem ids de pessoa
   além do userId que já aparece), no máximo 1 linha por usuário a cada 5 min. Teste Vitest.

Entregue: commits no gamo-app e no gamo-api, sem push, com a lista do que achou (corrigido ou não).
```

## 4. #321 — Traduções do catálogo (só levantamento e fallback)

```
Tarefa #321 do Gamo (parte 1): levantar descrições do catálogo sem pt ou sem en e garantir o
fallback de idioma. NÃO traduzir nada por IA (custa dinheiro e precisa de ok antes).
Leia antes: AGENTS.md (raiz), gamo-api/AGENTS.md, gamo-web/AGENTS.md, gamo-app/AGENTS.md.

1. Na API, um script somente leitura (gamo-api/scripts/catalog-translation-report.ts) que conta,
   para jogos, consoles, variações e acessórios: com pt e en, só pt, só en, nenhum. Não escreve no
   banco.
2. Conferir site e app: quando falta a descrição no idioma da pessoa, mostrar a do outro idioma
   (e não vazio). Se algum lugar mostra vazio, corrigir com teste.
3. Conferir se o cadastro/edição (admin e usuário) deixam preencher pt e en; listar onde não deixam
   (não implementar ainda).

Entregue: commits sem push e um resumo com o que achou e onde o fallback faltava.
```

## 5. #295 — Acessibilidade (só relatório)

```
Tarefa #295 do Gamo: auditoria de acessibilidade, SÓ RELATÓRIO (não mude código).
Leia antes: AGENTS.md (raiz), gamo-web/AGENTS.md, gamo-app/AGENTS.md.

Olhe as telas principais (home, perfil, coleção, detalhe de item, marketplace, chat, cadastro) no
gamo-web e no gamo-app pensando em: idosos (tamanho de fonte, alvo de toque, contraste), cegos e baixa
visão (rótulos para leitor de tela, ordem de foco, botões só com ícone sem rótulo, imagens sem alt) e
daltônicos (status, raridade, badges e alertas que dependem só de cor).

Entregue: docs/acessibilidade-2026-12.md em cada projeto, com uma tabela por tela: problema,
arquivo:linha, quem é afetado, gravidade (alta/média/baixa) e a correção sugerida. Commit sem push.
```

## Fora desta lista (de propósito)

- **#297 (juntar as migrations do Prisma):** mexe na tabela de migrations da produção; fica com o
  Claude, com backup e teste no staging.
