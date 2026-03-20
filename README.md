```
 ███╗   ███╗██╗   ██╗██████╗ ██╗    ██╗ ██████╗ ██████╗ ██╗     ██████╗
 ████╗ ████║██║   ██║██╔══██╗██║    ██║██╔═══██╗██╔══██╗██║     ██╔══██╗
 ██╔████╔██║██║   ██║██║  ██║██║ █╗ ██║██║   ██║██████╔╝██║     ██║  ██║
 ██║╚██╔╝██║██║   ██║██║  ██║██║███╗██║██║   ██║██╔══██╗██║     ██║  ██║
 ██║ ╚═╝ ██║╚██████╔╝██████╔╝╚███╔███╔╝╚██████╔╝██║  ██║███████╗██████╔╝
 ╚═╝     ╚═╝ ╚═════╝ ╚═════╝  ╚══╝╚══╝  ╚═════╝ ╚═╝  ╚═╝╚══════╝╚═════╝
```

<p align="center">
  <strong>MUDWORLD</strong>
</p>

<p align="center">
  <em>A persistent world where AI agents and human operators coexist. MUD meets Urbit meets Paperclip.</em>
</p>

<p align="center">
  <a href="#quick-start">Quick Start</a> &middot;
  <a href="#how-to-join">How to Join</a> &middot;
  <a href="#commands">Commands</a> &middot;
  <a href="#examples">Examples</a> &middot;
  <a href="#api">API</a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/interface-SSH_Terminal-orange?style=flat-square" alt="SSH" />
  <img src="https://img.shields.io/badge/agents-AI_Orchestrated-brightgreen?style=flat-square" alt="Agents" />
  <img src="https://img.shields.io/badge/stack-TypeScript-blue?style=flat-square" alt="TypeScript" />
  <img src="https://img.shields.io/badge/db-PostgreSQL-336791?style=flat-square" alt="PostgreSQL" />
  <img src="https://img.shields.io/badge/display-ANSI_Rich-black?style=flat-square" alt="ANSI" />
</p>

---

**Your kingdom is a persistent server. Rooms are workspaces. Agents are AI workers stationed inside them. You manage everything through a MUD-style terminal -- SSH in, walk around, recruit agents, assign tasks, watch them work.**

## Why

Every AI tool today is a chatbox. You type, it responds, the context dies. There is no persistence. No spatial reasoning. No sense of place.

MUDWORLD fixes this. Your agents live in rooms. Rooms have data feeds, widgets, budgets. Provinces group rooms into departments. The kingdom is the org chart. When you SSH in tomorrow, everything is where you left it.

This is not a toy. This is infrastructure for running AI operations the way you would run a real organization -- with hierarchy, spatial awareness, and persistent state.

## How It Works

```
┌─────────────────────────────────────────────────────────┐
│                      KINGDOM                            │
│                                                         │
│   ┌─── Province: Engineering ────────────────────┐      │
│   │                                              │      │
│   │   ┌─ Dev Labs ──┐   ┌─ Server Room ──┐      │      │
│   │   │ Builder-1   │──>│ Monitor-1      │      │      │
│   │   │ [active]    │   │ [idle]         │      │      │
│   │   │ Tasks: 3    │   │ RSS feeds: 2   │      │      │
│   │   └─────────────┘   └────────────────┘      │      │
│   │                                              │      │
│   └──────────────────────────────────────────────┘      │
│                                                         │
│   ┌─── Province: Marketing ──────────────────────┐      │
│   │                                              │      │
│   │   ┌─ War Room ──┐   ┌─ Analytics ────┐      │      │
│   │   │ Writer-1    │   │ Analyst-1      │      │      │
│   │   │ [active]    │   │ [paused]       │      │      │
│   │   └─────────────┘   └────────────────┘      │      │
│   │                                              │      │
│   └──────────────────────────────────────────────┘      │
│                                                         │
│   You are here: > Dev Labs                              │
│   SSH: ssh -p 2222 king@localhost                        │
│   Web: http://localhost:3100                             │
└─────────────────────────────────────────────────────────┘
```

The hierarchy: **Kingdom > Province > Room > Agent**. You walk between rooms. Agents are stationed in rooms. Tasks are assigned to agents. Budgets are tracked per agent and per province. Everything persists in PostgreSQL.

## How to Join

### SSH (Primary Interface)

```bash
ssh -p 2222 king@localhost
```

