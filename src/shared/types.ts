export type AgentType = "external" | "internal";
export type AgentProvider = "openrouter" | "claude" | "openai" | "custom" | "process";
export type AgentStatus = "idle" | "active" | "paused" | "error" | "dismissed";
export type TaskStatus = "pending" | "in_progress" | "completed" | "cancelled";
export type ConnectorType = "rss" | "api" | "webhook" | "websocket" | "cron" | "process";

export interface Exit {
  direction: string;
  roomId: string;
  label: string;
}

export interface WidgetConfig {
  name: string;
  type: string;
  source?: string;
  config?: Record<string, unknown>;
}
