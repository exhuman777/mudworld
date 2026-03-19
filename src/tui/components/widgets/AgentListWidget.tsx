import React from "react";
import { Box, Text } from "ink";
import type { AgentListData } from "../../../widgets/types.js";

export interface AgentListWidgetProps {
  data: AgentListData;
}

export function AgentListWidget({ data }: AgentListWidgetProps): React.ReactElement {
  return (
    <Box flexDirection="column" borderStyle="single" borderColor="yellow" marginBottom={1}>
      <Text color="yellow" bold>
        AGENTS
      </Text>
      <Box flexDirection="row" paddingX={1}>
        <Text color="cyan" bold>
          {"Name            "}
        </Text>
        <Text color="cyan" bold>
          {"Role            "}
        </Text>
        <Text color="cyan" bold>
          {"Status    "}
        </Text>
        <Text color="cyan" bold>
          {"Current Task"}
        </Text>
      </Box>
      {data.agents.map((agent) => (
        <Box key={agent.id} flexDirection="row" paddingX={1}>
          <Text color="yellow">{agent.name.padEnd(16).slice(0, 16)}</Text>
          <Text color="white">{agent.role.padEnd(16).slice(0, 16)}</Text>
          <Text color="white">{agent.status.padEnd(10).slice(0, 10)}</Text>
          <Text color="white" dimColor wrap="truncate">
            {agent.currentTask ?? "--"}
          </Text>
        </Box>
      ))}
      {data.agents.length === 0 && (
        <Box paddingX={1}>
          <Text color="white" dimColor>
            No agents.
          </Text>
        </Box>
      )}
    </Box>
  );
}
