import { eq } from "drizzle-orm";
import { connectors } from "../db/schema.js";
import type { Database } from "../db/index.js";
import type { Bus } from "../event-bus.js";
import type { CommandRegistry } from "../mud/commands.js";
import type { ConnectorInstance } from "./types.js";
import { RssConnector } from "./rss.js";
import { ApiConnector } from "./api.js";
import { CronConnector } from "./cron.js";
import { ProcessConnector } from "./process.js";

export interface ConnectorRecord {
  id: string;
  roomId: string;
  type: string;
  source: string;
  name: string;
  config: Record<string, unknown> | null;
  refreshInterval: string | null;
  createdAt: Date;
}

export interface ConnectorDb {
  insertConnector(input: {
    roomId: string;
    type: string;
    source: string;
    name: string;
    config: Record<string, unknown>;
  }): Promise<ConnectorRecord>;
  getConnectorById(id: string): Promise<ConnectorRecord | null>;
  getAllConnectors(): Promise<ConnectorRecord[]>;
  deleteConnector(id: string): Promise<void>;
}

export function createConnectorDb(db: Database): ConnectorDb {
  return {
    async insertConnector(input) {
      const result = await db
        .insert(connectors)
        .values({
          roomId: input.roomId,
          type: input.type,
          source: input.source,
          name: input.name,
          config: input.config,
        })
        .returning();
      return result[0] as unknown as ConnectorRecord;
    },

    async getConnectorById(id) {
      const result = await db
        .select()
        .from(connectors)
        .where(eq(connectors.id, id));
      return (result[0] as unknown as ConnectorRecord) ?? null;
    },

    async getAllConnectors() {
      const result = await db.select().from(connectors);
      return result as unknown as ConnectorRecord[];
    },

    async deleteConnector(id) {
      await db.delete(connectors).where(eq(connectors.id, id));
    },
  };
}

export class ConnectorManager {
  private db: ConnectorDb;
  private bus: Bus;
  private commandRegistry: CommandRegistry | undefined;
  private running: Map<string, ConnectorInstance> = new Map();

  constructor(db: ConnectorDb, bus: Bus, commandRegistry?: CommandRegistry) {
    this.db = db;
    this.bus = bus;
    this.commandRegistry = commandRegistry;
  }

  private instantiate(record: ConnectorRecord): ConnectorInstance {
    const config = (record.config ?? {}) as Record<string, unknown>;

    switch (record.type) {
      case "rss":
        return new RssConnector(record.id, record.name, record.roomId, config as Record<string, unknown> & { url: string }, this.bus);

      case "api":
        return new ApiConnector(record.id, record.name, record.roomId, config as Record<string, unknown> & { url: string }, this.bus);

      case "cron":
        return new CronConnector(
          record.id,
          record.name,
          record.roomId,
          config as Record<string, unknown> & { cronExpression: string; command: string },
          this.bus,
          this.commandRegistry
        );

      case "process":
        return new ProcessConnector(record.id, record.name, record.roomId, config, this.bus);

      default:
        throw new Error(`Unknown connector type: ${record.type}`);
    }
  }

  async createConnector(
    type: string,
    source: string,
    roomId: string,
    name: string,
    config: Record<string, unknown>
  ): Promise<ConnectorInstance> {
    const record = await this.db.insertConnector({ roomId, type, source, name, config });
    const instance = this.instantiate(record);
    await instance.start();
    this.running.set(record.id, instance);
    return instance;
  }

  async removeConnector(id: string): Promise<void> {
    const instance = this.running.get(id);
    if (instance) {
      await instance.stop();
      this.running.delete(id);
    }
    await this.db.deleteConnector(id);
  }

  getConnector(id: string): ConnectorInstance | undefined {
    return this.running.get(id);
  }

  async startAll(): Promise<void> {
    const records = await this.db.getAllConnectors();
    for (const record of records) {
      if (this.running.has(record.id)) continue;
      try {
        const instance = this.instantiate(record);
        await instance.start();
        this.running.set(record.id, instance);
      } catch {
        // skip connectors that fail to start
      }
    }
  }

  async stopAll(): Promise<void> {
    for (const [id, instance] of this.running) {
      await instance.stop();
      this.running.delete(id);
    }
  }
}
