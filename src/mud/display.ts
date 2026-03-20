import type { RoomView } from "./types.js";

// ---------------------------------------------------------------------------
// ANSI escape codes (amber/orange palette per CLAUDE.md)
// ---------------------------------------------------------------------------
const RESET = "\x1b[0m";
const BOLD_CODE = "\x1b[1m";
const DIM_CODE = "\x1b[2m";
const YELLOW_CODE = "\x1b[33m";
const CYAN_CODE = "\x1b[36m";
const RED_CODE = "\x1b[31m";
const GREEN_CODE = "\x1b[32m";
const GRAY_CODE = "\x1b[90m";

// Max display width (fits 80-col terminals with margin)
const MAX_WIDTH = 76;

// ---------------------------------------------------------------------------
// Color helpers — pure string wrappers
// ---------------------------------------------------------------------------
export function amber(s: string): string {
  return `${YELLOW_CODE}${s}${RESET}`;
}

export function bold(s: string): string {
  return `${BOLD_CODE}${s}${RESET}`;
}

export function dim(s: string): string {
  return `${DIM_CODE}${s}${RESET}`;
}

export function cyan(s: string): string {
  return `${CYAN_CODE}${s}${RESET}`;
}

export function red(s: string): string {
  return `${RED_CODE}${s}${RESET}`;
}

export function green(s: string): string {
  return `${GREEN_CODE}${s}${RESET}`;
}

export function gray(s: string): string {
  return `${GRAY_CODE}${s}${RESET}`;
}

export function boldAmber(s: string): string {
  return `${BOLD_CODE}${YELLOW_CODE}${s}${RESET}`;
}

export function boldCyan(s: string): string {
  return `${BOLD_CODE}${CYAN_CODE}${s}${RESET}`;
}