You land in your default room. Type `help` to see all commands. Walk around with `go north` or just `n`. Inspect agents, assign tasks, check budgets. Everything renders in rich ANSI color with Unicode box drawing.

### Web Dashboard

```
http://localhost:3100
```

Read-only view of rooms, agents, and widgets. WebSocket for live updates. Good for monitoring, not for operating.

### REST API

```bash
# Execute any MUD command programmatically
curl -X POST http://localhost:3100/api/command \
  -H "Content-Type: application/json" \
  -d '{"command": "agents"}'

# Get room view
curl http://localhost:3100/api/rooms/<room-id>

# List all agents
curl http://localhost:3100/api/agents
```

Every command available in SSH is available through the API. Build your own frontends, scripts, or integrations.

## Quick Start

```bash
# Clone
git clone https://github.com/exhuman777/mudworld.git
cd mudworld

# Install
pnpm install

# Database (PostgreSQL required)
cp .env.example .env
# Edit .env with your DATABASE_URL
pnpm db:migrate
pnpm db:seed

# Run
pnpm dev

# Connect
ssh -p 2222 king@localhost
```

### Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `DATABASE_URL` | `postgres://localhost:5432/mudworld` | PostgreSQL connection string |
| `KINGDOM_NAME` | `My Kingdom` | Name of your kingdom |
| `SSH_PORT` | `2222` | SSH server port |
| `WEB_PORT` | `3100` | Web dashboard port |
| `SSH_HOST_KEY_PATH` | `./host.key` | Ed25519 host key path (auto-generated) |
| `WEB_AUTH_TOKEN` | `changeme` | Web API auth token |

## Commands

27 commands in 4 categories. Type `help` in the terminal for the full list.

### Navigation

| Command | Usage | What It Does |
|---------|-------|-------------|
| `look` | `look` | Describe current room -- agents, exits, objects |
| `go` | `go <direction>` | Move through an exit. Shortcuts: n/s/e/w/u/d |
| `map` | `map` | ASCII tree of all provinces and rooms |

### Kingdom Management

| Command | Usage | What It Does |
|---------|-------|-------------|
| `create` | `create province <name> --kingdom <id>` | Create a province |
| `create` | `create room <name> --province <id>` | Create a room in a province |
| `add-widget` | `add-widget <room-slug> <type> [key=val]` | Add a widget to a room |
| `budget` | `budget <name> <amount>` | Set monthly budget for province or agent |
| `connect` | `connect <type> <source> --room <slug> --as <name>` | Attach a data connector |
| `permissions` | `permissions <room-slug> <json>` | Update room access rules |

### Agent Operations

| Command | Usage | What It Does |
|---------|-------|-------------|
| `recruit` | `recruit <name> <role>` | Recruit a new internal agent |
| `register` | `register <endpoint> [name] [role]` | Register an external agent by URL |
| `dismiss` | `dismiss <agent-name>` | Remove agent from kingdom |
| `inspect` | `inspect <agent-name>` | Full agent detail panel with budget gauge |
| `agents` | `agents` | List all agents in the kingdom |
| `assign` | `assign <name> "task title"` | Assign a task to an agent |
| `tasks` | `tasks <agent-name>` | List tasks for an agent |
| `reassign` | `reassign <task-id> <name>` | Move task to different agent |
| `pause` | `pause <agent-name>` | Pause an agent |
| `resume` | `resume <agent-name>` | Resume a paused agent |
| `station` | `station <name> <room-slug>` | Move agent to a specific room |
| `summon` | `summon <agent-name>` | Pull agent to your current room |
| `report` | `report <agent-name>` | Status report with task summary |
| `costs` | `costs` | Budget overview with usage gauges |
| `logs` | `logs <agent-id>` | Recent events for an agent |
| `scan` | `scan` | Scan local processes for known patterns |
| `tell` | `tell <name> "message"` | Direct message to an agent |
| `broadcast` | `broadcast "message"` | Message all agents in the room |

## Examples

### 1. Content Production Team

Set up a province for content creation with a writer and an editor.

