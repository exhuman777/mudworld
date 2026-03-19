import { db } from "./index.js";
import { kingdoms, provinces, rooms } from "./schema.js";

async function seed() {
  console.log("Seeding database...");

  // Create default kingdom
  const [kingdom] = await db
    .insert(kingdoms)
    .values({
      name: "MUDWORLD",
      description: "A persistent kingdom where agents and operators coexist.",
    })
    .returning();

  console.log(`Created kingdom: ${kingdom.name} (${kingdom.id})`);

  // Create Throne Room province
  const [province] = await db
    .insert(provinces)
    .values({
      kingdomId: kingdom.id,
      name: "The Throne Province",
      description: "The seat of the kingdom. All roads lead here.",
    })
    .returning();

  console.log(`Created province: ${province.name} (${province.id})`);

  // Create the Throne Room
  const [room] = await db
    .insert(rooms)
    .values({
      provinceId: province.id,
      name: "The Throne Room",
      slug: "throne-room",
      description:
        "You stand in the grand Throne Room. Stone columns rise to a vaulted ceiling lost in shadow. " +
        "Amber torchlight flickers across the walls, casting long shadows between carved reliefs of past kingdoms. " +
        "The air smells of old wood and possibility. A throne of dark iron sits at the far end. " +
        "This is where the kingdom is run.",
    })
    .returning();

  console.log(`Created room: ${room.name} (${room.id})`);

  console.log("Seed complete.");
  process.exit(0);
}

seed().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
