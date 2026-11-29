import * as http from "http";
import * as path from "path";
import * as fs from "fs";
import express from "express";
import type { Request, Response } from "express";
import { WebSocketServer } from "ws";
import type { MudEngine } from "../mud/engine.js";
import type { CommandRegistry } from "../mud/commands.js";
import type { AgentOrchestrator } from "../agents/orchestrator.js";
import type { WidgetRegistry } from "../widgets/registry.js";
import type { Bus } from "../event-bus.js";
import { createApiRouter } from "./api/routes.js";
import { setupWebSocket } from "./api/ws.js";
import { bearerAuth, resolveWebToken, wsRequestAuthorized } from "./auth.js";

export interface WebConfig {
  port: number;
  /** Interface to listen on. Default 127.0.0.1 (this machine only). */
  host?: string;
  /** WEB_AUTH_TOKEN. Empty or "changeme" means: generate a random token for this run. */
  authToken: string;
}

export interface AppConfig {
  web: WebConfig;
  kingdom: { name: string; id: string };
  defaultRoomId: string;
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
  const { token, generated } = resolveWebToken(config.web.authToken);
  const host = config.web.host ?? "127.0.0.1";

  app.use(express.json());

  // Auth middleware for all API routes
  app.use("/api", bearerAuth(token));

  // Mount API routes
  const apiRouter = createApiRouter(engine, orchestrator, registry, bus, widgetRegistry, config);
  app.use("/api", apiRouter);

  // Serve static files in production
  const clientDist = path.join(process.cwd(), "dist", "client");
  if (fs.existsSync(clientDist)) {
    app.use(express.static(clientDist));
    // Express 5 syntax for "everything else" (the old "*" crashes at startup)
    app.get("/{*splat}", (_req: Request, res: Response) => {
      res.sendFile(path.join(clientDist, "index.html"));
    });
  }

  const server = http.createServer(app);

  // WebSocket server attached to HTTP server
  const wss = new WebSocketServer({
    server,
    path: "/ws",
    verifyClient: (info: { req: http.IncomingMessage }) => wsRequestAuthorized(info.req, token),
  });
  setupWebSocket(wss, bus, registry);

  return new Promise((resolve) => {
    server.listen(config.web.port, host, () => {
      console.log(`[web] MUDWORLD web server listening on ${host}:${config.web.port}`);
      if (generated) {
        console.log("[web] No WEB_AUTH_TOKEN set, using a one-time token for this run.");
        console.log(`[web] Open: http://localhost:${config.web.port}/#token=${token}`);
      } else {
        console.log(`[web] Open: http://localhost:${config.web.port}/#token=<your WEB_AUTH_TOKEN>`);
      }
      resolve(server);
    });
  });
}
