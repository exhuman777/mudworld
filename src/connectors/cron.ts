import nodeCron from "node-cron";
import type { ScheduledTask } from "node-cron";
import type { ConnectorInstance } from "./types.js";
import type { Bus } from "../event-bus.js";
import type { CommandRegistry } from "../mud/commands.js";

interface CronConfig {
  cronExpression: string;
  command: string;
}

export class CronConnector implements ConnectorInstance {
  readonly id: string;
  readonly type = "cron";
  readonly name: string;
  readonly roomId: string;
  readonly config: Record<string, unknown>;

  private cronExpression: string;
  private command: string;
  private bus: Bus;
  private _commandRegistry: CommandRegistry | undefined;
  private task: ScheduledTask | null = null;

  constructor(
    id: string,
    name: string,
    roomId: string,
    config: CronConfig & Record<string, unknown>,
    bus: Bus,
    commandRegistry?: CommandRegistry
  ) {
    this.id = id;
    this.name = name;
    this.roomId = roomId;
    this.config = config;
    this.cronExpression = config.cronExpression;
    this.command = config.command;
    this.bus = bus;
    this._commandRegistry = commandRegistry;
  }

  async start(): Promise<void> {
    this.task = nodeCron.schedule(this.cronExpression, () => {
      this.bus.emit("connector:data", {
        connectorId: this.id,
        roomId: this.roomId,
        payload: {
          entries: [
            {
              timestamp: new Date(),
              content: this.command,
              meta: { type: "cron-trigger", command: this.command },
            },
          ],
        },
      });
    });
    this.task.start();
  }

  async stop(): Promise<void> {
    if (this.task) {
      await this.task.stop();
      this.task = null;
    }
  }
}
