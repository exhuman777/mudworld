export interface ConnectorInstance {
  id: string;
  type: string;
  name: string;
  roomId: string;
  config: Record<string, unknown>;
  start(): Promise<void>;
  stop(): Promise<void>;
}

export interface ConnectorData {
  connectorId: string;
  roomId: string;
  entries: { timestamp: Date; content: string; meta?: Record<string, unknown> }[];
}
