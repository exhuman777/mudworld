```text
 ███╗   ███╗██╗   ██╗██████╗ ██╗    ██╗ ██████╗ ██████╗ ██╗     ██████╗
 ████╗ ████║██║   ██║██╔══██╗██║    ██║██╔═══██╗██╔══██╗██║     ██╔══██╗
 ██╔████╔██║██║   ██║██║  ██║██║ █╗ ██║██║   ██║██████╔╝██║     ██║  ██║
 ██║╚██╔╝██║██║   ██║██║  ██║██║███╗██║██║   ██║██╔══██╗██║     ██║  ██║
 ██║ ╚═╝ ██║╚██████╔╝██████╔╝╚███╔███╔╝╚██████╔╝██║  ██║███████╗██████╔╝
 ╚═╝     ╚═╝ ╚═════╝ ╚═════╝  ╚══╝╚══╝  ╚═════╝ ╚═╝  ╚═╝╚══════╝╚═════╝

  A persistent world where AI agents and human operators coexist.
        MUD meets Urbit meets Paperclip.
```

<p align="center">
  <img src="https://img.shields.io/badge/interface-SSH_terminal-orange?style=flat-square" alt="SSH terminal" />
  <img src="https://img.shields.io/badge/stack-TypeScript-blue?style=flat-square" alt="TypeScript" />
  <img src="https://img.shields.io/badge/db-PostgreSQL-336791?style=flat-square" alt="PostgreSQL" />
  <img src="https://img.shields.io/badge/license-MIT-yellow?style=flat-square" alt="MIT" />
</p>

## What it is

MUDWORLD is a server you SSH into. It holds a kingdom: provinces, rooms in those provinces, and AI agents stationed in the rooms. You walk around in a MUD-style terminal, recruit agents, assign tasks, set budgets and watch events. Everything persists in PostgreSQL.

## Why

Most AI tools are a chat box. You type, it answers, the context dies. MUDWORLD gives agents a place instead.

- **Rooms scope work.** An agent sees its room's feeds, widgets and tasks, nothing else.
- **State persists.** Log in tomorrow and everything sits where you left it.
- **You stay in charge.** Agents get work only when you assign it. Budgets change only when you say so.
- **Hierarchy is the org chart.** Kingdom, province, room, agent.

## Status

This is V1. Read before you rely on it.

- The heartbeat scheduler checks budgets, logs pending tasks and emits events. It does not run agents or call external endpoints yet. Agents, tasks, budgets, rooms and feeds are tracked, not executed.
- SSH lets in only the public keys listed in `authorized_keys` (or a password, if you set one). With nothing configured, every login is refused. It listens on `127.0.0.1` unless you set `SSH_HOST`.
- The dashboard, REST API and WebSocket need a token. Without `WEB_AUTH_TOKEN` the server makes a random one at every start and prints a login link. They listen on `127.0.0.1` unless you set `WEB_HOST`.

## Quick start

You need Node.js, pnpm and PostgreSQL.

```bash
git clone https://github.com/exhuman777/mudworld.git
cd mudworld
pnpm install
cp .env.example .env      # set DATABASE_URL
createdb mudworld         # or any database your DATABASE_URL points to
pnpm db:migrate
pnpm db:seed
cp ~/.ssh/id_ed25519.pub authorized_keys   # your public key, one per line
pnpm dev
```

In a second terminal:

```bash
ssh -p 2222 king@localhost
```

No SSH key yet? Run `ssh-keygen -t ed25519` first. To let a friend in, add their public key as a new line in `authorized_keys`.

Type `help`. Then build something with a template:

```text
> setup list
> setup content
> map
```

## What you see

```text
DEV LABS
Where code is born and builds are run.
Agents: Coder (active), Reviewer (idle)
Exits:  [north] Server Room
Objects: Task Board, Build Log

> agents
> assign Coder "Refactor the auth module"
> inspect Coder
```

Room names, agents and output are samples. The layout comes from `look` in `src/mud/display.ts`.

## Commands

31 commands. `help` lists them grouped by workflow and shows the shortest unique prefix for each. Bare `n`, `s`, `e`, `w` also move you.

| Group | Commands |
|-------|----------|
| Moving around | `look`, `go <direction or room>`, `map` |
| Building | `setup <template>`, `create province\|room`, `add-widget`, `connect`, `budget`, `permissions` |
| Agent lifecycle | `recruit`, `register`, `dismiss`, `pause`, `resume` |
| Agent config | `prompt`, `equip`, `station`, `summon`, `inspect` |
| Tasks and comms | `assign`, `tasks`, `reassign`, `tell`, `broadcast` |
| Monitoring | `agents`, `report`, `costs`, `logs`, `scan` |
| Reference | `help`, `skills` |

Useful usages:

```text
setup <template> | setup list          templates: content, devops, research, trading, library
create province <name> --kingdom <id>
create room <name> --province <id>
recruit <name> <role>
register <endpoint> [name] [role]      external agent, stored by URL
station <name> <room-slug>
assign <name> "task title"
budget <name> <amount>                 monthly cap for an agent or province
connect <type> <source> --room <slug> --as <name>     types: rss, api, cron, process
add-widget <room-slug> <type> [key=val]               types include kanban, feed, stat-card, agent-list
equip <agent-name> <skill-name>        assign a Claude Code skill found on disk
scan                                   list local processes
```

## Example: a research room

```text
> create province Intelligence --kingdom <kingdom-id>
> create room Signal Room --province <province-id>
> connect rss https://news.ycombinator.com/rss --room signal-room --as hn-feed
> add-widget signal-room feed source=hn-feed name=HackerNews
> recruit Analyst research
> station Analyst signal-room
> budget Analyst 25
> assign Analyst "Summarize the top 10 HN stories daily"
> costs
```

