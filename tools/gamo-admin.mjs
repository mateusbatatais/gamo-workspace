#!/usr/bin/env node
// tools/gamo-admin.mjs — mexer em admin → Tarefas e no catálogo de
// Funcionalidades pela chave de automação (sem migration, sem deploy).
//
// A chave fica FORA do Git, em ~/.gamo/automation-key (gerada em admin →
// Sistema → Chaves de automação). Também aceita GAMO_AUTOMATION_KEY.
// API padrão: https://api.gamo.games (GAMO_API_URL troca, ex.: staging).
//
// Uso (Node 18+):
//   node tools/gamo-admin.mjs tasks list [--status TODO,INBOX] [--q texto] [--limit 50]
//   node tools/gamo-admin.mjs tasks show 94
//   node tools/gamo-admin.mjs tasks meta            (ids dos admins para --assignees 12,34)
//   node tools/gamo-admin.mjs tasks create --title "..." [--description "..."] [--type TASK]
//        [--priority NORMAL] [--platforms WEB,APP] [--section "..."] [--status INBOX] [--due 2026-12-31]
//   node tools/gamo-admin.mjs tasks update 94 --status TODO --priority HIGH --due 2026-12-12
//   node tools/gamo-admin.mjs tasks done 94 [--note "o que foi feito"]
//   node tools/gamo-admin.mjs tasks cancel 94 [--note "motivo"]
//   node tools/gamo-admin.mjs tasks block 94 --reason "esperando X"
//   node tools/gamo-admin.mjs tasks comment 94 "texto"
//   node tools/gamo-admin.mjs tasks delete 94
//   node tools/gamo-admin.mjs features list [--q texto]
//   node tools/gamo-admin.mjs features show 56
//   node tools/gamo-admin.mjs features create --json '{"title":"...","summary":"...","area":"COLLECTION",...}'
//   node tools/gamo-admin.mjs features update 56 --json '{"status":"LIVE"}'
//   node tools/gamo-admin.mjs features delete 56
// Saída: JSON (para a IA ler). --json aceita também @caminho/arquivo.json.
import { readFileSync, existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const API = (process.env.GAMO_API_URL || "https://api.gamo.games").replace(/\/+$/, "");

function loadKey() {
  if (process.env.GAMO_AUTOMATION_KEY) return process.env.GAMO_AUTOMATION_KEY.trim();
  const file = join(homedir(), ".gamo", "automation-key");
  if (!existsSync(file)) {
    fail(`Chave não encontrada. Gere em admin → Sistema → Chaves de automação e salve em ${file}`);
  }
  return readFileSync(file, "utf8").trim();
}

function fail(message, code = 1) {
  console.error(JSON.stringify({ error: message }));
  process.exit(code);
}

function parseArgs(argv) {
  const positional = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg.startsWith("--")) {
      const name = arg.slice(2);
      const next = argv[i + 1];
      if (next === undefined || next.startsWith("--")) flags[name] = true;
      else {
        flags[name] = next;
        i++;
      }
    } else positional.push(arg);
  }
  return { positional, flags };
}

const csv = (v) =>
  String(v)
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

function readJsonFlag(value) {
  if (typeof value !== "string") fail("Informe --json '{...}' ou --json @arquivo.json");
  const raw = value.startsWith("@") ? readFileSync(value.slice(1), "utf8") : value;
  try {
    return JSON.parse(raw);
  } catch {
    fail("JSON inválido em --json");
  }
}

async function call(method, path, body) {
  const res = await fetch(`${API}/api/automation${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${loadKey()}`,
      "Content-Type": "application/json",
      "User-Agent": "gamo-admin-cli/1",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let data;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!res.ok) fail(`${res.status} ${typeof data === "object" ? JSON.stringify(data) : data}`);
  return data;
}

const out = (data) => console.log(JSON.stringify(data, null, 2));

