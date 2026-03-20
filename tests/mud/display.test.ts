import { describe, it, expect } from "vitest";
import {
  stripAnsi,
  visibleLength,
  amber,
  bold,
  dim,
  cyan,
  red,
  green,
  gray,
  boldAmber,
  boldCyan,
  successMsg,
  errorMsg,
  warningMsg,
  colorStatus,
  gauge,
  panel,
  table,
  kvList,
  renderRoom,
} from "../../src/mud/display.js";
import type { RoomView } from "../../src/mud/types.js";

// ---------------------------------------------------------------------------
// stripAnsi
// ---------------------------------------------------------------------------
describe("stripAnsi", () => {
  it("removes ANSI color codes from string", () => {
    const colored = amber("hello");
    expect(stripAnsi(colored)).toBe("hello");
  });

  it("handles multiple ANSI codes", () => {
    const s = bold(amber("test")) + " " + dim("world");
    expect(stripAnsi(s)).toBe("test world");
  });

  it("returns plain strings unchanged", () => {
    expect(stripAnsi("plain text")).toBe("plain text");
  });

  it("handles empty string", () => {
    expect(stripAnsi("")).toBe("");
  });
});

// ---------------------------------------------------------------------------
// visibleLength
// ---------------------------------------------------------------------------
describe("visibleLength", () => {
  it("returns length of visible characters only", () => {
    expect(visibleLength(amber("hello"))).toBe(5);
    expect(visibleLength(boldCyan("test"))).toBe(4);
  });

  it("works for plain strings", () => {
    expect(visibleLength("abc")).toBe(3);
  });
});

// ---------------------------------------------------------------------------
// Color helpers
// ---------------------------------------------------------------------------
describe("color helpers", () => {
  it("amber wraps with yellow ANSI", () => {
    const result = amber("test");
    expect(result).toContain("\x1b[33m");
    expect(result).toContain("test");
    expect(result).toContain("\x1b[0m");
  });

  it("bold wraps with bold ANSI", () => {
    const result = bold("test");
    expect(result).toContain("\x1b[1m");
  });

  it("dim wraps with dim ANSI", () => {
    const result = dim("test");
    expect(result).toContain("\x1b[2m");
  });

  it("cyan wraps with cyan ANSI", () => {
    const result = cyan("test");
    expect(result).toContain("\x1b[36m");
  });

  it("red wraps with red ANSI", () => {
    const result = red("test");
    expect(result).toContain("\x1b[31m");
  });

  it("green wraps with green ANSI", () => {
    const result = green("test");
    expect(result).toContain("\x1b[32m");
  });

  it("gray wraps with gray ANSI", () => {
    const result = gray("test");
    expect(result).toContain("\x1b[90m");
  });

  it("boldAmber combines bold and yellow", () => {
    const result = boldAmber("test");
    expect(result).toContain("\x1b[1m");
    expect(result).toContain("\x1b[33m");
  });

  it("boldCyan combines bold and cyan", () => {
    const result = boldCyan("test");
    expect(result).toContain("\x1b[1m");
    expect(result).toContain("\x1b[36m");
  });
});

// ---------------------------------------------------------------------------
// Status indicators
// ---------------------------------------------------------------------------
describe("status indicators", () => {
  it("successMsg prefixes with green *", () => {
    const result = successMsg("done");
    expect(stripAnsi(result)).toBe("* done");
    expect(result).toContain("\x1b[32m"); // green
  });

  it("errorMsg prefixes with red x", () => {
    const result = errorMsg("failed");
    expect(stripAnsi(result)).toBe("x failed");
    expect(result).toContain("\x1b[31m"); // red
  });

  it("warningMsg prefixes with amber !", () => {
    const result = warningMsg("caution");
    expect(stripAnsi(result)).toBe("! caution");
    expect(result).toContain("\x1b[33m"); // yellow/amber
  });
});

// ---------------------------------------------------------------------------
// colorStatus
// ---------------------------------------------------------------------------
describe("colorStatus", () => {
  it("maps idle to cyan", () => {
    expect(colorStatus("idle")).toContain("\x1b[36m");
  });

  it("maps active to green", () => {
    expect(colorStatus("active")).toContain("\x1b[32m");
  });

  it("maps paused to amber", () => {
    expect(colorStatus("paused")).toContain("\x1b[33m");
  });

  it("maps error to red", () => {
    expect(colorStatus("error")).toContain("\x1b[31m");
  });

  it("maps dismissed to gray", () => {
    expect(colorStatus("dismissed")).toContain("\x1b[90m");
  });

  it("returns unknown statuses unchanged", () => {
    expect(colorStatus("custom")).toBe("custom");
  });
});

// ---------------------------------------------------------------------------
// gauge
// ---------------------------------------------------------------------------
describe("gauge", () => {
  it("renders 0% gauge", () => {
    const result = gauge(0, 100, 10);
    const plain = stripAnsi(result);
    expect(plain).toContain("0%");
    expect(plain).toContain("\u2591".repeat(10));
  });

  it("renders 50% gauge", () => {
    const result = gauge(50, 100, 10);
    const plain = stripAnsi(result);
    expect(plain).toContain("50%");
    // 5 filled, 5 empty
    expect(plain).toContain("\u2588".repeat(5));
    expect(plain).toContain("\u2591".repeat(5));
  });

  it("renders 100% gauge", () => {
    const result = gauge(100, 100, 10);
    const plain = stripAnsi(result);
    expect(plain).toContain("100%");
    expect(plain).toContain("\u2588".repeat(10));
  });

  it("clamps at 100% when spent > total", () => {
    const result = gauge(150, 100, 10);
    const plain = stripAnsi(result);
    expect(plain).toContain("100%");
  });

  it("returns dim n/a when total is 0", () => {
    const result = gauge(0, 0, 10);
    expect(stripAnsi(result)).toBe("n/a");
  });

  it("uses green for <50%", () => {
    const result = gauge(10, 100, 10);
    expect(result).toContain("\x1b[32m"); // green
  });

  it("uses amber for 50-80%", () => {
    const result = gauge(60, 100, 10);
    expect(result).toContain("\x1b[33m"); // amber/yellow
  });

  it("uses red for >80%", () => {
    const result = gauge(90, 100, 10);
    expect(result).toContain("\x1b[31m"); // red
  });
});

