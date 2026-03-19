import React from "react";
import type { ProvinceMapEntry, AgentRecord } from "../hooks/useKingdom.js";

interface SidebarProps {
  map: ProvinceMapEntry[];
  agents: AgentRecord[];
  currentRoomId: string;
  onNavigate: (roomId: string) => void;
  isConnected: boolean;
}

function statusDotColor(status: string): string {
  switch (status) {
    case "active": return "var(--green)";
    case "idle": return "var(--text-dim)";
    case "paused": return "var(--yellow)";
    case "error": return "var(--red)";
    default: return "#3a3028";
  }
}

export function Sidebar({ map, agents, currentRoomId, onNavigate, isConnected }: SidebarProps) {
  // Budget summary across all agents
  const totalMonthly = agents.reduce((sum, a) => {
    return sum + parseFloat(a.budgetMonthly || "0");
  }, 0);
  const totalSpent = agents.reduce((sum, a) => {
    return sum + parseFloat(a.budgetSpent || "0");
  }, 0);
  const budgetPct = totalMonthly > 0 ? Math.min(100, (totalSpent / totalMonthly) * 100) : 0;

  return (
    <div style={{ padding: "8px", display: "flex", flexDirection: "column", gap: "12px" }}>
      {/* Header */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", paddingBottom: "6px", borderBottom: "1px solid var(--border)" }}>
        <span style={{ color: "var(--amber)", fontWeight: 700, fontSize: "12px", letterSpacing: "0.1em" }}>
          MUDWORLD
        </span>
        <span style={{
          width: 8, height: 8, borderRadius: "50%", display: "inline-block",
          background: isConnected ? "var(--green)" : "var(--red)",
        }} title={isConnected ? "connected" : "disconnected"} />
      </div>

      {/* Map */}
      <div>
        <div className="section-title">MAP</div>
        {map.length === 0 ? (
          <div style={{ color: "var(--text-dim)", fontSize: "11px" }}>No rooms</div>
        ) : (
          map.map((province) => (
            <div key={province.id} style={{ marginBottom: "6px" }}>
              <div style={{ color: "var(--text-dim)", fontSize: "11px", marginBottom: "2px", textTransform: "uppercase" }}>
                {province.name}
              </div>
              {province.rooms.map((room) => (
                <div
                  key={room.id}
                  onClick={() => onNavigate(room.id)}
                  style={{
                    padding: "2px 6px",
                    cursor: "pointer",
                    fontSize: "12px",
                    color: room.id === currentRoomId ? "var(--amber)" : "var(--text)",
                    background: room.id === currentRoomId ? "rgba(230, 153, 58, 0.08)" : "transparent",
                    borderLeft: room.id === currentRoomId ? "2px solid var(--amber)" : "2px solid transparent",
                    marginLeft: "2px",
                  }}
                >
                  {room.name}
                </div>
              ))}
            </div>
          ))
        )}
      </div>

      {/* Agents */}
      <div>
        <div className="section-title">AGENTS ({agents.length})</div>
        {agents.length === 0 ? (
          <div style={{ color: "var(--text-dim)", fontSize: "11px" }}>No agents</div>
        ) : (
          agents.map((agent) => (
            <div
              key={agent.id}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "5px",
                padding: "2px 0",
                fontSize: "12px",
              }}
            >
              <span style={{
                width: 7, height: 7, borderRadius: "50%", flexShrink: 0,
                background: statusDotColor(agent.status),
                display: "inline-block",
              }} />
              <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {agent.name}
              </span>
              <span style={{ color: "var(--text-dim)", fontSize: "10px", flexShrink: 0 }}>
                {agent.role}
              </span>
            </div>
          ))
        )}
      </div>

      {/* Budget */}
      {totalMonthly > 0 && (
        <div>
          <div className="section-title">BUDGET</div>
          <div style={{ fontSize: "11px", display: "flex", justifyContent: "space-between" }}>
            <span style={{ color: "var(--text-dim)" }}>Monthly</span>
            <span>${totalMonthly.toFixed(2)}</span>
          </div>
          <div style={{ fontSize: "11px", display: "flex", justifyContent: "space-between", marginTop: "1px" }}>
            <span style={{ color: "var(--text-dim)" }}>Spent</span>
            <span style={{ color: budgetPct > 80 ? "var(--red)" : "var(--text)" }}>
              ${totalSpent.toFixed(2)}
            </span>
          </div>
          <div className="progress-bar" style={{ marginTop: "4px" }}>
            <div
              className="progress-bar-fill"
              style={{
                width: `${budgetPct}%`,
                background: budgetPct > 80 ? "var(--red)" : "var(--amber)",
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
