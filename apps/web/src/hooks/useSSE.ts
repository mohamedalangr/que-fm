"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { getStoredToken } from "@/lib/api";

interface SSEEvent {
  type: string;
  data: any;
}

export function useSSE(userId: string | null) {
  const [isConnected, setIsConnected] = useState(false);
  const [lastEvent, setLastEvent] = useState<SSEEvent | null>(null);
  const eventSourceRef = useRef<EventSource | null>(null);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const reconnectAttemptsRef = useRef(0);
  const maxReconnectAttempts = 5;
  const reconnectDelay = 3000; // 3 seconds

  const connect = useCallback(() => {
    if (!userId) return;

    const token = getStoredToken();
    if (!token) return;

    // Close existing connection
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
    }

    try {
      const eventSource = new EventSource(
        `${process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1"}/events/stream?token=${encodeURIComponent(token)}`
      );

      eventSource.onopen = () => {
        setIsConnected(true);
        reconnectAttemptsRef.current = 0;
        console.log("[SSE] Connected");
      };

      eventSource.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          const type = event.type || "message";
          setLastEvent({ type, data });
        } catch {
          // Ignore non-JSON messages
        }
      };

      eventSource.addEventListener("new_question", (event) => {
        try {
          const data = JSON.parse(event.data);
          setLastEvent({ type: "new_question", data });
        } catch {
          // Ignore parse errors
        }
      });

      eventSource.addEventListener("new_comment", (event) => {
        try {
          const data = JSON.parse(event.data);
          setLastEvent({ type: "new_comment", data });
        } catch {
          // Ignore parse errors
        }
      });

      eventSource.addEventListener("like", (event) => {
        try {
          const data = JSON.parse(event.data);
          setLastEvent({ type: "like", data });
        } catch {
          // Ignore parse errors
        }
      });

      eventSource.addEventListener("poll_update", (event) => {
        try {
          const data = JSON.parse(event.data);
          setLastEvent({ type: "poll_update", data });
        } catch {
          // Ignore parse errors
        }
      });

      eventSource.onerror = () => {
        setIsConnected(false);
        eventSource.close();

        // Exponential backoff reconnection
        if (reconnectAttemptsRef.current < maxReconnectAttempts) {
          const delay = reconnectDelay * Math.pow(1.5, reconnectAttemptsRef.current);
          reconnectTimeoutRef.current = setTimeout(() => {
            reconnectAttemptsRef.current++;
            connect();
          }, delay);
        } else {
          console.log("[SSE] Max reconnect attempts reached");
        }
      };

      eventSourceRef.current = eventSource;
    } catch (err) {
      console.error("[SSE] Connection failed:", err);
    }
  }, [userId]);

  const disconnect = useCallback(() => {
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
    }
    setIsConnected(false);
  }, []);

  useEffect(() => {
    if (userId) {
      connect();
    } else {
      disconnect();
    }

    return () => {
      disconnect();
    };
  }, [userId, connect, disconnect]);

  // Listen for auth changes
  useEffect(() => {
    const handleAuthChange = () => {
      const token = getStoredToken();
      if (token && userId) {
        connect();
      } else {
        disconnect();
      }
    };

    window.addEventListener("voxa-auth-change", handleAuthChange);
    return () => window.removeEventListener("voxa-auth-change", handleAuthChange);
  }, [userId, connect, disconnect]);

  // Listen for visibility changes to reconnect when tab becomes active
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible" && userId && !isConnected) {
        connect();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, [userId, isConnected, connect]);

  return {
    isConnected,
    lastEvent,
    connect,
    disconnect,
  };
}

export function useSSEEvents<T>(eventType: string, handler: (data: T) => void) {
  const { lastEvent } = useSSE(null); // We'll manage userId externally

  useEffect(() => {
    if (lastEvent && lastEvent.type === eventType) {
      handler(lastEvent.data as T);
    }
  }, [lastEvent, eventType, handler]);
}