// ---------------------------------------------------------------------------
// panel
// ---------------------------------------------------------------------------
describe("panel", () => {
  it("wraps content in Unicode box drawing chars", () => {
    const result = panel("TEST", "hello", 40);
    const lines = result.split("\n");

    // Top border
    expect(lines[0]).toContain("\u250c");
    expect(lines[0]).toContain("\u2510");
    expect(stripAnsi(lines[0])).toContain("TEST");

    // Content line
    expect(lines[1]).toContain("\u2502");
    expect(stripAnsi(lines[1])).toContain("hello");

    // Bottom border
    const last = lines[lines.length - 1];
    expect(last).toContain("\u2514");
    expect(last).toContain("\u2518");
  });

  it("handles multi-line content", () => {
    const result = panel("TITLE", "line1\nline2\nline3", 40);
    const lines = result.split("\n");
    // top + 3 content + bottom = 5 lines
    expect(lines).toHaveLength(5);
    expect(stripAnsi(lines[1])).toContain("line1");
    expect(stripAnsi(lines[2])).toContain("line2");
    expect(stripAnsi(lines[3])).toContain("line3");
  });

  it("pads content to consistent width", () => {
    const result = panel("T", "a", 20);
    const lines = result.split("\n");
    const contentLine = stripAnsi(lines[1]);
    // Should be padded: "| a              |"
    expect(contentLine.length).toBe(20);
  });
});

// ---------------------------------------------------------------------------
// table
// ---------------------------------------------------------------------------
describe("table", () => {
  it("renders aligned columns with headers and separator", () => {
    const cols = [
      { header: "NAME", width: 10 },
      { header: "VALUE", width: 8 },
    ];
    const rows = [
      ["alpha", "100"],
      ["beta", "200"],
    ];
    const result = table(cols, rows);
    const lines = result.split("\n");

    // Header, separator, 2 data rows
    expect(lines).toHaveLength(4);
    expect(stripAnsi(lines[0])).toContain("NAME");
    expect(stripAnsi(lines[0])).toContain("VALUE");
    // Separator has dashes
    expect(stripAnsi(lines[1])).toMatch(/\u2500+/);
    // Data rows
    expect(stripAnsi(lines[2])).toContain("alpha");
    expect(stripAnsi(lines[3])).toContain("beta");
  });

  it("auto-sizes columns from data when width not specified", () => {
    const cols = [{ header: "X" }, { header: "LONG HEADER" }];
    const rows = [["short", "val"]];
    const result = table(cols, rows);
    const lines = result.split("\n");
    // Header line should be wider than "X" due to data
    expect(stripAnsi(lines[0]).length).toBeGreaterThan(5);
  });
});

// ---------------------------------------------------------------------------
// kvList
// ---------------------------------------------------------------------------
describe("kvList", () => {
  it("renders key-value pairs with aligned keys", () => {
    const entries: [string, string][] = [
      ["name:", "test"],
      ["status:", "active"],
    ];
    const result = kvList(entries, 10);
    const lines = result.split("\n");
    expect(lines).toHaveLength(2);
    expect(stripAnsi(lines[0])).toContain("name:");
    expect(stripAnsi(lines[0])).toContain("test");
    expect(stripAnsi(lines[1])).toContain("status:");
    expect(stripAnsi(lines[1])).toContain("active");
  });
});

// ---------------------------------------------------------------------------
// renderRoom
// ---------------------------------------------------------------------------
describe("renderRoom", () => {
  const view: RoomView = {
    id: "room-1",
    name: "Dev Labs",
    slug: "dev-labs",
    description: "Where code is born.",
    exits: [{ direction: "north", roomId: "room-2", label: "Server Room" }],
    agents: [{ id: "a1", name: "Builder", role: "builder", status: "active" }],
    widgets: [{ name: "Tasks", type: "task-list" }],
  };

  it("includes room name in uppercase", () => {
    const result = renderRoom(view);
    expect(stripAnsi(result)).toContain("DEV LABS");
  });

  it("includes description", () => {
    const result = renderRoom(view);
    expect(result).toContain("Where code is born.");
  });

  it("includes agents with colored status", () => {
    const result = renderRoom(view);
    expect(stripAnsi(result)).toContain("Builder");
    expect(stripAnsi(result)).toContain("active");
  });

  it("includes exits with direction", () => {
    const result = renderRoom(view);
    expect(stripAnsi(result)).toContain("[north]");
    expect(stripAnsi(result)).toContain("Server Room");
  });

  it("includes objects/widgets", () => {
    const result = renderRoom(view);
    expect(stripAnsi(result)).toContain("Tasks");
  });

  it("omits sections when empty", () => {
    const emptyView: RoomView = {
      id: "r2",
      name: "Empty",
      slug: "empty",
      description: "Nothing here.",
      exits: [],
      agents: [],
      widgets: [],
    };
    const result = renderRoom(emptyView);
    expect(stripAnsi(result)).not.toContain("Agents:");
    expect(stripAnsi(result)).not.toContain("Exits:");
    expect(stripAnsi(result)).not.toContain("Objects:");
  });
});
