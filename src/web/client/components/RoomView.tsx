import React from "react";
import type { RoomView as RoomViewData, WidgetData } from "../hooks/useKingdom.js";
import { KanbanWidget } from "./widgets/KanbanWidget.js";
import { AgentListWidget } from "./widgets/AgentListWidget.js";
import { FeedWidget } from "./widgets/FeedWidget.js";
import { StatCardWidget } from "./widgets/StatCardWidget.js";

interface RoomViewProps {
  roomView: RoomViewData | null;
  widgetData: WidgetData[];
  onNavigate: (roomId: string) => void;
}

function statusColor(status: string): string {
  switch (status) {
    case "active": return "var(--green)";
    case "idle": return "var(--text-dim)";
    case "paused": return "var(--yellow)";
    case "error": return "var(--red)";
    default: return "var(--text-dim)";
  }
}

function renderWidget(widget: WidgetData): React.ReactNode {
  switch (widget.type) {
    case "kanban":
      return <KanbanWidget key={widget.name} name={widget.name} data={widget.data} />;
    case "agent-list":
      return <AgentListWidget key={widget.name} name={widget.name} data={widget.data} />;
    case "feed":
      return <FeedWidget key={widget.name} name={widget.name} data={widget.data} />;
    case "stat-card":
      return <StatCardWidget key={widget.name} name={widget.name} data={widget.data} />;
    default:
      return null;
  }
}

export function RoomView({ roomView, widgetData, onNavigate }: RoomViewProps) {
  if (!roomView) {
    return (
      <div style={{ flex: 1, overflow: "auto", padding: "16px", color: "var(--text-dim)" }}>
        Loading...
      </div>
    );
  }

  return (
    <div style={{ flex: 1, overflow: "auto", padding: "12px", display: "flex", flexDirection: "column", gap: "10px" }}>
      {/* Room header */}
      <div>
        <div style={{
          color: "var(--amber)",
          fontSize: "14px",
          fontWeight: 700,
          textTransform: "uppercase",
          letterSpacing: "0.08em",
        }}>
          {roomView.name}
        </div>
        <div style={{ color: "var(--text)", fontSize: "12px", marginTop: "3px" }}>
          {roomView.description}
        </div>
      </div>

      {/* Agents in room */}
      {roomView.agents.length > 0 && (
        <div>
          <div className="section-title">AGENTS HERE</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
            {roomView.agents.map((agent) => (
              <div
                key={agent.id}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "4px",
                  background: "var(--bg-panel)",
                  border: "1px solid var(--border)",
                  padding: "2px 8px",
                  fontSize: "11px",
                }}
              >
                <span style={{
                  width: 6, height: 6, borderRadius: "50%", display: "inline-block",
                  background: statusColor(agent.status),
                  flexShrink: 0,
                }} />
                <span>{agent.name}</span>
                <span style={{ color: "var(--text-dim)" }}>{agent.role}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Exits */}
      {roomView.exits.length > 0 && (
        <div>
          <div className="section-title">EXITS</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
            {roomView.exits.map((exit) => (
              <div
                key={exit.direction}
                onClick={() => onNavigate(exit.roomId)}
                style={{
                  cursor: "pointer",
                  color: "var(--amber)",
                  fontSize: "12px",
                  background: "var(--bg-panel)",
                  border: "1px solid var(--border)",
                  padding: "2px 8px",
                  transition: "border-color 0.1s",
                }}
                onMouseEnter={(e) => {
                  (e.currentTarget as HTMLElement).style.borderColor = "var(--amber)";
                }}
                onMouseLeave={(e) => {
                  (e.currentTarget as HTMLElement).style.borderColor = "var(--border)";
                }}
                title={`go ${exit.direction}`}
              >
                [{exit.direction}] {exit.label}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Widgets */}
      {widgetData.length > 0 && (
        <div>
          <div className="section-title">WIDGETS</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
            {widgetData.map(renderWidget)}
          </div>
        </div>
      )}
    </div>
  );
}
