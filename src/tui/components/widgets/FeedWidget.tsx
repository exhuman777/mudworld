import React from "react";
import { Box, Text } from "ink";
import type { FeedData } from "../../../widgets/types.js";

export interface FeedWidgetProps {
  data: FeedData;
}

function formatTime(date: Date): string {
  const h = date.getHours().toString().padStart(2, "0");
  const m = date.getMinutes().toString().padStart(2, "0");
  return `${h}:${m}`;
}

export function FeedWidget({ data }: FeedWidgetProps): React.ReactElement {
  const entries = data.entries.slice(-10);

  return (
    <Box flexDirection="column" borderStyle="single" borderColor="yellow" marginBottom={1}>
      <Text color="yellow" bold>
        FEED
      </Text>
      {entries.map((entry, i) => (
        <Box key={i} paddingX={1}>
          <Text color="white" dimColor>
            {formatTime(entry.timestamp)}{" "}
          </Text>
          <Text color="cyan">{entry.source}</Text>
          <Text color="white" dimColor>
            {": "}
          </Text>
          <Text color="white" wrap="truncate">
            {entry.content}
          </Text>
        </Box>
      ))}
      {entries.length === 0 && (
        <Box paddingX={1}>
          <Text color="white" dimColor>
            No entries.
          </Text>
        </Box>
      )}
    </Box>
  );
}
