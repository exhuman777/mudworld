import EventEmitter from "eventemitter3";

export interface KingdomEvents {
  "room:entered": (data: { userId: string; roomId: string }) => void;
  "room:left": (data: { userId: string; roomId: string }) => void;
  "room:created": (data: { roomId: string; provinceId: string }) => void;
  "agent:status": (data: { agentId: string; status: string }) => void;
  "agent:task-assigned": (data: { agentId: string; taskId: string }) => void;
  "agent:task-completed": (data: { agentId: string; taskId: string }) => void;
  "agent:heartbeat": (data: { agentId: string }) => void;
  "agent:budget-warning": (data: { agentId: string; spent: number; limit: number }) => void;
  "agent:budget-depleted": (data: { agentId: string }) => void;
  "task:created": (data: { taskId: string; title: string }) => void;
  "task:updated": (data: { taskId: string; status: string }) => void;
  "connector:data": (data: { connectorId: string; roomId: string; payload: unknown }) => void;
  "chat:message": (data: { roomId: string; sender: string; content: string }) => void;
  "command:executed": (data: { userId: string; command: string; roomId: string }) => void;
}

export const bus = new EventEmitter<KingdomEvents>();
export type Bus = typeof bus;
