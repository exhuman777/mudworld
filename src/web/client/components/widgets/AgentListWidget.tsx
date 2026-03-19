import React from "react";

interface AgentEntry {
  id: string;
  name: string;
  role: string;
  status: string;
  currentTask?: string;
}

interface AgentListData {
  agents: AgentEntry[];
}

interface AgentListWidgetProps {
  name: string;
  data: unknown;
}

function statusColor(status: string): string {
  switch (status) {
    case "active": return "var(--green)";
    case "idle": return "var(--text-dim)";
    case "paused": return "var(--yellow)";
    case "error": return "var(--red)";
    default: return "#3a3028";
  }
}

export function AgentListWidget({ name, data }: AgentListWidgetProps) {
  const listData = data as AgentListData;

  if (!listData?.agents) {
    return null;
  }

  return (
    <div style={{
      background: "var(--bg-panel)",
      border: "1px solid var(--border)",
      padding: "8px",
      minWidth: 200,
    }}>
      <div className="section-title">{name}</div>
      <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
        {listData.agents.length === 0 ? (
          <div style={{ color: "var(--text-dim)", fontSize: "11px" }}>No agents</div>
        ) : (
          listData.agents.map((agent) => (
            <div
              key={agent.id}
              style={{
                display: "flex",
                alignItems: "flex-start",
                gap: "5px",
                background: "var(--bg)",
                border: "1px solid var(--border)",
                padding: "4px 6px",
                fontSize: "11px",
              }}
            >
              <span style={{
                width: 7, height: 7, borderRadius: "50%",
                background: statusColor(agent.status),
                display: "inline-block",
                marginTop: 2,
                flexShrink: 0,
              }} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ color: "var(--text)", fontWeight: 500 }}>{agent.name}</div>
                <div style={{ color: "var(--text-dim)", fontSize: "10px" }}>{agent.role}</div>
                {agent.currentTask && (
                  <div style={{
                    color: "var(--amber)",
                    fontSize: "10px",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}>
                    {agent.currentTask}
                  </div>
                )}
              </div>
              <span style={{ color: "var(--text-dim)", fontSize: "10px", flexShrink: 0 }}>
                {agent.status}
              </span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
