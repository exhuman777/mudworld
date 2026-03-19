import React from "react";

interface LayoutProps {
  sidebar: React.ReactNode;
  main: React.ReactNode;
}

export function Layout({ sidebar, main }: LayoutProps) {
  return (
    <div style={{
      display: "flex",
      height: "100vh",
      width: "100vw",
      overflow: "hidden",
      background: "var(--bg)",
    }}>
      <div style={{
        width: 250,
        minWidth: 250,
        flexShrink: 0,
        height: "100%",
        borderRight: "1px solid var(--border)",
        overflowY: "auto",
      }}>
        {sidebar}
      </div>
      <div style={{
        flex: 1,
        height: "100%",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
      }}>
        {main}
      </div>
    </div>
  );
}
