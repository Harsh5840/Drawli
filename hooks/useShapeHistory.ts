"use client";

import { useCallback, useRef, useState } from "react";
import { applyOp, invertOp, type ShapeOp } from "@/lib/ops";
import type { Shape } from "@/lib/shapes";

/**
 * Shapes plus per-user undo and redo. History stores this user's own operations,
 * so undo never removes what a collaborator drew.
 */
export function useShapeHistory(publish: (op: ShapeOp) => void) {
  const [shapes, setShapes] = useState<Shape[]>([]);
  const undoStack = useRef<ShapeOp[]>([]);
  const redoStack = useRef<ShapeOp[]>([]);
  const [depth, setDepth] = useState({ undo: 0, redo: 0 });

  const sync = () => setDepth({ undo: undoStack.current.length, redo: redoStack.current.length });

  /** Applies a change from any source without recording it. */
  const apply = useCallback((op: ShapeOp) => setShapes((previous) => applyOp(previous, op)), []);

  const commit = useCallback(
    (op: ShapeOp) => {
      apply(op);
      publish(op);
      undoStack.current.push(op);
      redoStack.current = [];
      sync();
    },
    [apply, publish],
  );

  const step = useCallback(
    (from: typeof undoStack, to: typeof redoStack, invert: boolean) => {
      const op = from.current.pop();
      if (!op) return;
      const effective = invert ? invertOp(op) : op;
      apply(effective);
      publish(effective);
      to.current.push(op);
      sync();
    },
    [apply, publish],
  );

  const undo = useCallback(() => step(undoStack, redoStack, true), [step]);
  const redo = useCallback(() => step(redoStack, undoStack, false), [step]);

  return { shapes, setShapes, apply, commit, undo, redo, canUndo: depth.undo > 0, canRedo: depth.redo > 0 };
}
