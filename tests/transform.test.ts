import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { iceServers } from "@/lib/ice";
import { applyOp, invertOp } from "@/lib/ops";
import { isShape, type Shape } from "@/lib/shapes";
import { fitShape, getBounds, handleAt, moveShape, resizeBounds } from "@/lib/transform";

const base = { strokeColor: "#ffffff", strokeWidth: 2, fillColor: "transparent" };
const shapes: Shape[] = [
  { ...base, id: "r", type: "rect", x: 10, y: 10, width: 20, height: 10 },
  { ...base, id: "e", type: "ellipse", cx: 20, cy: 15, rx: 10, ry: 5 },
  { ...base, id: "d", type: "diamond", x: 10, y: 10, width: 20, height: 10 },
  { ...base, id: "l", type: "line", x1: 30, y1: 20, x2: 10, y2: 10 },
  { ...base, id: "a", type: "arrow", x1: 10, y1: 10, x2: 30, y2: 10 },
  { ...base, id: "t", type: "text", x: 10, y: 30, text: "hello", fontSize: 20 },
  { ...base, id: "f", type: "freehand", points: [{ x: 10, y: 10 }, { x: 30, y: 20 }] },
];

describe("select, move and resize", () => {
  it("moves every shape type by the drag distance", () => {
    for (const shape of shapes) {
      const before = getBounds(shape);
      const moved = moveShape(shape, 5, -3);
      expect(getBounds(moved)).toEqual({ ...before, x: before.x + 5, y: before.y - 3 });
      expect(isShape(moved)).toBe(true);
    }
  });

  it("resizes from a corner while the opposite corner stays put", () => {
    const from = getBounds(shapes[0]);
    expect(handleAt({ x: 31, y: 19 }, from, 4)).toBe("se");
    expect(fitShape(shapes[0], from, resizeBounds(from, "se", 20, 10))).toMatchObject({ x: 10, y: 10, width: 40, height: 20 });
    expect(resizeBounds(from, "nw", 100, 100)).toEqual({ x: 26, y: 16, width: 4, height: 4 });
    for (const shape of shapes) {
      const box = getBounds(shape);
      expect(isShape(fitShape(shape, box, resizeBounds(box, "se", 10, 10)))).toBe(true);
    }
  });

  it("keeps drawing order on update and restores the old shape on undo", () => {
    const after = moveShape(shapes[0], 5, 5);
    const op = { kind: "update", shape: after, before: shapes[0] } as const;
    const updated = applyOp([shapes[0], shapes[1]], op);
    expect(updated).toEqual([after, shapes[1]]);
    expect(applyOp(updated, invertOp(op))).toEqual([shapes[0], shapes[1]]);
  });
});

describe("TURN configuration", () => {
  it("offers STUN only unless a relay is fully configured", () => {
    expect(iceServers({})).toHaveLength(2);
    expect(iceServers({ TURN_URLS: "turn:relay.test:3478" })).toHaveLength(2);
  });

  it("issues expiring credentials from a shared secret", () => {
    const relay = iceServers({ TURN_URLS: "turn:a.test:3478, turns:a.test:5349", TURN_SECRET: "k" }, 0)[2];
    expect(relay.urls).toEqual(["turn:a.test:3478", "turns:a.test:5349"]);
    expect(relay.username).toBe("21600:drawli");
    expect(relay.credential).toBe(createHmac("sha1", "k").update("21600:drawli").digest("base64"));
  });
});
