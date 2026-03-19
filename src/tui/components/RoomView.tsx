import React from "react";
import { Box, Text } from "ink";
import type { RoomView } from "../../mud/types.js";

export interface RoomViewProps {
  roomView: RoomView;
}

export function RoomViewComponent({ roomView }: RoomViewProps): React.ReactElement {
  return (
    <Box flexDirection="column" marginBottom={1}>
      <Text color="yellow" bold>
        {roomView.name.toUpperCase()}
      </Text>

      <Text color="white">{roomView.description}</Text>

      {roomView.agents.length > 0 && (
        <Text color="cyan">
          {"Agents here: "}
          {roomView.agents.map((a, i) => (
            <React.Fragment key={a.id}>
              <Text color="yellow">{a.name}</Text>
              <Text color="white" dimColor>{` (${a.status})`}</Text>
              {i < roomView.agents.length - 1 && <Text color="white">{", "}</Text>}
            </React.Fragment>
          ))}
        </Text>
      )}

      {roomView.exits.length > 0 && (
        <Text color="cyan">
          {"Exits: "}
          {roomView.exits.map((e, i) => (
            <React.Fragment key={`${e.direction}-${e.roomId}`}>
              <Text color="white" dimColor>{`[${e.direction}]`}</Text>
              <Text color="white">{` ${e.label}`}</Text>
              {i < roomView.exits.length - 1 && <Text color="white">{", "}</Text>}
            </React.Fragment>
          ))}
        </Text>
      )}
    </Box>
  );
}
