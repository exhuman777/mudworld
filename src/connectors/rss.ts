import type { ConnectorInstance } from "./types.js";
import type { Bus } from "../event-bus.js";

interface RssConfig {
  url: string;
  refreshInterval?: number; // milliseconds
}

interface RssItem {
  guid: string;
  title: string;
  link: string;
  pubDate: string;
}

function extractTag(xml: string, tag: string): string {
  const cdataRe = new RegExp(`<${tag}[^>]*>\\s*<!\\[CDATA\\[([\\s\\S]*?)\\]\\]>\\s*</${tag}>`, "i");
  const plainRe = new RegExp(`<${tag}[^>]*>([^<]*)</${tag}>`, "i");
  const cdataMatch = xml.match(cdataRe);
  if (cdataMatch) return cdataMatch[1].trim();
  const plainMatch = xml.match(plainRe);
  return plainMatch ? plainMatch[1].trim() : "";
}

export function parseRssItems(xml: string): RssItem[] {
  const items: RssItem[] = [];
  const itemRe = /<item[\s>]([\s\S]*?)<\/item>/gi;
  let match: RegExpExecArray | null;

  while ((match = itemRe.exec(xml)) !== null) {
    const itemXml = match[1];
    const title = extractTag(itemXml, "title");
    const link = extractTag(itemXml, "link");
    const pubDate = extractTag(itemXml, "pubDate");
    // guid may be absent; fall back to link
    const guid = extractTag(itemXml, "guid") || link;
    items.push({ guid, title, link, pubDate });
  }

  return items;
}

export class RssConnector implements ConnectorInstance {
  readonly id: string;
  readonly type = "rss";
  readonly name: string;
  readonly roomId: string;
  readonly config: Record<string, unknown>;

  private url: string;
  private refreshInterval: number;
  private bus: Bus;
  private timer: ReturnType<typeof setInterval> | null = null;
  private seenGuids: Set<string> = new Set();

  constructor(
    id: string,
    name: string,
    roomId: string,
    config: RssConfig & Record<string, unknown>,
    bus: Bus
  ) {
    this.id = id;
    this.name = name;
    this.roomId = roomId;
    this.config = config;
    this.url = config.url;
    this.refreshInterval = config.refreshInterval ?? 5 * 60 * 1000; // default 5 min
    this.bus = bus;
  }

  async start(): Promise<void> {
    await this.poll();
    this.timer = setInterval(() => {
      this.poll().catch(() => {});
    }, this.refreshInterval);
  }

  stop(): Promise<void> {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
    return Promise.resolve();
  }

  async poll(): Promise<void> {
    let xml: string;
    try {
      const res = await fetch(this.url);
      xml = await res.text();
    } catch {
      return;
    }

    const items = parseRssItems(xml);
    const newItems = items.filter((item) => !this.seenGuids.has(item.guid));

    if (newItems.length === 0) return;

    newItems.forEach((item) => this.seenGuids.add(item.guid));

    const entries = newItems.map((item) => ({
      timestamp: item.pubDate ? new Date(item.pubDate) : new Date(),
      content: item.title,
      meta: { link: item.link, pubDate: item.pubDate, guid: item.guid },
    }));

    this.bus.emit("connector:data", {
      connectorId: this.id,
      roomId: this.roomId,
      payload: { entries },
    });
  }
}
