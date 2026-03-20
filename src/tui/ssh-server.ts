import { Server, utils } from "ssh2";
import type { Connection, ServerChannel } from "ssh2";
import * as fs from "fs";
import * as path from "path";
import * as readline from "readline";
import type { MudEngine } from "../mud/engine.js";
import type { CommandRegistry } from "../mud/commands.js";
import type { AgentOrchestrator } from "../agents/orchestrator.js";
import type { WidgetRegistry } from "../widgets/registry.js";
import type { Bus } from "../event-bus.js";
import type { WidgetData } from "../widgets/types.js";
import type { Session } from "../mud/types.js";
import { parse } from "../mud/commands.js";

// ANSI color helpers (amber/orange palette)
const RESET = "\x1b[0m";
const BOLD = "\x1b[1m";
const YELLOW = "\x1b[33m";
const CYAN = "\x1b[36m";
const DIM = "\x1b[2m";
const RED = "\x1b[31m";

function amber(s: string): string {
  return `${YELLOW}${s}${RESET}`;
}

function bold(s: string): string {
  return `${BOLD}${s}${RESET}`;
}

function dim(s: string): string {
  return `${DIM}${s}${RESET}`;
}

function cyan(s: string): string {
  return `${CYAN}${s}${RESET}`;
}

function red(s: string): string {
  return `${RED}${s}${RESET}`;
}

export interface SshServerConfig {
  port: number;
  hostKeyPath?: string;
  defaultRoomId: string;
  kingdomId: string;
}

function getOrCreateHostKey(hostKeyPath: string): Buffer {
  if (fs.existsSync(hostKeyPath)) {
    return fs.readFileSync(hostKeyPath);
  }

  // Generate a new ed25519 key pair
  const keyPair = utils.generateKeyPairSync("ed25519");
  fs.mkdirSync(path.dirname(hostKeyPath), { recursive: true });
  fs.writeFileSync(hostKeyPath, keyPair.private, { mode: 0o600 });
  fs.writeFileSync(hostKeyPath + ".pub", keyPair.public);
  console.log(`[ssh] Generated new host key at ${hostKeyPath}`);
  return Buffer.from(keyPair.private);
}

function renderWelcome(): string {
  const lines = [
    "",
    amber("  +-+-+-+-+-+-+-+-+-+"),
    amber("  |M|U|D|W|O|R|L|D|"),
    amber("  +-+-+-+-+-+-+-+-+-+"),
    "",
    dim("  A persistent AI kingdom. Type ") + bold("help") + dim(" to begin."),
    "",
  ];
  return lines.join("\r\n");
}

function renderPrompt(): string {
  return amber("> ");
}

function handleSession(
  session: ServerChannel,
  mudSession: Session,
  engine: MudEngine,
  registry: CommandRegistry,
  _orchestrator: AgentOrchestrator | null,
  _widgetRegistry: WidgetRegistry | null,
  _bus: Bus
): void {
  const write = (text: string) => session.write(text);
  const writeln = (text: string) => session.write(text + "\r\n");

  write(renderWelcome());

  // Load initial room view
  engine
    .getRoomView(mudSession.currentRoomId)
    .then((view) => {
      writeln(bold(cyan(view.name.toUpperCase())));
      writeln(view.description);

      if (view.agents.length > 0) {
        const agentStr = view.agents.map((a) => `${amber(a.name)} ${dim(`(${a.status})`)}`).join(", ");
        writeln(`Agents here: ${agentStr}`);
      }

      if (view.exits.length > 0) {
        const exitStr = view.exits.map((e) => `${dim(`[${e.direction}]`)} ${e.label}`).join(", ");
        writeln(`Exits: ${exitStr}`);
      }

      writeln("");
      write(renderPrompt());
    })
    .catch((err: unknown) => {
      writeln(red(`Error loading room: ${err instanceof Error ? err.message : String(err)}`));
      write(renderPrompt());
    });

  // Set up readline-like line buffer for input processing
  let lineBuffer = "";

  session.on("data", (data: Buffer) => {
    const input = data.toString("utf8");

    for (const char of input) {
      const code = char.charCodeAt(0);

      // Handle backspace
      if (code === 127 || code === 8) {
        if (lineBuffer.length > 0) {
          lineBuffer = lineBuffer.slice(0, -1);
          // Erase character on terminal
          session.write("\x08 \x08");
        }
        continue;
      }

      // Handle ctrl+c
      if (code === 3) {
        writeln("");
        writeln(dim("Disconnecting..."));
        session.close();
        return;
      }

      // Handle enter
      if (char === "\r" || char === "\n") {
        writeln("");
        const line = lineBuffer.trim();
        lineBuffer = "";

        if (!line) {
          write(renderPrompt());
          continue;
        }

        const parsed = parse(line);
        if (!parsed) {
          write(renderPrompt());
          continue;
        }

        registry
          .execute(parsed.command, mudSession, parsed.args)
          .then((result) => {
            if (result.output) {
              // Write each line with \r\n for proper terminal display
              const outputLines = result.output.split("\n");
              for (const l of outputLines) {
                writeln(l);
              }
            }
            writeln("");
            write(renderPrompt());
          })
          .catch((err: unknown) => {
            writeln(red(`Error: ${err instanceof Error ? err.message : String(err)}`));
            write(renderPrompt());
          });

        continue;
      }

      // Regular printable character
      if (code >= 32 && code < 127) {
        lineBuffer += char;
        session.write(char); // local echo
      }
    }
  });

  session.on("close", () => {
    lineBuffer = "";
  });
}

