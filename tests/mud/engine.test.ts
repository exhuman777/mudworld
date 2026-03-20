import { describe, it, expect, vi, beforeEach } from "vitest";
import { MudEngine } from "../../src/mud/engine.js";
import type { MudDb, RoomRow, AgentRow, ProvinceRow } from "../../src/mud/engine.js";
import type { Session } from "../../src/mud/types.js";

// --- Fixtures ---

const ROOM_1: RoomRow = {
  id: "room-1",
  provinceId: "prov-1",
  name: "Dev Labs",
  slug: "dev-labs",
  description: "Where code is born.",
  exits: [{ direction: "north", roomId: "room-2", label: "Server Room" }],
  widgetConfig: [{ name: "Tasks", type: "task-list" }],
  commands: [],
  permissions: {},
  createdAt: new Date(),
};

const ROOM_2: RoomRow = {
  id: "room-2",
  provinceId: "prov-1",
  name: "Server Room",
  slug: "server-room",
  description: "Racks and hum.",
  exits: [{ direction: "south", roomId: "room-1", label: "Dev Labs" }],
  widgetConfig: [],
  commands: [],
  permissions: {},
  createdAt: new Date(),
};

const AGENT_1: AgentRow = {
  id: "agent-1",
  name: "Builder-1",
  role: "builder",
  status: "active",
  roomId: "room-1",
};

const PROVINCE_1: ProvinceRow = {
  id: "prov-1",
  kingdomId: "king-1",
  name: "Engineering",
  description: "Core dev province",
  budgetMonthly: "100",
  budgetSpent: "10",
  createdAt: new Date(),
};

// --- Mock factory ---

function makeMockDb(overrides: Partial<MudDb> = {}): MudDb {
  return {
    getRoomById: vi.fn(async (id: string) => {
      if (id === "room-1") return ROOM_1;
      if (id === "room-2") return ROOM_2;
      return null;
    }),
    getAgentsByRoomId: vi.fn(async (_roomId: string) => [AGENT_1]),
    getProvincesByKingdomId: vi.fn(async (_kingdomId: string) => [PROVINCE_1]),
    getRoomsByProvinceId: vi.fn(async (_provinceId: string) => [ROOM_1, ROOM_2]),
    ...overrides,
  };
}

const mockBus = {
  emit: vi.fn(),
};

// --- Tests ---

describe("MudEngine", () => {
  let db: MudDb;
  let engine: MudEngine;

  beforeEach(() => {
    vi.clearAllMocks();
    db = makeMockDb();
    engine = new MudEngine(db, mockBus as unknown as Parameters<typeof MudEngine.prototype.constructor>[1]);
  });

  describe("getRoomView", () => {
    it("returns formatted room data with description, exits, and agents", async () => {
      const view = await engine.getRoomView("room-1");

      expect(view.id).toBe("room-1");
      expect(view.name).toBe("Dev Labs");
      expect(view.slug).toBe("dev-labs");
      expect(view.description).toBe("Where code is born.");
      expect(view.exits).toHaveLength(1);
      expect(view.exits[0].direction).toBe("north");
      expect(view.exits[0].roomId).toBe("room-2");
      expect(view.agents).toHaveLength(1);
      expect(view.agents[0].name).toBe("Builder-1");
      expect(view.agents[0].role).toBe("builder");
      expect(view.agents[0].status).toBe("active");
      expect(view.widgets).toHaveLength(1);
      expect(view.widgets[0].name).toBe("Tasks");
    });

    it("returns empty agents list when no agents in room", async () => {
      db = makeMockDb({ getAgentsByRoomId: vi.fn(async () => []) });
      engine = new MudEngine(db, mockBus as unknown as Parameters<typeof MudEngine.prototype.constructor>[1]);

      const view = await engine.getRoomView("room-1");
      expect(view.agents).toHaveLength(0);
    });

    it("throws when room not found", async () => {
      db = makeMockDb({ getRoomById: vi.fn(async () => null) });
      engine = new MudEngine(db, mockBus as unknown as Parameters<typeof MudEngine.prototype.constructor>[1]);

      await expect(engine.getRoomView("nonexistent")).rejects.toThrow("Room not found");
    });
  });

  describe("moveToRoom", () => {
    let session: Session;

    beforeEach(() => {
      session = { userId: "user-1", currentRoomId: "room-1", username: "Exhuman", kingdomId: "kingdom-1" };
    });

    it("moves to room via direction and returns new room view", async () => {
      const result = await engine.moveToRoom(session, "north");

      expect(result.success).toBe(true);
      expect(session.currentRoomId).toBe("room-2");
      expect(mockBus.emit).toHaveBeenCalledWith("room:left", { userId: "user-1", roomId: "room-1" });
      expect(mockBus.emit).toHaveBeenCalledWith("room:entered", { userId: "user-1", roomId: "room-2" });
    });

    it("moves to room by exit label slug", async () => {
      const result = await engine.moveToRoom(session, "server-room");

      expect(result.success).toBe(true);
      expect(session.currentRoomId).toBe("room-2");
    });

    it("returns error when exit direction not found", async () => {
      const result = await engine.moveToRoom(session, "east");

      expect(result.success).toBe(false);
      expect(result.output).toMatch(/no exit/i);
      expect(session.currentRoomId).toBe("room-1"); // unchanged
    });

    it("returns error when target room not found in db", async () => {
      // exit exists but target room is gone from DB
      db = makeMockDb({
        getRoomById: vi.fn(async (id: string) => {
          if (id === "room-1") return ROOM_1;
          return null; // room-2 not found
        }),
        getAgentsByRoomId: vi.fn(async () => []),
      });
      engine = new MudEngine(db, mockBus as unknown as Parameters<typeof MudEngine.prototype.constructor>[1]);

      const result = await engine.moveToRoom(session, "north");

      expect(result.success).toBe(false);
      expect(result.output).toMatch(/not found/i);
      expect(session.currentRoomId).toBe("room-1");
    });
  });

  describe("getKingdomMap", () => {
    it("returns nested structure of provinces and rooms", async () => {
      const map = await engine.getKingdomMap("king-1");

      expect(map).toHaveLength(1);
      expect(map[0].name).toBe("Engineering");
      expect(map[0].rooms).toHaveLength(2);
      expect(map[0].rooms[0].name).toBe("Dev Labs");
      expect(map[0].rooms[1].name).toBe("Server Room");
    });

    it("returns empty array when no provinces", async () => {
      db = makeMockDb({ getProvincesByKingdomId: vi.fn(async () => []) });
      engine = new MudEngine(db, mockBus as unknown as Parameters<typeof MudEngine.prototype.constructor>[1]);

      const map = await engine.getKingdomMap("king-1");
      expect(map).toHaveLength(0);
    });

    it("includes province id and room slugs in map", async () => {
      const map = await engine.getKingdomMap("king-1");

      expect(map[0].id).toBe("prov-1");
      expect(map[0].rooms[0].slug).toBe("dev-labs");
      expect(map[0].rooms[1].slug).toBe("server-room");
    });
  });
});
