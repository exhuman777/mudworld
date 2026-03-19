import React from "react";
import { Box, Text } from "ink";

export interface StatusBarProps {
  roomName: string;
  agentCount: number;
  budget: string;
}

export function StatusBar({ roomName, agentCount, budget }: StatusBarProps): React.ReactElement {
  return (
    <Box borderStyle="single" borderColor="yellow" paddingX={1}>
      <Text color="yellow" bold>
        MUDWORLD
      </Text>
      <Text color="yellow"> -- </Text>
      <Text color="white">{roomName}</Text>
      <Text color="yellow"> -- </Text>
      <Text color="white">{agentCount} agents</Text>
      <Text color="yellow"> -- </Text>
      <Text color="white">${budget}/mo</Text>
    </Box>
  );
}
