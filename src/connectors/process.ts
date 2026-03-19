import { exec } from "child_process";
import { promisify } from "util";
import type { ConnectorInstance } from "./types.js";
import type { Bus } from "../event-bus.js";

const execAsync = promisify(exec);

interface ProcessConfig {
  pid?: number;
  pattern?: string;
  refreshInterval?: number; // milliseconds
}

interface ProcessStatus {
  alive: boolean;
  pid?: number;
  cpu?: string;
  mem?: string;
}

async function checkProcessByPid(pid: number): Promise<ProcessStatus> {
  try {
    const { stdout } = await execAsync(`ps -p ${pid} -o pid=,pcpu=,pmem=`);
    const line = stdout.trim();
    if (!line) return { alive: false };
    const parts = line.trim().split(/\s+/);
    return {
      alive: true,
      pid,
      cpu: parts[1],
      mem: parts[2],
    };
  } catch {
    return { alive: false };
  }
}

async function checkProcessByPattern(pattern: string): Promise<ProcessStatus> {
  try {
    const { stdout } = await execAsync(`pgrep -f "${pattern}"`);
    const pids = stdout.trim().split("\n").filter(Boolean);
    if (pids.length === 0) return { alive: false };
    const pid = parseInt(pids[0], 10);
    return checkProcessByPid(pid);
  } catch {
    return { alive: false };
  }
}

export class ProcessConnector implements ConnectorInstance {
  readonly id: string;
  readonly type = "process";
  readonly name: string;
  readonly roomId: string;
  readonly config: Record<string, unknown>;

  private pid: number | undefined;
  private pattern: string | undefined;
  private refreshInterval: number;
  private bus: Bus;
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(
    id: string,
    name: string,
    roomId: string,
    config: ProcessConfig & Record<string, unknown>,
    bus: Bus
  ) {
    this.id = id;
    this.name = name;
    this.roomId = roomId;
    this.config = config;
    this.pid = config.pid;
    this.pattern = config.pattern;
    this.refreshInterval = config.refreshInterval ?? 30 * 1000;
    this.bus = bus;
  }

  async start(): Promise<void> {
    // Verify the process exists before scheduling
    const status = await this.getStatus();
    this.emitStatus(status);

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
    const status = await this.getStatus();
    this.emitStatus(status);
  }

  private async getStatus(): Promise<ProcessStatus> {
    if (this.pid !== undefined) {
      return checkProcessByPid(this.pid);
    }
    if (this.pattern !== undefined) {
      return checkProcessByPattern(this.pattern);
    }
    return { alive: false };
  }

  private emitStatus(status: ProcessStatus): void {
    this.bus.emit("connector:data", {
      connectorId: this.id,
      roomId: this.roomId,
      payload: {
        entries: [
          {
            timestamp: new Date(),
            content: status.alive ? "alive" : "dead",
            meta: {
              alive: status.alive,
              pid: status.pid,
              cpu: status.cpu,
              mem: status.mem,
            },
          },
        ],
      },
    });
  }
}
