import React from "react";

interface StatCardData {
  label: string;
  value: string | number;
  trend?: "up" | "down" | "flat";
}

interface StatCardWidgetProps {
  name: string;
  data: unknown;
}

function TrendIndicator({ trend }: { trend: "up" | "down" | "flat" }) {
  if (trend === "up") {
    return <span style={{ color: "var(--green)", fontSize: "12px" }}>^</span>;
  }
  if (trend === "down") {
    return <span style={{ color: "var(--red)", fontSize: "12px" }}>v</span>;
  }
  return <span style={{ color: "var(--text-dim)", fontSize: "12px" }}>-</span>;
}

export function StatCardWidget({ name, data }: StatCardWidgetProps) {
  const stat = data as StatCardData;

  if (!stat) {
    return null;
  }

  return (
    <div style={{
      background: "var(--bg-panel)",
      border: "1px solid var(--border)",
      padding: "8px 12px",
      minWidth: 120,
    }}>
      <div className="section-title">{name}</div>
      <div style={{
        display: "flex",
        alignItems: "center",
        gap: "6px",
        marginTop: "2px",
      }}>
        <div>
          <div style={{ color: "var(--text-dim)", fontSize: "10px", textTransform: "uppercase" }}>
            {stat.label}
          </div>
          <div style={{
            color: "var(--amber)",
            fontSize: "22px",
            fontWeight: 700,
            lineHeight: "1.2",
            letterSpacing: "-0.02em",
          }}>
            {stat.value}
          </div>
        </div>
        {stat.trend && <TrendIndicator trend={stat.trend} />}
      </div>
    </div>
  );
}
