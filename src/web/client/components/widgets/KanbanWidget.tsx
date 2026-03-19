import React from "react";

interface KanbanTask {
  id: string;
  title: string;
  status: string;
  agent?: string;
}

interface KanbanColumn {
  name: string;
  tasks: KanbanTask[];
}

interface KanbanData {
  columns: KanbanColumn[];
}

interface KanbanWidgetProps {
  name: string;
  data: unknown;
}

export function KanbanWidget({ name, data }: KanbanWidgetProps) {
  const kanban = data as KanbanData;

  if (!kanban?.columns) {
    return null;
  }

  return (
    <div style={{
      background: "var(--bg-panel)",
      border: "1px solid var(--border)",
      padding: "8px",
      minWidth: 280,
    }}>
      <div className="section-title">{name}</div>
      <div style={{
        display: "grid",
        gridTemplateColumns: `repeat(${kanban.columns.length}, 1fr)`,
        gap: "6px",
      }}>
        {kanban.columns.map((col) => (
          <div key={col.name}>
            <div style={{
              color: "var(--text-dim)",
              fontSize: "10px",
              textTransform: "uppercase",
              fontWeight: 700,
              marginBottom: "4px",
              letterSpacing: "0.06em",
            }}>
              {col.name} ({col.tasks.length})
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "3px" }}>
              {col.tasks.map((task) => (
                <div
                  key={task.id}
                  style={{
                    background: "var(--bg)",
                    border: "1px solid var(--border)",
                    padding: "3px 6px",
                    fontSize: "11px",
                  }}
                >
                  <div style={{ color: "var(--text)" }}>{task.title}</div>
                  {task.agent && (
                    <div style={{ color: "var(--text-dim)", fontSize: "10px" }}>{task.agent}</div>
                  )}
                </div>
              ))}
              {col.tasks.length === 0 && (
                <div style={{ color: "var(--text-dim)", fontSize: "10px" }}>empty</div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