// ---------------------------------------------------------------------------
// stripAnsi — remove ANSI escape sequences for width measurement
// ---------------------------------------------------------------------------
// eslint-disable-next-line no-control-regex
const ANSI_RE = /\x1b\[[0-9;]*m/g;

export function stripAnsi(s: string): string {
  return s.replace(ANSI_RE, "");
}

export function visibleLength(s: string): number {
  return stripAnsi(s).length;
}

// ---------------------------------------------------------------------------
// Status indicators
// ---------------------------------------------------------------------------
export function successMsg(text: string): string {
  return `${green("*")} ${text}`;
}

export function errorMsg(text: string): string {
  return `${red("x")} ${text}`;
}

export function warningMsg(text: string): string {
  return `${amber("!")} ${text}`;
}

// ---------------------------------------------------------------------------
// colorStatus — map agent statuses to colors
// ---------------------------------------------------------------------------
export function colorStatus(status: string): string {
  switch (status.toLowerCase()) {
    case "idle":
      return cyan(status);
    case "active":
      return green(status);
    case "paused":
      return amber(status);
    case "error":
      return red(status);
    case "dismissed":
      return gray(status);
    case "pending":
      return amber(status);
    case "in_progress":
      return cyan(status);
    case "completed":
      return green(status);
    case "cancelled":
      return gray(status);
    default:
      return status;
  }
}

// ---------------------------------------------------------------------------
// gauge — budget/progress bar using block chars
//   gauge(spent, total, width) => "████████░░░░░░░░ 50%"
//   Color: green <50%, amber 50-80%, red >80%
// ---------------------------------------------------------------------------
export function gauge(spent: number, total: number, width: number = 16): string {
  if (total <= 0) return dim("n/a");
  const ratio = Math.min(spent / total, 1);
  const filled = Math.round(ratio * width);
  const empty = width - filled;
  const pct = Math.round(ratio * 100);

  const bar = "\u2588".repeat(filled) + "\u2591".repeat(empty);

  let colorFn: (s: string) => string;
  if (ratio < 0.5) colorFn = green;
  else if (ratio < 0.8) colorFn = amber;
  else colorFn = red;

  return `${colorFn(bar)} ${pct}%`;
}

// ---------------------------------------------------------------------------
// panel — Unicode box-drawn panel with title bar
//   ┌─ TITLE ───────────────────┐
//   │ content line 1             │
//   │ content line 2             │
//   └────────────────────────────┘
// ---------------------------------------------------------------------------
export function panel(title: string, content: string, width: number = MAX_WIDTH): string {
  const innerWidth = width - 4; // "│ " + content + " │"
  const titleText = ` ${title} `;
  const titleLen = titleText.length;
  const dashesAfterTitle = Math.max(0, innerWidth - titleLen);

  const top = `\u250c\u2500${boldAmber(titleText)}${"\u2500".repeat(dashesAfterTitle)}\u2510`;

  const contentLines = content.split("\n");
  const body = contentLines.map((line) => {
    const visible = visibleLength(line);
    const pad = Math.max(0, innerWidth - visible);
    return `\u2502 ${line}${" ".repeat(pad)} \u2502`;
  });

  const bottom = `\u2514${"\u2500".repeat(innerWidth + 2)}\u2518`;

  return [top, ...body, bottom].join("\n");
}

// ---------------------------------------------------------------------------
// table — column-aligned table with amber headers and dim separators
//   Columns auto-sized from data. Headers bold amber. Separator dim dashes.
// ---------------------------------------------------------------------------
export interface TableColumn {
  header: string;
  width?: number;
  align?: "left" | "right";
}

export function table(columns: TableColumn[], rows: string[][]): string {
  // Compute column widths
  const widths = columns.map((col, i) => {
    const headerLen = col.header.length;
    const maxData = rows.reduce((max, row) => {
      const cellLen = visibleLength(row[i] ?? "");
      return Math.max(max, cellLen);
    }, 0);
    return col.width ?? Math.max(headerLen, maxData);
  });

  // Header
  const headerLine = columns
    .map((col, i) => boldAmber(col.header.padEnd(widths[i])))
    .join("  ");

  // Separator
  const sepLine = dim(widths.map((w) => "\u2500".repeat(w)).join("  "));

  // Rows
  const dataLines = rows.map((row) =>
    row
      .map((cell, i) => {
        const visible = visibleLength(cell);
        const pad = Math.max(0, widths[i] - visible);
        if (columns[i]?.align === "right") {
          return " ".repeat(pad) + cell;
        }
        return cell + " ".repeat(pad);
      })
      .join("  ")
  );

  return [headerLine, sepLine, ...dataLines].join("\n");
}

// ---------------------------------------------------------------------------
// kvList — key-value detail view (for inspect, report)
//   key:      value
//   key2:     value2
// ---------------------------------------------------------------------------
export function kvList(entries: [string, string][], keyWidth: number = 14): string {
  return entries
    .map(([key, value]) => `  ${dim(key.padEnd(keyWidth))} ${value}`)
    .join("\n");
}

// ---------------------------------------------------------------------------
// renderRoom — shared room view renderer
//   Used by look, go, and SSH initial room view
// ---------------------------------------------------------------------------
export function renderRoom(view: RoomView): string {
  const lines: string[] = [];

  lines.push(boldCyan(view.name.toUpperCase()));
  lines.push(view.description);

  if (view.agents.length > 0) {
    const agentList = view.agents
      .map((a) => `${amber(a.name)} ${dim(`(${colorStatus(a.status)})`)}`)
      .join(", ");
    lines.push(`${dim("Agents:")} ${agentList}`);
  }

  if (view.exits.length > 0) {
    const exitList = view.exits
      .map((e) => `${dim(`[${e.direction}]`)} ${e.label}`)
      .join("  ");
    lines.push(`${dim("Exits:")}  ${exitList}`);
  }

  if (view.widgets.length > 0) {
    const widgetList = view.widgets.map((w) => amber(w.name)).join(", ");
    lines.push(`${dim("Objects:")} ${widgetList}`);
  }

  return lines.join("\n");
}
