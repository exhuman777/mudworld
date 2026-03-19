import { eq } from "drizzle-orm";
import { rooms, provinces, agents } from "../db/schema.js";
import type { Database } from "../db/index.js";
import type { Bus } from "../event-bus.js";
import type { Exit, WidgetConfig } from "../shared/types.js";
import type { Session, RoomView, CommandResult } from "./types.js";

// Minimal row shapes returned from DB queries
export type RoomRow = {
  id: string;
  provinceId: string;
  name: string;
  slug: string;
  description: string | null;
  exits: unknown;
  widgetConfig: unknown;
  commands: unknown;
  permissions: unknown;
  createdAt: Date;
};

export type AgentRow = {
  id: string;
  name: string;
  role: string;
  status: string;
  roomId: string | null;
};

export type ProvinceRow = {
  id: string;
  kingdomId: string;
  name: string;
  description: string | null;
  budgetMonthly: string | null;
  budgetSpent: string | null;
  createdAt: Date;
};

// Thin query interface — easy to mock in tests, backed by Drizzle in production
export interface MudDb {
  getRoomById(id: string): Promise<RoomRow | null>;
  getAgentsByRoomId(roomId: string): Promise<AgentRow[]>;
  getProvincesByKingdomId(kingdomId: string): Promise<ProvinceRow[]>;
  getRoomsByProvinceId(provinceId: string): Promise<RoomRow[]>;
}

export type ProvinceMapEntry = {
  id: string;
  name: string;
  rooms: { id: string; name: string; slug: string }[];
};

// Production adapter: wraps Drizzle db with the MudDb interface
export function createMudDb(db: Database): MudDb {
  return {
    async getRoomById(id) {
      const result = await db.select().from(rooms).where(eq(rooms.id, id));
      return (result[0] as RoomRow) ?? null;
    },
    async getAgentsByRoomId(roomId) {
      const result = await db.select().from(agents).where(eq(agents.roomId, roomId));
      return result as AgentRow[];
    },
    async getProvincesByKingdomId(kingdomId) {
      const result = await db.select().from(provinces).where(eq(provinces.kingdomId, kingdomId));
      return result as ProvinceRow[];
    },
    async getRoomsByProvinceId(provinceId) {
      const result = await db.select().from(rooms).where(eq(rooms.provinceId, provinceId));
      return result as RoomRow[];
    },
  };
}

export class MudEngine {
  private db: MudDb;
  private bus: Bus;

  constructor(db: MudDb, bus: Bus) {
    this.db = db;
    this.bus = bus;
  }

  async getRoom(roomId: string): Promise<RoomRow | null> {
    return this.db.getRoomById(roomId);
  }

  async getRoomView(roomId: string): Promise<RoomView> {
    const room = await this.db.getRoomById(roomId);
    if (!room) {
      throw new Error(`Room not found: ${roomId}`);
    }

    const stationedAgents = await this.db.getAgentsByRoomId(roomId);

    const exits = (room.exits as Exit[] | null) ?? [];
    const widgets = (room.widgetConfig as WidgetConfig[] | null) ?? [];

    return {
      id: room.id,
      name: room.name,
      slug: room.slug,
      description: room.description ?? "",
      exits,
      agents: stationedAgents.map((a) => ({
        id: a.id,
        name: a.name,
        role: a.role,
        status: a.status,
      })),
      widgets,
    };
  }

  async moveToRoom(session: Session, target: string): Promise<CommandResult> {
    const currentRoom = await this.db.getRoomById(session.currentRoomId);
    if (!currentRoom) {
      return { success: false, output: "Current room not found." };
    }

    const exits = (currentRoom.exits as Exit[] | null) ?? [];

    // Match by direction or by exit label converted to slug
    const exit = exits.find(
      (e) =>
        e.direction.toLowerCase() === target.toLowerCase() ||
        e.label.toLowerCase().replace(/\s+/g, "-") === target.toLowerCase()
    );

    if (!exit) {
      return {
        success: false,
        output: `No exit "${target}" from this room. Available exits: ${
          exits.length > 0
            ? exits.map((e) => `${e.direction} (${e.label})`).join(", ")
            : "none"
        }.`,
      };
    }

    const targetRoom = await this.db.getRoomById(exit.roomId);
    if (!targetRoom) {
      return {
        success: false,
        output: `Target room "${exit.label}" not found.`,
      };
    }

    const previousRoomId = session.currentRoomId;
    session.currentRoomId = targetRoom.id;

    this.bus.emit("room:left", { userId: session.userId, roomId: previousRoomId });
    this.bus.emit("room:entered", { userId: session.userId, roomId: targetRoom.id });

    const view = await this.getRoomView(targetRoom.id);
    return { success: true, output: renderRoomView(view) };
  }

  async getKingdomMap(kingdomId: string): Promise<ProvinceMapEntry[]> {
    const kingdomProvinces = await this.db.getProvincesByKingdomId(kingdomId);

    const result: ProvinceMapEntry[] = [];

    for (const province of kingdomProvinces) {
      const provinceRooms = await this.db.getRoomsByProvinceId(province.id);

      result.push({
        id: province.id,
        name: province.name,
        rooms: provinceRooms.map((r) => ({
          id: r.id,
          name: r.name,
          slug: r.slug,
        })),
      });
    }

    return result;
  }
}

function renderRoomView(view: RoomView): string {
  const lines: string[] = [`=== ${view.name} ===`, view.description];

  if (view.exits.length > 0) {
    lines.push(`Exits: ${view.exits.map((e) => `${e.direction} -> ${e.label}`).join(", ")}`);
  }

  if (view.agents.length > 0) {
    lines.push(`Agents: ${view.agents.map((a) => `${a.name} [${a.status}]`).join(", ")}`);
  }

  return lines.join("\n");
}
