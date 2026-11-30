import { describe, expect, it } from "vitest";
import { applyOp, invertOp } from "@/lib/ops";
import { isPointInShape, isShape, toSvg, type Shape } from "@/lib/shapes";

const base = { strokeColor: "#ffffff", strokeWidth: 2, fillColor: "transparent" };
const rect: Shape = { ...base, id: "r", type: "rect", x: 0, y: 0, width: 10, height: 10 };

describe("shapes", () => {
  it("accepts a valid shape and rejects unsafe input", () => {
    expect(isShape(rect)).toBe(true);
    expect(isShape({ ...rect, strokeColor: '"/><script>' })).toBe(false);
    expect(isShape({ ...rect, x: "0" })).toBe(false);
    expect(isShape({ ...rect, type: "constructor" })).toBe(false);
    expect(isShape(null)).toBe(false);
  });

  it("hits lines and freehand strokes so the eraser can remove them", () => {
    const line: Shape = { ...base, id: "l", type: "line", x1: 0, y1: 0, x2: 100, y2: 0 };
    const pen: Shape = { ...base, id: "f", type: "freehand", points: [{ x: 0, y: 0 }, { x: 0, y: 100 }] };
    expect(isPointInShape({ x: 50, y: 3 }, line)).toBe(true);
    expect(isPointInShape({ x: 50, y: 30 }, line)).toBe(false);
    expect(isPointInShape({ x: 2, y: 50 }, pen)).toBe(true);
  });

  it("exports real SVG with escaped text", () => {
    const text: Shape = { ...base, id: "t", type: "text", x: 1, y: 2, fontSize: 24, text: "<b>&" };
    const svg = toSvg([rect, text], { width: 100, height: 100, zoom: 1, pan: { x: 0, y: 0 }, background: null });
    expect(svg.startsWith("<svg")).toBe(true);
    expect(svg).toContain("<rect");
    expect(svg).not.toContain("<b>");
  });

  it("undoes an operation by applying its inverse", () => {
    const added = applyOp([], { kind: "add", shape: rect });
    expect(applyOp(added, invertOp({ kind: "add", shape: rect }))).toEqual([]);
  });
});