export function startSshServer(
  config: SshServerConfig,
  engine: MudEngine,
  orchestrator: AgentOrchestrator | null,
  registry: CommandRegistry,
  bus: Bus,
  widgetRegistry: WidgetRegistry | null
): Server {
  const hostKeyPath = config.hostKeyPath ?? path.join(process.cwd(), ".ssh", "mudworld_host_key");
  const hostKey = getOrCreateHostKey(hostKeyPath);

  const server = new Server(
    {
      hostKeys: [hostKey],
    },
    (client: Connection) => {
      console.log(`[ssh] Client connected`);

      // V1: Accept all connections — single king, no auth needed
      client.on("authentication", (ctx) => {
        ctx.accept();
      });

      client.on("ready", () => {
        console.log(`[ssh] Client authenticated`);

        client.on("session", (accept) => {
          const session = accept();

          // Create a MUD session for this SSH connection
          const mudSession: Session = {
            userId: "ssh-king",
            currentRoomId: config.defaultRoomId,
            username: "king",
            kingdomId: config.kingdomId,
          };

          session.on("pty", (accept) => {
            accept();
          });

          session.on("window-change", (accept) => {
            accept();
          });

          session.on("shell", (accept) => {
            const channel = accept();
            handleSession(channel, mudSession, engine, registry, orchestrator, widgetRegistry, bus);
          });

          // Also handle exec (for non-interactive use)
          session.on("exec", (accept, _reject, info) => {
            const channel = accept();
            const mudSession2: Session = {
              userId: "ssh-king-exec",
              currentRoomId: config.defaultRoomId,
              username: "king",
              kingdomId: config.kingdomId,
            };

            const parsed = parse(info.command);
            if (!parsed) {
              channel.write("No command.\r\n");
              channel.exit(0);
              channel.close();
              return;
            }

            registry
              .execute(parsed.command, mudSession2, parsed.args)
              .then((result) => {
                if (result.output) {
                  channel.write(result.output.replace(/\n/g, "\r\n") + "\r\n");
                }
                channel.exit(0);
                channel.close();
              })
              .catch((err: unknown) => {
                channel.stderr.write(`Error: ${err instanceof Error ? err.message : String(err)}\r\n`);
                channel.exit(1);
                channel.close();
              });
          });
        });
      });

      client.on("error", (err) => {
        console.error("[ssh] Client error:", err.message);
      });

      client.on("close", () => {
        console.log("[ssh] Client disconnected");
      });
    }
  );

  server.listen(config.port, "0.0.0.0", () => {
    console.log(`[ssh] MUDWORLD SSH server listening on port ${config.port}`);
  });

  server.on("error", (err: Error) => {
    console.error("[ssh] Server error:", err);
  });

  return server;
}

// Re-export WidgetData for consumers
export type { WidgetData };
