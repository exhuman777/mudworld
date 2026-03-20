import { describe, it, expect, vi, beforeEach } from "vitest";
import { MudEngine } from "../../src/mud/engine.js";
import type { MudDb, RoomRow, AgentRow, ProvinceRow } from "../../src/mud/engine.js";
import { AgentOrchestrator } from "../../src/agents/orchestrator.js";
import type { OrchestratorDb } from "../../src/agents/orchestrator.js";
import { BudgetTracker } from "../../src/agents/budget.js";
import type { BudgetDb, AgentBudgetRow } from "../../src/agents/budget.js";
import { CommandRegistry } from "../../src/mud/commands.js";
import type { AgentRecord, TaskRecord } from "../../src/agents/types.js";
import type { Session } from "../../src/mud/types.js";

// --- Fixtures ---

const THRONE_ROOM: RoomRow = {
  id: "room-throne",
  provinceId: "prov-throne",
  name: "The Throne",
  slug: "throne-room",
  description: "The heart of your kingdom. Stone walls lined with glowing terminals.",
  exits: [
    { direction: "east", roomId: "room-devlabs", label: "Dev Labs" },
  ],
  widgetConfig: [
    { name: "Task Board", type: "kanban" },
    { name: "Agents", type: "agent-list" },
  ],
  commands: [],
  permissions: {},
  createdAt: new Date(),
};

const DEV_LABS_ROOM: RoomRow = {
  id: "room-devlabs",
  provinceId: "prov-devlabs",
  name: "Dev Labs",
  slug: "dev-labs",
  description: "Rows of workstations hum with activity.",
  exits: [
    { direction: "west", roomId: "room-throne", label: "The Throne" },
  ],
  widgetConfig: [
    { name: "Build Log", type: "log-stream" },
  ],
  commands: [],
  permissions: {},
  createdAt: new Date(),
};

const TEST_AGENT: AgentRecord = {
  id: "agent-testbot",
  kingdomId: "kingdom-test",
  roomId: null,
  name: "TestBot",
  role: "Developer",
  type: "internal",
  provider: null,
  status: "idle",
  skills: [],
  tools: [],
  heartbeatCron: null,
  budgetMonthly: "10.00",
  budgetSpent: "2.00",
  endpoint: null,
  lastSeen: null,
  description: "Integration test agent",
  createdAt: new Date(),
};

const TEST_TASK: TaskRecord = {
  id: "task-feature",
  kingdomId: "kingdom-test",
  agentId: "agent-testbot",
  provinceId: null,
  title: "build feature",
  description: "",
  status: "pending",
  priority: "normal",
  createdAt: new Date(),
  completedAt: null,
};

const TEST_BUDGET_ROW: AgentBudgetRow = {
  id: "agent-testbot",
  budgetMonthly: "10.00",
  budgetSpent: "2.00",
  status: "idle",
};

// --- Mock factories ---

function makeMockMudDb(overrides: Partial<MudDb> = {}): MudDb {
  return {
    getRoomById: vi.fn(async (id: string) => {
      if (id === "room-throne") return THRONE_ROOM;
      if (id === "room-devlabs") return DEV_LABS_ROOM;
      return null;
    }),
    getAgentsByRoomId: vi.fn(async () => []),
    getProvincesByKingdomId: vi.fn(async () => []),
    getRoomsByProvinceId: vi.fn(async () => []),
    ...overrides,
  };
}

function makeMockOrchestratorDb(overrides: Partial<OrchestratorDb> = {}): OrchestratorDb {
  const agentStore: AgentRecord[] = [];
  const taskStore: TaskRecord[] = [];

  return {
    insertAgent: vi.fn(async (input) => {
      const agent: AgentRecord = {
        id: `agent-${Date.now()}`,
        kingdomId: input.kingdomId,
        roomId: input.roomId ?? null,
        name: input.name,
        role: input.role,
        type: input.type,
        provider: input.provider ?? null,
        status: input.status,
        skills: input.skills ?? [],
        tools: input.tools ?? [],
        heartbeatCron: input.heartbeatCron ?? null,
        budgetMonthly: input.budgetMonthly ?? "0",
        budgetSpent: "0",
        endpoint: input.endpoint ?? null,
        lastSeen: null,
        description: input.description ?? "",
        createdAt: new Date(),
      };
      agentStore.push(agent);
      return agent;
    }),
    getAgentById: vi.fn(async (id: string) => agentStore.find((a) => a.id === id) ?? null),
    updateAgentStatus: vi.fn(async (agentId: string, status: string) => {
      const agent = agentStore.find((a) => a.id === agentId);
      if (agent) agent.status = status as AgentRecord["status"];
    }),
    updateAgentRoom: vi.fn(async () => {}),
    getAgentsByKingdomId: vi.fn(async () => agentStore),
    getAgentsByRoomId: vi.fn(async () => []),
    insertTask: vi.fn(async (input) => {
      const task: TaskRecord = {
        id: `task-${Date.now()}`,
        kingdomId: input.kingdomId,
        agentId: input.agentId,
        provinceId: null,
        title: input.title,
        description: input.description,
        status: input.status,
        priority: "normal",
        createdAt: new Date(),
        completedAt: null,
      };
      taskStore.push(task);
      return task;
    }),
    updateTaskStatus: vi.fn(async () => {}),
    getTasksByAgentId: vi.fn(async (agentId: string) =>
      taskStore.filter((t) => t.agentId === agentId)
    ),
    getTaskById: vi.fn(async (id: string) => taskStore.find((t) => t.id === id) ?? null),
    ...overrides,
  };
}

