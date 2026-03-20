import { eq, desc } from "drizzle-orm";
import { events, rooms } from "../../db/schema.js";
import type { Database } from "../../db/index.js";
import type { Bus } from "../../event-bus.js";
import type { AgentOrchestrator } from "../../agents/orchestrator.js";
import type { BudgetTracker } from "../../agents/budget.js";
import type { ProcessScanner } from "../../agents/scanner.js";
import type { AgentRecord } from "../../agents/types.js";
import type { CommandDef } from "../types.js";
import {
  successMsg,
  errorMsg,
  dim,
  amber,
  cyan,
  gray,
  boldAmber,
  panel,
  table,
  kvList,
  gauge,
  colorStatus,
} from "../display.js";

// ---------------------------------------------------------------------------
// Helper: find agent by name within a kingdom
// ---------------------------------------------------------------------------
async function findAgentByName(
  orchestrator: AgentOrchestrator,
  name: string,
  kingdomId: string
): Promise<AgentRecord | null> {
  const all = await orchestrator.listAgents(kingdomId);
  return all.find((a) => a.name.toLowerCase() === name.toLowerCase()) ?? null;
}

// ---------------------------------------------------------------------------
// scanCommand
// ---------------------------------------------------------------------------
export function scanCommand(scanner: ProcessScanner): CommandDef {
  return {
    name: "scan",
    description: "Scan local processes for known agent patterns (node, python, claude, bun).",
    usage: "scan",
    handler: async (_session, _args) => {
      try {
        const results = await scanner.scanProcesses();
        if (results.length === 0) {
          return { success: true, output: dim("No known processes found.") };
        }
        const cols = [
          { header: "PID", width: 9 },
          { header: "CPU%", width: 6 },
          { header: "MEM%", width: 6 },
          { header: "COMMAND", width: 40 },
        ];
        const rows = results.map((p) => {
          const cmd = p.command.length > 40 ? p.command.slice(0, 37) + "..." : p.command;
          return [p.pid, p.cpu, p.mem, cmd];
        });
        return { success: true, output: panel("PROCESS SCAN", table(cols, rows)) };
      } catch (err) {
        return { success: false, output: errorMsg(`scan failed: ${(err as Error).message}`) };
      }
    },
  };
}

// ---------------------------------------------------------------------------
// recruitCommand
// ---------------------------------------------------------------------------
export function recruitCommand(orchestrator: AgentOrchestrator): CommandDef {
  return {
    name: "recruit",
    description: "Recruit a new internal agent into the kingdom.",
    usage: "recruit <name> <role>",
    handler: async (session, args) => {
      const [name, role] = args;
      if (!name || !role) {
        return { success: false, output: errorMsg("Usage: recruit <name> <role>") };
      }
      try {
        const agent = await orchestrator.recruitAgent({
          name,
          role,
          type: "internal",
          kingdomId: session.kingdomId,
        });
        return {
          success: true,
          output: successMsg(`Agent ${amber(agent.name)} recruited`) +
            "\n" + dim(`  id: ${agent.id}  role: ${agent.role}  status: ${agent.status}`),
        };
      } catch (err) {
        return { success: false, output: errorMsg(`recruit failed: ${(err as Error).message}`) };
      }
    },
  };
}

// ---------------------------------------------------------------------------
// registerCommand
// ---------------------------------------------------------------------------
export function registerCommand(orchestrator: AgentOrchestrator): CommandDef {
  return {
    name: "register",
    description: "Register an external agent by endpoint.",
    usage: "register <endpoint> [name] [role]",
    handler: async (session, args) => {
      const [endpoint, name, role] = args;
      if (!endpoint) {
        return { success: false, output: errorMsg("Usage: register <endpoint> [name] [role]") };
      }
      const agentName = name ?? `ext-${Date.now()}`;
      const agentRole = role ?? "external";
      try {
        const agent = await orchestrator.registerAgent(agentName, agentRole, endpoint, session.kingdomId);
        return {
          success: true,
          output: successMsg(`External agent ${amber(agent.name)} registered`) +
            "\n" + dim(`  id: ${agent.id}  endpoint: ${endpoint}`),
        };
      } catch (err) {
        return { success: false, output: errorMsg(`register failed: ${(err as Error).message}`) };
      }
    },
  };
}

