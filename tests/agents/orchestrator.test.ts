import { describe, it, expect, vi, beforeEach } from "vitest";
import { AgentOrchestrator } from "../../src/agents/orchestrator.js";
import type { OrchestratorDb } from "../../src/agents/orchestrator.js";
import type { AgentRecord, TaskRecord } from "../../src/agents/types.js";

// --- Fixtures ---

const AGENT_1: AgentRecord = {
  id: "agent-1",
  kingdomId: "kingdom-1",
  roomId: "room-1",
  name: "Builder-1",
  role: "builder",
  type: "internal",
  provider: "claude",
  status: "idle",
  skills: ["build", "plan"],
  tools: ["file-write"],
  heartbeatCron: null,
  budgetMonthly: "10.00",
  budgetSpent: "0.00",
  endpoint: null,
  lastSeen: null,
  description: "A builder agent",
  createdAt: new Date("2024-01-01"),
};

const AGENT_2: AgentRecord = {
  id: "agent-2",
  kingdomId: "kingdom-1",
  roomId: null,
  name: "Scout-1",
  role: "scout",
  type: "external",
  provider: null,
  status: "idle",
  skills: [],
  tools: [],
  heartbeatCron: null,
  budgetMonthly: "5.00",
  budgetSpent: "0.00",
  endpoint: "https://scout.example.com/agent",
  lastSeen: null,
  description: null,
  createdAt: new Date("2024-01-02"),
};

const TASK_1: TaskRecord = {
  id: "task-1",
  kingdomId: "kingdom-1",
  agentId: "agent-1",
  provinceId: null,
  title: "Build the wall",
  description: "Construct the northern wall",
  status: "pending",
  priority: "normal",
  createdAt: new Date("2024-01-01"),
  completedAt: null,
};

// --- Mock factory ---

function makeMockDb(overrides: Partial<OrchestratorDb> = {}): OrchestratorDb {
  return {
    insertAgent: vi.fn(async (_input) => ({ ...AGENT_1, id: "new-agent-id" })),
    getAgentById: vi.fn(async (id: string) => {
      if (id === "agent-1") return AGENT_1;
      if (id === "agent-2") return AGENT_2;
      return null;
    }),
    updateAgentStatus: vi.fn(async () => {}),
    updateAgentRoom: vi.fn(async () => {}),
    getAgentsByKingdomId: vi.fn(async () => [AGENT_1, AGENT_2]),
    getAgentsByRoomId: vi.fn(async () => [AGENT_1]),
    insertTask: vi.fn(async (_input) => ({ ...TASK_1, id: "new-task-id" })),
    updateTaskStatus: vi.fn(async () => {}),
    getTasksByAgentId: vi.fn(async () => [TASK_1]),
    getTaskById: vi.fn(async (id: string) => (id === "task-1" ? TASK_1 : null)),
    ...overrides,
  };
}

const mockBus = {
  emit: vi.fn(),
};

// --- Tests ---