function makeMockBudgetDb(): BudgetDb {
  return {
    incrementBudgetSpent: vi.fn(async () => {}),
    getAgentBudget: vi.fn(async (_agentId: string) => TEST_BUDGET_ROW),
    updateAgentStatus: vi.fn(async () => {}),
    getAgentsByProvinceId: vi.fn(async () => [TEST_BUDGET_ROW]),
    resetAllBudgetSpent: vi.fn(async () => {}),
  };
}

const mockBus = {
  emit: vi.fn(),
};

// --- Integration tests ---

describe("Kingdom Command Flow (integration)", () => {
  let engine: MudEngine;
  let orchestrator: AgentOrchestrator;
  let budget: BudgetTracker;
  let registry: CommandRegistry;
  let session: Session;

  beforeEach(() => {
    vi.clearAllMocks();

    const mudDb = makeMockMudDb();
    const orchDb = makeMockOrchestratorDb();
    const budgetDb = makeMockBudgetDb();

    engine = new MudEngine(mudDb, mockBus as unknown as Parameters<typeof MudEngine.prototype.constructor>[1]);
    orchestrator = new AgentOrchestrator(orchDb, mockBus as unknown as Parameters<typeof AgentOrchestrator.prototype.constructor>[1]);
    budget = new BudgetTracker(budgetDb, mockBus as unknown as Parameters<typeof BudgetTracker.prototype.constructor>[1]);

    registry = new CommandRegistry();
    registry.registerAll(engine, orchestrator, budget);

    session = {
      userId: "kingdom-test",
      currentRoomId: "room-throne",
      username: "king",
      kingdomId: "kingdom-test",
    };
  });

  it("look command returns room view for the throne room", async () => {
    const result = await registry.execute("look", session, []);

    expect(result.success).toBe(true);
    expect(result.output).toContain("THE THRONE");
    expect(result.output).toContain("heart of your kingdom");
  });

  it("look command includes exits in output", async () => {
    const result = await registry.execute("look", session, []);

    expect(result.success).toBe(true);
    expect(result.output).toContain("Dev Labs");
  });

  it("agents command returns empty kingdom message before any agents are recruited", async () => {
    const result = await registry.execute("agents", session, []);

    expect(result.success).toBe(true);
    expect(result.output).toContain("No agents in this kingdom");
  });

  it("recruit command creates a new agent", async () => {
    const result = await registry.execute("recruit", session, ["TestBot", "Developer"]);

    expect(result.success).toBe(true);
    expect(result.output).toContain("TestBot");
    expect(result.output).toContain("Developer");
    expect(result.output).toContain("recruited");
  });

  it("agents command lists agent after recruitment", async () => {
    await registry.execute("recruit", session, ["TestBot", "Developer"]);

    const result = await registry.execute("agents", session, []);

    expect(result.success).toBe(true);
    expect(result.output).toContain("TestBot");
    expect(result.output).toContain("Developer");
  });

  it("assign command creates a task for an agent", async () => {
    await registry.execute("recruit", session, ["TestBot", "Developer"]);

    const result = await registry.execute("assign", session, ["TestBot", "build feature"]);

    expect(result.success).toBe(true);
    expect(result.output).toContain("build feature");
    expect(result.output).toContain("TestBot");
    expect(result.output).toContain("assigned");
  });

  it("full flow: recruit, assign, then list agents shows active status", async () => {
    await registry.execute("recruit", session, ["TestBot", "Developer"]);
    await registry.execute("assign", session, ["TestBot", "build feature"]);

    const agentsResult = await registry.execute("agents", session, []);

    expect(agentsResult.success).toBe(true);
    expect(agentsResult.output).toContain("TestBot");
    // After assign, agent status becomes "active"
    expect(agentsResult.output).toContain("active");
  });

  it("costs command returns budget info when no agents exist", async () => {
    const result = await registry.execute("costs", session, []);

    expect(result.success).toBe(true);
    expect(result.output).toContain("No agents to report costs for");
  });

  it("costs command shows budget table after recruiting agents", async () => {
    await registry.execute("recruit", session, ["TestBot", "Developer"]);

    const result = await registry.execute("costs", session, []);

    expect(result.success).toBe(true);
    expect(result.output).toContain("AGENT");
    expect(result.output).toContain("MONTHLY");
    expect(result.output).toContain("TOTAL");
  });

  it("unknown command returns helpful error", async () => {
    const result = await registry.execute("explode", session, []);

    expect(result.success).toBe(false);
    expect(result.output).toMatch(/unknown command/i);
  });

  it("go command moves session to adjacent room", async () => {
    const result = await registry.execute("go", session, ["east"]);

    expect(result.success).toBe(true);
    expect(session.currentRoomId).toBe("room-devlabs");
  });

  it("go command fails on non-existent exit", async () => {
    const result = await registry.execute("go", session, ["north"]);

    expect(result.success).toBe(false);
    expect(result.output).toMatch(/no exit/i);
    expect(session.currentRoomId).toBe("room-throne");
  });
});
