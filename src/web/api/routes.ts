import { Router } from "express";
import type { Request, Response } from "express";
import type { MudEngine } from "../../mud/engine.js";
import type { CommandRegistry } from "../../mud/commands.js";
import type { AgentOrchestrator } from "../../agents/orchestrator.js";
import type { WidgetRegistry } from "../../widgets/registry.js";
import type { Bus } from "../../event-bus.js";
import type { Session } from "../../mud/types.js";
import { parse } from "../../mud/commands.js";

export interface RouteConfig {
  kingdom: { name: string; id: string };
  defaultRoomId: string;
}

// Initialized once per server start with the default room from boot
let webSession: Session;

export function createApiRouter(
  engine: MudEngine,
  orchestrator: AgentOrchestrator,
  registry: CommandRegistry,
  _bus: Bus,
  widgetRegistry: WidgetRegistry,
  config: RouteConfig
): Router {
  const router = Router();

  // Initialize shared web session with default room from boot
  webSession = {
    userId: "web-king",
    currentRoomId: config.defaultRoomId,
    username: "king",
    kingdomId: config.kingdom.id,
  };

  // GET /api/kingdom
  router.get("/kingdom", (_req: Request, res: Response): void => {
    res.json({
      name: config.kingdom.name,
    });
  });

  // GET /api/rooms/:id
  router.get("/rooms/:id", async (req: Request, res: Response): Promise<void> => {
    try {
      const roomId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const view = await engine.getRoomView(roomId);
      res.json(view);
    } catch (err) {
      res.status(404).json({ error: err instanceof Error ? err.message : "Room not found" });
    }
  });

  // GET /api/rooms/:id/widgets
  router.get("/rooms/:id/widgets", async (req: Request, res: Response): Promise<void> => {
    try {
      const roomId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const view = await engine.getRoomView(roomId);
      const widgets = await widgetRegistry.getRoomWidgets(roomId, view.widgets);
      res.json(widgets);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Widget fetch failed" });
    }
  });

  // GET /api/agents
  router.get("/agents", async (req: Request, res: Response): Promise<void> => {
    try {
      const kingdomId = (req.query.kingdomId as string) || config.kingdom.id;
      const agents = await orchestrator.listAgents(kingdomId);
      res.json(agents);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Agent fetch failed" });
    }
  });

  // GET /api/agents/:id
  router.get("/agents/:id", async (req: Request, res: Response): Promise<void> => {
    try {
      const agentId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const agent = await orchestrator.getAgent(agentId);
      if (!agent) {
        res.status(404).json({ error: "Agent not found" });
        return;
      }
      res.json(agent);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Agent fetch failed" });
    }
  });

  // POST /api/command
  router.post("/command", async (req: Request, res: Response): Promise<void> => {
    try {
      const { command, sessionId, roomId } = req.body as {
        command?: string;
        sessionId?: string;
        roomId?: string;
      };

      if (!command || typeof command !== "string") {
        res.status(400).json({ error: "command is required" });
        return;
      }

      // Use a per-request session snapshot — sessionId reserved for future per-user state
      const session: Session = {
        userId: sessionId || "web-king",
        currentRoomId: roomId || webSession.currentRoomId,
        username: "king",
        kingdomId: config.kingdom.id,
      };

      const parsed = parse(command);
      if (!parsed) {
        res.json({ success: false, output: "Empty command." });
        return;
      }

      const result = await registry.execute(parsed.command, session, parsed.args);

      // Update shared session room if navigation succeeded
      if (parsed.command === "go" && result.success) {
        webSession.currentRoomId = session.currentRoomId;
      }

      res.json(result);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Command failed" });
    }
  });

  // GET /api/map
  router.get("/map", async (req: Request, res: Response): Promise<void> => {
    try {
      const kingdomId = (req.query.kingdomId as string) || config.kingdom.id;
      const map = await engine.getKingdomMap(kingdomId);
      res.json(map);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Map fetch failed" });
    }
  });

  return router;
}
