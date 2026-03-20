import { eq } from "drizzle-orm";
import { provinces, rooms, connectors, agents } from "../../db/schema.js";
import type { Database } from "../../db/index.js";
import type { Bus } from "../../event-bus.js";
import type { CommandDef } from "../types.js";
import type { WidgetConfig } from "../../shared/types.js";
import { successMsg, errorMsg, amber, dim } from "../display.js";

// ---------------------------------------------------------------------------
// createCommand
// ---------------------------------------------------------------------------
export function createCommand(db: Database, bus: Bus): CommandDef {
  return {
    name: "create",
    description: "Create a province or room. Usage: create province <name> | create room <name> --province <id>",
    usage: "create province <name> | create room <name> --province <provinceId>",
    handler: async (session, args) => {
      const subcommand = args[0];

      if (subcommand === "province") {
        const name = args.slice(1).join(" ").trim();
        if (!name) {
          return { success: false, output: errorMsg("Usage: create province <name>") };
        }

        const kingdomFlagIdx = args.indexOf("--kingdom");
        const kingdomId = kingdomFlagIdx !== -1 ? args[kingdomFlagIdx + 1] : undefined;
        if (!kingdomId) {
          return { success: false, output: errorMsg("Usage: create province <name> --kingdom <kingdomId>") };
        }

        const cleanName = args.slice(1, kingdomFlagIdx).join(" ").trim();
        if (!cleanName) {
          return { success: false, output: errorMsg("Province name cannot be empty.") };
        }

        const [row] = await db
          .insert(provinces)
          .values({ kingdomId, name: cleanName })
          .returning();

        bus.emit("room:created", { roomId: "", provinceId: row.id });

        return {
          success: true,
          output: successMsg(`Province ${amber(cleanName)} created`) +
            "\n" + dim(`  id: ${row.id}`),
        };
      }

      if (subcommand === "room") {
        const provinceFlag = args.indexOf("--province");
        if (provinceFlag === -1 || !args[provinceFlag + 1]) {
          return { success: false, output: errorMsg("Usage: create room <name> --province <provinceId>") };
        }

        const provinceId = args[provinceFlag + 1];
        const name = args.slice(1, provinceFlag).join(" ").trim();
        if (!name) {
          return { success: false, output: errorMsg("Room name cannot be empty.") };
        }

        const slug = name.toLowerCase().replace(/\s+/g, "-");

        const [row] = await db
          .insert(rooms)
          .values({ provinceId, name, slug })
          .returning();

        bus.emit("room:created", { roomId: row.id, provinceId });

        return {
          success: true,
          output: successMsg(`Room ${amber(name)} created`) +
            "\n" + dim(`  id: ${row.id}  slug: ${slug}`),
        };
      }

      return {
        success: false,
        output: errorMsg(`Unknown subcommand "${subcommand}". Try: create province | create room`),
      };
    },
  };
}

// ---------------------------------------------------------------------------
// addWidgetCommand
// ---------------------------------------------------------------------------
export function addWidgetCommand(db: Database): CommandDef {
  return {
    name: "add-widget",
    description: "Append a widget to a room's widget config.",
    usage: "add-widget <room-slug> <type> [key=value ...]",
    handler: async (_session, args) => {
      const [roomSlug, widgetType, ...opts] = args;
      if (!roomSlug || !widgetType) {
        return { success: false, output: errorMsg("Usage: add-widget <room-slug> <type> [key=value ...]") };
      }

      const result = await db.select().from(rooms).where(eq(rooms.slug, roomSlug));
      const room = result[0];
      if (!room) {
        return { success: false, output: errorMsg(`Room not found: ${roomSlug}`) };
      }

      const config: Record<string, string> = {};
      for (const opt of opts) {
        const sep = opt.indexOf("=");
        if (sep !== -1) {
          config[opt.slice(0, sep)] = opt.slice(sep + 1);
        }
      }

      const widgetName = config.name ?? widgetType;
      delete config.name;

      const existingWidgets = (room.widgetConfig as WidgetConfig[] | null) ?? [];
      const newWidget: WidgetConfig = {
        name: widgetName,
        type: widgetType,
        ...(Object.keys(config).length > 0 ? { config } : {}),
      };
      const updatedWidgets = [...existingWidgets, newWidget];

      await db
        .update(rooms)
        .set({ widgetConfig: updatedWidgets })
        .where(eq(rooms.id, room.id));

      return {
        success: true,
        output: successMsg(`Widget ${amber(widgetName)} added to room ${amber(roomSlug)}`) +
          "\n" + dim(`  type: ${widgetType}`),
      };
    },
  };
}