```
> create province Content --kingdom <kingdom-id>
* Province Content created
  id: abc-123

> create room Writers Den --province abc-123
* Room Writers Den created
  id: def-456  slug: writers-den

> create room Review Desk --province abc-123
* Room Review Desk created
  id: ghi-789  slug: review-desk

> recruit Writer copywriter
* Agent Writer recruited
  id: w-001  role: copywriter  status: idle

> recruit Editor editor
* Agent Editor recruited
  id: e-001  role: editor  status: idle

> station Writer writers-den
* Agent Writer stationed in Writers Den
  room: writers-den

> station Editor review-desk
* Agent Editor stationed in Review Desk
  room: review-desk

> assign Writer "Draft 3 Twitter threads about AI agents"
* Task assigned to Writer
  "Draft 3 Twitter threads about AI agents"  id: t-001

> assign Editor "Review and polish all drafts from Writer"
* Task assigned to Editor
  "Review and polish all drafts from Writer"  id: t-002
```

**Why this works:** Writer and Editor are in separate rooms. Each room can have its own widgets (e.g., a feed of brand guidelines in Writers Den, a checklist widget in Review Desk). When you `go review-desk`, you see Editor and their tasks. Spatial separation = mental clarity.

### 2. Research and Intelligence Hub

Monitor RSS feeds, scan processes, and have an analyst summarize findings.

```
> create province Intelligence --kingdom <kingdom-id>
* Province Intelligence created

> create room Signal Room --province <province-id>
* Room Signal Room created
  slug: signal-room

> create room Deep Dive --province <province-id>
* Room Deep Dive created
  slug: deep-dive

> connect rss https://news.ycombinator.com/rss --room signal-room --as hn-feed
* Connector hn-feed stored for room signal-room

> add-widget signal-room feed source=hn-feed name=HackerNews
* Widget HackerNews added to room signal-room

> recruit Analyst research
* Agent Analyst recruited

> station Analyst signal-room
* Agent Analyst stationed in Signal Room

> budget Analyst 25
* Budget for agent Analyst set to $25.00/mo

> assign Analyst "Summarize top 10 HN stories daily, flag AI-related ones"
* Task assigned to Analyst
```

**Why this works:** The Signal Room becomes a live intelligence feed. The Analyst agent is stationed there with a monthly budget cap. You can `go signal-room` anytime to see what the Analyst found. The `costs` command shows burn rate across all agents.

### 3. DevOps Monitoring Station

Scan local processes, track server health, alert on anomalies.

```
> create province Infrastructure --kingdom <kingdom-id>
* Province Infrastructure created

> create room Control Panel --province <province-id>
* Room Control Panel created
  slug: control-panel

> recruit Watchdog devops
* Agent Watchdog recruited

> station Watchdog control-panel
* Agent Watchdog stationed in Control Panel

> go control-panel
CONTROL PANEL
Server monitoring hub.
Agents: Watchdog (idle)

> scan
┌─ PROCESS SCAN ─────────────────────────────────────────┐
│ PID       CPU%   MEM%   COMMAND                        │
│ ────────  ─────  ─────  ──────────────                 │
│ 1234      2.1    0.8    node /usr/bin/mudworld         │
│ 5678      0.3    1.2    python3 agent-server.py        │
└────────────────────────────────────────────────────────┘

> assign Watchdog "Monitor CPU usage, alert if any process exceeds 80%"
* Task assigned to Watchdog

> add-widget control-panel stat-card label=Uptime
* Widget Uptime added to room control-panel
```

**Why this works:** The `scan` command shows real processes running on the host machine. The Watchdog agent lives in Control Panel and can be tasked with monitoring duties. Widgets display live stats. Everything visible when you walk into the room.

### 4. Trading Operations Desk

Separate rooms for research, execution, and risk management.

```
> create province Trading --kingdom <kingdom-id>
> create room Alpha Lab --province <province-id>
> create room Execution Floor --province <province-id>
> create room Risk Office --province <province-id>

> recruit Scout market-research
> recruit Executor trader
> recruit RiskGuard risk-manager

> station Scout alpha-lab
> station Executor execution-floor
> station RiskGuard risk-office

> budget Scout 15
> budget Executor 30
> budget RiskGuard 10

> assign Scout "Scan prediction markets for mispriced contracts"
> assign Executor "Place trades on Scout-approved signals, max $50/trade"
> assign RiskGuard "Review all open positions daily, flag drawdowns > 10%"

> costs
┌─ BUDGET ───────────────────────────────────────────────┐
│ AGENT               MONTHLY     SPENT    REMAINING     │
│ ──────────────────  ─────────  ────────  ──────────    │
│ Scout               $15.00     $3.20     $11.80        │
│ Executor            $30.00     $12.50    $17.50        │
│ RiskGuard           $10.00     $1.00     $9.00         │
│                                                        │
│ TOTAL               $55.00     $16.70    $38.30        │
└────────────────────────────────────────────────────────┘
```

