import { describe, it, expect, vi, beforeEach } from "vitest";
import { RssConnector, parseRssItems } from "../../src/connectors/rss.js";

// --- Fixtures ---

const RSS_XML = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>Test Feed</title>
    <item>
      <title>First Post</title>
      <link>https://example.com/first</link>
      <guid>https://example.com/first</guid>
      <pubDate>Mon, 01 Jan 2024 12:00:00 GMT</pubDate>
    </item>
    <item>
      <title>Second Post</title>
      <link>https://example.com/second</link>
      <guid>https://example.com/second</guid>
      <pubDate>Tue, 02 Jan 2024 12:00:00 GMT</pubDate>
    </item>
  </channel>
</rss>`;

const RSS_XML_WITH_CDATA = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <item>
      <title><![CDATA[CDATA Title & Special <chars>]]></title>
      <link>https://example.com/cdata</link>
      <guid>https://example.com/cdata</guid>
      <pubDate>Wed, 03 Jan 2024 12:00:00 GMT</pubDate>
    </item>
  </channel>
</rss>`;

// --- Helpers ---

function makeMockBus() {
  return { emit: vi.fn() };
}

function makeMockFetch(xml: string, ok = true) {
  return vi.fn().mockResolvedValue({
    ok,
    text: async () => xml,
  });
}

// --- Tests ---

describe("parseRssItems", () => {
  it("extracts title, link, and pubDate from standard RSS 2.0 items", () => {
    const items = parseRssItems(RSS_XML);

    expect(items).toHaveLength(2);

    expect(items[0].title).toBe("First Post");
    expect(items[0].link).toBe("https://example.com/first");
    expect(items[0].pubDate).toBe("Mon, 01 Jan 2024 12:00:00 GMT");
    expect(items[0].guid).toBe("https://example.com/first");

    expect(items[1].title).toBe("Second Post");
    expect(items[1].link).toBe("https://example.com/second");
    expect(items[1].pubDate).toBe("Tue, 02 Jan 2024 12:00:00 GMT");
  });

  it("extracts CDATA-wrapped titles correctly", () => {
    const items = parseRssItems(RSS_XML_WITH_CDATA);

    expect(items).toHaveLength(1);
    expect(items[0].title).toBe("CDATA Title & Special <chars>");
  });

  it("falls back to link as guid when guid element is absent", () => {
    const xml = `<rss><channel>
      <item>
        <title>No Guid</title>
        <link>https://example.com/noguid</link>
        <pubDate>Thu, 04 Jan 2024 00:00:00 GMT</pubDate>
      </item>
    </channel></rss>`;

    const items = parseRssItems(xml);
    expect(items[0].guid).toBe("https://example.com/noguid");
  });

  it("returns empty array for XML with no items", () => {
    const items = parseRssItems("<rss><channel></channel></rss>");
    expect(items).toHaveLength(0);
  });
});

describe("RssConnector", () => {
  let mockBus: ReturnType<typeof makeMockBus>;

  beforeEach(() => {
    vi.clearAllMocks();
    mockBus = makeMockBus();
  });

  describe("poll", () => {
    it("fetches URL and emits connector:data with new entries", async () => {
      const mockFetch = makeMockFetch(RSS_XML);
      vi.stubGlobal("fetch", mockFetch);

      const connector = new RssConnector(
        "conn-1",
        "Test RSS",
        "room-1",
        { url: "https://example.com/feed.rss" },
        mockBus as unknown as Parameters<typeof RssConnector.prototype.constructor>[4]
      );

      await connector.poll();

      expect(mockFetch).toHaveBeenCalledWith("https://example.com/feed.rss");
      expect(mockBus.emit).toHaveBeenCalledOnce();
      expect(mockBus.emit).toHaveBeenCalledWith("connector:data", {
        connectorId: "conn-1",
        roomId: "room-1",
        payload: expect.objectContaining({
          entries: expect.arrayContaining([
            expect.objectContaining({ content: "First Post" }),
            expect.objectContaining({ content: "Second Post" }),
          ]),
        }),
      });

      vi.unstubAllGlobals();
    });

    it("deduplicates items — calling poll twice with same items only emits new ones", async () => {
      const mockFetch = makeMockFetch(RSS_XML);
      vi.stubGlobal("fetch", mockFetch);

      const connector = new RssConnector(
        "conn-2",
        "Dedup RSS",
        "room-2",
        { url: "https://example.com/feed.rss" },
        mockBus as unknown as Parameters<typeof RssConnector.prototype.constructor>[4]
      );

      await connector.poll();
      await connector.poll(); // same items — should not emit again

      expect(mockBus.emit).toHaveBeenCalledOnce();

      vi.unstubAllGlobals();
    });

    it("emits only new items on second poll with additional items", async () => {
      const RSS_UPDATED = `<rss><channel>
        <item>
          <title>First Post</title>
          <link>https://example.com/first</link>
          <guid>https://example.com/first</guid>
          <pubDate>Mon, 01 Jan 2024 12:00:00 GMT</pubDate>
        </item>
        <item>
          <title>Third Post</title>
          <link>https://example.com/third</link>
          <guid>https://example.com/third</guid>
          <pubDate>Wed, 03 Jan 2024 12:00:00 GMT</pubDate>
        </item>
      </channel></rss>`;

      const mockFetch = vi
        .fn()
        .mockResolvedValueOnce({ text: async () => RSS_XML })
        .mockResolvedValueOnce({ text: async () => RSS_UPDATED });

      vi.stubGlobal("fetch", mockFetch);

      const connector = new RssConnector(
        "conn-3",
        "Incremental RSS",
        "room-3",
        { url: "https://example.com/feed.rss" },
        mockBus as unknown as Parameters<typeof RssConnector.prototype.constructor>[4]
      );

      await connector.poll(); // emits First + Second
      await connector.poll(); // emits only Third

      expect(mockBus.emit).toHaveBeenCalledTimes(2);

      const secondCall = mockBus.emit.mock.calls[1];
      const payload = secondCall[1] as { payload: { entries: { content: string }[] } };
      expect(payload.payload.entries).toHaveLength(1);
      expect(payload.payload.entries[0].content).toBe("Third Post");

      vi.unstubAllGlobals();
    });

    it("does not emit when fetch throws", async () => {
      vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("network error")));

      const connector = new RssConnector(
        "conn-4",
        "Error RSS",
        "room-4",
        { url: "https://example.com/feed.rss" },
        mockBus as unknown as Parameters<typeof RssConnector.prototype.constructor>[4]
      );

      await expect(connector.poll()).resolves.toBeUndefined();
      expect(mockBus.emit).not.toHaveBeenCalled();

      vi.unstubAllGlobals();
    });
  });

  describe("start / stop", () => {
    it("polls immediately on start and clears interval on stop", async () => {
      vi.useFakeTimers();
      const mockFetch = makeMockFetch(RSS_XML);
      vi.stubGlobal("fetch", mockFetch);

      const connector = new RssConnector(
        "conn-5",
        "Timer RSS",
        "room-5",
        { url: "https://example.com/feed.rss", refreshInterval: 60000 },
        mockBus as unknown as Parameters<typeof RssConnector.prototype.constructor>[4]
      );

      await connector.start();
      expect(mockFetch).toHaveBeenCalledOnce();

      await connector.stop();

      // Advance timers — no additional fetches should fire after stop
      vi.advanceTimersByTime(120000);
      expect(mockFetch).toHaveBeenCalledOnce();

      vi.useRealTimers();
      vi.unstubAllGlobals();
    });
  });
});
