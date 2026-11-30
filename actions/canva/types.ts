export interface XYType {
     x1: number;
     y1: number;
     x2: number;
     y2: number;
}

export type Shape = {
     type: SelectShapeType.Rect;
     x: number,
     y: number,
     width: number,
     height: number;
} | {
     type: SelectShapeType.Circle;
     y: number;
     x: number;
     radiusX: number;
     radiusY: number;
} | {
     type: SelectShapeType.Line;
     startX: number;
     startY: number;
     EndX: number;
     EndY: number
} | {
     type: SelectShapeType.Text;
     startX: number;
     startY: number;
     text: string;
     size: string;
     style: string;
} | {
     type: SelectShapeType.Pen;
     XY: XYType[];
}

export enum SelectShapeType {
     Rect = 'rect',
     Circle = 'circle',
     Line = 'line',
     Text = 'text',
     Pen = 'pen'
}
