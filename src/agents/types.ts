import type { AgentType, AgentStatus, AgentProvider } from "../shared/types.js";

export interface AgentRecord {
  id: string;
  kingdomId: string;
  roomId: string | null;
  name: string;
  role: string;
  type: AgentType;
  provider: AgentProvider | null;
  status: AgentStatus;
  skills: unknown;
  tools: unknown;
  heartbeatCron: string | null;
  budgetMonthly: string | null;
  budgetSpent: string | null;
  endpoint: string | null;
  lastSeen: Date | null;
  description: string | null;
  systemPrompt: string | null;
  createdAt: Date;
}

export interface CreateAgentInput {
  name: string;
  role: string;
  type: AgentType;
  kingdomId: string;
  roomId?: string;
  provider?: AgentProvider;
  skills?: unknown;
  tools?: unknown;
  heartbeatCron?: string;
  budgetMonthly?: string;
  endpoint?: string;
  description?: string;
  systemPrompt?: string;
}

export interface AgentSummary {
  id: string;
  name: string;
  role: string;
  status: AgentStatus;
  currentTask?: string;
}

export interface TaskRecord {
  id: string;
  kingdomId: string;
  agentId: string | null;
  provinceId: string | null;
  title: string;
  description: string | null;
  status: string;
  priority: string | null;
  createdAt: Date;
  completedAt: Date | null;
}