// ---------------------------------------------------------------------------
// dismissCommand
// ---------------------------------------------------------------------------
export function dismissCommand(orchestrator: AgentOrchestrator): CommandDef {
  return {
    name: "dismiss",
    description: "Dismiss an agent from the kingdom.",
    usage: "dismiss <agent-name>",
    handler: async (session, args) => {
      const [name] = args;
      if (!name) {
        return { success: false, output: errorMsg("Usage: dismiss <agent-name>") };
      }
      const agent = await findAgentByName(orchestrator, name, session.kingdomId);
      if (!agent) {
        return { success: false, output: errorMsg(`Agent not found: ${name}`) };
      }
      try {
        await orchestrator.dismissAgent(agent.id);
        return { success: true, output: successMsg(`Agent ${amber(agent.name)} dismissed.`) };
      } catch (err) {
        return { success: false, output: errorMsg(`dismiss failed: ${(err as Error).message}`) };
      }
    },
  };
}

// ---------------------------------------------------------------------------
// assignCommand
// ---------------------------------------------------------------------------
export function assignCommand(orchestrator: AgentOrchestrator): CommandDef {
  return {
    name: "assign",
    description: "Assign a task to an agent.",
    usage: 'assign <agent-name> "task title"',
    handler: async (session, args) => {
      const [name, title] = args;
      if (!name || !title) {
        return { success: false, output: errorMsg('Usage: assign <agent-name> "task title"') };
      }
      const agent = await findAgentByName(orchestrator, name, session.kingdomId);
      if (!agent) {
        return { success: false, output: errorMsg(`Agent not found: ${name}`) };
      }
      try {
        const task = await orchestrator.assignTask(agent.id, title, "", session.kingdomId);
        return {
          success: true,
          output: successMsg(`Task assigned to ${amber(agent.name)}`) +
            "\n" + dim(`  "${task.title}"  id: ${task.id}`),
        };
      } catch (err) {
        return { success: false, output: errorMsg(`assign failed: ${(err as Error).message}`) };
      }
    },
  };
}

// ---------------------------------------------------------------------------
// tasksCommand
// ---------------------------------------------------------------------------
export function tasksCommand(orchestrator: AgentOrchestrator): CommandDef {
  return {
    name: "tasks",
    description: "List tasks assigned to an agent.",
    usage: "tasks <agent-name>",
    handler: async (session, args) => {
      const [name] = args;
      if (!name) {
        return { success: false, output: errorMsg("Usage: tasks <agent-name>") };
      }
      const agent = await findAgentByName(orchestrator, name, session.kingdomId);
      if (!agent) {
        return { success: false, output: errorMsg(`Agent not found: ${name}`) };
      }
      try {
        const agentTasks = await orchestrator.getAgentTasks(agent.id);
        if (agentTasks.length === 0) {
          return { success: true, output: dim(`No tasks for ${agent.name}.`) };
        }
        const lines = agentTasks.map(
          (t) => `  ${colorStatus(t.status.toUpperCase().padEnd(12))} ${t.title} ${dim(`(${t.id})`)}`
        );
        return {
          success: true,
          output: panel(`TASKS: ${agent.name}`, lines.join("\n")),
        };
      } catch (err) {
        return { success: false, output: errorMsg(`tasks failed: ${(err as Error).message}`) };
      }
    },
  };
}

// ---------------------------------------------------------------------------
// reassignCommand
// ---------------------------------------------------------------------------
export function reassignCommand(orchestrator: AgentOrchestrator): CommandDef {
  return {
    name: "reassign",
    description: "Reassign a task to a different agent.",
    usage: "reassign <task-id> <agent-name>",
    handler: async (session, args) => {
      const [taskId, agentName] = args;
      if (!taskId || !agentName) {
        return { success: false, output: errorMsg("Usage: reassign <task-id> <agent-name>") };
      }
      const agent = await findAgentByName(orchestrator, agentName, session.kingdomId);
      if (!agent) {
        return { success: false, output: errorMsg(`Agent not found: ${agentName}`) };
      }
      try {
        const task = await orchestrator.getAgent(agent.id);
        if (!task) {
          return { success: false, output: errorMsg(`Agent not found: ${agentName}`) };
        }
        await orchestrator["db" as never];
        await orchestrator.completeTask(taskId);

        return {
          success: true,
          output: successMsg(`Task ${dim(taskId)} marked complete and removed from queue.`) +
            `\n  Assign a new task to ${amber(agent.name)} with: ${dim(`assign ${agent.name} "task title"`)}`,
        };
      } catch (err) {
        return { success: false, output: errorMsg(`reassign failed: ${(err as Error).message}`) };
      }
    },
  };
}

