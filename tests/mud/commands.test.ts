import { describe, it, expect, vi } from "vitest";
import { parse, CommandRegistry } from "../../src/mud/commands.js";
import type { Session, CommandResult, CommandDef } from "../../src/mud/types.js";

const mockSession: Session = {
  userId: "user-1",
  currentRoomId: "room-1",
  username: "Exhuman",
  kingdomId: "kingdom-1",
};

describe("parse", () => {
  it('parse("look") returns { command: "look", args: [] }', () => {
    const result = parse("look");
    expect(result).not.toBeNull();
    expect(result!.command).toBe("look");
    expect(result!.args).toEqual([]);
  });

  it('parse("go dev-labs") returns { command: "go", args: ["dev-labs"] }', () => {
    const result = parse("go dev-labs");
    expect(result).not.toBeNull();
    expect(result!.command).toBe("go");
    expect(result!.args).toEqual(["dev-labs"]);
  });

  it('parse(\'assign Builder-1 "implement rooms"\') handles quoted strings as one arg', () => {
    const result = parse('assign Builder-1 "implement rooms"');
    expect(result).not.toBeNull();
    expect(result!.command).toBe("assign");
    expect(result!.args).toHaveLength(2);
    expect(result!.args[0]).toBe("Builder-1");
    expect(result!.args[1]).toBe("implement rooms");
  });

  it('parse("") returns null', () => {
    const result = parse("");
    expect(result).toBeNull();
  });

  it("parse with only whitespace returns null", () => {
    const result = parse("   ");
    expect(result).toBeNull();
  });

  it("parse with multiple args returns all args", () => {
    const result = parse("status agent-1 verbose");
    expect(result).not.toBeNull();
    expect(result!.command).toBe("status");
    expect(result!.args).toEqual(["agent-1", "verbose"]);
  });

  it("parse handles single-quoted strings as one arg", () => {
    const result = parse("say 'hello world'");
    expect(result).not.toBeNull();
    expect(result!.command).toBe("say");
    expect(result!.args).toHaveLength(1);
    expect(result!.args[0]).toBe("hello world");
  });

  it("parse trims leading/trailing whitespace", () => {
    const result = parse("  look  ");
    expect(result).not.toBeNull();
    expect(result!.command).toBe("look");
    expect(result!.args).toEqual([]);
  });
});

describe("CommandRegistry", () => {
  it("registers a command and retrieves it by name", () => {
    const registry = new CommandRegistry();
    const handler = vi.fn(async (): Promise<CommandResult> => ({ success: true, output: "ok" }));
    const def: CommandDef = { name: "look", description: "Look around", usage: "look", handler };

    registry.register(def);
    const retrieved = registry.get("look");

    expect(retrieved).toBeDefined();
    expect(retrieved!.name).toBe("look");
  });

  it("execute calls the handler and returns CommandResult", async () => {
    const registry = new CommandRegistry();
    const handler = vi.fn(async (_session: Session, _args: string[]): Promise<CommandResult> => ({
      success: true,
      output: "You see a room.",
    }));
    registry.register({ name: "look", description: "Look around", usage: "look", handler });

    const result = await registry.execute("look", mockSession, []);

    expect(result.success).toBe(true);
    expect(result.output).toBe("You see a room.");
    expect(handler).toHaveBeenCalledWith(mockSession, []);
  });

  it("execute passes args to handler", async () => {
    const registry = new CommandRegistry();
    const handler = vi.fn(async (_session: Session, args: string[]): Promise<CommandResult> => ({
      success: true,
      output: `Going ${args[0]}`,
    }));
    registry.register({ name: "go", description: "Move", usage: "go <direction>", handler });

    const result = await registry.execute("go", mockSession, ["north"]);

    expect(result.success).toBe(true);
    expect(result.output).toBe("Going north");
  });

  it("execute returns error for unknown command", async () => {
    const registry = new CommandRegistry();
    const result = await registry.execute("unknown", mockSession, []);

    expect(result.success).toBe(false);
    expect(result.output).toMatch(/unknown command/i);
  });

  it("getAll returns all registered commands", () => {
    const registry = new CommandRegistry();
    const noop = vi.fn(async (): Promise<CommandResult> => ({ success: true, output: "" }));

    registry.register({ name: "look", description: "Look", usage: "look", handler: noop });
    registry.register({ name: "go", description: "Move", usage: "go <dir>", handler: noop });
    registry.register({ name: "status", description: "Status", usage: "status", handler: noop });

    const all = registry.getAll();
    expect(all).toHaveLength(3);
    expect(all.map((c) => c.name)).toContain("look");
    expect(all.map((c) => c.name)).toContain("go");
    expect(all.map((c) => c.name)).toContain("status");
  });

  it("overwriting a command replaces it", () => {
    const registry = new CommandRegistry();
    const handler1 = vi.fn(async (): Promise<CommandResult> => ({ success: true, output: "v1" }));
    const handler2 = vi.fn(async (): Promise<CommandResult> => ({ success: true, output: "v2" }));

    registry.register({ name: "look", description: "v1", usage: "look", handler: handler1 });
    registry.register({ name: "look", description: "v2", usage: "look", handler: handler2 });

    const all = registry.getAll();
    expect(all).toHaveLength(1); // still just one "look"
    expect(all[0].description).toBe("v2");
  });
});
