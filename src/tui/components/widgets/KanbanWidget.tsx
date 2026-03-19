import React from "react";
import { Box, Text } from "ink";
import type { KanbanData } from "../../../widgets/types.js";

export interface KanbanWidgetProps {
  data: KanbanData;
}

export function KanbanWidget({ data }: KanbanWidgetProps): React.ReactElement {
  return (
    <Box flexDirection="column" borderStyle="single" borderColor="yellow" marginBottom={1}>
      <Text color="yellow" bold>
        KANBAN
      </Text>
      <Box flexDirection="row">
        {data.columns.map((column, ci) => (
          <Box key={ci} flexDirection="column" flexGrow={1} paddingX={1}>
            <Text color="cyan" bold>
              {column.name.toUpperCase()}
            </Text>
            {column.tasks.map((task) => (
              <Text key={task.id} color="white" wrap="truncate">
                {task.title}
              </Text>
            ))}
            {column.tasks.length === 0 && (
              <Text color="white" dimColor>
                {"--"}
              </Text>
            )}
          </Box>
        ))}
      </Box>
    </Box>
  );
}
