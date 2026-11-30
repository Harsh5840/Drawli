import type { Point, Shape } from "./shapes";

export interface Bounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type Handle = "nw" | "ne" | "sw" | "se";

const fromPoints = (points: Point[]): Bounds => {
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
};

export function getBounds(shape: Shape): Bounds {
  switch (shape.type) {
    case "rect":
    case "diamond":
      return { x: shape.x, y: shape.y, width: shape.width, height: shape.height };
    case "ellipse":
      return { x: shape.cx - shape.rx, y: shape.cy - shape.ry, width: shape.rx * 2, height: shape.ry * 2 };
    case "line":
    case "arrow":
      return fromPoints([{ x: shape.x1, y: shape.y1 }, { x: shape.x2, y: shape.y2 }]);
    case "text":
      return {
        x: shape.x,
        y: shape.y - shape.fontSize,
        width: shape.text.length * shape.fontSize * 0.6,
        height: shape.fontSize * 1.25,
      };
    case "freehand":
      return fromPoints(shape.points);
  }
}

/** Maps a shape from one bounding box to another. Used for both moving and resizing. */
export function fitShape(shape: Shape, from: Bounds, to: Bounds): Shape {
  const sx = from.width ? to.width / from.width : 1;
  const sy = from.height ? to.height / from.height : 1;
  const px = (x: number) => to.x + (x - from.x) * sx;
  const py = (y: number) => to.y + (y - from.y) * sy;
  switch (shape.type) {
    case "rect":
    case "diamond":
      return { ...shape, x: px(shape.x), y: py(shape.y), width: shape.width * sx, height: shape.height * sy };
    case "ellipse":
      return { ...shape, cx: px(shape.cx), cy: py(shape.cy), rx: shape.rx * sx, ry: shape.ry * sy };
    case "line":
    case "arrow":
      return { ...shape, x1: px(shape.x1), y1: py(shape.y1), x2: px(shape.x2), y2: py(shape.y2) };
    case "text": {
      // Text keeps its proportions, so the height decides the size.
      const fontSize = Math.max(8, shape.fontSize * sy);
      return { ...shape, x: to.x, y: to.y + fontSize, fontSize };
    }
    case "freehand":
      return { ...shape, points: shape.points.map((p) => ({ x: px(p.x), y: py(p.y) })) };
  }
}

export function moveShape(shape: Shape, dx: number, dy: number): Shape {
  const from = getBounds(shape);
  return fitShape(shape, from, { ...from, x: from.x + dx, y: from.y + dy });
}

export function handlePoints(b: Bounds): Record<Handle, Point> {
  return {
    nw: { x: b.x, y: b.y },
    ne: { x: b.x + b.width, y: b.y },
    sw: { x: b.x, y: b.y + b.height },
    se: { x: b.x + b.width, y: b.y + b.height },
  };
}

export function handleAt(point: Point, bounds: Bounds, radius: number): Handle | null {
  const entries = Object.entries(handlePoints(bounds)) as [Handle, Point][];
  return entries.find(([, p]) => Math.abs(p.x - point.x) <= radius && Math.abs(p.y - point.y) <= radius)?.[0] ?? null;
}

/** The new box when one corner is dragged. The opposite corner stays put and the box never flips. */
export function resizeBounds(b: Bounds, handle: Handle, dx: number, dy: number): Bounds {
  const west = handle === "nw" || handle === "sw";
  const north = handle === "nw" || handle === "ne";
  const width = Math.max(b.width ? 4 : 0, b.width + (west ? -dx : dx));
  const height = Math.max(b.height ? 4 : 0, b.height + (north ? -dy : dy));
  return { x: west ? b.x + b.width - width : b.x, y: north ? b.y + b.height - height : b.y, width, height };
}
