import { db } from "./index.js";
import { kingdoms, provinces, rooms } from "./schema.js";
import { eq } from "drizzle-orm";

const KINGDOM_NAME = process.env.KINGDOM_NAME || "MUDWORLD";

async function seed() {
  console.log("Seeding database...");

  // Check if kingdom already exists — don't duplicate
  const existing = await db
    .select()
    .from(kingdoms)
    .where(eq(kingdoms.name, KINGDOM_NAME))
    .limit(1);

  if (existing.length > 0) {
    console.log(`Kingdom "${KINGDOM_NAME}" already exists (${existing[0].id}). Skipping seed.`);
    process.exit(0);
  }

  // Create default kingdom
  const [kingdom] = await db
    .insert(kingdoms)
    .values({
      name: KINGDOM_NAME,
      description: "A persistent kingdom where agents and operators coexist.",
    })
    .returning();

  console.log(`Created kingdom: ${kingdom.name} (${kingdom.id})`);

  // -------------------------------------------------------------------------
  // Create provinces
  // -------------------------------------------------------------------------

  const [throneProvince] = await db
    .insert(provinces)
    .values({
      kingdomId: kingdom.id,
      name: "The Throne",
      description: "The seat of the kingdom. All roads lead here.",
    })
    .returning();

  console.log(`Created province: ${throneProvince.name} (${throneProvince.id})`);

  const [devProvince] = await db
    .insert(provinces)
    .values({
      kingdomId: kingdom.id,
      name: "Dev Labs",
      description: "Where code is born and builds are run.",
    })
    .returning();

  console.log(`Created province: ${devProvince.name} (${devProvince.id})`);

  const [treasuryProvince] = await db
    .insert(provinces)
    .values({
      kingdomId: kingdom.id,
      name: "Treasury",
      description: "Where the gold is counted and budgets are set.",
    })
    .returning();

  console.log(`Created province: ${treasuryProvince.name} (${treasuryProvince.id})`);

  const [watchtowerProvince] = await db
    .insert(provinces)
    .values({
      kingdomId: kingdom.id,
      name: "Watchtower",
      description: "High vantage point. Nothing escapes notice here.",
    })
    .returning();

  console.log(`Created province: ${watchtowerProvince.name} (${watchtowerProvince.id})`);

  // -------------------------------------------------------------------------
  // Create all rooms first (no exits yet — exits reference other room IDs)
  // -------------------------------------------------------------------------

  const [throneRoom] = await db
    .insert(rooms)
    .values({
      provinceId: throneProvince.id,
      name: "The Throne",
      slug: "throne-room",
      description:
        "The heart of your kingdom. Stone walls lined with glowing terminals. A massive kanban board dominates the north wall.",
      exits: [],
      widgetConfig: [
        { name: "Task Board", type: "kanban" },
        { name: "Agents", type: "agent-list" },
        { name: "Feed", type: "feed" },
      ],
    })
    .returning();

  console.log(`Created room: ${throneRoom.name} (${throneRoom.id})`);

  const [devLabsRoom] = await db
    .insert(rooms)
    .values({
      provinceId: devProvince.id,
      name: "Dev Labs",
      slug: "dev-labs",
      description:
        "Rows of workstations hum with activity. Build logs scroll across the far wall. A task board glows amber.",
      exits: [],
      widgetConfig: [
        { name: "Task Board", type: "kanban" },
        { name: "Build Log", type: "log-stream" },
      ],
    })
    .returning();

  console.log(`Created room: ${devLabsRoom.name} (${devLabsRoom.id})`);

  const [treasuryRoom] = await db
    .insert(rooms)
    .values({
      provinceId: treasuryProvince.id,
      name: "Treasury",
      slug: "treasury",
      description:
        "Ledgers and charts cover every surface. Budget projections flicker on dim screens.",
      exits: [],
      widgetConfig: [
        { name: "Stats", type: "stat-card" },
        { name: "Budget", type: "budget-chart" },
      ],
    })
    .returning();

  console.log(`Created room: ${treasuryRoom.name} (${treasuryRoom.id})`);

  const [watchtowerRoom] = await db
    .insert(rooms)
    .values({
      provinceId: watchtowerProvince.id,
      name: "Watchtower",
      slug: "watchtower",
      description:
        "High above the kingdom. Feeds from every corner scroll endlessly. Nothing escapes notice here.",
      exits: [],
      widgetConfig: [
        { name: "Feed", type: "feed" },
      ],
    })
    .returning();

  console.log(`Created room: ${watchtowerRoom.name} (${watchtowerRoom.id})`);

  // -------------------------------------------------------------------------
  // Wire up bidirectional exits now that all room IDs are known
  // -------------------------------------------------------------------------

  // Throne Room: exits to dev-labs (east), treasury (south), watchtower (north)
  await db
    .update(rooms)
    .set({
      exits: [
        { direction: "east", roomId: devLabsRoom.id, label: "Dev Labs" },
        { direction: "south", roomId: treasuryRoom.id, label: "Treasury" },
        { direction: "north", roomId: watchtowerRoom.id, label: "Watchtower" },
      ],
    })
    .where(eq(rooms.id, throneRoom.id));

  // Dev Labs: exit back to throne-room (west)
  await db
    .update(rooms)
    .set({
      exits: [
        { direction: "west", roomId: throneRoom.id, label: "The Throne" },
      ],
    })
    .where(eq(rooms.id, devLabsRoom.id));

  // Treasury: exit back to throne-room (north)
  await db
    .update(rooms)
    .set({
      exits: [
        { direction: "north", roomId: throneRoom.id, label: "The Throne" },
      ],
    })
    .where(eq(rooms.id, treasuryRoom.id));

  // Watchtower: exit back to throne-room (south)
  await db
    .update(rooms)
    .set({
      exits: [
        { direction: "south", roomId: throneRoom.id, label: "The Throne" },
      ],
    })
    .where(eq(rooms.id, watchtowerRoom.id));

  console.log("Exits wired up (bidirectional).");
  console.log("");
  console.log("Seed complete.");
  console.log(`  Kingdom : ${kingdom.name} (${kingdom.id})`);
  console.log(`  Rooms   : throne-room, dev-labs, treasury, watchtower`);

  process.exit(0);
}

seed().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
