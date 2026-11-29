import { config } from "./config.js";
import { db } from "./db/index.js";
import { bus } from "./event-bus.js";
import { MudEngine, createMudDb } from "./mud/engine.js";
import { CommandRegistry } from "./mud/commands.js";
import { AgentOrchestrator, createOrchestratorDb } from "./agents/orchestrator.js";
import { BudgetTracker, createBudgetDb } from "./agents/budget.js";
import { HeartbeatScheduler } from "./agents/heartbeat.js";
import { ConnectorManager, createConnectorDb } from "./connectors/manager.js";
import { WidgetRegistry } from "./widgets/registry.js";
import { ProcessScanner } from "./agents/scanner.js";
import { startSshServer } from "./tui/ssh-server.js";
import { loadAuthorizedKeys } from "./tui/ssh-auth.js";
import { startWebServer } from "./web/server.js";
import { eq } from "drizzle-orm";
import { kingdoms } from "./db/schema.js";

async function boot() {
  console.log(`Booting ${config.kingdom.name}...`);

  // Look up the default kingdom to get its ID and default room
  const kingdomRows = await db
    .select()
    .from(kingdoms)
    .where(eq(kingdoms.name, config.kingdom.name))
    .limit(1);

  const kingdom = kingdomRows[0];
  if (!kingdom) {
    console.error(
      `No kingdom named "${config.kingdom.name}" found. Run: pnpm db:seed`
    );
    process.exit(1);
  }

  // Create DB adapters
  const mudDb = createMudDb(db);
  const orchDb = createOrchestratorDb(db);
  const budgetDb = createBudgetDb(db);
  const connectorDb = createConnectorDb(db);

  // Core module instances
  const engine = new MudEngine(mudDb, bus);
  const orchestrator = new AgentOrchestrator(orchDb, bus);
  const budget = new BudgetTracker(budgetDb, bus);
  const heartbeat = new HeartbeatScheduler(orchestrator, bus, budget);
  const scanner = new ProcessScanner();
  const widgets = new WidgetRegistry(db);

  // Command registry — register all commands
  const registry = new CommandRegistry();
  const connectors = new ConnectorManager(connectorDb, bus, registry);
  registry.registerAll(engine, orchestrator, budget, connectors, db, bus, scanner);

  // Start connectors (loads from DB and starts all)
  await connectors.startAll();
  console.log("[connectors] All connectors started.");

  // Start heartbeat scheduler for the kingdom
  await heartbeat.start(kingdom.id);
  console.log("[heartbeat] Scheduler started.");

  // Find default room (first room in the first province of this kingdom)
  const { provinces, rooms } = await import("./db/schema.js");
  const { eq: eqLocal } = await import("drizzle-orm");

  const provinceRows = await db
    .select()
    .from(provinces)
    .where(eqLocal(provinces.kingdomId, kingdom.id))
    .limit(1);

  let defaultRoomId = "default";
  if (provinceRows[0]) {
    const roomRows = await db
      .select()
      .from(rooms)
      .where(eqLocal(rooms.provinceId, provinceRows[0].id))
      .limit(1);
    if (roomRows[0]) {
      defaultRoomId = roomRows[0].id;
    }
  }

  // Start SSH server
  const sshServer = startSshServer(
    {
      port: config.ssh.port,
      host: config.ssh.host,
      hostKeyPath: config.ssh.hostKeyPath,
      auth: {
        keys: loadAuthorizedKeys(config.ssh.authorizedKeysPath),
        password: config.ssh.password,
      },
      defaultRoomId,
      kingdomId: kingdom.id,
    },
    engine,
    orchestrator,
    registry,
    bus,
    widgets
  );

  // Start web server
  const webServer = await startWebServer(
    {
      web: config.web,
      kingdom: { name: config.kingdom.name, id: kingdom.id },
      defaultRoomId,
    },
    engine,
    orchestrator,
    registry,
    bus,
    widgets
  );

  console.log(`Kingdom is live.`);
  console.log(`  SSH : ssh -p ${config.ssh.port} king@localhost`);
  console.log(`  Web : http://localhost:${config.web.port}`);

  // Graceful shutdown
  function shutdown() {
    console.log("\nKingdom shutting down...");
    heartbeat.stop();
    connectors.stopAll().then(() => {
      sshServer.close();
      webServer.close();
      process.exit(0);
    });
  }

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

boot().catch((err) => {
  console.error("Boot failed:", err);
  process.exit(1);
});
