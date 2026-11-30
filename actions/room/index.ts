import { postJson } from "../http";

export interface RoomInfo {
  id: number;
  slug: string;
  name: string;
}

export async function createRoom(input: { name?: string }): Promise<RoomInfo | null> {
  const data = await postJson<{ room: RoomInfo }>("/api/rooms", input);
  return data?.room ?? null;
}

export async function getRoom(slug: string): Promise<RoomInfo | null> {
  const response = await fetch(`/api/rooms/${encodeURIComponent(slug)}`);
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("Could not load the room");
  return (await response.json()).room;
}
