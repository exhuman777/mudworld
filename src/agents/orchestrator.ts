import { eq } from "drizzle-orm";
import { agents, tasks } from "../db/schema.js";
import type { Database } from "../db/index.js";
import type { Bus } from "../event-bus.js";
import type { AgentRecord, CreateAgentInput, TaskRecord } from "./types.js";

// Thin query interface — easy to mock in tests, backed by Drizzle in production
export interface OrchestratorDb {
  insertAgent(input: CreateAgentInput & { status: string }): Promise<AgentRecord>;
  getAgentById(id: string): Promise<AgentRecord | null>;
  updateAgentStatus(agentId: string, status: string): Promise<void>;
  updateAgentRoom(agentId: string, roomId: string): Promise<void>;
  getAgentsByKingdomId(kingdomId: string): Promise<AgentRecord[]>;
  getAgentsByRoomId(roomId: string): Promise<AgentRecord[]>;
  insertTask(input: {
    agentId: string;
    title: string;
    description: string;
    kingdomId: string;
    status: string;
  }): Promise<TaskRecord>;
  updateTaskStatus(taskId: string, status: string): Promise<void>;
  getTasksByAgentId(agentId: string): Promise<TaskRecord[]>;
  getTaskById(id: string): Promise<TaskRecord | null>;
  updateAgentPrompt(agentId: string, prompt: string): Promise<void>;
  updateAgentSkills(agentId: string, skills: string[]): Promise<void>;
}

// Production adapter: wraps Drizzle db with the OrchestratorDb interface
export function createOrchestratorDb(db: Database): OrchestratorDb {
  return {
    async insertAgent(input) {
      const result = await db
        .insert(agents)
        .values({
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
          endpoint: input.endpoint ?? null,
          description: input.description ?? "",
          systemPrompt: input.systemPrompt ?? "",
        })
        .returning();
      return result[0] as unknown as AgentRecord;
    },

    async getAgentById(id) {
      const result = await db.select().from(agents).where(eq(agents.id, id));
      return (result[0] as unknown as AgentRecord) ?? null;
    },

    async updateAgentStatus(agentId, status) {
      await db.update(agents).set({ status }).where(eq(agents.id, agentId));
    },

    async updateAgentRoom(agentId, roomId) {
      await db.update(agents).set({ roomId }).where(eq(agents.id, agentId));
    },

    async getAgentsByKingdomId(kingdomId) {
      const result = await db.select().from(agents).where(eq(agents.kingdomId, kingdomId));
      return result as unknown as AgentRecord[];
    },

    async getAgentsByRoomId(roomId) {
      const result = await db.select().from(agents).where(eq(agents.roomId, roomId));
      return result as unknown as AgentRecord[];
    },

    async insertTask(input) {
      const result = await db
        .insert(tasks)
        .values({
          kingdomId: input.kingdomId,
          agentId: input.agentId,
          title: input.title,
          description: input.description,
          status: input.status,
        })
        .returning();
      return result[0] as unknown as TaskRecord;
    },

    async updateTaskStatus(taskId, status) {
      const completedAt = status === "completed" ? new Date() : undefined;
      await db
        .update(tasks)
        .set({ status, ...(completedAt ? { completedAt } : {}) })
        .where(eq(tasks.id, taskId));
    },

    async getTasksByAgentId(agentId) {
      const result = await db.select().from(tasks).where(eq(tasks.agentId, agentId));
      return result as unknown as TaskRecord[];
    },

    async getTaskById(id) {
      const result = await db.select().from(tasks).where(eq(tasks.id, id));
      return (result[0] as unknown as TaskRecord) ?? null;
    },

    async updateAgentPrompt(agentId, prompt) {
      await db.update(agents).set({ systemPrompt: prompt }).where(eq(agents.id, agentId));
    },

    async updateAgentSkills(agentId, skills) {
      await db.update(agents).set({ skills }).where(eq(agents.id, agentId));
    },
  };
}

export class AgentOrchestrator {
  private db: OrchestratorDb;
  private bus: Bus;

  constructor(db: OrchestratorDb, bus: Bus) {
    this.db = db;
    this.bus = bus;
  }

  async recruitAgent(input: CreateAgentInput): Promise<AgentRecord> {
    const agent = await this.db.insertAgent({ ...input, status: "idle" });
    this.bus.emit("agent:status", { agentId: agent.id, status: "idle" });
    return agent;
  }

  async registerAgent(
    name: string,
    role: string,
    endpoint: string,
    kingdomId: string
  ): Promise<AgentRecord> {
    const agent = await this.db.insertAgent({
      name,
      role,
      type: "external",
      kingdomId,
      endpoint,
      status: "idle",
    });
    this.bus.emit("agent:status", { agentId: agent.id, status: "idle" });
    return agent;
  }

  async dismissAgent(agentId: string): Promise<void> {
    await this.db.updateAgentStatus(agentId, "dismissed");
    this.bus.emit("agent:status", { agentId, status: "dismissed" });
  }

  async getAgent(agentId: string): Promise<AgentRecord | null> {
    return this.db.getAgentById(agentId);
  }

  async listAgents(kingdomId: string): Promise<AgentRecord[]> {
    return this.db.getAgentsByKingdomId(kingdomId);
  }

  async listAgentsByRoom(roomId: string): Promise<AgentRecord[]> {
    return this.db.getAgentsByRoomId(roomId);
  }

  async stationAgent(agentId: string, roomId: string): Promise<void> {
    await this.db.updateAgentRoom(agentId, roomId);
    this.bus.emit("agent:status", { agentId, status: "stationed" });
  }

  async assignTask(
    agentId: string,
    title: string,
    description: string,
    kingdomId: string
  ): Promise<TaskRecord> {
    const task = await this.db.insertTask({
      agentId,
      title,
      description,
      kingdomId,
      status: "pending",
    });
    await this.db.updateAgentStatus(agentId, "active");
    this.bus.emit("task:created", { taskId: task.id, title });
    this.bus.emit("agent:task-assigned", { agentId, taskId: task.id });
    return task;
  }

  async completeTask(taskId: string): Promise<void> {
    const task = await this.db.getTaskById(taskId);
    await this.db.updateTaskStatus(taskId, "completed");
    this.bus.emit("task:updated", { taskId, status: "completed" });
    if (task?.agentId) {
      await this.db.updateAgentStatus(task.agentId, "idle");
      this.bus.emit("agent:task-completed", { agentId: task.agentId, taskId });
    }
  }

  async getAgentTasks(agentId: string): Promise<TaskRecord[]> {
    return this.db.getTasksByAgentId(agentId);
  }

  async updatePrompt(agentId: string, prompt: string): Promise<void> {
    await this.db.updateAgentPrompt(agentId, prompt);
    this.bus.emit("agent:status", { agentId, status: "prompt-updated" });
  }

  async updateSkills(agentId: string, skills: string[]): Promise<void> {
    await this.db.updateAgentSkills(agentId, skills);
    this.bus.emit("agent:status", { agentId, status: "skills-updated" });
  }
}
