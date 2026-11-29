import { useState, useEffect, useCallback } from "react";
import { forgetToken, getToken } from "../token.js";
import type { WsMessage } from "./useWebSocket.js";

export interface AgentRecord {
  id: string;
  name: string;
  role: string;
  status: string;
  roomId: string | null;
  budgetMonthly: string | null;
  budgetSpent: string | null;
}

export interface RoomView {
  id: string;
  name: string;
  slug: string;
  description: string;
  exits: { direction: string; roomId: string; label: string }[];
  agents: { id: string; name: string; role: string; status: string }[];
  widgets: { name: string; type: string; config?: Record<string, unknown> }[];
}

export interface WidgetData {
  type: string;
  name: string;
  data: unknown;
  lastUpdated: string;
}

export interface ProvinceMapEntry {
  id: string;
  name: string;
  rooms: { id: string; name: string; slug: string }[];
}

export interface KingdomState {
  roomView: RoomView | null;
  agents: AgentRecord[];
  map: ProvinceMapEntry[];
  widgetData: WidgetData[];
  currentRoomId: string;
  executeCommand: (command: string) => Promise<{ success: boolean; output: string }>;
  navigateToRoom: (roomId: string) => void;
  refreshRoom: (roomId: string) => Promise<void>;
  loadAgents: (kingdomId?: string) => Promise<void>;
}

const API_BASE = "/api";
function authHeaders(): HeadersInit {
  return { Authorization: `Bearer ${getToken()}`, "Content-Type": "application/json" };
}

async function apiFetch<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: { ...authHeaders(), ...(options?.headers ?? {}) },
  });
  if (res.status === 401) {
    forgetToken();
    throw new Error("Wrong or missing token. Reload the page and paste the token from the server console.");
  }
  if (!res.ok) {
    const err = (await res.json().catch(() => ({ error: res.statusText }))) as { error: string };
    throw new Error(err.error || res.statusText);
  }
  return res.json() as Promise<T>;
}

export function useKingdom(
  lastMessage: WsMessage | null,
  kingdomId = "default",
  defaultRoomId = ""
): KingdomState {
  const [currentRoomId, setCurrentRoomId] = useState(defaultRoomId);
  const [roomView, setRoomView] = useState<RoomView | null>(null);
  const [agents, setAgents] = useState<AgentRecord[]>([]);
  const [map, setMap] = useState<ProvinceMapEntry[]>([]);
  const [widgetData, setWidgetData] = useState<WidgetData[]>([]);

  const fetchRoom = useCallback(async (roomId: string) => {
    if (!roomId) return;
    try {
      const view = await apiFetch<RoomView>(`/rooms/${roomId}`);
      setRoomView(view);
      setCurrentRoomId(roomId);
      try {
        const widgets = await apiFetch<WidgetData[]>(`/rooms/${roomId}/widgets`);
        setWidgetData(widgets);
      } catch {
        setWidgetData([]);
      }
    } catch {
      // silent — room may not exist yet
    }
  }, []);

  const loadAgents = useCallback(async (kId = kingdomId) => {
    try {
      const list = await apiFetch<AgentRecord[]>(`/agents?kingdomId=${kId}`);
      setAgents(list);
    } catch {
      // silent
    }
  }, [kingdomId]);

  // Initial load
  useEffect(() => {
    apiFetch<ProvinceMapEntry[]>(`/map?kingdomId=${kingdomId}`)
      .then(setMap)
      .catch(() => {});

    loadAgents();

    // If we have a defaultRoomId, load it. Otherwise load first room from map.
    if (defaultRoomId) {
      fetchRoom(defaultRoomId);
    } else {
      apiFetch<ProvinceMapEntry[]>(`/map?kingdomId=${kingdomId}`)
        .then((m) => {
          const firstRoom = m[0]?.rooms[0];
          if (firstRoom) fetchRoom(firstRoom.id);
        })
        .catch(() => {});
    }
  }, [kingdomId, defaultRoomId, fetchRoom, loadAgents]);

  // React to WS events
  useEffect(() => {
    if (!lastMessage) return;
    const { event, data } = lastMessage;

    if (event === "agent:status" || event === "agent:task-assigned" || event === "agent:task-completed") {
      loadAgents();
    }

    if (event === "room:entered" || event === "room:left") {
      const d = data as { userId: string; roomId: string };
      if (d.roomId === currentRoomId) {
        fetchRoom(currentRoomId);
      }
    }

    if (event === "task:created" || event === "task:updated") {
      if (currentRoomId) {
        fetchRoom(currentRoomId).catch(() => {});
      }
    }
  }, [lastMessage, currentRoomId, fetchRoom, loadAgents]);

  const executeCommand = useCallback(
    async (command: string): Promise<{ success: boolean; output: string }> => {
      try {
        const result = await apiFetch<{ success: boolean; output: string }>("/command", {
          method: "POST",
          body: JSON.stringify({ command, roomId: currentRoomId }),
        });

        // If it was a "go" command and it succeeded, refresh current room
        if (result.success && command.startsWith("go ")) {
          // Re-fetch map and agents after navigation
          apiFetch<ProvinceMapEntry[]>(`/map?kingdomId=${kingdomId}`).then(setMap).catch(() => {});
          loadAgents();
        }

        return result;
      } catch (err) {
        return {
          success: false,
          output: err instanceof Error ? err.message : "Command failed",
        };
      }
    },
    [currentRoomId, kingdomId, loadAgents]
  );

  const navigateToRoom = useCallback(
    (roomId: string) => {
      fetchRoom(roomId);
    },
    [fetchRoom]
  );

  const refreshRoom = useCallback(
    async (roomId: string) => {
      await fetchRoom(roomId);
    },
    [fetchRoom]
  );

  return {
    roomView,
    agents,
    map,
    widgetData,
    currentRoomId,
    executeCommand,
    navigateToRoom,
    refreshRoom,
    loadAgents,
  };
}
