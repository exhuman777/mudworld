import { useState, useEffect, useRef, useCallback } from "react";

export interface WsMessage {
  event: string;
  data: unknown;
}

export interface UseWebSocketResult {
  send: (data: unknown) => void;
  lastMessage: WsMessage | null;
  isConnected: boolean;
}

const BASE_DELAY = 1000;
const MAX_DELAY = 16000;

export function useWebSocket(url: string): UseWebSocketResult {
  const [lastMessage, setLastMessage] = useState<WsMessage | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectDelay = useRef(BASE_DELAY);
  const unmounted = useRef(false);
  const reconnectTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const connect = useCallback(() => {
    if (unmounted.current) return;

    const ws = new WebSocket(url);
    wsRef.current = ws;

    ws.onopen = () => {
      if (unmounted.current) return;
      setIsConnected(true);
      reconnectDelay.current = BASE_DELAY;
    };

    ws.onmessage = (ev) => {
      if (unmounted.current) return;
      try {
        const msg = JSON.parse(ev.data as string) as WsMessage;
        setLastMessage(msg);
      } catch {
        // ignore malformed messages
      }
    };

    ws.onclose = () => {
      if (unmounted.current) return;
      setIsConnected(false);
      wsRef.current = null;
      const delay = reconnectDelay.current;
      reconnectDelay.current = Math.min(delay * 2, MAX_DELAY);
      reconnectTimer.current = setTimeout(connect, delay);
    };

    ws.onerror = () => {
      ws.close();
    };
  }, [url]);

  useEffect(() => {
    unmounted.current = false;
    connect();
    return () => {
      unmounted.current = true;
      if (reconnectTimer.current) {
        clearTimeout(reconnectTimer.current);
      }
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [connect]);

  const send = useCallback((data: unknown) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(data));
    }
  }, []);

  return { send, lastMessage, isConnected };
}
