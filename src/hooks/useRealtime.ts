'use client';

import { useEffect, useRef, useState } from 'react';
import type { RealtimeEvent } from '@/lib/ws-hub';

export function useRealtime(
  channels: string[],
  onEvent: (event: RealtimeEvent) => void
) {
  const [connected, setConnected] = useState(false);
  const onEventRef = useRef(onEvent);
  const channelsKey = channels.filter(Boolean).sort().join('|');

  useEffect(() => {
    onEventRef.current = onEvent;
  }, [onEvent]);

  useEffect(() => {
    if (!channelsKey) return;
    const channelList = channelsKey.split('|');

    let ws: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let pingTimer: ReturnType<typeof setInterval> | null = null;
    let attempts = 0;
    let closedByUser = false;

    const connect = () => {
      if (closedByUser) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${protocol}//${window.location.host}/ws`;

      try {
        ws = new WebSocket(url);
      } catch {
        scheduleReconnect();
        return;
      }

      ws.onopen = () => {
        attempts = 0;
        setConnected(true);
        ws?.send(JSON.stringify({ action: 'subscribe', channels: channelList }));
        if (pingTimer) clearInterval(pingTimer);
        pingTimer = setInterval(() => {
          if (ws?.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ action: 'ping' }));
          }
        }, 25000);
      };

      ws.onmessage = (msg) => {
        try {
          const data = JSON.parse(msg.data) as Omit<Partial<RealtimeEvent>, 'type'> & { type: string };
          if (
            data.type === 'CONNECTED' ||
            data.type === 'SUBSCRIBED' ||
            data.type === 'pong'
          ) {
            return;
          }
          onEventRef.current(data as RealtimeEvent);
        } catch {
          // Ignore invalid payloads
        }
      };

      ws.onclose = () => {
        setConnected(false);
        if (pingTimer) clearInterval(pingTimer);
        scheduleReconnect();
      };

      ws.onerror = () => {
        ws?.close();
      };
    };

    const scheduleReconnect = () => {
      if (closedByUser) return;
      attempts += 1;
      const delay = Math.min(1000 * Math.pow(1.6, attempts), 10000);
      reconnectTimer = setTimeout(connect, delay);
    };

    connect();

    return () => {
      closedByUser = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (pingTimer) clearInterval(pingTimer);
      ws?.close();
    };
  }, [channelsKey]);

  return { connected };
}
