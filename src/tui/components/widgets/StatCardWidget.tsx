import React from "react";
import { Box, Text } from "ink";
import type { StatCardData } from "../../../widgets/types.js";

export interface StatCardWidgetProps {
  data: StatCardData;
}

function trendArrow(trend: "up" | "down" | "flat" | undefined): string {
  if (trend === "up") return " ^";
  if (trend === "down") return " v";
  return "";
}

function trendColor(trend: "up" | "down" | "flat" | undefined): "green" | "red" | "white" {
  if (trend === "up") return "green";
  if (trend === "down") return "red";
  return "white";
}

export function StatCardWidget({ data }: StatCardWidgetProps): React.ReactElement {
  const arrow = trendArrow(data.trend);
  const color = trendColor(data.trend);

  return (
    <Box borderStyle="single" borderColor="yellow" marginBottom={1} paddingX={1}>
      <Text color="white" dimColor>
        {data.label}
        {": "}
      </Text>
      <Text color={color} bold>
        {String(data.value)}
        {arrow}
      </Text>
    </Box>
  );
}
