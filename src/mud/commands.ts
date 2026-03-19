import type { Session, CommandResult, CommandDef } from "./types.js";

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
   * Placeholder — will be filled in by later tasks (Task 5+).
   * Registers all standard game commands into this registry.
   */
  registerAll(
    _engine: unknown,
    _orchestrator: unknown,
    _budget: unknown,
    _connectors: unknown
  ): void {
    // populated in task 5+
  }
}