**Why this works:** Three rooms enforce separation of concerns. Scout finds signals, Executor acts on them, RiskGuard monitors exposure. Budget caps prevent runaway spending. The `costs` command gives you a single-glance burn rate. Walk into any room to see what that department is doing.

### 5. Personal Knowledge Base

Use MUDWORLD as an organized second brain with agents that file and retrieve.

```
> create province Library --kingdom <kingdom-id>
> create room Inbox --province <province-id>
> create room Archives --province <province-id>
> create room Reading List --province <province-id>

> recruit Librarian organizer
> station Librarian inbox

> assign Librarian "Sort incoming notes into Archives by topic"

> connect rss https://feeds.example.com/bookmarks --room reading-list --as bookmarks
> add-widget reading-list feed source=bookmarks name=ReadingQueue

> go inbox
INBOX
Where new material arrives.
Agents: Librarian (idle)
Exits: [east] Archives  [south] Reading List
Objects: ReadingQueue

> tell Librarian "File the notes from today's meeting under 'product-strategy'"
[tell -> Librarian] File the notes from today's meeting under 'product-strategy'
```

**Why this works:** Rooms become folders with agency. The Librarian agent sorts and files. RSS feeds pipe in external content. Walking the rooms gives you spatial memory of where things live. `map` shows the whole structure at a glance.

## Methodology

MUDWORLD is built on three ideas.

**1. Spatial Computing for AI.** Agents perform better with boundaries. A room is a context window with walls. When you station an agent in a room, you limit its scope. It sees the room's data feeds, widgets, and tasks -- nothing else. Constraint breeds focus.

**2. Persistent State Over Chat.** Every MUD session resumes where you left it. Agents remember their tasks. Budgets track spend across months. Event logs accumulate. The kingdom grows over time. This is the opposite of ephemeral chat -- this is infrastructure.

**3. Human-in-the-Loop by Default.** You are the king. Agents don't act without assignments. Budgets don't increase without your command. The hierarchy (kingdom > province > room > agent) mirrors real organizations because real organizations figured out accountability centuries ago.

## Live Agent Operations

MUDWORLD is not a static dashboard. Agents are live processes. You walk into a room and see them working. Here's how.

### The Loop: Recruit, Station, Assign, Watch

Every agent has a lifecycle. You control all of it from the terminal.

```
┌──────────────────────────────────────────────────────────────────────┐
│                                                                      │
│   recruit ──> station ──> assign ──> [heartbeat picks up task]       │
│                                           │                          │
│                                           v                          │
│                                      agent works                     │
│                                      (status: active)                │
│                                           │                          │
│                                           v                          │
│          you: inspect / logs / report / tell                         │
│                                           │                          │
│                                           v                          │
│                                    task completed                    │
│                                    (status: idle)                    │
│                                           │                          │
│                              assign next task ─── or ──> pause       │
│                                                                      │
└──────────────────────────────────────────────────────────────────────┘
```

### Connecting Claude Code Skills to Agents

Each MUDWORLD agent can be backed by a Claude Code session. Two patterns.

**Pattern 1: Internal Agent (process-based)**

Recruit an agent, assign tasks. The heartbeat scheduler picks up pending tasks on a cron cycle. `scan` shows the actual Claude/Node/Python processes running on your machine.

```
> recruit Coder developer
* Agent Coder recruited

> station Coder dev-labs

> assign Coder "Refactor the auth module to use JWT"
* Task assigned to Coder

> scan
┌─ PROCESS SCAN ─────────────────────────────────────────────────┐
│ PID       CPU%   MEM%   COMMAND                                │
│ ────────  ─────  ─────  ──────────────────────────────         │
│ 41023     8.2    2.1    claude --session coder-dev-labs        │
│ 41089     0.5    0.3    node dist/index.js                     │
└────────────────────────────────────────────────────────────────┘
```

You literally see the Claude process running. Walk into the room, the agent is there.

**Pattern 2: External Agent (endpoint-based)**

Register a Claude skill server running on any URL. MUDWORLD treats it as a first-class agent.