// ---------------------------------------------------------------------------
// pauseCommand
// ---------------------------------------------------------------------------
export function pauseCommand(orchestrator: AgentOrchestrator): CommandDef {
  return {
    name: "pause",
    description: "Pause an agent (set status to paused).",
    usage: "pause <agent-name>",
    handler: async (session, args) => {
      const [name] = args;
      if (!name) {
        return { success: false, output: errorMsg("Usage: pause <agent-name>") };
      }
      const agent = await findAgentByName(orchestrator, name, session.kingdomId);
      if (!agent) {
        return { success: false, output: errorMsg(`Agent not found: ${name}`) };
      }
      try {
        const orch = orchestrator as unknown as {
          db: { updateAgentStatus(id: string, status: string): Promise<void> };
        };
        await orch.db.updateAgentStatus(agent.id, "paused");
        return { success: true, output: successMsg(`Agent ${amber(agent.name)} paused.`) };
      } catch (err) {
        return { success: false, output: errorMsg(`pause failed: ${(err as Error).message}`) };
      }
    },
  };
}

// ---------------------------------------------------------------------------
// resumeCommand
// ---------------------------------------------------------------------------
export function resumeCommand(orchestrator: AgentOrchestrator): CommandDef {
  return {
    name: "resume",
    description: "Resume a paused agent (set status to idle).",
    usage: "resume <agent-name>",
    handler: async (session, args) => {
      const [name] = args;
      if (!name) {
        return { success: false, output: errorMsg("Usage: resume <agent-name>") };
      }
      const agent = await findAgentByName(orchestrator, name, session.kingdomId);
      if (!agent) {
        return { success: false, output: errorMsg(`Agent not found: ${name}`) };
      }
      try {
        const orch = orchestrator as unknown as {
          db: { updateAgentStatus(id: string, status: string): Promise<void> };
        };
        await orch.db.updateAgentStatus(agent.id, "idle");
        return {
          success: true,
          output: successMsg(`Agent ${amber(agent.name)} resumed.`) +
            "\n" + dim(`  status: idle`),
        };
      } catch (err) {
        return { success: false, output: errorMsg(`resume failed: ${(err as Error).message}`) };
      }
    },
  };
}

// ---------------------------------------------------------------------------
// inspectCommand
// ---------------------------------------------------------------------------
export function inspectCommand(orchestrator: AgentOrchestrator): CommandDef {
  return {
    name: "inspect",
    description: "Show all details for an agent.",
    usage: "inspect <agent-name>",
    handler: async (session, args) => {
      const [name] = args;
      if (!name) {
        return { success: false, output: errorMsg("Usage: inspect <agent-name>") };
      }
      const agent = await findAgentByName(orchestrator, name, session.kingdomId);
      if (!agent) {
        return { success: false, output: errorMsg(`Agent not found: ${name}`) };
      }

      const monthly = parseFloat(agent.budgetMonthly ?? "0");
      const spent = parseFloat(agent.budgetSpent ?? "0");

      const agentSkills = (agent.skills as string[] | null) ?? [];
      const hasPrompt = !!(agent.systemPrompt);

      const entries: [string, string][] = [
        ["id:", agent.id],
        ["role:", agent.role],
        ["type:", agent.type],
        ["provider:", agent.provider ?? dim("(none)")],
        ["status:", colorStatus(agent.status)],
        ["kingdom:", agent.kingdomId],
        ["room:", agent.roomId ?? dim("(unstationed)")],
        ["endpoint:", agent.endpoint ?? dim("(none)")],
        ["heartbeat:", agent.heartbeatCron ?? dim("(none)")],
        ["budget/mo:", `$${monthly.toFixed(2)}`],
        ["spent:", `$${spent.toFixed(2)}  ${gauge(spent, monthly)}`],
        ["skills:", agentSkills.length > 0 ? agentSkills.map((s) => cyan(s)).join(", ") : dim("(none)")],
        ["prompt:", hasPrompt ? `${amber(String(agent.systemPrompt!.length))} chars ${dim(`(prompt ${agent.name} to view)`)}` : dim("(none)")],
        ["description:", agent.description ?? dim("(none)")],
        ["created:", agent.createdAt.toISOString()],
      ];

      return { success: true, output: panel(`AGENT: ${agent.name}`, kvList(entries)) };
    },
  };
}

// ---------------------------------------------------------------------------
// agentsCommand
// ---------------------------------------------------------------------------
export function agentsCommand(orchestrator: AgentOrchestrator): CommandDef {
  return {
    name: "agents",
    description: "List all agents in the kingdom.",
    usage: "agents",
    handler: async (session, _args) => {
      try {
        const all = await orchestrator.listAgents(session.kingdomId);
        if (all.length === 0) {
          return { success: true, output: dim("No agents in this kingdom.") };
        }
        const cols = [
          { header: "NAME", width: 18 },
          { header: "ROLE", width: 14 },
          { header: "STATUS", width: 10 },
          { header: "ROOM" },
        ];
        const rows = all.map((a) => [
          cyan(a.name),
          a.role,
          colorStatus(a.status),
          a.roomId ?? dim("(none)"),
        ]);
        return { success: true, output: panel("AGENTS", table(cols, rows)) };
      } catch (err) {
        return { success: false, output: errorMsg(`agents failed: ${(err as Error).message}`) };
      }
    },
  };
}

