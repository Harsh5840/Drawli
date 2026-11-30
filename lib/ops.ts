import type { Shape } from "./shapes";

export type ShapeOp = { kind: "add" | "remove"; shape: Shape };

export function applyOp(shapes: Shape[], op: ShapeOp): Shape[] {
  const others = shapes.filter((s) => s.id !== op.shape.id);
  return op.kind === "add" ? [...others, op.shape] : others;
}

export function invertOp(op: ShapeOp): ShapeOp {
  return { kind: op.kind === "add" ? "remove" : "add", shape: op.shape };
}
