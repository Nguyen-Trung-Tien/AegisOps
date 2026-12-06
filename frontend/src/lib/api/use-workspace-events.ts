'use client';

import { getAccessToken } from '@/lib/api/client';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

export interface WorkspaceEventMessage {
  type: string;
  data: Record<string, unknown>;
}

export function useWorkspaceEvents(workspaceId: string) {
  const queryClient = useQueryClient();
  const [connected, setConnected] = useState(false);
  const [lastEvent, setLastEvent] = useState<WorkspaceEventMessage | null>(
    null,
  );

  useEffect(() => {
    if (!workspaceId) return;

    const controller = new AbortController();
    let reconnectTimer: number | null = null;
    let disposed = false;

    async function connect() {
      const token = getAccessToken();
      if (!token) {
        reconnectTimer = window.setTimeout(connect, 2000);
        return;
      }

      try {
        const response = await fetch(
          `${API_BASE_URL}/api/v1/workspaces/${workspaceId}/events/stream`,
          {
            method: 'GET',
            headers: {
              Authorization: `Bearer ${token}`,
              Accept: 'text/event-stream',
            },
            credentials: 'include',
            signal: controller.signal,
          },
        );

        if (!response.ok || !response.body) {
          setConnected(false);
          if (!disposed) {
            reconnectTimer = window.setTimeout(connect, 4000);
          }
          return;
        }

        setConnected(true);
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (!disposed) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split('\n\n');
          buffer = frames.pop() ?? '';

          for (const frame of frames) {
            let eventType = 'message';
            const dataLines: string[] = [];
            for (const line of frame.split('\n')) {
              if (line.startsWith('event:')) {
                eventType = line.slice(6).trim();
              } else if (line.startsWith('data:')) {
                dataLines.push(line.slice(5).trim());
              }
            }
            if (dataLines.length === 0 || eventType === 'ping') continue;
            try {
              const parsed = JSON.parse(dataLines.join('\n')) as Record<
                string,
                unknown
              >;
              setLastEvent({ type: eventType, data: parsed });
              if (eventType.startsWith('jit.')) {
                void queryClient.invalidateQueries({
                  queryKey: ['jit-grants', workspaceId],
                });
              } else if (
                eventType.startsWith('firewall.') ||
                eventType === 'digest.delivered'
              ) {
                void queryClient.invalidateQueries({
                  queryKey: ['firewall', workspaceId],
                });
              }
            } catch {
              // ignore malformed SSE frame
            }
          }
        }
      } catch {
        setConnected(false);
      }

      if (!disposed) {
        reconnectTimer = window.setTimeout(connect, 4000);
      }
    }

    void connect();

    return () => {
      disposed = true;
      setConnected(false);
      controller.abort();
      if (reconnectTimer !== null) {
        window.clearTimeout(reconnectTimer);
      }
    };
  }, [workspaceId, queryClient]);

  return { connected, lastEvent };
}
