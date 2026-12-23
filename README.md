# Gamo Workspace

Workspace raiz da plataforma **Gamo** (colecionismo de games, marketplace P2P, leilões, feed social, torneios retrô em nuvem e o mundo 2D Gamo City).

Este repositório versiona a documentação compartilhada, skills/agentes de IA e scripts de automação/staging. Os 5 projetos da plataforma vivem em repositórios Git próprios lado a lado nesta pasta (ignorados pelo `.gitignore` da raiz).

---

## Repositórios

| Pasta | Stack | Função | Documentação |
|---|---|---|---|
| `gamo-api/` | Node.js 22 + Express 5 + Prisma 7 | API REST, Socket.IO, crons, servidor do mundo e worker de importação | [gamo-api/README.md](./gamo-api/README.md) · [AGENTS](./gamo-api/AGENTS.md) |
| `gamo-web/` | Next.js 16 + React 19 + Tailwind 4 | Plataforma web principal (`www.gamo.games`) | [gamo-web/README.md](./gamo-web/README.md) · [AGENTS](./gamo-web/AGENTS.md) |
| `gamo-app/` | Expo SDK 58 + React Native 0.88 | App mobile iOS e Android | [gamo-app/README.md](./gamo-app/README.md) · [AGENTS](./gamo-app/AGENTS.md) |
| `gamo-admin/` | Vite + React + Refine + MUI 9 | Painel administrativo (`admin.gamo.games`) | [gamo-admin/README.md](./gamo-admin/README.md) · [AGENTS](./gamo-admin/AGENTS.md) |
| `gamo-city/` | Vite + React + Phaser 4 | Mundo 2D em pixel art (`www.gamo.games/city/`) | [gamo-city/README.md](./gamo-city/README.md) · [AGENTS](./gamo-city/AGENTS.md) |

---

## Setup em máquina nova

Clone este repositório e execute o script de bootstrap no **Git Bash** (Windows) ou shell Unix para clonar (ou atualizar com `git pull --ff-only`) todos os 5 subprojetos:

```bash
./bootstrap.sh
```

> Os arquivos `.env` de cada subprojeto não ficam no Git e precisam ser configurados localmente.

---

## Scripts e ferramentas da raiz

- **`./bootstrap.sh`** — clona ou atualiza os 5 repositórios lado a lado.
- **`./staging.sh [api|web|city|admin]`** (ou dois cliques em `staging.cmd` no Windows) — publica manualmente a branch atual (apenas alterações commitadas) no ambiente de staging (`https://staging.gamo.games` / `https://admin-staging.gamo.games`). Sem argumentos, abre menu interativo.
- **`node tools/gamo-admin.mjs tasks|features ...`** — CLI para criar, listar, atualizar e concluir tarefas (`admin → Tarefas`) e fichas do catálogo de funcionalidades (`admin → Funcionalidades`) usando `~/.gamo/automation-key` (ou `GAMO_AUTOMATION_KEY`). Veja os exemplos no topo de [tools/gamo-admin.mjs](./tools/gamo-admin.mjs).

---

## Produção (visão geral)

- **VPS Hostinger (`/opt/gamo`):** Docker Compose + Caddy (`caddy`, `web`, `api`, `world`, `import-worker`, `search` (Meilisearch), `postgres`, `coturn`, `dozzle`) atrás da Cloudflare.
  - `gamo-api`: push em `master` dispara `.github/workflows/deploy-vps.yml` no runner self-hosted da própria VPS (build, `prisma migrate deploy` no start, swap sem queda e recriação de `world` e `import-worker`).
  - `gamo-web`: push em `main` dispara `.github/workflows/deploy-vps.yml` no runner da VPS (build Next standalone, `rsync` de `public/images/` e swap sem queda).
  - `gamo-city`: deploy manual via `pnpm deploy:vps` dentro de `gamo-city/` (envia build estático com base `/city` para `/opt/gamo/static/city`).
- **Cloudflare Workers Builds (`admin.gamo.games`):** `gamo-admin` é publicado a cada push em `master`.
- **EAS / Lojas (`gamo-app`):** builds iOS/Android e atualizações OTA fora da VPS.

---

## Leitura recomendada

- [AGENTS.md](./AGENTS.md) — regras globais, arquitetura de produção/staging e convenções do monorepo.
- [COMECE-AQUI.md](./COMECE-AQUI.md) — guia de passagem de contexto e padrões atuais (especialmente para o Gamo City).
- [gamo-api/deploy/README.md](./gamo-api/deploy/README.md) — runbook completo da VPS, backups, staging e rollback.
