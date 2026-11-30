import type { Shape } from "./shapes";

export interface Peer {
  id: string;
  name: string;
  color: string;
}

export type ClientMessage =
  | { type: "shape:add"; shape: Shape }
  | { type: "shape:remove"; id: string }
  | { type: "cursor"; x: number; y: number }
  | { type: "call:join" }
  | { type: "call:leave" }
  | { type: "signal"; to: string; data: unknown };

export type ServerMessage =
  | { type: "welcome"; self: Peer; peers: Peer[]; shapes: Shape[] }
  | { type: "presence"; peers: Peer[] }
  | { type: "shape:add"; shape: Shape }
  | { type: "shape:remove"; id: string }
  | { type: "cursor"; from: Peer; x: number; y: number }
  | { type: "call:join"; from: Peer }
  | { type: "call:leave"; from: Peer }
  | { type: "signal"; from: Peer; data: unknown };

const COLORS = ["#ff6b6b", "#4ecdc4", "#45b7d1", "#96ceb4", "#ffeaa7", "#a29bfe", "#fd79a8", "#00b894"];

export function userColor(id: string): string {
  let sum = 0;
  for (const char of id) sum += char.charCodeAt(0);
  return COLORS[sum % COLORS.length];
}