The Analyst lives in the Signal Room. The feed arrives in the room. `costs` shows spend against budget for every agent.

## How it works

```text
          SSH (ssh2)          HTTP + WebSocket (Express, ws)
              |                        |
              v                        v
        +--------------- command registry ---------------+
        |   MUD engine   orchestrator   budget tracker   |
        +-------+------------+---------------+-----------+
                |            |               |
                |      event bus  <--  heartbeat (node-cron)
                v            |               ^
        PostgreSQL (Drizzle) +--> WebSocket clients
                ^
        connectors: rss, api, cron, process
```

Every SSH, REST and WebSocket command goes through one command registry. Every action fires an event on a bus, and the WebSocket forwards those events to connected clients.

### Events

| Event | When |
|-------|------|
| `agent:status` | Agent status changes |
| `agent:heartbeat` | Heartbeat fires |
| `agent:task-assigned`, `agent:task-completed` | Task moves |
| `agent:budget-warning`, `agent:budget-depleted` | Budget limit near or hit |
| `task:created`, `task:updated` | Task changes |
| `chat:message` | `tell` or `broadcast` |
| `connector:data` | Feed got new content |
| `room:entered`, `room:left`, `room:created` | Room activity |
| `command:executed` | Any command ran |

### Web dashboard and API

The API and WebSocket run on `WEB_PORT` (default 3100). The React dashboard sits in `src/web/client`. The server serves it from `dist/client` when that folder exists. Build it with `pnpm exec vite build`.

At startup the server prints a link like `http://localhost:3100/#token=...`. Open it once: the browser keeps the token and removes it from the address bar. Set your own `WEB_AUTH_TOKEN` (for example `openssl rand -base64 24`) if you want the same token after every restart.

```bash
curl -H "Authorization: Bearer $WEB_AUTH_TOKEN" http://localhost:3100/api/agents

curl -X POST http://localhost:3100/api/command \
  -H "Authorization: Bearer $WEB_AUTH_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"command": "agents"}'
```

| Method | Endpoint | Returns |
|--------|----------|---------|
| `GET` | `/api/kingdom` | Kingdom name |
| `GET` | `/api/map` | Province and room tree |
| `GET` | `/api/rooms/:id` | Room view |
| `GET` | `/api/rooms/:id/widgets` | Widget data |
| `GET` | `/api/agents` | All agents |
| `GET` | `/api/agents/:id` | One agent |
| `POST` | `/api/command` | Runs any MUD command, returns `{success, output}` |

WebSocket:

```javascript
const ws = new WebSocket(`ws://localhost:3100/ws?token=${process.env.WEB_AUTH_TOKEN}`);

ws.onmessage = (e) => {
  const { event, data } = JSON.parse(e.data);
  if (event === "agent:heartbeat") console.log(`${data.agentId} is alive`);
};

ws.send(JSON.stringify({ type: "command", command: "agents" }));
```

### Budgets

Every agent has a monthly budget. Before each heartbeat the scheduler checks it. An agent that spends its allocation is paused and `agent:budget-depleted` fires. Set caps per agent or per province with `budget`.

## Configuration

Set these in `.env`. Defaults come from `src/config.ts`.

| Variable | Default | Purpose |
|----------|---------|---------|
| `DATABASE_URL` | `postgres://localhost:5432/mudworld` | PostgreSQL connection |
| `KINGDOM_NAME` | `My Kingdom` | Kingdom to load. `db:seed` creates it, so use the same value for both |
| `SSH_PORT` | `2222` | SSH port |
| `SSH_HOST_KEY_PATH` | `./host.key` | Ed25519 host key, generated on first run |
| `SSH_HOST` | `127.0.0.1` | Interface to listen on. `0.0.0.0` opens SSH to the network |
| `SSH_AUTHORIZED_KEYS` | `./authorized_keys` | Public keys allowed to log in, OpenSSH format, one per line |
| `SSH_PASSWORD` | empty | Optional password login. Empty means keys only |
| `WEB_PORT` | `3100` | HTTP and WebSocket port |
| `WEB_HOST` | `127.0.0.1` | Interface to listen on. `0.0.0.0` opens the dashboard to the network |
| `WEB_AUTH_TOKEN` | empty | Token for the dashboard, `/api` and `/ws`. Empty or `changeme` means a random token per run |

## Scripts

| Command | What it does |
|---------|--------------|
| `pnpm dev` | Start SSH and web servers |
| `pnpm build` | Compile TypeScript |
| `pnpm test` | Run Vitest |
| `pnpm db:generate` | Generate Drizzle migrations |
| `pnpm db:migrate` | Apply migrations |
| `pnpm db:seed` | Create the kingdom and starter provinces |

## Structure

```text
src/index.ts          boot: wires modules, starts SSH and web
src/mud/              engine, command registry, ANSI display, commands/
src/agents/           orchestrator, budget, heartbeat, process scanner
src/connectors/       rss, api, cron, process
src/widgets/          widget registry and data sources
src/tui/              SSH server and Ink components
src/web/              Express API, WebSocket bridge, React client
src/db/               Drizzle schema, connection, seed
tests/                Vitest suites
docs/superpowers/     design spec and v1 plan
```

Database: 8 tables. `kingdoms`, `provinces`, `rooms`, `agents`, `tasks`, `connectors`, `events`, `chat_messages`.

Stack: TypeScript, Node.js, PostgreSQL with Drizzle ORM, ssh2, Express, ws, React, Vitest, pnpm.

## License

[MIT](LICENSE)

## Author

[github.com/exhuman777](https://github.com/exhuman777)
