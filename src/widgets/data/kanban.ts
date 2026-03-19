import { eq } from "drizzle-orm";
import { tasks, agents, rooms } from "../../db/schema.js";
import type { Database } from "../../db/index.js";
import type { WidgetData, KanbanData, WidgetDataProvider } from "../types.js";

export interface KanbanTaskRow {
  id: string;
  title: string;
  status: string;
  agentId: string | null;
  provinceId: string | null;
}

export interface KanbanAgentRow {
  id: string;
  name: string;
}

export interface KanbanRoomRow {
  provinceId: string;
}

export interface KanbanDb {
  getRoomById(id: string): Promise<KanbanRoomRow | null>;
  getTasksByProvinceId(provinceId: string): Promise<KanbanTaskRow[]>;
  getAgentById(id: string): Promise<KanbanAgentRow | null>;
}

export function createKanbanDb(db: Database): KanbanDb {
  return {
    async getRoomById(id) {
      const result = await db.select({ provinceId: rooms.provinceId }).from(rooms).where(eq(rooms.id, id));
      return result[0] ?? null;
    },
    async getTasksByProvinceId(provinceId) {
      const result = await db
        .select({ id: tasks.id, title: tasks.title, status: tasks.status, agentId: tasks.agentId, provinceId: tasks.provinceId })
        .from(tasks)
        .where(eq(tasks.provinceId, provinceId));
      return result as KanbanTaskRow[];
    },
    async getAgentById(id) {
      const result = await db.select({ id: agents.id, name: agents.name }).from(agents).where(eq(agents.id, id));
      return result[0] ?? null;
    },
  };
}

const STATUS_MAP: Record<string, string> = {
  pending: "TODO",
  in_progress: "IN PROGRESS",
  completed: "DONE",
};

export function createKanbanProvider(kanbanDb: KanbanDb): WidgetDataProvider {
  return async (roomId: string, _config: Record<string, unknown>): Promise<WidgetData> => {
    const room = await kanbanDb.getRoomById(roomId);
    if (!room) {
      const empty: KanbanData = { columns: [] };
      return { type: "kanban", name: "Kanban", data: empty, lastUpdated: new Date() };
    }

    const provinceTasks = await kanbanDb.getTasksByProvinceId(room.provinceId);

    const columns: KanbanData["columns"] = [
      { name: "TODO", tasks: [] },
      { name: "IN PROGRESS", tasks: [] },
      { name: "DONE", tasks: [] },
    ];

    const columnMap = new Map(columns.map((c) => [c.name, c]));

    for (const task of provinceTasks) {
      const columnName = STATUS_MAP[task.status] ?? "TODO";
      const col = columnMap.get(columnName);
      if (!col) continue;

      let agentName: string | undefined;
      if (task.agentId) {
        const agent = await kanbanDb.getAgentById(task.agentId);
        agentName = agent?.name;
      }

      col.tasks.push({
        id: task.id,
        title: task.title,
        status: task.status,
        ...(agentName ? { agent: agentName } : {}),
      });
    }

    const data: KanbanData = { columns };
    return { type: "kanban", name: "Kanban", data, lastUpdated: new Date() };
  };
}