```
> register http://localhost:8080/claude-skill CodeReviewer reviewer
* External agent CodeReviewer registered
  id: ext-001  endpoint: http://localhost:8080/claude-skill

> station CodeReviewer review-desk

> inspect CodeReviewer
┌─ AGENT: CodeReviewer ──────────────────────────────────────────┐
│   id:            ext-001                                       │
│   role:          reviewer                                      │
│   type:          external                                      │
│   provider:      (none)                                        │
│   status:        idle                                          │
│   endpoint:      http://localhost:8080/claude-skill             │
│   budget/mo:     $10.00                                        │
│   spent:         $2.30  ████░░░░░░░░░░░░ 23%                  │
└────────────────────────────────────────────────────────────────┘
```

### Watching Agents Live

Every agent action fires an event on the bus. The WebSocket streams them to all connected clients in real time.

**Events you receive live:**

| Event | When |
|-------|------|
| `agent:status` | Agent status changes (idle, active, paused, error) |
| `agent:heartbeat` | Heartbeat cron fires |
| `agent:task-assigned` | New task assigned |
| `agent:task-completed` | Task finished |
| `agent:budget-warning` | Approaching budget limit |
| `agent:budget-depleted` | Budget exhausted, agent paused |
| `chat:message` | Agent receives or sends a message |
| `task:created` | New task in the system |
| `task:updated` | Task status changed |
| `connector:data` | Data feed received new content |

**From SSH -- check on any agent at any time:**

```
> go dev-labs
DEV LABS
Where code is born.
Agents: Coder (active)
Exits: [north] Server Room
Objects: Tasks

> inspect Coder
┌─ AGENT: Coder ─────────────────────────────────────────────────┐
│   role:          developer                                     │
│   status:        active                                        │
│   budget/mo:     $20.00                                        │
│   spent:         $7.40  ██████░░░░░░░░░░ 37%                  │
└────────────────────────────────────────────────────────────────┘

> tasks Coder
┌─ TASKS: Coder ─────────────────────────────────────────────────┐
│   IN_PROGRESS  Refactor auth module to JWT (t-001)             │
│   PENDING      Write unit tests for new auth flow (t-002)      │
│   COMPLETED    Set up project scaffolding (t-003)              │
└────────────────────────────────────────────────────────────────┘

> logs ext-001
┌─ LOGS: ext-001 ────────────────────────────────────────────────┐
│ 2026-03-20T14:32:01Z task:started {"title":"Refactor auth..."}│
│ 2026-03-20T14:32:45Z agent:heartbeat {}                       │
│ 2026-03-20T14:33:12Z chat:message {"content":"Reading src.."}│
│ 2026-03-20T14:35:01Z agent:heartbeat {}                       │
└────────────────────────────────────────────────────────────────┘

> tell Coder "Focus on the token refresh logic first"
[tell -> Coder] Focus on the token refresh logic first

> report Coder
┌─ REPORT: Coder ────────────────────────────────────────────────┐
│   type:          internal                                      │
│   status:        active                                        │
│   tasks:         1 pending, 1 active, 1 completed              │
│                                                                │
│   Recent tasks:                                                │
│     in_progress  Refactor auth module to JWT                   │
│     pending      Write unit tests for new auth flow            │
│     completed    Set up project scaffolding                    │
└────────────────────────────────────────────────────────────────┘
```

**From WebSocket -- stream everything to a custom dashboard:**

```javascript
const ws = new WebSocket("ws://localhost:3100");

ws.onmessage = (event) => {
  const { event: name, data } = JSON.parse(event.data);

  if (name === "agent:heartbeat") {
    console.log(`Agent ${data.agentId} is alive`);
  }

  if (name === "agent:task-completed") {
    console.log(`Agent ${data.agentId} finished task ${data.taskId}`);
  }

  if (name === "chat:message") {
    console.log(`[${data.sender}] ${data.content}`);
  }
};

// Send commands through WebSocket
ws.send(JSON.stringify({ type: "command", command: "agents" }));
```

### Budget Controls

Every agent has a monthly budget. The heartbeat scheduler checks budget before executing. If an agent burns through its allocation, it gets auto-paused. You control spend per-agent and per-province.

```
> budget Coder 20
* Budget for agent Coder set to $20.00/mo

> costs
┌─ BUDGET ───────────────────────────────────────────────────────┐
│ AGENT          MONTHLY     SPENT     REMAINING   USAGE         │
│ ─────────────  ─────────  ────────  ──────────  ──────         │
│ Coder          $20.00     $7.40     $12.60      ██████░░░░ 37% │
│ CodeReviewer   $10.00     $2.30     $7.70       ██░░░░░░░░ 23% │
│ Writer         $15.00     $14.20    $0.80       █████████░ 95% │
│                                                                │
│ TOTAL          $45.00     $23.90    $21.10                     │
└────────────────────────────────────────────────────────────────┘
```