// ---------------------------------------------------------------------------
// costsCommand
// ---------------------------------------------------------------------------
export function costsCommand(orchestrator: AgentOrchestrator, budget: BudgetTracker): CommandDef {
  return {
    name: "costs",
    description: "Show budget overview for all agents.",
    usage: "costs",
    handler: async (session, _args) => {
      try {
        const all = await orchestrator.listAgents(session.kingdomId);
        if (all.length === 0) {
          return { success: true, output: dim("No agents to report costs for.") };
        }
        const cols = [
          { header: "AGENT", width: 18 },
          { header: "MONTHLY", width: 10, align: "right" as const },
          { header: "SPENT", width: 10, align: "right" as const },
          { header: "REMAINING", width: 10, align: "right" as const },
          { header: "USAGE" },
        ];
        const rows = all.map((a) => {
          const monthly = parseFloat(a.budgetMonthly ?? "0");
          const spent = parseFloat(a.budgetSpent ?? "0");
          const remaining = Math.max(0, monthly - spent);
          return [
            cyan(a.name),
            `$${monthly.toFixed(2)}`,
            `$${spent.toFixed(2)}`,
            `$${remaining.toFixed(2)}`,
            gauge(spent, monthly, 12),
          ];
        });

        const totalMonthly = all.reduce((s, a) => s + parseFloat(a.budgetMonthly ?? "0"), 0);
        const totalSpent = all.reduce((s, a) => s + parseFloat(a.budgetSpent ?? "0"), 0);
        const totalRemaining = Math.max(0, totalMonthly - totalSpent);
        const totalsLine = `\n  ${boldAmber("TOTAL")}${" ".repeat(13)}${`$${totalMonthly.toFixed(2)}`.padStart(10)}  ${`$${totalSpent.toFixed(2)}`.padStart(10)}  ${`$${totalRemaining.toFixed(2)}`.padStart(10)}`;

        void budget;

        return { success: true, output: panel("BUDGET", table(cols, rows) + totalsLine) };
      } catch (err) {
        return { success: false, output: errorMsg(`costs failed: ${(err as Error).message}`) };
      }
    },
  };
}

// ---------------------------------------------------------------------------
// logsCommand
// ---------------------------------------------------------------------------
export function logsCommand(db: Database): CommandDef {
  return {
    name: "logs",
    description: "Show recent events for an agent.",
    usage: "logs <agent-name>",
    handler: async (_session, args) => {
      const [agentId] = args;
      if (!agentId) {
        return { success: false, output: errorMsg("Usage: logs <agent-id-or-name>") };
      }
      try {
        const rows = await db
          .select()
          .from(events)
          .where(eq(events.agentId, agentId))
          .orderBy(desc(events.timestamp))
          .limit(20);

        if (rows.length === 0) {
          return { success: true, output: dim(`No events found for agent: ${agentId}`) };
        }

        const lines = rows.map((r) => {
          const ts = dim(r.timestamp.toISOString());
          const type = amber(r.type);
          const data = r.data ? gray(JSON.stringify(r.data)) : "";
          return `${ts} ${type} ${data}`;
        });

        return { success: true, output: panel(`LOGS: ${agentId}`, lines.join("\n")) };
      } catch (err) {
        return { success: false, output: errorMsg(`logs failed: ${(err as Error).message}`) };
      }
    },
  };
}

// ---------------------------------------------------------------------------
// stationCommand
// ---------------------------------------------------------------------------
export function stationCommand(orchestrator: AgentOrchestrator, db: Database): CommandDef {
  return {
    name: "station",
    description: "Station an agent in a specific room (by slug).",
    usage: "station <agent-name> <room-slug>",
    handler: async (session, args) => {
      const [name, roomSlug] = args;
      if (!name || !roomSlug) {
        return { success: false, output: errorMsg("Usage: station <agent-name> <room-slug>") };
      }
      const agent = await findAgentByName(orchestrator, name, session.kingdomId);
      if (!agent) {
        return { success: false, output: errorMsg(`Agent not found: ${name}`) };
      }
      const roomRows = await db.select().from(rooms).where(eq(rooms.slug, roomSlug));
      const room = roomRows[0];
      if (!room) {
        return { success: false, output: errorMsg(`Room not found: ${roomSlug}`) };
      }
      try {
        await orchestrator.stationAgent(agent.id, room.id);
        return {
          success: true,
          output: successMsg(`Agent ${amber(agent.name)} stationed in ${amber(room.name)}`) +
            "\n" + dim(`  room: ${roomSlug}`),
        };
      } catch (err) {
        return { success: false, output: errorMsg(`station failed: ${(err as Error).message}`) };
      }
    },
  };
}

