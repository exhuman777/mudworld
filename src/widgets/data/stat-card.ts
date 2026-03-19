import { eq, count, sql } from "drizzle-orm";
import { agents, tasks, rooms, provinces } from "../../db/schema.js";
import type { Database } from "../../db/index.js";
import type { WidgetData, StatCardData, WidgetDataProvider } from "../types.js";

export interface StatRoomRow {
  provinceId: string;
}

export interface StatProvinceRow {
  budgetMonthly: string | null;
  budgetSpent: string | null;
}

export interface StatDb {
  getRoomById(id: string): Promise<StatRoomRow | null>;
  getAgentCountByRoomId(roomId: string): Promise<number>;
  getTaskCountByProvinceId(provinceId: string): Promise<number>;
  getProvinceById(id: string): Promise<StatProvinceRow | null>;
}

export function createStatDb(db: Database): StatDb {
  return {
    async getRoomById(id) {
      const result = await db.select({ provinceId: rooms.provinceId }).from(rooms).where(eq(rooms.id, id));
      return result[0] ?? null;
    },
    async getAgentCountByRoomId(roomId) {
      const result = await db
        .select({ count: count() })
        .from(agents)
        .where(eq(agents.roomId, roomId));
      return result[0]?.count ?? 0;
    },
    async getTaskCountByProvinceId(provinceId) {
      const result = await db
        .select({ count: count() })
        .from(tasks)
        .where(eq(tasks.provinceId, provinceId));
      return result[0]?.count ?? 0;
    },
    async getProvinceById(id) {
      const result = await db
        .select({ budgetMonthly: provinces.budgetMonthly, budgetSpent: provinces.budgetSpent })
        .from(provinces)
        .where(eq(provinces.id, id));
      return result[0] ?? null;
    },
  };
}

export function createStatCardProvider(statDb: StatDb): WidgetDataProvider {
  return async (roomId: string, config: Record<string, unknown>): Promise<WidgetData> => {
    const metric = typeof config.metric === "string" ? config.metric : "agent-count";

    let cardData: StatCardData;

    if (metric === "agent-count") {
      const agentCount = await statDb.getAgentCountByRoomId(roomId);
      cardData = { label: "Agents", value: agentCount };
    } else if (metric === "task-count") {
      const room = await statDb.getRoomById(roomId);
      const taskCount = room ? await statDb.getTaskCountByProvinceId(room.provinceId) : 0;
      cardData = { label: "Tasks", value: taskCount };
    } else if (metric === "budget-remaining") {
      const room = await statDb.getRoomById(roomId);
      if (!room) {
        cardData = { label: "Budget Remaining", value: "N/A" };
      } else {
        const province = await statDb.getProvinceById(room.provinceId);
        if (!province) {
          cardData = { label: "Budget Remaining", value: "N/A" };
        } else {
          const monthly = parseFloat(province.budgetMonthly ?? "0");
          const spent = parseFloat(province.budgetSpent ?? "0");
          const remaining = monthly - spent;
          const trend: StatCardData["trend"] = remaining > 0 ? "up" : remaining < 0 ? "down" : "flat";
          cardData = { label: "Budget Remaining", value: `$${remaining.toFixed(2)}`, trend };
        }
      }
    } else {
      cardData = { label: metric, value: "N/A" };
    }

    return { type: "stat-card", name: String(config.name ?? "Stat"), data: cardData, lastUpdated: new Date() };
  };
}
