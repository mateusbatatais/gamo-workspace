# Plano — Onda 2D: anti-scraping, ligar o bloqueio (2026-11-28)

> Plano para executar no Antigravity. Levantado no código pelo Claude em 2026-11-28.
> Desenho técnico: `gamo-api/docs/ANTI_SCRAPING_ROADMAP.md` (etapas 2, 3, 4 e "pendências menores").
> Tarefas de origem em **admin → Tarefas**:
> - #68 revisar Termos e Privacidade (Mateus aprova; o Antigravity faz 2 ajustes pequenos);
> - #69 coletar logs e calibrar;
> - #70 ligar o bloqueio e acompanhar;
> - #73 pendências menores.
>
> Fica **fora** (roadmap): #72 registros canário.

## Antes de começar (obrigatório)

Valem as regras da Onda 1 (`docs/planos/2026-11-27-onda-1-rapidas.md` › "Antes de começar"):
- uma etapa por vez, com teste junto;
- commit seletivo, sem `--no-verify` e **sem push**;
- português nos textos;
- sem `any`.

Mais estas:
- **Na VPS, só leitura**, a não ser onde o plano diz o contrário. Nunca imprimir `*.env`.
- Logs de produção têm IP. O arquivo de logs (`limites.txt`) fica **fora do repositório** e é apagado
  no fim. No relatório para o Mateus, só IP truncado (o log já trunca) e números agregados.
- **Ligar o bloqueio (Etapa 4) só depois do ok do Mateus** sobre a calibragem e os Termos.

## Como está hoje

- `gamo-api/src/middleware/requestBudget.middleware.ts` conta acessos por IP (anônimo) e por conta,
  em grupos: catálogo, busca, detalhe, preço, mercado, perfil público, sitemap e outros.
- Os limites ficam em `BUDGET_LIMITS` (~44-66) e os sinais de varredura em `SCRAPING_THRESHOLDS`
  (`src/shared/scrapingDetector.ts` ~20-25).
- O modo é `RATE_LIMIT_MODE`, que não está definido no `api.env`, então vale **report**: só registra
  (`would-block`, `would-reject`, `would-forbid`, `[RequestBudget] stats` a cada 5 min,
  `[ScrapingDetector] signal`) e ninguém é bloqueado.
- O SSR do site manda `X-Internal-Token` (`gamo-web/lib/internalApi.ts`) e fica fora do limite. A
  equipe (ADMIN/SUPER_ADMIN) também.
- **Lacunas conhecidas:**
  - o build do web roda sem token, então em enforce o sitemap gerado no build sai vazio até
    revalidar (1 h);
  - não há botão para liberar um IP bloqueado (só expira em 24 h ou no restart);
  - o banner de beta ainda diz que os dados "são obtidos via scraping" (`gamo-web/messages/pt.json`
    ~5142, e o equivalente em `en.json`).

---

## Etapa 1 — Termos e Privacidade

Os trechos sobre robôs já foram **escritos e publicados em 2026-10-28** (gamo-web `69317e08`). O que
falta é o Mateus ler e dar o ok. A recomendação do Claude é **aprovar como está**, com dois ajustes
pequenos, que o Antigravity faz:

1. **Privacidade › direitos do titular** (`Privacy.sections.userRights.items`, em `pt.json` ~4608 e
   em `en.json`): na frase sobre revisão de decisões automatizadas, incluir "limitação temporária de
   acesso por padrão de coleta automatizada" entre os exemplos. É o que a lei pede (LGPD art. 20)
   para essa limitação automática.
2. **Banner de beta** (`pt.json` ~5142 e `en.json`): tirar a frase de que os dados "são obtidos via
   scraping". Dizer que vêm de bases públicas e da comunidade. Hoje o próprio site se contradiz com os
   Termos.

Sempre pt e en juntos, atualizando o `lastUpdated` da Privacidade. Mostre os dois textos ao Mateus
antes de commitar.

**Trechos já publicados, para o Mateus conferir** (em `gamo-web/messages/pt.json`):
- **Termos › condutas proibidas** (~4840-4843): proíbem robôs e scrapers, chamar a API fora do site e
  do app, copiar a base para outro produto, treinar IA com os dados sem autorização e contornar
  limites.
