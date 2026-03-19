import { eq, and, ne } from "drizzle-orm";
import { agents, tasks } from "../../db/schema.js";
import type { Database } from "../../db/index.js";
import type { WidgetData, AgentListData, WidgetDataProvider } from "../types.js";

export interface AgentListAgentRow {
  id: string;
  name: string;
  role: string;
  status: string;
}

export interface AgentListTaskRow {
  id: string;
  title: string;
  status: string;
  agentId: string | null;
}

export interface AgentListDb {
  getAgentsByRoomId(roomId: string): Promise<AgentListAgentRow[]>;
  getActiveTaskByAgentId(agentId: string): Promise<AgentListTaskRow | null>;
}

export function createAgentListDb(db: Database): AgentListDb {
  return {
    async getAgentsByRoomId(roomId) {
      const result = await db
        .select({ id: agents.id, name: agents.name, role: agents.role, status: agents.status })
        .from(agents)
        .where(eq(agents.roomId, roomId));
      return result as AgentListAgentRow[];
    },
    async getActiveTaskByAgentId(agentId) {
      const result = await db
        .select({ id: tasks.id, title: tasks.title, status: tasks.status, agentId: tasks.agentId })
        .from(tasks)
        .where(and(eq(tasks.agentId, agentId), ne(tasks.status, "completed")));
      return (result[0] as AgentListTaskRow) ?? null;
    },
  };
}

export function createAgentListProvider(agentListDb: AgentListDb): WidgetDataProvider {
  return async (roomId: string, _config: Record<string, unknown>): Promise<WidgetData> => {
    const agentRows = await agentListDb.getAgentsByRoomId(roomId);

    const agentList: AgentListData["agents"] = [];

    for (const agent of agentRows) {
      const activeTask = await agentListDb.getActiveTaskByAgentId(agent.id);
      agentList.push({
        id: agent.id,
        name: agent.name,
        role: agent.role,
        status: agent.status,
        ...(activeTask ? { currentTask: activeTask.title } : {}),
      });
    }

    const data: AgentListData = { agents: agentList };
    return { type: "agent-list", name: "Agents", data, lastUpdated: new Date() };
  };
}
