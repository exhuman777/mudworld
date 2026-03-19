import type { Session, CommandResult, CommandDef } from "./types.js";
import type { MudEngine } from "./engine.js";
import type { Database } from "../db/index.js";
import type { Bus } from "../event-bus.js";
import { lookCommand, goCommand, mapCommand } from "./commands/navigation.js";
import {
  createCommand,
  addWidgetCommand,
  budgetCommand,
  connectCommand,
  permissionsCommand,
} from "./commands/kingdom-cmds.js";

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
   * Orchestrator, budget, and connectors are wired in later tasks.
   */
  registerAll(
    engine: MudEngine,
    _orchestrator: unknown,
    _budget: unknown,
    _connectors: unknown,
    db?: Database,
    bus?: Bus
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
  }
}
