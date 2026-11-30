"use client";

import React, { useRef, useEffect, useState, useCallback } from 'react';
import Toolbar, { ToolType } from './Toolbar';
import GridBackground from './GridBackground';
import ExportDialog from './ExportDialog';
import ShareDialog from './ShareDialog';
import RemoteCursors, { RemoteCursor } from './RemoteCursors';
import VideoCall from './VideoCall';
import { useRoomSocket, type ConnectionStatus } from '@/hooks/useRoomSocket';
import { useShapeHistory } from '@/hooks/useShapeHistory';
import toast from 'react-hot-toast';
import { applyOp, type ShapeOp } from '@/lib/ops';
import { fitShape, getBounds, handleAt, handlePoints, moveShape, resizeBounds, type Handle } from '@/lib/transform';
import type { ClientMessage, ServerMessage } from '@/lib/protocol';
import { isPointInShape, toSvg, type Point, type Shape, type TextShape } from '@/lib/shapes';

export type {
    Point, Shape, ShapeBase, RectShape, EllipseShape, DiamondShape, LineShape, ArrowShape, TextShape, FreehandShape,
} from '@/lib/shapes';

interface CanvasEngineProps {
    /** Room slug. When set, the canvas is shared live. */
    roomId?: string;
    onSessionChange?: (session: { status: ConnectionStatus; peerCount: number }) => void;
}

// Draw a single shape
function drawShape(ctx: CanvasRenderingContext2D, shape: Shape) {
    ctx.strokeStyle = shape.strokeColor;
    ctx.lineWidth = shape.strokeWidth;
    ctx.fillStyle = shape.fillColor === 'transparent' ? 'transparent' : shape.fillColor;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    switch (shape.type) {
        case 'rect':
            ctx.beginPath();
            ctx.rect(shape.x, shape.y, shape.width, shape.height);
            if (shape.fillColor !== 'transparent') ctx.fill();
            ctx.stroke();
            break;

        case 'ellipse':
            ctx.beginPath();
            ctx.ellipse(shape.cx, shape.cy, shape.rx, shape.ry, 0, 0, Math.PI * 2);
            if (shape.fillColor !== 'transparent') ctx.fill();
            ctx.stroke();
            break;

        case 'diamond': {
            const cx = shape.x + shape.width / 2;
            const cy = shape.y + shape.height / 2;
            ctx.beginPath();
            ctx.moveTo(cx, shape.y);
            ctx.lineTo(shape.x + shape.width, cy);
            ctx.lineTo(cx, shape.y + shape.height);
            ctx.lineTo(shape.x, cy);
            ctx.closePath();
            if (shape.fillColor !== 'transparent') ctx.fill();
            ctx.stroke();
            break;
        }

        case 'line':
            ctx.beginPath();
            ctx.moveTo(shape.x1, shape.y1);
            ctx.lineTo(shape.x2, shape.y2);
            ctx.stroke();
            break;

        case 'arrow': {
            // Draw line
            ctx.beginPath();
            ctx.moveTo(shape.x1, shape.y1);
            ctx.lineTo(shape.x2, shape.y2);
            ctx.stroke();

            // Draw arrowhead
            const angle = Math.atan2(shape.y2 - shape.y1, shape.x2 - shape.x1);
            const headLen = 15;
            ctx.beginPath();
            ctx.moveTo(shape.x2, shape.y2);
            ctx.lineTo(
                shape.x2 - headLen * Math.cos(angle - Math.PI / 6),
                shape.y2 - headLen * Math.sin(angle - Math.PI / 6)
            );
            ctx.moveTo(shape.x2, shape.y2);
            ctx.lineTo(
                shape.x2 - headLen * Math.cos(angle + Math.PI / 6),
                shape.y2 - headLen * Math.sin(angle + Math.PI / 6)
            );
            ctx.stroke();
            break;
        }

        case 'text':
            ctx.font = `${shape.fontSize}px Inter, sans-serif`;
            ctx.fillStyle = shape.strokeColor;
            ctx.fillText(shape.text, shape.x, shape.y);
            break;

        case 'freehand':
            if (shape.points.length < 2) return;
            ctx.beginPath();
            ctx.moveTo(shape.points[0].x, shape.points[0].y);
            for (let i = 1; i < shape.points.length; i++) {
                ctx.lineTo(shape.points[i].x, shape.points[i].y);
            }
            ctx.stroke();
            break;
    }
}

