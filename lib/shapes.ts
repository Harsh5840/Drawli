export interface Point {
  x: number;
  y: number;
}

export interface ShapeBase {
  id: string;
  strokeColor: string;
  strokeWidth: number;
  fillColor: string;
}

export interface RectShape extends ShapeBase { type: "rect"; x: number; y: number; width: number; height: number }
export interface EllipseShape extends ShapeBase { type: "ellipse"; cx: number; cy: number; rx: number; ry: number }
export interface DiamondShape extends ShapeBase { type: "diamond"; x: number; y: number; width: number; height: number }
export interface LineShape extends ShapeBase { type: "line"; x1: number; y1: number; x2: number; y2: number }
export interface ArrowShape extends ShapeBase { type: "arrow"; x1: number; y1: number; x2: number; y2: number }
export interface TextShape extends ShapeBase { type: "text"; x: number; y: number; text: string; fontSize: number }
export interface FreehandShape extends ShapeBase { type: "freehand"; points: Point[] }

export type Shape = RectShape | EllipseShape | DiamondShape | LineShape | ArrowShape | TextShape | FreehandShape;

const NUMERIC_FIELDS: Record<Shape["type"], string[]> = {
  rect: ["x", "y", "width", "height"],
  ellipse: ["cx", "cy", "rx", "ry"],
  diamond: ["x", "y", "width", "height"],
  line: ["x1", "y1", "x2", "y2"],
  arrow: ["x1", "y1", "x2", "y2"],
  text: ["x", "y", "fontSize"],
  freehand: [],
};

const COLOR = /^(transparent|#[0-9a-fA-F]{3,8})$/;

/** Checks data that arrives from other users before it is stored or drawn. */
export function isShape(value: unknown): value is Shape {
  if (typeof value !== "object" || value === null) return false;
  const shape = value as Record<string, unknown>;
  if (typeof shape.id !== "string" || !shape.id || shape.id.length > 80) return false;
  if (typeof shape.type !== "string" || !Object.hasOwn(NUMERIC_FIELDS, shape.type)) return false;
  if (typeof shape.strokeColor !== "string" || !COLOR.test(shape.strokeColor)) return false;
  if (typeof shape.fillColor !== "string" || !COLOR.test(shape.fillColor)) return false;
  if (!Number.isFinite(shape.strokeWidth)) return false;
  if (!NUMERIC_FIELDS[shape.type as Shape["type"]].every((field) => Number.isFinite(shape[field]))) return false;
  if (shape.type === "text") return typeof shape.text === "string" && shape.text.length <= 2000;
  if (shape.type === "freehand") {
    return (
      Array.isArray(shape.points) &&
      shape.points.length <= 20000 &&
      shape.points.every((p) => Number.isFinite(p?.x) && Number.isFinite(p?.y))
    );
  }
  return true;
}

function distanceToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = dx * dx + dy * dy;
  const t = length === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length));
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}

export function isPointInShape(point: Point, shape: Shape, tolerance = 6): boolean {
  switch (shape.type) {
    case "rect":
      return point.x >= shape.x && point.x <= shape.x + shape.width && point.y >= shape.y && point.y <= shape.y + shape.height;
    case "ellipse": {
      if (!shape.rx || !shape.ry) return false;
      const dx = (point.x - shape.cx) / shape.rx;
      const dy = (point.y - shape.cy) / shape.ry;
      return dx * dx + dy * dy <= 1;
    }
    case "diamond": {
      if (!shape.width || !shape.height) return false;
      const dx = Math.abs(point.x - (shape.x + shape.width / 2)) / (shape.width / 2);
      const dy = Math.abs(point.y - (shape.y + shape.height / 2)) / (shape.height / 2);
      return dx + dy <= 1;
    }
    case "line":
    case "arrow":
      return distanceToSegment(point, { x: shape.x1, y: shape.y1 }, { x: shape.x2, y: shape.y2 }) <= tolerance + shape.strokeWidth / 2;
    case "text":
      return (
        point.x >= shape.x &&
        point.x <= shape.x + shape.text.length * shape.fontSize * 0.6 &&
        point.y >= shape.y - shape.fontSize &&
        point.y <= shape.y + shape.fontSize * 0.25
      );
    case "freehand":
      return shape.points.some(
        (p, i) => i > 0 && distanceToSegment(point, shape.points[i - 1], p) <= tolerance + shape.strokeWidth / 2,
      );
  }
}

const escapeXml = (value: string) =>
  value.replace(/[<>&"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function toSvg(
  shapes: Shape[],
  view: { width: number; height: number; zoom: number; pan: Point; background: string | null },
): string {
  const body = shapes.map((s) => {
    const style = `stroke="${s.strokeColor}" stroke-width="${s.strokeWidth}" fill="${s.fillColor === "transparent" ? "none" : s.fillColor}" stroke-linecap="round" stroke-linejoin="round"`;
    switch (s.type) {
      case "rect":
        return `<rect x="${s.x}" y="${s.y}" width="${s.width}" height="${s.height}" ${style}/>`;
      case "ellipse":
        return `<ellipse cx="${s.cx}" cy="${s.cy}" rx="${s.rx}" ry="${s.ry}" ${style}/>`;
      case "diamond": {
        const cx = s.x + s.width / 2;
        const cy = s.y + s.height / 2;
        return `<polygon points="${cx},${s.y} ${s.x + s.width},${cy} ${cx},${s.y + s.height} ${s.x},${cy}" ${style}/>`;
      }
      case "line":
        return `<line x1="${s.x1}" y1="${s.y1}" x2="${s.x2}" y2="${s.y2}" ${style}/>`;
      case "arrow": {
        const angle = Math.atan2(s.y2 - s.y1, s.x2 - s.x1);
        const head = [-1, 1]
          .map((side) => `M${s.x2},${s.y2} L${s.x2 - 15 * Math.cos(angle + (side * Math.PI) / 6)},${s.y2 - 15 * Math.sin(angle + (side * Math.PI) / 6)}`)
          .join(" ");
        return `<path d="M${s.x1},${s.y1} L${s.x2},${s.y2} ${head}" ${style}/>`;
      }
      case "text":
        return `<text x="${s.x}" y="${s.y}" font-family="Inter, sans-serif" font-size="${s.fontSize}" fill="${s.strokeColor}">${escapeXml(s.text)}</text>`;
      case "freehand":
        return `<polyline points="${s.points.map((p) => `${p.x},${p.y}`).join(" ")}" ${style.replace(/fill="[^"]*"/, 'fill="none"')}/>`;
    }
  });
  const background = view.background ? `<rect width="100%" height="100%" fill="${view.background}"/>` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${view.width}" height="${view.height}">${background}<g transform="translate(${view.pan.x} ${view.pan.y}) scale(${view.zoom})">${body.join("")}</g></svg>`;
}
