import * as http from "http";
import * as path from "path";
import * as fs from "fs";
import express from "express";
import type { Request, Response, NextFunction } from "express";
import { WebSocketServer } from "ws";
import type { MudEngine } from "../mud/engine.js";
import type { CommandRegistry } from "../mud/commands.js";
import type { AgentOrchestrator } from "../agents/orchestrator.js";
import type { WidgetRegistry } from "../widgets/registry.js";
import type { Bus } from "../event-bus.js";
import { createApiRouter } from "./api/routes.js";
import { setupWebSocket } from "./api/ws.js";

export interface WebConfig {
  port: number;
  authToken: string;
}

export interface AppConfig {
  web: WebConfig;
  kingdom: { name: string; id: string };
  defaultRoomId: string;
}

function authMiddleware(token: string) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const authHeader = req.headers["authorization"];
    if (!authHeader || authHeader !== `Bearer ${token}`) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    next();
  };
}

export async function startWebServer(
  config: AppConfig,
  engine: MudEngine,
  orchestrator: AgentOrchestrator,
  registry: CommandRegistry,
  bus: Bus,
  widgetRegistry: WidgetRegistry
): Promise<http.Server> {
  const app = express();

  app.use(express.json());

  // Auth middleware for all API routes
  app.use("/api", authMiddleware(config.web.authToken));

  // Mount API routes
  const apiRouter = createApiRouter(engine, orchestrator, registry, bus, widgetRegistry, config);
  app.use("/api", apiRouter);

  // Serve static files in production
  const clientDist = path.join(process.cwd(), "dist", "client");
  if (fs.existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.get("*", (_req: Request, res: Response) => {
      res.sendFile(path.join(clientDist, "index.html"));
    });
  }

  const server = http.createServer(app);

  // WebSocket server attached to HTTP server
  const wss = new WebSocketServer({ server, path: "/ws" });
  setupWebSocket(wss, bus, registry);

  return new Promise((resolve) => {
    server.listen(config.web.port, () => {
      console.log(`[web] MUDWORLD web server listening on port ${config.web.port}`);
      resolve(server);
    });
  });
}
