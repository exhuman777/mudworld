import { describe, it, expect, vi, beforeEach } from "vitest";
import { BudgetTracker } from "../../src/agents/budget.js";
import type { BudgetDb } from "../../src/agents/budget.js";

// --- Fixtures ---

const AGENT_UNDER_BUDGET = {
  id: "agent-1",
  budgetMonthly: "10.00",
  budgetSpent: "3.00",
  status: "idle",
};

const AGENT_OVER_BUDGET = {
  id: "agent-2",
  budgetMonthly: "10.00",
  budgetSpent: "11.50",
  status: "active",
};

const AGENT_ZERO_LIMIT = {
  id: "agent-3",
  budgetMonthly: "0.00",
  budgetSpent: "0.00",
  status: "idle",
};

// --- Mock factory ---

function makeMockDb(overrides: Partial<BudgetDb> = {}): BudgetDb {
  return {
    incrementBudgetSpent: vi.fn(async () => {}),
    getAgentBudget: vi.fn(async (id: string) => {
      if (id === "agent-1") return AGENT_UNDER_BUDGET;
      if (id === "agent-2") return AGENT_OVER_BUDGET;
      if (id === "agent-3") return AGENT_ZERO_LIMIT;
      return null;
    }),
    updateAgentStatus: vi.fn(async () => {}),
    getAgentsByProvinceId: vi.fn(async () => [AGENT_UNDER_BUDGET, AGENT_OVER_BUDGET]),
    resetAllBudgetSpent: vi.fn(async () => {}),
    ...overrides,
  };
}

const mockBus = {
  emit: vi.fn(),
};

// --- Tests ---

describe("BudgetTracker", () => {
  let db: BudgetDb;
  let tracker: BudgetTracker;

  beforeEach(() => {
    vi.clearAllMocks();
    db = makeMockDb();
    tracker = new BudgetTracker(db, mockBus as unknown as Parameters<typeof BudgetTracker.prototype.constructor>[1]);
  });

  describe("recordSpend", () => {
    it("increments agent budget_spent by given amount", async () => {
      await tracker.recordSpend("agent-1", 2.50);

      expect(db.incrementBudgetSpent).toHaveBeenCalledWith("agent-1", 2.50);
    });

    it("calls incrementBudgetSpent with the correct agentId", async () => {
      await tracker.recordSpend("agent-2", 0.10);

      expect(db.incrementBudgetSpent).toHaveBeenCalledWith("agent-2", 0.10);
    });
  });

  describe("checkBudget", () => {
    it("returns true when agent is under budget limit", async () => {
      const result = await tracker.checkBudget("agent-1");

      expect(db.getAgentBudget).toHaveBeenCalledWith("agent-1");
      expect(result).toBe(true);
    });

    it("returns false when agent is over budget limit", async () => {
      const result = await tracker.checkBudget("agent-2");

      expect(result).toBe(false);
    });

    it("returns false when budget limit is zero", async () => {
      const result = await tracker.checkBudget("agent-3");

      expect(result).toBe(false);
    });

    it("returns true when agent not found (fail open)", async () => {
      const result = await tracker.checkBudget("nonexistent");

      expect(result).toBe(true);
    });
  });

  describe("enforceBudget", () => {
    it("pauses agent and emits budget-depleted when over limit", async () => {
      await tracker.enforceBudget("agent-2");

      expect(db.updateAgentStatus).toHaveBeenCalledWith("agent-2", "paused");
      expect(mockBus.emit).toHaveBeenCalledWith("agent:budget-depleted", { agentId: "agent-2" });
    });

    it("does not pause agent when under budget", async () => {
      await tracker.enforceBudget("agent-1");

      expect(db.updateAgentStatus).not.toHaveBeenCalled();
      expect(mockBus.emit).not.toHaveBeenCalledWith("agent:budget-depleted", expect.anything());
    });

    it("emits budget-warning when spent is within 20% of limit", async () => {
      db = makeMockDb({
        getAgentBudget: vi.fn(async () => ({
          id: "agent-warn",
          budgetMonthly: "10.00",
          budgetSpent: "8.50",
          status: "active",
        })),
      });
      tracker = new BudgetTracker(db, mockBus as unknown as Parameters<typeof BudgetTracker.prototype.constructor>[1]);

      await tracker.enforceBudget("agent-warn");

      expect(mockBus.emit).toHaveBeenCalledWith(
        "agent:budget-warning",
        expect.objectContaining({ agentId: "agent-warn" })
      );
      expect(db.updateAgentStatus).not.toHaveBeenCalled();
    });
  });

  describe("getProvinceBudget", () => {
    it("returns sum of all agent budgets in province", async () => {
      const result = await tracker.getProvinceBudget("province-1");

      expect(db.getAgentsByProvinceId).toHaveBeenCalledWith("province-1");
      expect(result.totalMonthly).toBe(20.00);
      expect(result.totalSpent).toBe(14.50);
    });
  });

  describe("resetMonthlyBudgets", () => {
    it("resets all budget_spent to zero", async () => {
      await tracker.resetMonthlyBudgets();

      expect(db.resetAllBudgetSpent).toHaveBeenCalled();
    });
  });
});
