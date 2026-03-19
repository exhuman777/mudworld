import React, { useState, useEffect } from "react";
import { render, Box, Text } from "ink";
import type { MudEngine } from "../mud/engine.js";
import type { CommandRegistry } from "../mud/commands.js";
import type { AgentOrchestrator } from "../agents/orchestrator.js";
import type { WidgetRegistry } from "../widgets/registry.js";
import type { Bus } from "../event-bus.js";
import type { Session, RoomView } from "../mud/types.js";
import type { WidgetData } from "../widgets/types.js";
import { StatusBar } from "./components/StatusBar.js";
import { RoomViewComponent } from "./components/RoomView.js";
import { CommandInput } from "./components/CommandInput.js";
import { WidgetPanel } from "./components/WidgetPanel.js";
import { parse } from "../mud/commands.js";

export interface AppProps {
  engine: MudEngine;
  orchestrator: AgentOrchestrator | null;
  commandRegistry: CommandRegistry;
  bus: Bus;
  widgets: WidgetRegistry | null;
  session: Session;
}

function App(props: AppProps): React.ReactElement {
  const { engine, commandRegistry, bus, widgets, session } = props;

  const [roomView, setRoomView] = useState<RoomView | null>(null);
  const [commandOutput, setCommandOutput] = useState<string[]>([]);
  const [widgetData, setWidgetData] = useState<WidgetData[]>([]);
  const [agentCount, setAgentCount] = useState<number>(0);
  const [budget] = useState<string>("--");

  // Load initial room view
  useEffect(() => {
    engine
      .getRoomView(session.currentRoomId)
      .then((view) => {
        setRoomView(view);
        setAgentCount(view.agents.length);

        // Load widgets for this room
        if (widgets && view.widgets.length > 0) {
          widgets
            .getRoomWidgets(session.currentRoomId, view.widgets)
            .then((data) => setWidgetData(data))
            .catch(() => setWidgetData([]));
        }
      })
      .catch((err: unknown) => {
        const msg = err instanceof Error ? err.message : String(err);
        setCommandOutput((prev) => [...prev, `Error loading room: ${msg}`]);
      });
  }, [session.currentRoomId]);

  // Subscribe to real-time bus events
  useEffect(() => {
    const onAgentStatus = (data: { agentId: string; status: string }) => {
      setCommandOutput((prev) => [
        ...prev,
        `[agent:status] ${data.agentId} -> ${data.status}`,
      ]);
    };

    const onTaskCreated = (data: { taskId: string; title: string }) => {
      setCommandOutput((prev) => [
        ...prev,
        `[task:created] ${data.title} (${data.taskId})`,
      ]);
    };

    const onRoomEntered = (data: { userId: string; roomId: string }) => {
      if (data.userId === session.userId) {
        // Refresh room view when we enter a new room
        engine
          .getRoomView(data.roomId)
          .then((view) => {
            setRoomView(view);
            setAgentCount(view.agents.length);
          })
          .catch(() => {});
      }
    };

    const onChatMessage = (data: { roomId: string; sender: string; content: string }) => {
      if (data.roomId === session.currentRoomId) {
        setCommandOutput((prev) => [...prev, `<${data.sender}> ${data.content}`]);
      }
    };

    bus.on("agent:status", onAgentStatus);
    bus.on("task:created", onTaskCreated);
    bus.on("room:entered", onRoomEntered);
    bus.on("chat:message", onChatMessage);

    return () => {
      bus.off("agent:status", onAgentStatus);
      bus.off("task:created", onTaskCreated);
      bus.off("room:entered", onRoomEntered);
      bus.off("chat:message", onChatMessage);
    };
  }, [bus, engine, session]);

  const handleCommand = async (input: string): Promise<void> => {
    const parsed = parse(input);
    if (!parsed) return;

    try {
      const result = await commandRegistry.execute(parsed.command, session, parsed.args);
      if (result.output) {
        setCommandOutput((prev) => [...prev, result.output]);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setCommandOutput((prev) => [...prev, `Error: ${msg}`]);
    }
  };

  const roomName = roomView?.name ?? "...";
  // Show last 10 lines of command output
  const visibleOutput = commandOutput.slice(-10);

  return (
    <Box flexDirection="column" height="100%">
      <StatusBar roomName={roomName} agentCount={agentCount} budget={budget} />

      <Box flexDirection="row" flexGrow={1}>
        <Box flexDirection="column" flexGrow={1} paddingRight={1}>
          {roomView && <RoomViewComponent roomView={roomView} />}

          <Box flexDirection="column" marginTop={1}>
            {visibleOutput.map((line, i) => (
              <Text key={i} color="yellow" dimColor>
                {line}
              </Text>
            ))}
          </Box>
        </Box>

        {widgetData.length > 0 && (
          <Box width={40}>
            <WidgetPanel widgets={widgetData} />
          </Box>
        )}
      </Box>

      <CommandInput onSubmit={handleCommand} />
    </Box>
  );
}

export function renderApp(props: AppProps): ReturnType<typeof render> {
  return render(<App {...props} />);
}
