# MUDWORLD Design Spec

A persistent CLI/TUI world where AI agents and human operators coexist. MUD meets Paperclip. You run a kingdom, not a company.

## Overview

MUDWORLD is a Node.js/TypeScript server that runs 24/7 on a VPS. It combines a MUD-style text world with AI agent orchestration. The organizational metaphor is a **kingdom**: one king rules over provinces, rooms, and AI agent citizens. Each room is both a place (MUD description, exits, atmosphere) and a workspace (kanban boards, charts, action buttons). Two clients render the same world: a rich TUI over SSH and a React web dashboard.

Open source. Eventually a network of sovereign kingdoms, but V1 is single-kingdom.

## Architecture

Single Node.js monolith process. Three internal modules connected by an EventEmitter bus:

```
┌─────────────────────────────────────────────────────┐
│                   MUDWORLD SERVER                    │
│                 (single Node.js process)             │
│                                                      │
│  ┌──────────┐  ┌──────────┐  ┌───────────────────┐  │
│  │ SSH/TUI  │  │ Web/HTTP │  │  Agent Heartbeat   │  │
│  │ Server   │  │ Server   │  │  Scheduler         │  │
│  └────┬─────┘  └────┬─────┘  └────────┬──────────┘  │
│       │              │                 │              │
│  ┌────┴──────────────┴─────────────────┴──────────┐  │
│  │              EVENT BUS (EventEmitter)           │  │
│  └────┬──────────────┬─────────────────┬──────────┘  │
│       │              │                 │              │
│  ┌────┴─────┐  ┌─────┴──────┐  ┌──────┴──────────┐  │
│  │   MUD    │  │   Agent    │  │   Kingdom        │  │
│  │  Engine  │  │ Orchestrator│  │   State          │  │
│  └──────────┘  └────────────┘  └───────────────────┘  │
│                       │                               │
│              ┌────────┴────────┐                      │
│              │   PostgreSQL    │                      │
│              └─────────────────┘                      │
└─────────────────────────────────────────────────────┘
```

- **MUD Engine**: rooms, exits, movement, commands, objects, spatial world
- **Agent Orchestrator**: agent lifecycle, task assignment, cost tracking, heartbeat scheduling
- **Kingdom State**: provinces, room ownership, budgets, permissions, the map
- **Event Bus**: EventEmitter connecting all modules. Room entered, task completed, budget hit - all events. Both TUI and Web subscribe.
- **PostgreSQL**: single source of truth for all state (rooms, agents, tasks, events, chat logs, budgets)
- **Three entry points**: SSH for TUI, HTTP for web dashboard, REST/WebSocket API for agent heartbeats

## World Model

### Hierarchy

```
Kingdom (one per server, one king)
  └── Province (group of rooms, shared budget/purpose)
       └── Room (atomic unit: workspace + place)
            ├── Agents (stationed here)
            ├── Widgets (kanban, charts, buttons, feeds)
            ├── Objects (interactable things)
            └── Exits (connections to other rooms)
```

### Kingdom
The whole server instance. One king. Has a name, description, global settings, global budget.

### Province
A group of rooms with shared purpose. Like a department or domain. Has its own budget pool, agent assignments, permissions. Examples: "Dev Labs", "Treasury", "Trading Floor", "Social Outpost", "Watchtower".

### Room
The atomic unit. A workspace AND a place. Properties:

- **description**: MUD flavor text (atmosphere, what you see)
- **exits**: connections to other rooms (directional or named)
- **agents[]**: AI agents stationed in this room, visible to the king
- **widgets[]**: UI components (kanban, charts, logs, buttons, sliders)
- **objects[]**: interactable items (dashboards, configs, API connections)
- **commands[]**: room-specific actions beyond global commands
- **permissions**: who can enter, who can act

### Agent
An AI citizen of the kingdom. See Agent Orchestrator section.

### Object
Anything interactable in a room. A dashboard is an object. A config file is an object. An API connection is an object. You `look at` or `use` objects.

## MUD Commands

### Navigation
```
look                    Describe current room, agents, exits, objects
go <room|direction>     Move to another room
map                     Show kingdom map
```

