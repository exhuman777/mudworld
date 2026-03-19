import { eq, desc } from "drizzle-orm";
import { events } from "../../db/schema.js";
import type { Database } from "../../db/index.js";
import type { WidgetData, FeedData, WidgetDataProvider } from "../types.js";

export interface FeedEventRow {
  id: string;
  type: string;
  data: unknown;
  roomId: string | null;
  timestamp: Date;
}

export interface FeedDb {
  getRecentEventsByRoomId(roomId: string, limit: number): Promise<FeedEventRow[]>;
}

export function createFeedDb(db: Database): FeedDb {
  return {
    async getRecentEventsByRoomId(roomId, limit) {
      const result = await db
        .select({ id: events.id, type: events.type, data: events.data, roomId: events.roomId, timestamp: events.timestamp })
        .from(events)
        .where(eq(events.roomId, roomId))
        .orderBy(desc(events.timestamp))
        .limit(limit);
      return result as FeedEventRow[];
    },
  };
}

function formatEventContent(eventData: unknown): string {
  if (!eventData || typeof eventData !== "object") return "";
  const obj = eventData as Record<string, unknown>;
  const parts: string[] = [];
  for (const [key, val] of Object.entries(obj)) {
    if (val !== null && val !== undefined) {
      parts.push(`${key}: ${String(val)}`);
    }
  }
  return parts.join(", ");
}

export function createFeedProvider(feedDb: FeedDb): WidgetDataProvider {
  return async (roomId: string, _config: Record<string, unknown>): Promise<WidgetData> => {
    const eventRows = await feedDb.getRecentEventsByRoomId(roomId, 50);

    const entries: FeedData["entries"] = eventRows.map((e) => ({
      timestamp: e.timestamp,
      source: e.type,
      content: formatEventContent(e.data),
    }));

    const data: FeedData = { entries };
    return { type: "feed", name: "Feed", data, lastUpdated: new Date() };
  };
}
