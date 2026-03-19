import React from "react";
import { Box } from "ink";
import type { WidgetData, KanbanData, AgentListData, FeedData, StatCardData } from "../../widgets/types.js";
import { KanbanWidget } from "./widgets/KanbanWidget.js";
import { AgentListWidget } from "./widgets/AgentListWidget.js";
import { FeedWidget } from "./widgets/FeedWidget.js";
import { StatCardWidget } from "./widgets/StatCardWidget.js";

export interface WidgetPanelProps {
  widgets: WidgetData[];
}

function renderWidget(widget: WidgetData, index: number): React.ReactElement | null {
  switch (widget.type) {
    case "kanban":
      return <KanbanWidget key={index} data={widget.data as KanbanData} />;
    case "agent-list":
      return <AgentListWidget key={index} data={widget.data as AgentListData} />;
    case "feed":
      return <FeedWidget key={index} data={widget.data as FeedData} />;
    case "stat-card":
      return <StatCardWidget key={index} data={widget.data as StatCardData} />;
    default:
      return null;
  }
}

export function WidgetPanel({ widgets }: WidgetPanelProps): React.ReactElement {
  return (
    <Box flexDirection="column">
      {widgets.map((widget, i) => {
        const rendered = renderWidget(widget, i);
        return rendered;
      })}
    </Box>
  );
}
