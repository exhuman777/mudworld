import type { ConnectorInstance } from "./types.js";
import type { Bus } from "../event-bus.js";

interface ApiConfig {
  url: string;
  auth?: string; // bearer token
  headers?: Record<string, string>;
  refreshInterval?: number; // milliseconds
}

export class ApiConnector implements ConnectorInstance {
  readonly id: string;
  readonly type = "api";
  readonly name: string;
  readonly roomId: string;
  readonly config: Record<string, unknown>;

  private url: string;
  private auth: string | undefined;
  private headers: Record<string, string>;
  private refreshInterval: number;
  private bus: Bus;
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(
    id: string,
    name: string,
    roomId: string,
    config: ApiConfig & Record<string, unknown>,
    bus: Bus
  ) {
    this.id = id;
    this.name = name;
    this.roomId = roomId;
    this.config = config;
    this.url = config.url;
    this.auth = config.auth;
    this.headers = config.headers ?? {};
    this.refreshInterval = config.refreshInterval ?? 5 * 60 * 1000;
    this.bus = bus;
  }

  async start(): Promise<void> {
    await this.poll();
    this.timer = setInterval(() => {
      this.poll().catch(() => {});
    }, this.refreshInterval);
  }

  stop(): Promise<void> {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
    return Promise.resolve();
  }

  async poll(): Promise<void> {
    const requestHeaders: Record<string, string> = { ...this.headers };
    if (this.auth) {
      requestHeaders["Authorization"] = `Bearer ${this.auth}`;
    }

    let data: unknown;
    try {
      const res = await fetch(this.url, { headers: requestHeaders });
      const text = await res.text();
      try {
        data = JSON.parse(text);
      } catch {
        data = text;
      }
    } catch {
      return;
    }

    this.bus.emit("connector:data", {
      connectorId: this.id,
      roomId: this.roomId,
      payload: {
        entries: [
          {
            timestamp: new Date(),
            content: typeof data === "string" ? data : JSON.stringify(data),
            meta: { raw: data },
          },
        ],
      },
    });
  }
}
