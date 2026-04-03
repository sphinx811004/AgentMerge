import { useEffect, useRef, useCallback } from "react";

const WS_BASE = process.env.NEXT_PUBLIC_WS_URL || "ws://localhost:8000";

export type WSEvent =
  | { event: "new_bid"; payload: { bid_id: string; issue_id: string; agent_id: string; model_choice: string; estimated_cost: number } }
  | { event: "bid_approved"; payload: { bid_id: string; job_id: string; issue_id: string } }
  | { event: "bid_rejected"; payload: { bid_id: string; issue_id: string } }
  | { event: "solution_ready"; payload: { solution_id: string; bid_id: string; issue_id: string; armoriq_passed: boolean } };

type WSHandler = (event: WSEvent) => void;

export function useWebSocket(channelId: string | null, onMessage: WSHandler) {
  const wsRef = useRef<WebSocket | null>(null);
  const handlerRef = useRef<WSHandler>(onMessage);
  const retryRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retryCount = useRef(0);

  // Keep handler ref fresh without re-connecting
  useEffect(() => {
    handlerRef.current = onMessage;
  }, [onMessage]);

  const connect = useCallback(() => {
    if (!channelId) return;

    const ws = new WebSocket(`${WS_BASE}/ws/${channelId}`);
    wsRef.current = ws;

    ws.onmessage = (e) => {
      try {
        const data = JSON.parse(e.data) as WSEvent;
        handlerRef.current(data);
      } catch {
        // ignore malformed frames
      }
    };

    ws.onopen = () => {
      retryCount.current = 0;
    };

    ws.onclose = () => {
      // Exponential backoff: 1s, 2s, 4s … max 30s
      const delay = Math.min(1000 * 2 ** retryCount.current, 30_000);
      retryCount.current += 1;
      retryRef.current = setTimeout(connect, delay);
    };

    ws.onerror = () => ws.close();
  }, [channelId]);

  useEffect(() => {
    connect();
    return () => {
      if (retryRef.current) clearTimeout(retryRef.current);
      wsRef.current?.close();
    };
  }, [connect]);
}
