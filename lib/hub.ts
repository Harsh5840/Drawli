import type { ClientMessage, Peer, ServerMessage } from "./protocol";
import { isShape, type Shape } from "./shapes";

export interface ShapeStore {
  load(roomId: number): Promise<Shape[]>;
  add(roomId: number, shape: Shape): Promise<void>;
  remove(roomId: number, shapeId: string): Promise<void>;
}

export interface Member {
  peer: Peer;
  send(message: ServerMessage): void;
}

interface LiveRoom {
  members: Map<string, Member>;
  shapes: Map<string, Shape>;
  inCall: Set<string>;
  loaded: Promise<void>;
  writes: Promise<void>;
}

const MAX_SHAPES = 5000;

/** In-memory room state for one server instance. Postgres keeps the shapes. */
export class Hub {
  private rooms = new Map<number, LiveRoom>();

  constructor(private store: ShapeStore) {}

  async join(roomId: number, member: Member): Promise<void> {
    let room = this.rooms.get(roomId);
    if (!room) {
      const created: LiveRoom = {
        members: new Map(),
        shapes: new Map(),
        inCall: new Set(),
        loaded: Promise.resolve(),
        writes: Promise.resolve(),
      };
      created.loaded = this.store.load(roomId).then((shapes) => {
        for (const shape of shapes) created.shapes.set(shape.id, shape);
      });
      this.rooms.set(roomId, created);
      room = created;
    }
    try {
      await room.loaded;
    } catch (error) {
      this.rooms.delete(roomId);
      throw error;
    }
    room.members.set(member.peer.id, member);
    member.send({
      type: "welcome",
      self: member.peer,
      peers: this.peers(room, member.peer.id),
      shapes: [...room.shapes.values()],
    });
    this.sendPresence(room);
  }

  handle(roomId: number, peerId: string, message: ClientMessage): void {
    const room = this.rooms.get(roomId);
    const member = room?.members.get(peerId);
    if (!room || !member) return;
    const from = member.peer;

    switch (message.type) {
      case "shape:add": {
        const { shape } = message;
        if (!isShape(shape)) return;
        if (!room.shapes.has(shape.id) && room.shapes.size >= MAX_SHAPES) return;
        room.shapes.set(shape.id, shape);
        this.write(room, () => this.store.add(roomId, shape));
        this.broadcast(room, { type: "shape:add", shape }, peerId);
        return;
      }
      case "shape:remove": {
        const { id } = message;
        if (typeof id !== "string" || !room.shapes.delete(id)) return;
        this.write(room, () => this.store.remove(roomId, id));
        this.broadcast(room, { type: "shape:remove", id }, peerId);
        return;
      }
      case "cursor":
        if (!Number.isFinite(message.x) || !Number.isFinite(message.y)) return;
        this.broadcast(room, { type: "cursor", from, x: message.x, y: message.y }, peerId);
        return;
      case "call:join":
        room.inCall.add(peerId);
        for (const id of room.inCall) {
          if (id !== peerId) room.members.get(id)?.send({ type: "call:join", from });
        }
        return;
      case "call:leave":
        if (room.inCall.delete(peerId)) this.broadcast(room, { type: "call:leave", from }, peerId);
        return;
      case "signal":
        room.members.get(message.to)?.send({ type: "signal", from, data: message.data });
        return;
    }
  }

  async leave(roomId: number, peerId: string): Promise<void> {
    const room = this.rooms.get(roomId);
    const member = room?.members.get(peerId);
    if (!room || !member) return;
    room.members.delete(peerId);
    if (room.inCall.delete(peerId)) this.broadcast(room, { type: "call:leave", from: member.peer });
    this.sendPresence(room);
    if (room.members.size === 0) {
      await room.writes;
      // Someone may have joined while the writes finished.
      if (room.members.size === 0 && this.rooms.get(roomId) === room) this.rooms.delete(roomId);
    }
  }

  private write(room: LiveRoom, task: () => Promise<void>) {
    room.writes = room.writes.then(task).catch((error) => console.error("Failed to save shape", error));
  }

  private peers(room: LiveRoom, except: string): Peer[] {
    return [...room.members.values()].map((m) => m.peer).filter((p) => p.id !== except);
  }

  private sendPresence(room: LiveRoom) {
    for (const member of room.members.values()) {
      member.send({ type: "presence", peers: this.peers(room, member.peer.id) });
    }
  }

  private broadcast(room: LiveRoom, message: ServerMessage, except?: string) {
    for (const [id, member] of room.members) {
      if (id !== except) member.send(message);
    }
  }
}
