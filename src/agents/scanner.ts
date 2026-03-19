import { exec } from "child_process";
import { promisify } from "util";
import * as net from "net";

const execAsync = promisify(exec);

export interface ProcessInfo {
  pid: string;
  command: string;
  cpu: string;
  mem: string;
}

export interface PortInfo {
  port: number;
  open: boolean;
}

const KNOWN_PATTERNS = ["node", "python", "claude", "bun"];

export class ProcessScanner {
  async scanProcesses(): Promise<ProcessInfo[]> {
    try {
      const { stdout } = await execAsync("ps aux");
      const lines = stdout.split("\n");
      // Skip header line
      const dataLines = lines.slice(1);

      const results: ProcessInfo[] = [];

      for (const line of dataLines) {
        if (!line.trim()) continue;

        // ps aux columns: USER PID %CPU %MEM VSZ RSS TTY STAT START TIME COMMAND
        const parts = line.trim().split(/\s+/);
        if (parts.length < 11) continue;

        const pid = parts[1];
        const cpu = parts[2];
        const mem = parts[3];
        // Command is everything from index 10 onward
        const command = parts.slice(10).join(" ");

        const lowerCommand = command.toLowerCase();
        const matches = KNOWN_PATTERNS.some((pattern) => lowerCommand.includes(pattern));

        if (matches) {
          results.push({ pid, command, cpu, mem });
        }
      }

      return results;
    } catch (err) {
      return [];
    }
  }

  async scanPorts(ports: number[]): Promise<PortInfo[]> {
    const checks = ports.map((port) => this.checkPort(port));
    return Promise.all(checks);
  }

  private checkPort(port: number): Promise<PortInfo> {
    return new Promise((resolve) => {
      const socket = new net.Socket();
      const timeout = 500;

      socket.setTimeout(timeout);

      socket.on("connect", () => {
        socket.destroy();
        resolve({ port, open: true });
      });

      socket.on("timeout", () => {
        socket.destroy();
        resolve({ port, open: false });
      });

      socket.on("error", () => {
        socket.destroy();
        resolve({ port, open: false });
      });

      socket.connect(port, "127.0.0.1");
    });
  }

  formatScanResults(results: ProcessInfo[]): string {
    if (results.length === 0) {
      return "No known processes found.";
    }

    const header = `PID       CPU%  MEM%  COMMAND`;
    const separator = "-".repeat(60);
    const rows = results.map((p) => {
      const pid = p.pid.padEnd(9);
      const cpu = p.cpu.padEnd(5);
      const mem = p.mem.padEnd(5);
      const cmd = p.command.length > 40 ? p.command.slice(0, 37) + "..." : p.command;
      return `${pid} ${cpu} ${mem} ${cmd}`;
    });

    return [header, separator, ...rows].join("\n");
  }
}
