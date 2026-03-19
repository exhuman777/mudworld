import React, { useEffect, useRef } from "react";

interface FeedEntry {
  timestamp: string | Date;
  source: string;
  content: string;
}

interface FeedData {
  entries: FeedEntry[];
}

interface FeedWidgetProps {
  name: string;
  data: unknown;
}

function formatTime(ts: string | Date): string {
  const d = new Date(ts);
  const h = String(d.getHours()).padStart(2, "0");
  const m = String(d.getMinutes()).padStart(2, "0");
  const s = String(d.getSeconds()).padStart(2, "0");
  return `${h}:${m}:${s}`;
}

export function FeedWidget({ name, data }: FeedWidgetProps) {
  const feedData = data as FeedData;
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [feedData?.entries?.length]);

  if (!feedData?.entries) {
    return null;
  }

  return (
    <div style={{
      background: "var(--bg-panel)",
      border: "1px solid var(--border)",
      padding: "8px",
      minWidth: 260,
      maxWidth: 400,
    }}>
      <div className="section-title">{name}</div>
      <div
        ref={scrollRef}
        style={{
          height: 160,
          overflowY: "auto",
          display: "flex",
          flexDirection: "column",
          gap: "2px",
        }}
      >
        {feedData.entries.length === 0 ? (
          <div style={{ color: "var(--text-dim)", fontSize: "11px" }}>No entries</div>
        ) : (
          feedData.entries.map((entry, i) => (
            <div key={i} style={{ fontSize: "11px", lineHeight: "1.4" }}>
              <span style={{ color: "var(--text-dim)" }}>{formatTime(entry.timestamp)} </span>
              <span style={{ color: "var(--amber)" }}>[{entry.source}] </span>
              <span style={{ color: "var(--text)" }}>{entry.content}</span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