// ---------------------------------------------------------------------------
// budgetCommand
// ---------------------------------------------------------------------------
export function budgetCommand(db: Database): CommandDef {
  return {
    name: "budget",
    description: "Set the monthly budget for a province or agent.",
    usage: "budget <province-or-agent-name> <amount>",
    handler: async (_session, args) => {
      const [target, amountStr] = args;
      if (!target || !amountStr) {
        return { success: false, output: errorMsg("Usage: budget <province-or-agent-name> <amount>") };
      }

      const amount = parseFloat(amountStr);
      if (isNaN(amount) || amount < 0) {
        return { success: false, output: errorMsg(`Invalid amount: "${amountStr}". Must be a non-negative number.`) };
      }

      const provinceResult = await db
        .select()
        .from(provinces)
        .where(eq(provinces.name, target));

      if (provinceResult[0]) {
        await db
          .update(provinces)
          .set({ budgetMonthly: amount.toFixed(2) })
          .where(eq(provinces.id, provinceResult[0].id));
        return {
          success: true,
          output: successMsg(`Budget for province ${amber(target)} set to $${amount.toFixed(2)}/mo`),
        };
      }

      const agentResult = await db
        .select()
        .from(agents)
        .where(eq(agents.name, target));

      if (agentResult[0]) {
        await db
          .update(agents)
          .set({ budgetMonthly: amount.toFixed(2) })
          .where(eq(agents.id, agentResult[0].id));
        return {
          success: true,
          output: successMsg(`Budget for agent ${amber(target)} set to $${amount.toFixed(2)}/mo`),
        };
      }

      return {
        success: false,
        output: errorMsg(`No province or agent found with name "${target}".`),
      };
    },
  };
}

// ---------------------------------------------------------------------------
// connectCommand
// ---------------------------------------------------------------------------
export function connectCommand(db: Database): CommandDef {
  return {
    name: "connect",
    description: "Attach a data connector to a room (stub -- manager wired in Task 9).",
    usage: "connect <type> <source> --room <room-slug> --as <name>",
    handler: async (_session, args) => {
      const [connectorType, source] = args;
      if (!connectorType || !source) {
        return { success: false, output: errorMsg("Usage: connect <type> <source> --room <room-slug> --as <name>") };
      }

      const roomFlagIdx = args.indexOf("--room");
      const asFlagIdx = args.indexOf("--as");

      if (roomFlagIdx === -1 || !args[roomFlagIdx + 1]) {
        return { success: false, output: errorMsg("Missing --room <room-slug>") };
      }
      if (asFlagIdx === -1 || !args[asFlagIdx + 1]) {
        return { success: false, output: errorMsg("Missing --as <name>") };
      }

      const roomSlug = args[roomFlagIdx + 1];
      const connectorName = args[asFlagIdx + 1];

      const roomResult = await db.select().from(rooms).where(eq(rooms.slug, roomSlug));
      const room = roomResult[0];
      if (!room) {
        return { success: false, output: errorMsg(`Room not found: ${roomSlug}`) };
      }

      const [row] = await db
        .insert(connectors)
        .values({
          roomId: room.id,
          type: connectorType,
          source,
          name: connectorName,
          config: {},
        })
        .returning();

      return {
        success: true,
        output: successMsg(`Connector ${amber(connectorName)} stored for room ${amber(roomSlug)}`) +
          "\n" + dim(`  type: ${connectorType}  source: ${source}  id: ${row.id}`) +
          "\n" + dim(`  Full activation in Task 9.`),
      };
    },
  };
}

// ---------------------------------------------------------------------------
// permissionsCommand
// ---------------------------------------------------------------------------
export function permissionsCommand(db: Database): CommandDef {
  return {
    name: "permissions",
    description: "Update the permissions config for a room.",
    usage: "permissions <room-slug> <json-rules>",
    handler: async (_session, args) => {
      const [roomSlug, ...rest] = args;
      if (!roomSlug || rest.length === 0) {
        return { success: false, output: errorMsg("Usage: permissions <room-slug> <json-rules>") };
      }

      const rawJson = rest.join(" ");
      let parsed: unknown;
      try {
        parsed = JSON.parse(rawJson);
      } catch {
        return { success: false, output: errorMsg(`Invalid JSON: ${rawJson}`) };
      }

      const roomResult = await db.select().from(rooms).where(eq(rooms.slug, roomSlug));
      const room = roomResult[0];
      if (!room) {
        return { success: false, output: errorMsg(`Room not found: ${roomSlug}`) };
      }

      await db
        .update(rooms)
        .set({ permissions: parsed as Record<string, unknown> })
        .where(eq(rooms.id, room.id));

      return {
        success: true,
        output: successMsg(`Permissions updated for room ${amber(roomSlug)}.`),
      };
    },
  };
}