### Agent Management
```
scan                    Detect running agents/processes on the system
recruit <name> <role>   Create new internal agent
register <endpoint>     Register external agent
dismiss <agent>         Remove agent from kingdom
assign <agent> "task"   Give agent a task
tasks <agent>           Show agent's task queue
reassign <task> <agent> Move task to different agent
pause <agent>           Pause agent's work
resume <agent>          Resume paused agent
inspect <agent>         Full agent status + history
agents                  List all agents in kingdom
costs                   Budget overview across all agents
logs <agent>            Recent activity log
station <agent> <room>  Move agent to a room
summon <agent>          Bring agent to current room
tell <agent> "message"  Send message to agent
broadcast "message"     Message all agents in current room
report <agent>          Request status report
```

### Kingdom Management
```
create province <name>              Create new province
create room <name> --province <p>   Create room in province
add-widget <room> <type> [opts]     Attach widget to room
connect <type> <source> --room <r>  Add connector to room
budget <province|agent> <amount>    Set budget
permissions <room> <rules>          Set room permissions
```

### Example Session
```
> look

THRONE ROOM
The heart of your kingdom. Stone walls lined with glowing
terminals. A massive kanban board dominates the north wall.

Agents here: Rufus (idle), Flash (trading), Baseline (trading)
Exits: [dev-labs] north, [treasury] east, [watchtower] west
Objects: kingdom-kanban, agent-census, global-budget

> go dev-labs

You walk north into the Dev Labs...

DEV LABS
Rows of workstations hum with activity. Build logs scroll
across the far wall. A task board glows amber.

Agents here: Builder-1 (working on: mudworld-api)
Exits: [throne-room] south, [yesno-room] east
Objects: task-board, build-logs, deploy-console

> assign Builder-1 "implement room persistence"

Task created: #47 "implement room persistence"
Assigned to Builder-1. Priority: normal. Budget: from Dev Labs pool.
Builder-1 begins working...
```

## Agent Orchestrator

### Agent Lifecycle
```
RECRUIT → IDLE (in room) → WORKING (on task) → IDLE (in room)
                ↓                  ↓
           DISMISSED          PAUSED (budget hit / manual)
```

### Two Agent Types

**External agents** (discovered citizens): Already running processes. Claude Code instances, YESNO trading bots, any running service. Kingdom discovers them via `scan`, monitors via their API endpoint. Kingdom does not control their lifecycle, just observes and communicates.

**Internal agents** (recruited citizens): Spun up and managed by the kingdom. Defined with role, skills, provider (Claude, OpenRouter, etc.). Kingdom controls their full lifecycle. Wake on heartbeat schedule, do work, report, sleep.

### Agent Definition
```typescript
{
  name: "Flash",
  role: "Trader",
  type: "external" | "internal",
  provider: "openrouter" | "claude" | "openai" | "custom" | "process",
  location: "trading-floor",       // current room
  status: "idle" | "active" | "paused" | "error",

  skills: ["polymarket-trading", "market-analysis"],
  tools: ["brave-search", "polymarket-api"],

  heartbeat: "*/5 * * * *",        // cron schedule
  budget: { monthly: 15, spent: 8.42 },
  taskQueue: [{ id: 23, title: "monitor BTC markets" }],

  endpoint: "http://localhost:3200/api",  // communication endpoint
  lastSeen: "2026-03-19T12:30:00Z",

  description: "A sharp-eyed trader, screens reflecting in amber."
}
```

