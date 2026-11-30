"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ClientMessage, Peer, ServerMessage } from "@/lib/protocol";

export type ConnectionStatus = "idle" | "connecting" | "connected" | "error";
type Listener = (message: ServerMessage) => void;

const MAX_RETRIES = 5;
const isShapeOp = (m: ClientMessage) => m.type === "shape:add" || m.type === "shape:remove";

/**
 * One WebSocket per room, with reconnect. Shape changes made while offline are
 * queued and sent after the server's welcome message.
 */
export function useRoomSocket(slug: string | undefined, onMessage: (message: ServerMessage, queued: ClientMessage[]) => void) {
  const [status, setStatus] = useState<ConnectionStatus>("idle");
  const [self, setSelf] = useState<Peer | null>(null);
  const [peers, setPeers] = useState<Peer[]>([]);
  const socketRef = useRef<WebSocket | null>(null);
  const readyRef = useRef(false);
  const queue = useRef<ClientMessage[]>([]);
  const listeners = useRef(new Set<Listener>());
  const handler = useRef(onMessage);

  useEffect(() => {
    handler.current = onMessage;
  });

  useEffect(() => {
    if (!slug) return;
    let retries = 0;
    let timer: ReturnType<typeof setTimeout>;
    let closed = false;

    const connect = () => {
      setStatus("connecting");
      const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws?room=${encodeURIComponent(slug)}`);
      socketRef.current = ws;

      ws.onmessage = (event) => {
        const message = JSON.parse(event.data) as ServerMessage;
        if (message.type === "welcome") {
          retries = 0;
          readyRef.current = true;
          setStatus("connected");
          setSelf(message.self);
          setPeers(message.peers);
          const queued = queue.current.splice(0);
          handler.current(message, queued);
          for (const item of queued) ws.send(JSON.stringify(item));
          return;
        }
        if (message.type === "presence") setPeers(message.peers);
        handler.current(message, []);
        listeners.current.forEach((listener) => listener(message));
      };
      ws.onclose = () => {
        if (closed) return;
        readyRef.current = false;
        setPeers([]);
        if (retries >= MAX_RETRIES) {
          setStatus("error");
          return;
        }
        setStatus("connecting");
        timer = setTimeout(connect, 500 * 2 ** retries++);
      };
    };
    connect();

    return () => {
      closed = true;
      readyRef.current = false;
      clearTimeout(timer);
      socketRef.current?.close();
      socketRef.current = null;
      queue.current = [];
      setStatus("idle");
      setSelf(null);
      setPeers([]);
    };
  }, [slug]);

  const send = useCallback((message: ClientMessage) => {
    if (readyRef.current && socketRef.current?.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify(message));
    } else if (isShapeOp(message)) {
      queue.current.push(message);
    }
  }, []);

  const subscribe = useCallback((listener: Listener) => {
    listeners.current.add(listener);
    return () => {
      listeners.current.delete(listener);
    };
  }, []);

  return { status, self, peers, send, subscribe };
}