interface Drag {
    handle: Handle | null; // null moves the shape
    origin: Point;
    before: Shape;
    shape: Shape;
}

function drawSelection(ctx: CanvasRenderingContext2D, shape: Shape, zoom: number) {
    const bounds = getBounds(shape);
    ctx.save();
    ctx.strokeStyle = '#22d3ee';
    ctx.fillStyle = '#0d1117';
    ctx.lineWidth = 1 / zoom;
    ctx.setLineDash([6 / zoom, 4 / zoom]);
    ctx.strokeRect(bounds.x, bounds.y, bounds.width, bounds.height);
    ctx.setLineDash([]);
    const size = 8 / zoom;
    for (const p of Object.values(handlePoints(bounds))) {
        ctx.fillRect(p.x - size / 2, p.y - size / 2, size, size);
        ctx.strokeRect(p.x - size / 2, p.y - size / 2, size, size);
    }
    ctx.restore();
}

export default function CanvasEngine({ roomId, onSessionChange }: CanvasEngineProps) {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const containerRef = useRef<HTMLDivElement>(null);

    // Tool state
    const [activeTool, setActiveTool] = useState<ToolType>('select');
    const [strokeColor, setStrokeColor] = useState('#ffffff');
    const [fillColor, setFillColor] = useState('transparent');
    const [strokeWidth, setStrokeWidth] = useState(2);

    // Canvas state
    const [selectedShapeId, setSelectedShapeId] = useState<string | null>(null);
    const [drag, setDrag] = useState<Drag | null>(null);

    // Viewport state
    const [zoom, setZoom] = useState(1);
    const [pan, setPan] = useState<Point>({ x: 0, y: 0 });

    // Drawing state
    const [isDrawing, setIsDrawing] = useState(false);
    const [startPoint, setStartPoint] = useState<Point | null>(null);
    const [currentShape, setCurrentShape] = useState<Shape | null>(null);
    const [freehandPoints, setFreehandPoints] = useState<Point[]>([]);

    // Dialog state
    const [showExportDialog, setShowExportDialog] = useState(false);
    const [showShareDialog, setShowShareDialog] = useState(false);
    const [showVideoCall, setShowVideoCall] = useState(true);

    // Text input state
    const [textInput, setTextInput] = useState('');
    const [textPosition, setTextPosition] = useState<Point | null>(null);

    // Collaboration state
    const [remoteCursors, setRemoteCursors] = useState<Map<string, RemoteCursor>>(new Map());
    const lastCursorUpdate = useRef<number>(0);

    // Connect to the room and keep the canvas in step with other users
    const sendRef = useRef<(message: ClientMessage) => void>(() => {});
    const publish = useCallback((op: ShapeOp) => {
        // An update is sent as an add with the same id, which replaces the shape.
        sendRef.current(op.kind === 'remove'
            ? { type: 'shape:remove', id: op.shape.id }
            : { type: 'shape:add', shape: op.shape });
    }, []);
    const { shapes, setShapes, commit, undo, redo, canUndo, canRedo } = useShapeHistory(publish);
    const shapesRef = useRef<Shape[]>([]);
    const joinedRoom = useRef<string | undefined>(undefined);

    useEffect(() => {
        shapesRef.current = shapes;
    }, [shapes]);

    const handleServerMessage = useCallback((message: ServerMessage, queued: ClientMessage[]) => {
        if (message.type === 'welcome') {
            const next = new Map(message.shapes.map(shape => [shape.id, shape]));
            // First connection to this room: share what is already on this canvas.
            if (joinedRoom.current !== roomId) {
                joinedRoom.current = roomId;
                for (const shape of shapesRef.current) {
                    if (!next.has(shape.id)) {
                        next.set(shape.id, shape);
                        sendRef.current({ type: 'shape:add', shape });
                    }
                }
            }
            for (const item of queued) {
                if (item.type === 'shape:add') next.set(item.shape.id, item.shape);
                if (item.type === 'shape:remove') next.delete(item.id);
            }
            setShapes([...next.values()]);
        } else if (message.type === 'shape:add') {
            setShapes(prev => applyOp(prev, { kind: 'add', shape: message.shape }));
        } else if (message.type === 'shape:remove') {
            setShapes(prev => prev.filter(s => s.id !== message.id));
        } else if (message.type === 'cursor') {
            setRemoteCursors(prev => new Map(prev).set(message.from.id, {
                userId: message.from.id,
                userName: message.from.name,
                color: message.from.color,
                x: message.x,
                y: message.y,
                lastUpdate: Date.now(),
            }));
        } else if (message.type === 'presence') {
            const present = new Set(message.peers.map(p => p.id));
            setRemoteCursors(prev => new Map([...prev].filter(([id]) => present.has(id))));
        }
    }, [roomId, setShapes]);

    const { status, self, peers, send, subscribe } = useRoomSocket(roomId, handleServerMessage);

    useEffect(() => {
        sendRef.current = send;
    }, [send]);

    useEffect(() => {
        onSessionChange?.({ status, peerCount: peers.length });
    }, [status, peers.length, onSessionChange]);

    useEffect(() => {
        if (!roomId) joinedRoom.current = undefined;
    }, [roomId]);

    // Clean up stale cursors periodically
    useEffect(() => {
        const interval = setInterval(() => {
            setRemoteCursors(prev => {
                const now = Date.now();
                const updated = new Map(prev);
                updated.forEach((cursor, id) => {
                    if (now - cursor.lastUpdate > 5000) {
                        updated.delete(id);
                    }
                });
                return updated;
            });
        }, 1000);

        return () => clearInterval(interval);
    }, []);

    // Generate unique ID
    const generateId = () => `shape_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

    // Convert screen coordinates to canvas coordinates
    const screenToCanvas = useCallback((screenX: number, screenY: number): Point => {
        return {
            x: (screenX - pan.x) / zoom,
            y: (screenY - pan.y) / zoom,
        };
    }, [pan, zoom]);

    // Zoom controls
    const handleZoomIn = () => setZoom(Math.min(zoom * 1.2, 5));
    const handleZoomOut = () => setZoom(Math.max(zoom / 1.2, 0.1));
    const handleZoomReset = () => {
        setZoom(1);
        setPan({ x: 0, y: 0 });
    };

    // Mouse, pen and touch all arrive as pointer events
    const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
        // Ignore extra fingers and secondary mouse buttons.
        if (!e.isPrimary || e.button > 0) return;
        const rect = canvasRef.current?.getBoundingClientRect();
        if (!rect) return;

        const screenX = e.clientX - rect.left;
        const screenY = e.clientY - rect.top;
        const canvasPoint = screenToCanvas(screenX, screenY);

        // Keep receiving the stroke when the finger or mouse leaves the canvas.
        if (activeTool !== 'text') e.currentTarget.setPointerCapture(e.pointerId);

        if (activeTool === 'hand') {
            setIsDrawing(true);
            setStartPoint({ x: e.clientX, y: e.clientY });
            return;
        }

        if (activeTool === 'text') {
            // Keep focus on the text box that is about to appear.
            e.preventDefault();
            setTextPosition(canvasPoint);
            return;
        }

        if (activeTool === 'select') {
            const radius = (e.pointerType === 'touch' ? 20 : 8) / zoom;
            const current = shapes.find(s => s.id === selectedShapeId);
            const handle = current ? handleAt(canvasPoint, getBounds(current), radius) : null;
            const target = handle ? current : shapes.findLast(s => isPointInShape(canvasPoint, s, radius));
            setSelectedShapeId(target?.id ?? null);
            if (target) setDrag({ handle, origin: canvasPoint, before: target, shape: target });
            return;
        }

        if (activeTool === 'eraser') {
            // Find and remove shape at point
            const shapeToRemove = shapes.findLast(shape =>
                isPointInShape(canvasPoint, shape, 6 / zoom)
            );
            if (shapeToRemove) {
                commit({ kind: 'remove', shape: shapeToRemove });
            }
            return;
        }

        setIsDrawing(true);
        setStartPoint(canvasPoint);

        if (activeTool === 'pen') {
            setFreehandPoints([canvasPoint]);
        }
    };

    // Where the dragged shape belongs for this pointer position
    const draggedShape = ({ before, origin, handle }: Drag, e: React.PointerEvent): Shape => {
        const rect = canvasRef.current?.getBoundingClientRect();
        if (!rect) return before;
        const point = screenToCanvas(e.clientX - rect.left, e.clientY - rect.top);
        const dx = point.x - origin.x;
        const dy = point.y - origin.y;
        if (!dx && !dy) return before;
        const from = getBounds(before);
        return handle
            ? fitShape(before, from, resizeBounds(from, handle, dx, dy))
            : moveShape(before, dx, dy);
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
        if (!e.isPrimary) return;

        if (drag) {
            setDrag({ ...drag, shape: draggedShape(drag, e) });
            return;
        }

        if (!isDrawing || !startPoint) return;

        const rect = canvasRef.current?.getBoundingClientRect();
        if (!rect) return;

        const screenX = e.clientX - rect.left;
        const screenY = e.clientY - rect.top;

        if (activeTool === 'hand') {
            const dx = e.clientX - startPoint.x;
            const dy = e.clientY - startPoint.y;
            setPan({ x: pan.x + dx, y: pan.y + dy });
            setStartPoint({ x: e.clientX, y: e.clientY });
            return;
        }

        const canvasPoint = screenToCanvas(screenX, screenY);

        if (activeTool === 'pen') {
            setFreehandPoints([...freehandPoints, canvasPoint]);
            setCurrentShape({
                id: 'temp',
                type: 'freehand',
                points: [...freehandPoints, canvasPoint],
                strokeColor,
                strokeWidth,
                fillColor: 'transparent',
            });
            return;
        }

        // Create preview shape
        const baseShape = {
            id: 'temp',
            strokeColor,
            strokeWidth,
            fillColor,
        };

        let previewShape: Shape | null = null;

        switch (activeTool) {
            case 'rect':
                previewShape = {
                    ...baseShape,
                    type: 'rect',
                    x: Math.min(startPoint.x, canvasPoint.x),
                    y: Math.min(startPoint.y, canvasPoint.y),
                    width: Math.abs(canvasPoint.x - startPoint.x),
                    height: Math.abs(canvasPoint.y - startPoint.y),
                };
                break;
            case 'circle':
                previewShape = {
                    ...baseShape,
                    type: 'ellipse',
                    cx: (startPoint.x + canvasPoint.x) / 2,
                    cy: (startPoint.y + canvasPoint.y) / 2,
                    rx: Math.abs(canvasPoint.x - startPoint.x) / 2,
                    ry: Math.abs(canvasPoint.y - startPoint.y) / 2,
                };
                break;
            case 'diamond':
                previewShape = {
                    ...baseShape,
                    type: 'diamond',
                    x: Math.min(startPoint.x, canvasPoint.x),
                    y: Math.min(startPoint.y, canvasPoint.y),
                    width: Math.abs(canvasPoint.x - startPoint.x),
                    height: Math.abs(canvasPoint.y - startPoint.y),
                };
                break;
            case 'line':
                previewShape = {
                    ...baseShape,
                    type: 'line',
                    x1: startPoint.x,
                    y1: startPoint.y,
                    x2: canvasPoint.x,
                    y2: canvasPoint.y,
                };
                break;
            case 'arrow':
                previewShape = {
                    ...baseShape,
                    type: 'arrow',
                    x1: startPoint.x,
                    y1: startPoint.y,
                    x2: canvasPoint.x,
                    y2: canvasPoint.y,
                };
                break;
        }

        setCurrentShape(previewShape);
    };

    const handlePointerUp = (e: React.PointerEvent) => {
        if (!e.isPrimary) return;
        if (drag) {
            // Read the release point itself; the last move may not have rendered yet.
            const shape = draggedShape(drag, e);
            // Skip the change if a collaborator erased the shape during the drag.
            const stillThere = shapes.some(s => s.id === drag.before.id);
            if (stillThere && shape !== drag.before) {
                commit({ kind: 'update', shape, before: drag.before });
            }
            setDrag(null);
            return;
        }
        if (!isDrawing) return;

        if (currentShape && currentShape.id === 'temp') {
            commit({ kind: 'add', shape: { ...currentShape, id: generateId() } });
        }

        setIsDrawing(false);
        setStartPoint(null);
        setCurrentShape(null);
        setFreehandPoints([]);
    };

    // The system took the gesture away, so drop the unfinished change
    const handlePointerCancel = () => {
        setDrag(null);
        setIsDrawing(false);
        setStartPoint(null);
        setCurrentShape(null);
        setFreehandPoints([]);
    };

    // Handle keyboard shortcuts
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            // Typing in a field must not switch tools.
            if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

            // Tool shortcuts
            if (!e.ctrlKey && !e.metaKey) {
                switch (e.key.toLowerCase()) {
                    case 'v': setActiveTool('select'); break;
                    case 'h': setActiveTool('hand'); break;
                    case 'r': setActiveTool('rect'); break;
                    case 'o': setActiveTool('circle'); break;
                    case 'd': setActiveTool('diamond'); break;
                    case 'l': setActiveTool('line'); break;
                    case 'a': setActiveTool('arrow'); break;
                    case 't': setActiveTool('text'); break;
                    case 'p': setActiveTool('pen'); break;
                    case 'e': setActiveTool('eraser'); break;
                }
            }

            // Undo/Redo
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
                e.preventDefault();
                if (e.shiftKey) {
                    redo();
                } else {
                    undo();
                }
            }

            // Delete selected
            if (e.key === 'Delete' || e.key === 'Backspace') {
                const selected = shapes.find(s => s.id === selectedShapeId);
                if (selected) {
                    commit({ kind: 'remove', shape: selected });
                    setSelectedShapeId(null);
                }
            }

            // Export
            if ((e.ctrlKey || e.metaKey) && e.key === 'e') {
                e.preventDefault();
                setShowExportDialog(true);
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [undo, redo, selectedShapeId, shapes, commit]);

    // Handle wheel for zoom
    useEffect(() => {
        const handleWheel = (e: WheelEvent) => {
            if (e.ctrlKey || e.metaKey) {
                e.preventDefault();
                const delta = e.deltaY > 0 ? 0.9 : 1.1;
                setZoom(Math.max(0.1, Math.min(5, zoom * delta)));
            }
        };

        const container = containerRef.current;
        if (container) {
            container.addEventListener('wheel', handleWheel, { passive: false });
        }

        return () => {
            if (container) {
                container.removeEventListener('wheel', handleWheel);
            }
        };
    }, [zoom]);

    // Draw on canvas
    useEffect(() => {
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext('2d');
        if (!canvas || !ctx) return;

        // Set canvas size
        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;

        // Clear canvas
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        // Apply transformations
        ctx.save();
        ctx.translate(pan.x, pan.y);
        ctx.scale(zoom, zoom);

        // Draw all shapes
        [...shapes, currentShape].filter(Boolean).forEach((shape) => {
            if (!shape) return;
            drawShape(ctx, drag && shape.id === drag.shape.id ? drag.shape : shape);
        });

        const selected = activeTool === 'select' ? drag?.shape ?? shapes.find(s => s.id === selectedShapeId) : undefined;
        if (selected) drawSelection(ctx, selected, zoom);

        ctx.restore();
    }, [shapes, currentShape, pan, zoom, drag, selectedShapeId, activeTool]);

    // Export canvas to image
    const handleExport = (format: 'png' | 'svg', transparent: boolean) => {
        const canvas = canvasRef.current;
        if (!canvas) return;

        if (format === 'svg') {
            const svg = toSvg(shapes, {
                width: canvas.width,
                height: canvas.height,
                zoom,
                pan,
                background: transparent ? null : '#0d1117',
            });
            const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
            const anchor = document.createElement('a');
            anchor.download = 'drawli-canvas.svg';
            anchor.href = url;
            anchor.click();
            URL.revokeObjectURL(url);
            return;
        }

        const exportCanvas = renderImage(transparent);
        if (!exportCanvas) return;

        // Download
        const link = document.createElement('a');
        link.download = `drawli-canvas.${format}`;
        link.href = exportCanvas.toDataURL(`image/${format}`);
        link.click();
    };

    // The drawing without the selection box, on its own canvas
    const renderImage = (transparent: boolean) => {
        const canvas = canvasRef.current;
        if (!canvas) return null;
        const exportCanvas = document.createElement('canvas');
        exportCanvas.width = canvas.width;
        exportCanvas.height = canvas.height;
        const exportCtx = exportCanvas.getContext('2d');
        if (!exportCtx) return null;

        // Fill background if not transparent
        if (!transparent) {
            exportCtx.fillStyle = '#0d1117';
            exportCtx.fillRect(0, 0, exportCanvas.width, exportCanvas.height);
        }

        // Draw shapes
        exportCtx.save();
        exportCtx.translate(pan.x, pan.y);
        exportCtx.scale(zoom, zoom);
        shapes.forEach(shape => drawShape(exportCtx, shape));
        exportCtx.restore();
        return exportCanvas;
    };

    const handleCopyImage = async (transparent: boolean): Promise<boolean> => {
        try {
            const image = renderImage(transparent);
            if (!image) return false;
            // Passing a promise keeps the click's permission in Safari.
            const png = new Promise<Blob>((resolve, reject) =>
                image.toBlob(blob => (blob ? resolve(blob) : reject(new Error('No image'))), 'image/png'));
            await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
            return true;
        } catch (error) {
            console.error('Copy failed', error);
            toast.error('Could not copy the image. Use Download instead.');
            return false;
        }
    };

    // Get cursor style based on active tool
    const getCursor = () => {
        switch (activeTool) {
            case 'select': return 'default';
            case 'hand': return isDrawing ? 'grabbing' : 'grab';
            case 'text': return 'text';
            case 'eraser': return 'crosshair';
            default: return 'crosshair';
        }
    };

    return (
        <div ref={containerRef} className="canvas-container" style={{ cursor: getCursor() }}>
            <GridBackground zoom={zoom} pan={pan} />

            <canvas
                ref={canvasRef}
                onPointerDown={handlePointerDown}
                // Keep focus on the text box that is about to appear.
                onMouseDown={(e) => { if (activeTool === 'text') e.preventDefault(); }}
                onPointerMove={(e) => {
                    handlePointerMove(e);
                    // Send cursor position (throttled to 30fps)
                    if (roomId) {
                        const now = Date.now();
                        if (now - lastCursorUpdate.current > 33) {
                            lastCursorUpdate.current = now;
                            const rect = canvasRef.current?.getBoundingClientRect();
                            if (rect) {
                                const point = screenToCanvas(e.clientX - rect.left, e.clientY - rect.top);
                                send({ type: 'cursor', x: point.x, y: point.y });
                            }
                        }
                    }
                }}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerCancel}
                className="absolute inset-0 touch-none"
            />

            <Toolbar
                activeTool={activeTool}
                onToolChange={setActiveTool}
                strokeColor={strokeColor}
                onStrokeColorChange={setStrokeColor}
                fillColor={fillColor}
                onFillColorChange={setFillColor}
                strokeWidth={strokeWidth}
                onStrokeWidthChange={setStrokeWidth}
                canUndo={canUndo}
                canRedo={canRedo}
                onUndo={undo}
                onRedo={redo}
                onExport={() => setShowExportDialog(true)}
                onShare={() => setShowShareDialog(true)}
                zoom={zoom}
                onZoomIn={handleZoomIn}
                onZoomOut={handleZoomOut}
                onZoomReset={handleZoomReset}
            />

            {/* Text Input */}
            {textPosition && activeTool === 'text' && (
                <input
                    type="text"
                    autoFocus
                    className="absolute input"
                    style={{
                        left: textPosition.x * zoom + pan.x,
                        top: textPosition.y * zoom + pan.y - 15,
                        minWidth: 200,
                    }}
                    value={textInput}
                    onChange={(e) => setTextInput(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === 'Enter' && textInput) {
                            const newShape: TextShape = {
                                id: generateId(),
                                type: 'text',
                                x: textPosition.x,
                                y: textPosition.y,
                                text: textInput,
                                fontSize: 24,
                                strokeColor,
                                strokeWidth: 1,
                                fillColor: 'transparent',
                            };
                            commit({ kind: 'add', shape: newShape });
                            setTextInput('');
                            setTextPosition(null);
                        }
                        if (e.key === 'Escape') {
                            setTextInput('');
                            setTextPosition(null);
                        }
                    }}
                    onBlur={() => {
                        setTextInput('');
                        setTextPosition(null);
                    }}
                />
            )}

            {/* Dialogs */}
            {showExportDialog && (
                <ExportDialog
                    onClose={() => setShowExportDialog(false)}
                    onExport={handleExport}
                    onCopy={handleCopyImage}
                />
            )}

            {showShareDialog && (
                <ShareDialog
                    roomId={roomId}
                    onClose={() => setShowShareDialog(false)}
                />
            )}

            {/* Remote Cursors */}
            <RemoteCursors cursors={remoteCursors} zoom={zoom} pan={pan} />

            {/* Video Call */}
            {roomId && self && status === 'connected' && showVideoCall && (
                <VideoCall
                    key={self.id}
                    send={send}
                    subscribe={subscribe}
                    self={self}
                    onClose={() => setShowVideoCall(false)}
                />
            )}
        </div>
    );
}
