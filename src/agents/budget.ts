import { eq, sql } from "drizzle-orm";
import { agents } from "../db/schema.js";
import type { Database } from "../db/index.js";
import type { Bus } from "../event-bus.js";

export interface AgentBudgetRow {
  id: string;
  budgetMonthly: string | null;
  budgetSpent: string | null;
  status: string;
}

// Thin query interface — easy to mock in tests, backed by Drizzle in production
export interface BudgetDb {
  incrementBudgetSpent(agentId: string, amount: number): Promise<void>;
  getAgentBudget(agentId: string): Promise<AgentBudgetRow | null>;
  updateAgentStatus(agentId: string, status: string): Promise<void>;
  getAgentsByProvinceId(provinceId: string): Promise<AgentBudgetRow[]>;
  resetAllBudgetSpent(): Promise<void>;
}

// Production adapter: wraps Drizzle db with the BudgetDb interface
export function createBudgetDb(db: Database): BudgetDb {
  return {
    async incrementBudgetSpent(agentId, amount) {
      await db
        .update(agents)
        .set({
          budgetSpent: sql`budget_spent + ${amount}`,
        })
        .where(eq(agents.id, agentId));
    },

    async getAgentBudget(agentId) {
      const result = await db
        .select({
          id: agents.id,
          budgetMonthly: agents.budgetMonthly,
          budgetSpent: agents.budgetSpent,
          status: agents.status,
        })
        .from(agents)
        .where(eq(agents.id, agentId));
      return (result[0] as AgentBudgetRow) ?? null;
    },

    async updateAgentStatus(agentId, status) {
      await db.update(agents).set({ status }).where(eq(agents.id, agentId));
    },

    async getAgentsByProvinceId(_provinceId) {
      // Agents don't have a direct provinceId column - they belong to a kingdom.
      // This returns all agents (or can be extended to join via rooms -> provinces).
      // For now, return all agents matching kingdom context via the production usage.
      const result = await db
        .select({
          id: agents.id,
          budgetMonthly: agents.budgetMonthly,
          budgetSpent: agents.budgetSpent,
          status: agents.status,
        })
        .from(agents);
      return result as AgentBudgetRow[];
    },

    async resetAllBudgetSpent() {
      await db.update(agents).set({ budgetSpent: "0" });
    },
  };
}

export interface ProvinceBudgetSummary {
  totalMonthly: number;
  totalSpent: number;
}

export class BudgetTracker {
  private db: BudgetDb;
  private bus: Bus;

  // Warning threshold: emit budget-warning when spent >= 80% of limit
  private readonly WARNING_THRESHOLD = 0.8;

  constructor(db: BudgetDb, bus: Bus) {
    this.db = db;
    this.bus = bus;
  }

  async recordSpend(agentId: string, amount: number): Promise<void> {
    await this.db.incrementBudgetSpent(agentId, amount);
  }

  async checkBudget(agentId: string): Promise<boolean> {
    const agent = await this.db.getAgentBudget(agentId);
    if (!agent) return true; // fail open - no agent record found

    const limit = parseFloat(agent.budgetMonthly ?? "0");
    const spent = parseFloat(agent.budgetSpent ?? "0");

    if (limit <= 0) return false;
    return spent < limit;
  }

  async enforceBudget(agentId: string): Promise<void> {
    const agent = await this.db.getAgentBudget(agentId);
    if (!agent) return;

    const limit = parseFloat(agent.budgetMonthly ?? "0");
    const spent = parseFloat(agent.budgetSpent ?? "0");

    if (limit <= 0 || spent >= limit) {
      await this.db.updateAgentStatus(agentId, "paused");
      this.bus.emit("agent:budget-depleted", { agentId });
      return;
    }

    // Warn when within 20% of limit
    if (limit > 0 && spent >= limit * this.WARNING_THRESHOLD) {
      this.bus.emit("agent:budget-warning", { agentId, spent, limit });
    }
  }

  async getProvinceBudget(provinceId: string): Promise<ProvinceBudgetSummary> {
    const agentList = await this.db.getAgentsByProvinceId(provinceId);

    let totalMonthly = 0;
    let totalSpent = 0;

    for (const agent of agentList) {
      totalMonthly += parseFloat(agent.budgetMonthly ?? "0");
      totalSpent += parseFloat(agent.budgetSpent ?? "0");
    }

    return { totalMonthly, totalSpent };
  }

  async resetMonthlyBudgets(): Promise<void> {
    await this.db.resetAllBudgetSpent();
  }
}