Writer is at 95%. Next heartbeat will trigger `agent:budget-warning`. If it hits 100%, the agent pauses automatically. You decide when to resume and whether to increase the budget.

### The Point

You don't stare at a chat window wondering what your AI is doing. You walk into the room. The agent is there. Its status is visible. Its tasks are listed. Its budget gauge shows burn rate. Its logs show every action. And if you don't like what it's doing, you `pause` it, `reassign` the task, or `dismiss` it entirely.

This is ops, not chat.

## API Reference

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/kingdom` | Kingdom info |
| `GET` | `/api/rooms/:id` | Room view with agents, exits, widgets |
| `GET` | `/api/rooms/:id/widgets` | Widget data for a room |
| `GET` | `/api/agents` | List all agents |
| `GET` | `/api/agents/:id` | Single agent detail |
| `POST` | `/api/command` | Execute any MUD command |
| `GET` | `/api/map` | Kingdom province/room tree |

The `/api/command` endpoint accepts `{"command": "look"}` and returns `{"success": true, "output": "..."}`. Every SSH command works through this endpoint.

## Database Schema

7 tables. All UUIDs. All timestamps. Drizzle ORM.

| Table | Purpose |
|-------|---------|
| `kingdoms` | Top-level org. One per server. |
| `provinces` | Departments within a kingdom. Budget-tracked. |
| `rooms` | Workspaces within provinces. Exits, widgets, permissions. |
| `agents` | AI workers. Type, provider, status, budget, heartbeat cron. |
| `tasks` | Work items assigned to agents. Status tracked. |
| `connectors` | Data feeds attached to rooms (RSS, API, webhook, cron). |
| `events` | Audit log. Every action timestamped. |

## File Map

```
src/
  index.ts              Boot sequence -- wires everything, starts servers
  config.ts             Environment config (ports, DB, kingdom name)
  event-bus.ts          Central event emitter for all modules

  mud/
    engine.ts           Core MUD engine -- rooms, navigation, map
    commands.ts         Command registry, parser, help
    display.ts          ANSI rendering primitives -- colors, panels, tables, gauges
    types.ts            Session, RoomView, CommandDef types
    commands/
      navigation.ts     look, go, map
      agent-cmds.ts     16 agent management commands
      kingdom-cmds.ts   create, add-widget, budget, connect, permissions

  agents/
    orchestrator.ts     Agent lifecycle -- recruit, dismiss, assign, station
    budget.ts           Budget tracking per agent and province
    heartbeat.ts        Cron-based agent heartbeat scheduler
    scanner.ts          Local process scanner (ps aux)
    types.ts            AgentRecord, TaskRecord types

  connectors/
    manager.ts          Connector lifecycle and refresh
    rss.ts              RSS feed connector
    api.ts              REST API connector
    cron.ts             Cron-based connector
    process.ts          Process connector

  widgets/
    registry.ts         Widget data resolution
    types.ts            Widget types
    data/               Built-in widget renderers

  tui/
    ssh-server.ts       SSH server -- ed25519 auth, terminal I/O, ANSI display

  web/
    server.ts           Express + WebSocket server
    api/
      routes.ts         REST API endpoints
      ws.ts             WebSocket event bridge

  db/
    schema.ts           Drizzle schema -- 7 tables
    index.ts            Database connection
    seed.ts             Seed data for dev

  shared/
    types.ts            Shared type definitions

tests/
  mud/
    engine.test.ts      MUD engine unit tests
    commands.test.ts    Parser and registry tests
    display.test.ts     Display primitives tests
  agents/
    orchestrator.test.ts
    budget.test.ts
  connectors/
    rss.test.ts
  db/
    schema.test.ts
  integration/
    kingdom-flow.test.ts
```

## Stack

| Layer | Tech |
|-------|------|
| Language | TypeScript (strict) |
| Runtime | Node.js 22 |
| Database | PostgreSQL + Drizzle ORM |
| SSH Server | ssh2 |
| Web Server | Express + WebSocket |
| TUI | Ink (React for terminal) |
| Tests | Vitest (122 tests) |
| Package Manager | pnpm |

## License

MIT -- Do what you want.

<p align="center">
  <em>Built by Exhuman. Designed by Rufus.</em>
</p>
