import { WebSocketServer, WebSocket } from "ws";
import type { Bus, KingdomEvents } from "../../event-bus.js";
import type { CommandRegistry } from "../../mud/commands.js";
import type { Session } from "../../mud/types.js";
import { parse } from "../../mud/commands.js";

interface ClientState {
  session: Session;
  ws: WebSocket;
}

type EventName = keyof KingdomEvents;

// All bus events we forward to connected web clients
const FORWARDED_EVENTS: EventName[] = [
  "room:entered",
  "room:left",
  "room:created",
  "agent:status",
  "agent:task-assigned",
  "agent:task-completed",
  "agent:heartbeat",
  "agent:budget-warning",
  "agent:budget-depleted",
  "task:created",
  "task:updated",
  "connector:data",
  "chat:message",
  "command:executed",
];

function sendJson(ws: WebSocket, payload: unknown): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

export function setupWebSocket(wss: WebSocketServer, bus: Bus, registry: CommandRegistry): void {
  const clients = new Map<WebSocket, ClientState>();

  // Forward all bus events to all connected clients
  function broadcastEvent(event: string, data: unknown): void {
    const message = JSON.stringify({ event, data });
    for (const [ws] of clients) {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(message);
      }
    }
  }

  // Register listeners for all forwarded events
  for (const eventName of FORWARDED_EVENTS) {
    bus.on(eventName, (data: unknown) => {
      broadcastEvent(eventName, data);
    });
  }

  wss.on("connection", (ws: WebSocket) => {
    console.log("[web/ws] Client connected");

    // Create a session for this web client
    const session: Session = {
      userId: `web-${Date.now()}`,
      currentRoomId: "",
      username: "king",
    };

    clients.set(ws, { session, ws });

    sendJson(ws, { event: "connected", data: { sessionId: session.userId } });

    ws.on("message", (raw: Buffer | string) => {
      let msg: unknown;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        sendJson(ws, { event: "error", data: { message: "Invalid JSON" } });
        return;
      }

      if (
        typeof msg !== "object" ||
        msg === null ||
        !("type" in msg) ||
        (msg as { type: unknown }).type !== "command"
      ) {
        sendJson(ws, { event: "error", data: { message: "Expected { type: 'command', command: '...' }" } });
        return;
      }

      const { command, roomId } = msg as { type: string; command?: string; roomId?: string };

      if (!command || typeof command !== "string") {
        sendJson(ws, { event: "error", data: { message: "command field required" } });
        return;
      }

      // Update session room if provided
      const clientState = clients.get(ws);
      if (clientState && roomId) {
        clientState.session.currentRoomId = roomId;
      }

      const currentSession = clientState?.session ?? session;

      const parsed = parse(command);
      if (!parsed) {
        sendJson(ws, { event: "command:result", data: { success: false, output: "Empty command." } });
        return;
      }

      registry
        .execute(parsed.command, currentSession, parsed.args)
        .then((result) => {
          sendJson(ws, { event: "command:result", data: result });
        })
        .catch((err: unknown) => {
          sendJson(ws, {
            event: "command:result",
            data: {
              success: false,
              output: `Error: ${err instanceof Error ? err.message : String(err)}`,
            },
          });
        });
    });

    ws.on("close", () => {
      console.log("[web/ws] Client disconnected");
      clients.delete(ws);
    });

    ws.on("error", (err) => {
      console.error("[web/ws] Client error:", err.message);
      clients.delete(ws);
    });
  });

  console.log("[web/ws] WebSocket handler ready");
}
