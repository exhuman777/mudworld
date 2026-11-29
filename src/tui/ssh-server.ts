import { Server, utils } from "ssh2";
import type { Connection, ServerChannel } from "ssh2";
import * as fs from "fs";
import * as path from "path";
import type { MudEngine } from "../mud/engine.js";
import type { CommandRegistry } from "../mud/commands.js";
import type { AgentOrchestrator } from "../agents/orchestrator.js";
import type { WidgetRegistry } from "../widgets/registry.js";
import type { Bus } from "../event-bus.js";
import type { WidgetData } from "../widgets/types.js";
import type { Session } from "../mud/types.js";
import { parse } from "../mud/commands.js";
import { amber, bold, dim, red, renderRoom } from "../mud/display.js";
import { authConfigured, createAuthHandler, type SshAuthOptions } from "./ssh-auth.js";

export interface SshServerConfig {
  port: number;
  /** Interface to listen on. Default 127.0.0.1 (this machine only). */
  host?: string;
  /** Who may log in: authorized public keys and/or a password. */
  auth: SshAuthOptions;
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
      const roomOutput = renderRoom(view);
      for (const line of roomOutput.split("\n")) {
        writeln(line);
      }
      writeln("");
      write(renderPrompt());
    })
    .catch((err: unknown) => {
      writeln(red(`Error loading room: ${err instanceof Error ? err.message : String(err)}`));
      write(renderPrompt());
    });

  // Input state
  let lineBuffer = "";
  const history: string[] = [];
  let historyIndex = -1;
  let escSeq = "";

  // Clear the current line on terminal and rewrite it
  function redrawLine(): void {
    // Move cursor to start of line, clear it, rewrite prompt + buffer
    write(`\r\x1b[K${renderPrompt()}${lineBuffer}`);
  }

  // Tab completion
  function handleTab(): void {
    const parts = lineBuffer.split(" ");
    const isFirstWord = parts.length <= 1;

    if (isFirstWord) {
      // Complete command name
      const partial = parts[0].toLowerCase();
      const names = registry.getNames();
      const matches = partial
        ? names.filter((n) => n.startsWith(partial))
        : names;

      if (matches.length === 0) return;

      if (matches.length === 1) {
        // Single match -- complete it with trailing space
        lineBuffer = matches[0] + " ";
        redrawLine();
      } else {
        // Multiple matches -- find common prefix then show options
        const prefix = commonPrefix(matches);
        if (prefix.length > partial.length) {
          lineBuffer = prefix;
          redrawLine();
        } else {
          // Show all matches
          writeln("");
          writeln(dim(matches.join("  ")));
          write(renderPrompt() + lineBuffer);
        }
      }
    } else {
      // After command name -- show usage hint
      const cmdName = parts[0].toLowerCase();
      const cmd = registry.get(cmdName);
      if (cmd) {
        writeln("");
        writeln(dim(`Usage: ${cmd.usage}`));
        write(renderPrompt() + lineBuffer);
      }
    }
  }

  function commonPrefix(strs: string[]): string {
    if (strs.length === 0) return "";
    let prefix = strs[0];
    for (let i = 1; i < strs.length; i++) {
      while (!strs[i].startsWith(prefix)) {
        prefix = prefix.slice(0, -1);
      }
    }
    return prefix;
  }

  session.on("data", (data: Buffer) => {
    const input = data.toString("utf8");

    for (let i = 0; i < input.length; i++) {
      const char = input[i];
      const code = char.charCodeAt(0);

      // Collect escape sequences (arrow keys etc.)
      if (escSeq) {
        escSeq += char;
        // Arrow keys are \x1b[A through \x1b[D (3 chars total)
        if (escSeq.length >= 3) {
          if (escSeq === "\x1b[A") {
            // Arrow up -- previous command
            if (history.length > 0 && historyIndex < history.length - 1) {
              historyIndex++;
              lineBuffer = history[history.length - 1 - historyIndex];
              redrawLine();
            }
          } else if (escSeq === "\x1b[B") {
            // Arrow down -- next command
            if (historyIndex > 0) {
              historyIndex--;
              lineBuffer = history[history.length - 1 - historyIndex];
              redrawLine();
            } else if (historyIndex === 0) {
              historyIndex = -1;
              lineBuffer = "";
              redrawLine();
            }
          }
          // Ignore left/right arrows for now
          escSeq = "";
        }
        continue;
      }

      // Start of escape sequence
      if (code === 27) {
        escSeq = "\x1b";
        continue;
      }

      // Tab
      if (code === 9) {
        handleTab();
        continue;
      }

      // Backspace
      if (code === 127 || code === 8) {
        if (lineBuffer.length > 0) {
          lineBuffer = lineBuffer.slice(0, -1);
          session.write("\x08 \x08");
        }
        continue;
      }

      // Ctrl+C
      if (code === 3) {
        writeln("");
        writeln(dim("Disconnecting..."));
        session.close();
        return;
      }

      // Ctrl+U -- clear line
      if (code === 21) {
        lineBuffer = "";
        redrawLine();
        continue;
      }

      // Enter
      if (char === "\r" || char === "\n") {
        writeln("");
        const line = lineBuffer.trim();
        lineBuffer = "";
        historyIndex = -1;

        if (!line) {
          write(renderPrompt());
          continue;
        }

        // Add to history (avoid duplicates at top)
        if (history.length === 0 || history[history.length - 1] !== line) {
          history.push(line);
          if (history.length > 50) history.shift();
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
        session.write(char);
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
  const host = config.host ?? "127.0.0.1";
  const authenticate = createAuthHandler(config.auth);
  if (!authConfigured(config.auth)) {
    console.warn(
      "[ssh] No authorized keys and no SSH_PASSWORD. Every login will be refused. " +
        "Add your public key to the file in SSH_AUTHORIZED_KEYS (default ./authorized_keys)."
    );
  }

  const server = new Server(
    {
      hostKeys: [hostKey],
    },
    (client: Connection) => {
      console.log(`[ssh] Client connected`);

      // Only listed public keys (or the configured password) get in.
      client.on("authentication", authenticate);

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

  server.listen(config.port, host, () => {
    console.log(`[ssh] MUDWORLD SSH server listening on ${host}:${config.port}`);
  });

  server.on("error", (err: Error) => {
    console.error("[ssh] Server error:", err);
  });

  return server;
}

// Re-export WidgetData for consumers
export type { WidgetData };
