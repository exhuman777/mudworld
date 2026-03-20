import type { Session, CommandResult, CommandDef } from "./types.js";
import type { MudEngine } from "./engine.js";
import type { Database } from "../db/index.js";
import type { Bus } from "../event-bus.js";
import type { AgentOrchestrator } from "../agents/orchestrator.js";
import type { BudgetTracker } from "../agents/budget.js";
import type { ProcessScanner } from "../agents/scanner.js";
import { lookCommand, goCommand, mapCommand } from "./commands/navigation.js";
import {
  createCommand,
  addWidgetCommand,
  budgetCommand,
  connectCommand,
  permissionsCommand,
} from "./commands/kingdom-cmds.js";
import {
  scanCommand,
  recruitCommand,
  registerCommand,
  dismissCommand,
  assignCommand,
  tasksCommand,
  reassignCommand,
  pauseCommand,
  resumeCommand,
  inspectCommand,
  agentsCommand,
  costsCommand,
  logsCommand,
  stationCommand,
  summonCommand,
  tellCommand,
  broadcastCommand,
  reportCommand,
} from "./commands/agent-cmds.js";

export type ParseResult = {
  command: string;
  args: string[];
};

/**
 * Tokenize input respecting quoted strings (single or double quotes).
 * Returns null for empty / whitespace-only input.
 */
export function parse(input: string): ParseResult | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const tokens: string[] = [];
  let current = "";
  let inSingle = false;
  let inDouble = false;

  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];

    if (ch === '"' && !inSingle) {
      inDouble = !inDouble;
      continue;
    }

    if (ch === "'" && !inDouble) {
      inSingle = !inSingle;
      continue;
    }

    if (ch === " " && !inSingle && !inDouble) {
      if (current.length > 0) {
        tokens.push(current);
        current = "";
      }
      continue;
    }

    current += ch;
  }

  if (current.length > 0) {
    tokens.push(current);
  }

  if (tokens.length === 0) return null;

  const [command, ...args] = tokens;
  return { command, args };
}

export class CommandRegistry {
  private commands: Map<string, CommandDef> = new Map();

  register(def: CommandDef): void {
    this.commands.set(def.name, def);
  }

  get(name: string): CommandDef | undefined {
    return this.commands.get(name);
  }

  async execute(name: string, session: Session, args: string[]): Promise<CommandResult> {
    // Direction shortcuts: bare direction → "go <direction>"
    const directionAliases: Record<string, string> = {
      north: "north", south: "south", east: "east", west: "west",
      n: "north", s: "south", e: "east", w: "west",
      up: "up", down: "down", u: "up", d: "down",
    };
    const alias = directionAliases[name.toLowerCase()];
    if (alias) {
      const goDef = this.commands.get("go");
      if (goDef) return goDef.handler(session, [alias, ...args]);
    }

    const def = this.commands.get(name);
    if (!def) {
      return {
        success: false,
        output: `Unknown command: "${name}". Type "help" for available commands.`,
      };
    }
    return def.handler(session, args);
  }

  getAll(): CommandDef[] {
    return Array.from(this.commands.values());
  }

  /**
   * Register all standard game commands into this registry.
   */
  registerAll(
    engine: MudEngine,
    orchestrator?: AgentOrchestrator,
    budget?: BudgetTracker,
    _connectors?: unknown,
    db?: Database,
    bus?: Bus,
    scanner?: ProcessScanner
  ): void {
    // Navigation commands
    this.register(lookCommand(engine));
    this.register(goCommand(engine));
    this.register(mapCommand(engine));

    // Kingdom management commands (require db + bus)
    if (db && bus) {
      this.register(createCommand(db, bus));
      this.register(connectCommand(db));
    }
    if (db) {
      this.register(addWidgetCommand(db));
      this.register(budgetCommand(db));
      this.register(permissionsCommand(db));
    }

    // Agent management commands (require orchestrator)
    if (orchestrator) {
      this.register(recruitCommand(orchestrator));
      this.register(registerCommand(orchestrator));
      this.register(dismissCommand(orchestrator));
      this.register(assignCommand(orchestrator));
      this.register(tasksCommand(orchestrator));
      this.register(reassignCommand(orchestrator));
      this.register(pauseCommand(orchestrator));
      this.register(resumeCommand(orchestrator));
      this.register(inspectCommand(orchestrator));
      this.register(agentsCommand(orchestrator));
      this.register(summonCommand(orchestrator));
      this.register(reportCommand(orchestrator));

      if (db) {
        this.register(stationCommand(orchestrator, db));
        this.register(logsCommand(db));
      }

      if (budget) {
        this.register(costsCommand(orchestrator, budget));
      }
    }

    if (bus) {
      this.register(tellCommand(bus));
      this.register(broadcastCommand(bus));
    }

    if (scanner) {
      this.register(scanCommand(scanner));
    }

    // Help command — lists all registered commands
    const registry = this;
    this.register({
      name: "help",
      description: "Show available commands",
      usage: "help [command]",
      async handler(_session: Session, args: string[]): Promise<CommandResult> {
        const allCmds = registry.getAll();
        if (args.length > 0) {
          const target = allCmds.find((c) => c.name === args[0]);
          if (!target) {
            return { success: false, output: `Unknown command: "${args[0]}"` };
          }
          return { success: true, output: `${target.name} - ${target.description}\nUsage: ${target.usage}` };
        }
        const lines = allCmds
          .sort((a, b) => a.name.localeCompare(b.name))
          .map((c) => `  ${c.name.padEnd(14)} ${c.description}`);
        return {
          success: true,
          output: `Available commands:\n${lines.join("\n")}\n\nDirections (n/s/e/w) work as shortcuts for "go <direction>".`,
        };
      },
    });
  }
}