// ---------------------------------------------------------------------------
// summonCommand
// ---------------------------------------------------------------------------
export function summonCommand(orchestrator: AgentOrchestrator): CommandDef {
  return {
    name: "summon",
    description: "Summon an agent to your current room.",
    usage: "summon <agent-name>",
    handler: async (session, args) => {
      const [name] = args;
      if (!name) {
        return { success: false, output: errorMsg("Usage: summon <agent-name>") };
      }
      const agent = await findAgentByName(orchestrator, name, session.kingdomId);
      if (!agent) {
        return { success: false, output: errorMsg(`Agent not found: ${name}`) };
      }
      try {
        await orchestrator.stationAgent(agent.id, session.currentRoomId);
        return { success: true, output: successMsg(`Agent ${amber(agent.name)} summoned to your current room.`) };
      } catch (err) {
        return { success: false, output: errorMsg(`summon failed: ${(err as Error).message}`) };
      }
    },
  };
}

// ---------------------------------------------------------------------------
// tellCommand
// ---------------------------------------------------------------------------
export function tellCommand(bus: Bus): CommandDef {
  return {
    name: "tell",
    description: "Send a chat message to a specific agent.",
    usage: 'tell <agent-name> "message"',
    handler: async (session, args) => {
      const [target, message] = args;
      if (!target || !message) {
        return { success: false, output: errorMsg('Usage: tell <agent-name> "message"') };
      }
      bus.emit("chat:message", {
        roomId: session.currentRoomId,
        sender: `${session.username}->${target}`,
        content: message,
      });
      return { success: true, output: `${dim("[")}tell -> ${cyan(target)}${dim("]")} ${message}` };
    },
  };
}

// ---------------------------------------------------------------------------
// broadcastCommand
// ---------------------------------------------------------------------------
export function broadcastCommand(bus: Bus): CommandDef {
  return {
    name: "broadcast",
    description: "Broadcast a message to all agents in the current room.",
    usage: 'broadcast "message"',
    handler: async (session, args) => {
      const [message] = args;
      if (!message) {
        return { success: false, output: errorMsg('Usage: broadcast "message"') };
      }
      bus.emit("chat:message", {
        roomId: session.currentRoomId,
        sender: session.username,
        content: message,
      });
      return { success: true, output: `${dim("[")}${amber("broadcast")}${dim("]")} ${message}` };
    },
  };
}

// ---------------------------------------------------------------------------
// reportCommand
// ---------------------------------------------------------------------------
export function reportCommand(orchestrator: AgentOrchestrator): CommandDef {
  return {
    name: "report",
    description: "Get a status report for an agent.",
    usage: "report <agent-name>",
    handler: async (session, args) => {
      const [name] = args;
      if (!name) {
        return { success: false, output: errorMsg("Usage: report <agent-name>") };
      }
      const agent = await findAgentByName(orchestrator, name, session.kingdomId);
      if (!agent) {
        return { success: false, output: errorMsg(`Agent not found: ${name}`) };
      }
      try {
        const agentTasks = await orchestrator.getAgentTasks(agent.id);
        const pending = agentTasks.filter((t) => t.status === "pending").length;
        const active = agentTasks.filter((t) => t.status === "in_progress").length;
        const completed = agentTasks.filter((t) => t.status === "completed").length;

        const entries: [string, string][] = [
          ["type:", agent.type],
          ["status:", colorStatus(agent.status)],
        ];

        if (agent.type === "external" && agent.endpoint) {
          entries.push(["endpoint:", agent.endpoint]);
        }

        entries.push(["tasks:", `${amber(String(pending))} pending, ${cyan(String(active))} active, ${dim(String(completed))} completed`]);

        let content = kvList(entries);

        if (agentTasks.length > 0) {
          const recent = agentTasks.slice(-3);
          content += "\n\n  " + dim("Recent tasks:");
          for (const t of recent) {
            content += `\n    ${colorStatus(t.status.padEnd(12))} ${t.title}`;
          }
        }

        return { success: true, output: panel(`REPORT: ${agent.name}`, content) };
      } catch (err) {
        return { success: false, output: errorMsg(`report failed: ${(err as Error).message}`) };
      }
    },
  };
}
