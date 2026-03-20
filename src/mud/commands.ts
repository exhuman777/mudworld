import type { Session, CommandResult, CommandDef } from "./types.js";
import type { MudEngine } from "./engine.js";
import type { Database } from "../db/index.js";
import type { Bus } from "../event-bus.js";
import type { AgentOrchestrator } from "../agents/orchestrator.js";
import type { BudgetTracker } from "../agents/budget.js";
import type { ProcessScanner } from "../agents/scanner.js";
import { lookCommand, goCommand, mapCommand } from "./commands/navigation.js";
import { panel, amber, dim, boldAmber, gray, cyan } from "./display.js";
import {
  createCommand,
  addWidgetCommand,
  budgetCommand,
  connectCommand,
  permissionsCommand,
} from "./commands/kingdom-cmds.js";
import { setupCommand, skillsCommand, promptCommand, equipCommand } from "./commands/setup-cmds.js";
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
    // Direction shortcuts: bare direction -> "go <direction>"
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

    // Exact match
    const def = this.commands.get(name);
    if (def) return def.handler(session, args);

    // Prefix match: any unique prefix resolves to the command
    const lower = name.toLowerCase();
    if (lower.length >= 2) {
      const matches = this.getNames().filter((n) => n.startsWith(lower));
      if (matches.length === 1) {
        const matched = this.commands.get(matches[0])!;
        return matched.handler(session, args);
      }
      if (matches.length > 1) {
        return {
          success: false,
          output: `Ambiguous: "${name}" matches ${matches.map((m) => amber(m)).join(", ")}. Be more specific.`,
        };
      }
    }

    return {
      success: false,
      output: `Unknown command: "${name}". Type ${amber("help")} for available commands.`,
    };
  }

  getAll(): CommandDef[] {
    return Array.from(this.commands.values());
  }

  getNames(): string[] {
    return Array.from(this.commands.keys());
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
      this.register(setupCommand(db, bus));
    }
    if (db) {
      this.register(addWidgetCommand(db));
      this.register(budgetCommand(db));
      this.register(permissionsCommand(db));
    }

    // Skills listing (no deps)
    this.register(skillsCommand());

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
      this.register(promptCommand(orchestrator));
      this.register(equipCommand(orchestrator));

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

    // -----------------------------------------------------------------------
    // Help command -- grouped by workflow, with shortcuts shown
    // -----------------------------------------------------------------------
    const registry = this;
    this.register({
      name: "help",
      description: "Show available commands",
      usage: "help [command]",
      async handler(_session: Session, args: string[]): Promise<CommandResult> {
        const allCmds = registry.getAll();

        // Single command detail
        if (args.length > 0) {
          const query = args[0].toLowerCase();
          // Exact or prefix match
          let target = allCmds.find((c) => c.name === query);
          if (!target) {
            const matches = allCmds.filter((c) => c.name.startsWith(query));
            if (matches.length === 1) target = matches[0];
          }
          if (!target) {
            return { success: false, output: `Unknown command: "${args[0]}"` };
          }
          // Find shortest unique prefix
          const short = shortestPrefix(target.name, registry.getNames());
          const shortHint = short.length < target.name.length ? gray(`  (short: ${short})`) : "";
          return {
            success: true,
            output: `${amber(target.name)}${shortHint} ${dim("-")} ${target.description}\n${dim("Usage:")} ${target.usage}`,
          };
        }

        const cmdMap = new Map(allCmds.map((c) => [c.name, c]));
        const names = registry.getNames();

        function formatCmd(name: string): string {
          const cmd = cmdMap.get(name);
          if (!cmd) return "";
          const short = shortestPrefix(name, names);
          const shortLabel = short.length < name.length
            ? `${amber(short)}${dim(name.slice(short.length))}`
            : amber(name);
          return `  ${shortLabel.padEnd(14 + 20)} ${cmd.description}`;
          // extra 20 accounts for ANSI codes in shortLabel
        }

        // Reformat: fixed-width command column using manual padding
        function formatLine(name: string): string {
          const cmd = cmdMap.get(name);
          if (!cmd) return "";
          const short = shortestPrefix(name, names);
          const shortStr = short.length < name.length ? gray(short) : "";
          const nameCol = `${amber(name)}${shortStr ? "  " + shortStr : ""}`;
          // Calculate visible padding
          const visLen = name.length + (shortStr ? 2 + short.length : 0);
          const pad = Math.max(1, 18 - visLen);
          return `  ${nameCol}${" ".repeat(pad)}${cmd.description}`;
        }

        // Workflow-based groups
        const groups: [string, string, string[]][] = [
          ["Moving Around", "Navigate your kingdom", ["look", "go", "map"]],
          ["Building", "Create and configure spaces", ["setup", "create", "add-widget", "connect", "budget", "permissions"]],
          ["Agent Lifecycle", "Recruit, manage, remove agents", ["recruit", "register", "dismiss", "pause", "resume"]],
          ["Agent Config", "Customize and position agents", ["prompt", "equip", "station", "summon", "inspect"]],
          ["Tasks & Comms", "Assign work and communicate", ["assign", "tasks", "reassign", "tell", "broadcast"]],
          ["Monitoring", "Observe your kingdom", ["agents", "report", "costs", "logs", "scan"]],
          ["Reference", "Help and skills", ["help", "skills"]],
        ];

        const sections: string[] = [];
        for (const [title, subtitle, cmds] of groups) {
          const lines: string[] = [];
          lines.push(`${boldAmber(title)} ${dim("-- " + subtitle)}`);
          for (const name of cmds) {
            const line = formatLine(name);
            if (line) lines.push(line);
          }
          sections.push(lines.join("\n"));
        }

        const footer = [
          "",
          dim("Shortcuts:"),
          dim("  Directions    n s e w u d"),
          dim("  Any command   type first 2-3 letters (unique prefix)"),
          dim('                e.g. "rec" = recruit, "ins" = inspect, "agt" = agents'),
          dim("  Tab           autocomplete command names"),
          dim("  Arrow up      previous command"),
        ].join("\n");

        return { success: true, output: panel("COMMANDS", sections.join("\n\n") + footer) };
      },
    });
  }
}

/**
 * Find the shortest prefix of `name` that uniquely identifies it
 * among all `allNames`. Minimum 2 chars.
 */
function shortestPrefix(name: string, allNames: string[]): string {
  const others = allNames.filter((n) => n !== name);
  for (let len = 2; len < name.length; len++) {
    const prefix = name.slice(0, len);
    const conflicts = others.filter((n) => n.startsWith(prefix));
    if (conflicts.length === 0) return prefix;
  }
  return name;
}
