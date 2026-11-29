import React from "react";
import { useWebSocket } from "./hooks/useWebSocket.js";
import { useKingdom } from "./hooks/useKingdom.js";
import { Layout } from "./components/Layout.js";
import { Sidebar } from "./components/Sidebar.js";
import { RoomView } from "./components/RoomView.js";
import { CommandInput } from "./components/CommandInput.js";
import { getToken } from "./token.js";

const WS_URL =
  typeof window !== "undefined"
    ? `${window.location.protocol === "https:" ? "wss" : "ws"}://${window.location.host}/ws?token=${encodeURIComponent(getToken())}`
    : "ws://localhost:3100/ws";

export function App() {
  const { send, lastMessage, isConnected } = useWebSocket(WS_URL);
  const kingdom = useKingdom(lastMessage);

  const handleCommand = async (command: string): Promise<string> => {
    const result = await kingdom.executeCommand(command);

    // Also forward via WS for real-time feedback (optional, belt-and-suspenders)
    send({ type: "command", command, roomId: kingdom.currentRoomId });

    return result.output;
  };

  const sidebar = (
    <Sidebar
      map={kingdom.map}
      agents={kingdom.agents}
      currentRoomId={kingdom.currentRoomId}
      onNavigate={kingdom.navigateToRoom}
      isConnected={isConnected}
    />
  );

  const main = (
    <>
      <RoomView
        roomView={kingdom.roomView}
        widgetData={kingdom.widgetData}
        onNavigate={kingdom.navigateToRoom}
      />
      <CommandInput onSubmit={handleCommand} />
    </>
  );

  return <Layout sidebar={sidebar} main={main} />;
}