describe("AgentOrchestrator", () => {
  let db: OrchestratorDb;
  let orchestrator: AgentOrchestrator;

  beforeEach(() => {
    vi.clearAllMocks();
    db = makeMockDb();
    orchestrator = new AgentOrchestrator(db, mockBus as unknown as Parameters<typeof AgentOrchestrator.prototype.constructor>[1]);
  });

  describe("recruitAgent", () => {
    it("creates internal agent with correct defaults", async () => {
      const input = {
        name: "Coder-1",
        role: "coder",
        type: "internal" as const,
        kingdomId: "kingdom-1",
      };

      const agent = await orchestrator.recruitAgent(input);

      expect(db.insertAgent).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "Coder-1",
          role: "coder",
          type: "internal",
          kingdomId: "kingdom-1",
          status: "idle",
        })
      );
      expect(agent.id).toBeDefined();
      expect(mockBus.emit).toHaveBeenCalledWith("agent:status", expect.objectContaining({ status: "idle" }));
    });

    it("passes optional fields through to insertAgent", async () => {
      const input = {
        name: "Coder-2",
        role: "coder",
        type: "internal" as const,
        kingdomId: "kingdom-1",
        provider: "openai" as const,
        budgetMonthly: "20.00",
        heartbeatCron: "*/5 * * * *",
        description: "A test agent",
      };

      await orchestrator.recruitAgent(input);

      expect(db.insertAgent).toHaveBeenCalledWith(
        expect.objectContaining({
          provider: "openai",
          budgetMonthly: "20.00",
          heartbeatCron: "*/5 * * * *",
          description: "A test agent",
        })
      );
    });
  });

  describe("registerAgent", () => {
    it("creates external agent with endpoint", async () => {
      const agent = await orchestrator.registerAgent(
        "Ext-Agent",
        "analyst",
        "https://agent.example.com",
        "kingdom-1"
      );

      expect(db.insertAgent).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "Ext-Agent",
          role: "analyst",
          type: "external",
          endpoint: "https://agent.example.com",
          kingdomId: "kingdom-1",
        })
      );
      expect(agent.id).toBeDefined();
    });
  });

  describe("dismissAgent", () => {
    it("sets agent status to dismissed", async () => {
      await orchestrator.dismissAgent("agent-1");

      expect(db.updateAgentStatus).toHaveBeenCalledWith("agent-1", "dismissed");
      expect(mockBus.emit).toHaveBeenCalledWith("agent:status", {
        agentId: "agent-1",
        status: "dismissed",
      });
    });
  });

  describe("getAgent", () => {
    it("returns full agent data", async () => {
      const agent = await orchestrator.getAgent("agent-1");

      expect(db.getAgentById).toHaveBeenCalledWith("agent-1");
      expect(agent).not.toBeNull();
      expect(agent!.id).toBe("agent-1");
      expect(agent!.name).toBe("Builder-1");
      expect(agent!.role).toBe("builder");
      expect(agent!.kingdomId).toBe("kingdom-1");
    });

    it("returns null when agent not found", async () => {
      const agent = await orchestrator.getAgent("nonexistent");
      expect(agent).toBeNull();
    });
  });

  describe("listAgents", () => {
    it("returns all agents in kingdom", async () => {
      const agents = await orchestrator.listAgents("kingdom-1");

      expect(db.getAgentsByKingdomId).toHaveBeenCalledWith("kingdom-1");
      expect(agents).toHaveLength(2);
      expect(agents[0].id).toBe("agent-1");
      expect(agents[1].id).toBe("agent-2");
    });

    it("returns empty array when no agents", async () => {
      db = makeMockDb({ getAgentsByKingdomId: vi.fn(async () => []) });
      orchestrator = new AgentOrchestrator(db, mockBus as unknown as Parameters<typeof AgentOrchestrator.prototype.constructor>[1]);

      const agents = await orchestrator.listAgents("kingdom-1");
      expect(agents).toHaveLength(0);
    });
  });

  describe("stationAgent", () => {
    it("moves agent to new room and emits event", async () => {
      await orchestrator.stationAgent("agent-1", "room-2");

      expect(db.updateAgentRoom).toHaveBeenCalledWith("agent-1", "room-2");
      expect(mockBus.emit).toHaveBeenCalledWith("agent:status", {
        agentId: "agent-1",
        status: "stationed",
      });
    });
  });

  describe("assignTask", () => {
    it("creates task linked to agent and sets agent status to active", async () => {
      const task = await orchestrator.assignTask(
        "agent-1",
        "Build the wall",
        "Construct the northern wall",
        "kingdom-1"
      );

      expect(db.insertTask).toHaveBeenCalledWith(
        expect.objectContaining({
          agentId: "agent-1",
          title: "Build the wall",
          description: "Construct the northern wall",
          kingdomId: "kingdom-1",
          status: "pending",
        })
      );
      expect(db.updateAgentStatus).toHaveBeenCalledWith("agent-1", "active");
      expect(mockBus.emit).toHaveBeenCalledWith("task:created", expect.objectContaining({ title: "Build the wall" }));
      expect(mockBus.emit).toHaveBeenCalledWith("agent:task-assigned", expect.objectContaining({ agentId: "agent-1" }));
      expect(task.id).toBeDefined();
    });
  });

  describe("completeTask", () => {
    it("marks task completed, sets agent to idle, emits events", async () => {
      await orchestrator.completeTask("task-1");

      expect(db.updateTaskStatus).toHaveBeenCalledWith("task-1", "completed");
      expect(db.updateAgentStatus).toHaveBeenCalledWith("agent-1", "idle");
      expect(mockBus.emit).toHaveBeenCalledWith("task:updated", { taskId: "task-1", status: "completed" });
      expect(mockBus.emit).toHaveBeenCalledWith("agent:task-completed", {
        agentId: "agent-1",
        taskId: "task-1",
      });
    });
  });

  describe("getAgentTasks", () => {
    it("returns tasks for a given agent", async () => {
      const tasks = await orchestrator.getAgentTasks("agent-1");

      expect(db.getTasksByAgentId).toHaveBeenCalledWith("agent-1");
      expect(tasks).toHaveLength(1);
      expect(tasks[0].id).toBe("task-1");
      expect(tasks[0].title).toBe("Build the wall");
    });
  });

  describe("listAgentsByRoom", () => {
    it("returns agents stationed in a specific room", async () => {
      const agents = await orchestrator.listAgentsByRoom("room-1");

      expect(db.getAgentsByRoomId).toHaveBeenCalledWith("room-1");
      expect(agents).toHaveLength(1);
      expect(agents[0].id).toBe("agent-1");
    });
  });
});