- **Termos › propriedade intelectual** (~4824): o catálogo é base de dados protegida (Lei 9.610/98).
- **Termos › encerramento** (~4884-4885): coleta automatizada pode encerrar a conta. Acesso em volume
  pode ser limitado por 24 h, sem encerrar a conta, com revisão pelo contato@gamo.games.
- **Privacidade › dados coletados, finalidade e retenção** (~4481, ~4511, ~4589): conta acessos por IP
  ou conta só para limitar abuso; contagem na memória por até 24 h; IP truncado nos registros.

## Etapa 2 — Coletar uma semana de logs

1. Na VPS, gerar o arquivo com o comando do roadmap (seção "Etapa 2"):
   `docker compose logs --since 168h api | grep -E "RequestBudget|ScrapingDetector" > limites.txt`
2. Copiar para a máquina local, para uma pasta fora dos repositórios, e apagar o arquivo da VPS.
3. Se a API foi reiniciada no meio da semana, os contadores zeraram, mas as linhas de `stats` continuam
   valendo. Anote no relatório quantos dias de dado vieram.

## Etapa 3 — Calibrar

Analisar o arquivo pelos critérios do roadmap (seção "Etapa 3"):
- **p99 de usuário real** bem abaixo de `BUDGET_LIMITS`, por grupo, por minuto e por dia, separando
  anônimo e conta. Atenção a muitos celulares atrás do mesmo IP de operadora (CGNAT).
- **Top 20:** ninguém real (lojista grande, equipe) pode cair no limite.
- **`would-forbid` vindo do próprio site** significa que algum ponto do SSR está sem token. Achar e
  corrigir antes de ligar.
- **Sinais de varredura** vindos de usuário legítimo: ajustar `SCRAPING_THRESHOLDS`.

Entregar ao Mateus um relatório curto (tabela por grupo: p50, p95, p99, limite atual e limite
proposto) e **só então** mudar os números e os testes do `requestBudget` e do `scrapingDetector`.

## Etapa 4 — Preparar e ligar o bloqueio

1. **Sitemap no build:** passar o `INTERNAL_API_TOKEN` para o build do web como build secret do
   BuildKit (`RUN --mount=type=secret`), sem gravar na imagem. Ajustar o `Dockerfile` do web e o
   workflow de deploy. Antes de mexer no workflow, mostre ao Mateus o que muda.
2. **Liberar IP no admin:**
   - rota SUPER_ADMIN na API para listar as restrições de IP ativas (IP truncado na tela, até quando)
     e liberar uma, usando `liftRestriction` de `scrapingDetector.ts`;
   - botão na aba Riscos do admin;
   - grava no `AuditLog`.
3. **Ligar** (depois do ok do Mateus):
   - backup do `api.env`, acrescentar `RATE_LIMIT_MODE=enforce` e `docker compose up -d api`;
   - documentar no `gamo-api/deploy/README.md` como voltar (`report`).
4. **Acompanhar por 7 dias:**
   - 429 nos logs;
   - alertas `CATALOG_SCRAPING` na aba Riscos;
   - Search Console e sitemap;
   - reclamações.
   Relatório ao Mateus no fim.

## Etapa 5 — Pendências menores (avaliar, não implementar)

Os sinais "intervalo regular entre requisições" e "paginação sequencial até o fim" têm risco de falso
positivo. Só avaliar com os dados da Etapa 3 e dizer se vale fazer. Se valer, vira tarefa nova.

---

## Quando terminar

Entregue ao Mateus:
1. commits por repositório;
2. o relatório da calibragem;
3. o passo a passo para ligar e desligar;
4. pendências no formato da inclusão rápida.

Atualize o `ANTI_SCRAPING_ROADMAP.md` (o que foi feito) e marque a ficha "Anti-scraping" no catálogo
de funcionalidades como no ar quando o enforce estiver ligado. Rode a revisão LGPD (logs com IP,
rota nova de restrições). O Claude confere antes do push.
