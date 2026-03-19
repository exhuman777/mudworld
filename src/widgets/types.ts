export interface WidgetData {
  type: string;
  name: string;
  data: unknown;
  lastUpdated: Date;
}

export interface KanbanData {
  columns: { name: string; tasks: { id: string; title: string; status: string; agent?: string }[] }[];
}

export interface AgentListData {
  agents: { id: string; name: string; role: string; status: string; currentTask?: string }[];
}

export interface FeedData {
  entries: { timestamp: Date; source: string; content: string }[];
}

export interface StatCardData {
  label: string;
  value: string | number;
  trend?: "up" | "down" | "flat";
}

export type WidgetDataProvider = (roomId: string, config: Record<string, unknown>) => Promise<WidgetData>;