function taskFields(flags) {
  const body = {};
  if (flags.title !== undefined) body.title = String(flags.title);
  if (flags.description !== undefined) body.description = flags.description === "null" ? null : String(flags.description);
  if (flags.type !== undefined) body.type = String(flags.type);
  if (flags.status !== undefined) body.status = String(flags.status);
  if (flags.priority !== undefined) body.priority = String(flags.priority);
  if (flags.platforms !== undefined) body.platforms = csv(flags.platforms);
  if (flags.section !== undefined) body.section = flags.section === "null" ? null : String(flags.section);
  if (flags.due !== undefined) body.dueDate = flags.due === "null" ? null : String(flags.due);
  if (flags.reason !== undefined) body.blockedReason = String(flags.reason);
  if (flags.links !== undefined) body.links = csv(flags.links);
  if (flags.assignees !== undefined) body.assigneeIds = csv(flags.assignees).map(Number);
  return body;
}

async function tasks(cmd, positional, flags) {
  const id = positional[0];
  switch (cmd) {
    case "list": {
      const qs = new URLSearchParams();
      if (flags.status) qs.set("status", String(flags.status));
      if (flags.priority) qs.set("priority", String(flags.priority));
      if (flags.platform) qs.set("platform", String(flags.platform));
      if (flags.q) qs.set("q", String(flags.q));
      qs.set("limit", String(flags.limit || 100));
      qs.set("sort", String(flags.sort || "recent"));
      const data = await call("GET", `/tasks?${qs}`);
      const items = Array.isArray(data) ? data : data.items || data.data || data;
      return out(
        Array.isArray(items)
          ? items.map((t) => ({ id: t.id, status: t.status, priority: t.priority, dueDate: t.dueDate, title: t.title }))
          : data,
      );
    }
    case "show":
      return out(await call("GET", `/tasks/${id}`));
    case "meta":
      // Admins (para --assignees), seções usadas e contagens.
      return out(await call("GET", "/tasks/meta"));
    case "create": {
      const body = taskFields(flags);
      if (!body.title) fail("--title é obrigatório");
      return out(await call("POST", "/tasks", body));
    }
    case "update":
      return out(await call("PATCH", `/tasks/${id}`, taskFields(flags)));
    case "done":
    case "cancel": {
      if (flags.note) await call("POST", `/tasks/${id}/comments`, { body: String(flags.note) });
      return out(await call("PATCH", `/tasks/${id}`, { status: cmd === "done" ? "DONE" : "CANCELED" }));
    }
    case "block": {
      if (!flags.reason) fail("--reason é obrigatório para bloquear");
      return out(await call("PATCH", `/tasks/${id}`, { status: "BLOCKED", blockedReason: String(flags.reason) }));
    }
    case "comment": {
      const text = positional.slice(1).join(" ") || flags.text;
      if (!text) fail('Informe o texto: tasks comment <id> "texto"');
      return out(await call("POST", `/tasks/${id}/comments`, { body: String(text) }));
    }
    case "delete":
      return out(await call("DELETE", `/tasks/${id}`));
    default:
      fail(`Comando de tarefas desconhecido: ${cmd}`);
  }
}

async function features(cmd, positional, flags) {
  const id = positional[0];
  switch (cmd) {
    case "list": {
      const qs = new URLSearchParams();
      if (flags.q) qs.set("q", String(flags.q));
      return out(await call("GET", `/features${qs.toString() ? `?${qs}` : ""}`));
    }
    case "show":
      return out(await call("GET", `/features/${id}`));
    case "create":
      return out(await call("POST", "/features", readJsonFlag(flags.json)));
    case "update":
      return out(await call("PATCH", `/features/${id}`, readJsonFlag(flags.json)));
    case "delete":
      return out(await call("DELETE", `/features/${id}`));
    default:
      fail(`Comando de funcionalidades desconhecido: ${cmd}`);
  }
}

const { positional, flags } = parseArgs(process.argv.slice(2));
const [area, cmd, ...rest] = positional;
if (area === "tasks") await tasks(cmd, rest, flags);
else if (area === "features") await features(cmd, rest, flags);
else fail("Uso: node tools/gamo-admin.mjs <tasks|features> <comando> ... (veja o topo do arquivo)");