### Heartbeat System
- Internal agents wake on their cron schedule, check task queue, do work, report back, sleep
- External agents phone home via API. Kingdom polls their status endpoint if they go silent
- Budget enforcement checked before every heartbeat. Agent auto-pauses when budget depleted
- Events fire on every state change: task started, task completed, budget warning, agent silent, agent error
- Delegation: agents can create sub-tasks and assign to other agents (with king's permission settings)

## Interfaces

### TUI (SSH Terminal)

Built with Ink (React for terminals). Users SSH into the kingdom.

```
┌─ MUDWORLD ── throne-room ── 3 agents ── $32/mo ─┐
│                                                   │
│ THRONE ROOM                                       │
│ Stone walls. Glowing terminals. The kanban        │
│ board dominates the north wall.                   │
│                                                   │
│ Agents: Rufus(idle) Flash(active) Baseline(active)│
│ Exits: [n]dev-labs [e]treasury [w]watchtower      │
│                                                   │
│ ┌─ KANBAN ─────────────────────────────────────┐  │
│ │ TODO        │ IN PROGRESS │ DONE             │  │
│ │ #51 API     │ #47 rooms   │ #45 auth     [x] │  │
│ │ #52 tests   │ #48 agents  │ #44 db setup [x] │  │
│ └─────────────────────────────────────────────┘  │
│                                                   │
│ ┌─ AGENT FEED ────────────────────────────────┐  │
│ │ 12:31 Flash bought YES on "BTC>90k" $2.40   │  │
│ │ 12:28 Builder-1 committed: room persistence  │  │
│ └─────────────────────────────────────────────┘  │
│                                                   │
│ > _                                               │
└───────────────────────────────────────────────────┘
```

- Ink renders widgets as terminal UI components
- Keyboard shortcuts: Tab cycles panels, / opens command input
- Mouse support for clicking kanban cards, buttons
- Split panes: room description + widget area
- Status bar: current room, agent count, budget summary

### Web Dashboard (Browser)

React app served by the same Node.js process. WebSocket for real-time updates.

```
┌─────────────────────────────────────────────────────┐
│ MUDWORLD   throne-room   [map] [agents] [budget]    │
├────────────┬────────────────────────────────────────┤
│ MAP        │  THRONE ROOM                           │
│ [throne]   │  ┌────────┬──────────┬──────────┐      │
│  / | \     │  │ TODO   │PROGRESS  │ DONE     │      │
│ dev trs wt │  │ #51    │ #47      │ #45      │      │
│            │  └────────┴──────────┴──────────┘      │
│ AGENTS     │                                        │
│ Rufus    · │  AGENT ACTIVITY                        │
│ Flash    * │  12:31 Flash bought YES $2.40          │
│ Baseline * │  12:28 Builder-1 committed             │
│            │                                        │
│ BUDGET     │  COMMAND                               │
│ $32/mo     │  > _                                   │
│ ████░ 63%  │                                        │
├────────────┴────────────────────────────────────────┤
│ [+ New Agent]  [+ New Room]  [Scan]  [Settings]     │
└─────────────────────────────────────────────────────┘
```

- Interactive map: click rooms to navigate
- Drag-and-drop kanban cards
- Agent cards with live status indicators
- Same MUD commands work in web command input
- Buttons for common actions (recruit, scan, create room)
- Budget charts and cost breakdowns
- Mobile responsive

### Shared Rendering Model
- **Widget system**: kanban, charts, logs, agent lists, buttons, sliders are all "widgets." Each room defines which widgets it displays.
- **One state, two renderers**: TUI and Web subscribe to the same event bus. No data duplication.
- **Command parity**: every MUD command works in both TUI and Web. Web adds clickable shortcuts on top.
- **Room-specific widgets**: Treasury shows budget charts. Dev Labs shows build logs. Trading Floor shows positions.

## Widget System

### Built-in Widget Types
| Widget | Description |
|--------|-------------|
| kanban | Task board with configurable columns |
| agent-list | Agents in room with live status |
| feed | Scrolling event/activity log |
| budget-chart | Spending over time with limits |
| command | MUD command input |
| map | Visual room/province map |
| table | Sortable data table |
| log-stream | Live log tail (build, trade, etc.) |
| buttons | Row of action buttons |
| slider | Numeric input with range |
| form | Multi-field input form |
| countdown | Timer / deadline display |
| stat-card | Single metric with label |

### Custom Widget Definition
Widgets are JSON configs, not code. Both TUI and Web render them from the same definition.

```json
{
  "name": "portfolio-tracker",
  "type": "table",
  "source": "connector:polymarket",
  "columns": ["market", "position", "cost", "value", "pnl"],
  "refresh": "30s",
  "actions": [
    { "label": "Sell", "command": "tell Flash sell {market}" }
  ]
}
```

## Connector System

Connectors bridge external data into the kingdom. They feed data into widgets.

### Connector Types
| Type | Description |
|------|-------------|
| rss | Poll RSS/Atom feeds on interval |
| api | REST API with auth, polling or on-demand |
| webhook | Listen for incoming HTTP posts |
| websocket | Persistent connection to streams |
| cron | Scheduled command execution |
| process | Monitor a local process stdout |
| notte | Smart API via notte.cc bridge |

### Usage
```
connect rss "https://news.ycombinator.com/rss" --room watchtower --as hn-feed
connect api "https://api.polymarket.com" --auth token:xxx --room trading-floor --as polymarket
connect webhook --port 8080 --room dev-labs --as github-hooks
connect cron "0 9 * * *" --command "report all-agents" --room throne-room
```

Connectors feed data into widgets. Widgets display data in rooms. Rooms are where king and agents see everything.

## Platform: Apps as Provinces

A "kingdom app" is: rooms + widgets + connectors + agents grouped in a province.

### Example: Trading Desk
```
Province: "Trading Floor"
  Room: market-overview
    widgets: [portfolio-tracker, market-feed]
    connectors: [polymarket-api, coingecko-api]
    agents: [Flash, Baseline]
  Room: trade-execution
    widgets: [order-form, position-table, pnl-chart]
    agents: [Flash]
  Room: trade-history
    widgets: [trade-log, performance-chart]
    connectors: [trades-db-query]
```

### Template System
- Export any province as a shareable template (JSON)
- Templates include: room definitions, widget configs, connector types (not secrets), agent role definitions
- Other kings import templates into their kingdom
- Like Paperclip's Clipmart, but for kingdom provinces

## Tech Stack

| Component | Technology |
|-----------|-----------|
| Runtime | Node.js 20+ / TypeScript |
| TUI | Ink (React for terminals) |
| SSH | ssh2 (Node.js SSH server) |
| Web | React + WebSocket |
| Database | PostgreSQL |
| ORM | Drizzle |
| Task scheduling | node-cron |
| Package manager | pnpm |

## Data Model (Core Tables)

- **kingdoms**: id, name, description, settings, king_id
- **provinces**: id, kingdom_id, name, description, budget_monthly, budget_spent
- **rooms**: id, province_id, name, description, exits (jsonb), widget_config (jsonb), commands (jsonb), permissions (jsonb)
- **agents**: id, kingdom_id, room_id, name, role, type, provider, status, skills (jsonb), tools (jsonb), heartbeat_cron, budget_monthly, budget_spent, endpoint, last_seen, description
- **tasks**: id, kingdom_id, agent_id, title, description, status, priority, province_id, created_at, completed_at
- **connectors**: id, room_id, type, source, config (jsonb), name, refresh_interval
- **events**: id, kingdom_id, type, data (jsonb), room_id, agent_id, timestamp
- **chat_messages**: id, room_id, sender_type, sender_id, content, timestamp

## V1 Scope

What ships first:

1. Server boots, PostgreSQL connected, kingdom initialized
2. TUI over SSH: connect, navigate rooms, run commands
3. Web dashboard: same world, click-to-navigate, real-time updates
4. Room CRUD: create provinces, rooms, set descriptions, exits
5. Agent system: scan for external agents, register them, recruit internal agents, assign tasks, basic heartbeat
6. Widget rendering: kanban, agent-list, feed, stat-card in both TUI and Web
7. Connector system: RSS, REST API, cron connectors
8. Budget tracking: per-agent and per-province budgets with auto-pause

What is NOT V1:

- Kingdom-to-kingdom networking
- Province template export/import
- Notte.cc smart API bridge
- Custom widget code (V1 is JSON config only)
- Agent delegation (agents assigning to other agents)
- Mobile-specific UI optimizations

## Success Criteria

- King can SSH into the kingdom, walk between rooms, and see agents working
- King can open the web dashboard and see the same world with real-time updates
- King can scan the system and discover running processes/agents
- King can create a new agent, assign it a task, and watch it work
- King can connect an RSS feed to a room and see it in a widget
- King can set budgets and agents auto-pause when depleted
- Both interfaces feel responsive and stay in sync
