import type { Shape } from "./shapes";

export type ShapeOp =
  | { kind: "add" | "remove"; shape: Shape }
  | { kind: "update"; shape: Shape; before: Shape };

/** Replacing a shape that already exists keeps its place in the drawing order. */
export function applyOp(shapes: Shape[], op: ShapeOp): Shape[] {
  if (op.kind === "remove") return shapes.filter((s) => s.id !== op.shape.id);
  return shapes.some((s) => s.id === op.shape.id)
    ? shapes.map((s) => (s.id === op.shape.id ? op.shape : s))
    : [...shapes, op.shape];
}

export function invertOp(op: ShapeOp): ShapeOp {
  if (op.kind === "update") return { kind: "update", shape: op.before, before: op.shape };
  return { kind: op.kind === "add" ? "remove" : "add", shape: op.shape };
}
