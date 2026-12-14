import { useRef, useState } from 'react';
import type { MouseEvent as ReactMouseEvent } from 'react';
import {
  Copy,
  FileText,
  FlipHorizontal,
  Grid,
  Maximize2,
  Minus,
  MousePointer,
  Plus,
  Redo2,
  RotateCw,
  Ruler,
  Trash2,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  BodyMeasurements,
  FabricItem,
  PatternParameters,
  PatternPiece2D,
  Point2D,
} from '../types/tailor';
import {
  computeMasterSloperBreakdown,
  computeSkirtSloperBreakdown,
  computeTrouserSloperBreakdown,
  offsetPolygonOutward,
  polylineLength,
  unfoldPatternPieces,
  validatePatternGeometry,
} from '../engines/patternEngine';
import {
  exportPatternDXF,
  exportPatternPDF,
  exportPatternPNG,
  exportPatternSVG,
  exportTechPackPDF,
} from '../engines/exportEngine';

type CadTool = 'select' | 'add-point' | 'remove-point';

interface Pattern2DCadCanvasProps {
  pieces: PatternPiece2D[];
  onChangePieces: (next: PatternPiece2D[], recordHistory?: boolean) => void;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  measurements: BodyMeasurements;
  params: PatternParameters;
  projectName: string;
  fabric?: FabricItem | null;
  fabricColor?: string;
  workshopName?: string;
}

const PX_PER_CM = 6;

export function Pattern2DCadCanvas({
  pieces,
  onChangePieces,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
  measurements,
  params,
  projectName,
  fabric,
  fabricColor,
  workshopName,
}: Pattern2DCadCanvasProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [tool, setTool] = useState<CadTool>('select');
  const [selectedPieceId, setSelectedPieceId] = useState<string>(pieces[0]?.id || '');
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 40, y: 40 });
  const [showGrid, setShowGrid] = useState(true);
  const [showDimensions, setShowDimensions] = useState(true);
  const [dragState, setDragState] = useState<
    | { type: 'point'; pieceId: string; ptIndex: number; startX: number; startY: number; origPt: Point2D }
    | { type: 'piece'; pieceId: string; startX: number; startY: number; origOx: number; origOy: number }
    | { type: 'pan'; startX: number; startY: number; origPan: { x: number; y: number } }
    | null
  >(null);

  const selectedPiece = pieces.find((p) => p.id === selectedPieceId) || pieces[0];
  const validation = validatePatternGeometry(pieces, measurements, params);
  const sloper = computeMasterSloperBreakdown(measurements, params);
  const skirtSloper = computeSkirtSloperBreakdown(measurements, params);
  const trouserSloper = computeTrouserSloperBreakdown(measurements, params);

  const clientToCm = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const rect = svg.getBoundingClientRect();
    const sx = (clientX - rect.left - pan.x) / zoom;
    const sy = (clientY - rect.top - pan.y) / zoom;
    return { x: sx / PX_PER_CM, y: sy / PX_PER_CM };
  };

  const handleMouseMove = (e: ReactMouseEvent<SVGSVGElement>) => {
    if (!dragState) return;
    if (dragState.type === 'pan') {
      setPan({
        x: dragState.origPan.x + (e.clientX - dragState.startX),
        y: dragState.origPan.y + (e.clientY - dragState.startY),
      });
      return;
    }

    const currCm = clientToCm(e.clientX, e.clientY);
    const dx = currCm.x - dragState.startX;
    const dy = currCm.y - dragState.startY;

    if (dragState.type === 'piece') {
      const next = pieces.map((p) =>
        p.id === dragState.pieceId
          ? {
              ...p,
              offsetX: Number((dragState.origOx + dx).toFixed(1)),
              offsetY: Number((dragState.origOy + dy).toFixed(1)),
            }
          : p
      );
      onChangePieces(next, false);
    } else if (dragState.type === 'point') {
      const next = pieces.map((p) => {
        if (p.id !== dragState.pieceId) return p;
        const pts = p.points.map((pt, idx) =>
          idx === dragState.ptIndex
            ? {
                ...pt,
                x: Number((dragState.origPt.x + dx).toFixed(1)),
                y: Number((dragState.origPt.y + dy).toFixed(1)),
              }
            : pt
        );
        return { ...p, points: pts };
      });
      onChangePieces(next, false);
    }
  };

  const handleMouseUp = () => {
    if (dragState && dragState.type !== 'pan') {
      onChangePieces(pieces, true);
    }
    setDragState(null);
  };

  const handleMirrorPiece = () => {
    if (!selectedPiece) return;
    const xs = selectedPiece.points.map((pt) => pt.x);
    const maxX = Math.max(...xs);
    const minX = Math.min(...xs);
    const next = pieces.map((p) =>
      p.id === selectedPiece.id
        ? {
            ...p,
            points: p.points.map((pt) => ({ ...pt, x: Number((maxX + minX - pt.x).toFixed(2)) })),
            grainline: {
              start: { ...p.grainline.start, x: Number((maxX + minX - p.grainline.start.x).toFixed(2)) },
              end: { ...p.grainline.end, x: Number((maxX + minX - p.grainline.end.x).toFixed(2)) },
            },
          }
        : p
    );
    onChangePieces(next, true);
  };

  const handleRotatePiece = (deg: number) => {
    if (!selectedPiece) return;
    const rad = (deg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const cx =
      selectedPiece.points.reduce((s, p) => s + p.x, 0) / Math.max(1, selectedPiece.points.length);
    const cy =
      selectedPiece.points.reduce((s, p) => s + p.y, 0) / Math.max(1, selectedPiece.points.length);

    const rot = (pt: Point2D): Point2D => {
      const dx = pt.x - cx;
      const dy = pt.y - cy;
      return {
        ...pt,
        x: Number((cx + dx * cos - dy * sin).toFixed(2)),
        y: Number((cy + dx * sin + dy * cos).toFixed(2)),
      };
    };

    const next = pieces.map((p) =>
      p.id === selectedPiece.id
        ? {
            ...p,
            points: p.points.map(rot),
            grainline: { start: rot(p.grainline.start), end: rot(p.grainline.end) },
          }
        : p
    );
    onChangePieces(next, true);
  };

  const handleScalePiece = (factor: number) => {
    if (!selectedPiece) return;
    const cx =
      selectedPiece.points.reduce((s, p) => s + p.x, 0) / Math.max(1, selectedPiece.points.length);
    const cy =
      selectedPiece.points.reduce((s, p) => s + p.y, 0) / Math.max(1, selectedPiece.points.length);
    const scalePt = (pt: Point2D): Point2D => ({
      ...pt,
      x: Number((cx + (pt.x - cx) * factor).toFixed(2)),
      y: Number((cy + (pt.y - cy) * factor).toFixed(2)),
    });
    const next = pieces.map((p) =>
      p.id === selectedPiece.id
        ? {
            ...p,
            points: p.points.map(scalePt),
            grainline: { start: scalePt(p.grainline.start), end: scalePt(p.grainline.end) },
          }
        : p
    );
    onChangePieces(next, true);
  };

  const handleDuplicatePiece = () => {
    if (!selectedPiece) return;
    const copy: PatternPiece2D = {
      ...selectedPiece,
      id: `${selectedPiece.id}-copy-${Date.now().toString().slice(-4)}`,
      name: `${selectedPiece.name} Copy`,
      offsetX: (selectedPiece.offsetX || 0) + 12,
      offsetY: (selectedPiece.offsetY || 0) + 12,
    };
    onChangePieces([...pieces, copy], true);
    setSelectedPieceId(copy.id);
  };

  const handleEdgeClick = (pieceId: string, idxA: number, idxB: number) => {
    if (tool !== 'add-point') return;
    const next = pieces.map((p) => {
      if (p.id !== pieceId) return p;
      const a = p.points[idxA];
      const b = p.points[idxB];
      const mid: Point2D = {
        x: Number(((a.x + b.x) / 2).toFixed(2)),
        y: Number(((a.y + b.y) / 2).toFixed(2)),
      };
      const pts = [...p.points];
      pts.splice(idxA + 1, 0, mid);
      return { ...p, points: pts };
    });
    onChangePieces(next, true);
  };

  const handlePointClick = (pieceId: string, ptIndex: number) => {
    if (tool !== 'remove-point') return;
    const next = pieces.map((p) => {
      if (p.id !== pieceId || p.points.length <= 3) return p;
      return { ...p, points: p.points.filter((_, i) => i !== ptIndex) };
    });
    onChangePieces(next, true);
  };

  return (
    <div className="space-y-4">
      {/* CAD Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setTool('select')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded cursor-pointer ${
              tool === 'select'
                ? 'bg-teal-600 text-white'
                : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200'
            }`}
          >
            <MousePointer className="w-3.5 h-3.5" /> Move / Edit
          </button>
          <button
            type="button"
            onClick={() => setTool('add-point')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded cursor-pointer ${
              tool === 'add-point'
                ? 'bg-teal-600 text-white'
                : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200'
            }`}
          >
            <Plus className="w-3.5 h-3.5" /> Add Point
          </button>
          <button
            type="button"
            onClick={() => setTool('remove-point')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded cursor-pointer ${
              tool === 'remove-point'
                ? 'bg-teal-600 text-white'
                : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200'
            }`}
          >
            <Trash2 className="w-3.5 h-3.5" /> Remove Point
          </button>

          <span className="h-5 w-px bg-zinc-300 dark:bg-zinc-700 mx-1" />

          <button
            type="button"
            onClick={handleMirrorPiece}
            title="Mirror piece"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-zinc-700 cursor-pointer"
          >
            <FlipHorizontal className="w-3.5 h-3.5" /> Mirror
          </button>
          <button
            type="button"
            disabled={!pieces.some((p) => p.onFold)}
            onClick={() => onChangePieces(unfoldPatternPieces(pieces), true)}
            title="Unfold all ON FOLD pieces into full symmetrical flat panels"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded bg-teal-600/15 text-teal-500 border border-teal-500/40 hover:bg-teal-600/25 disabled:opacity-40 cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" /> Unfold Folded
          </button>
          <button
            type="button"
            onClick={() => handleRotatePiece(15)}
            title="Rotate +15 deg"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-zinc-700 cursor-pointer"
          >
            <RotateCw className="w-3.5 h-3.5" /> +15°
          </button>
          <button
            type="button"
            onClick={handleDuplicatePiece}
            title="Duplicate piece"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-zinc-700 cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" /> Duplicate
          </button>
          <button
            type="button"
            onClick={() => handleScalePiece(1.05)}
            className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-zinc-700 cursor-pointer"
          >
            +5%
          </button>
          <button
            type="button"
            onClick={() => handleScalePiece(0.95)}
            className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-zinc-700 cursor-pointer"
          >
            <Minus className="w-3 h-3" /> 5%
          </button>

          <span className="h-5 w-px bg-zinc-300 dark:bg-zinc-700 mx-1" />

          <button
            type="button"
            disabled={!canUndo}
            onClick={onUndo}
            className="p-1.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 disabled:opacity-40 cursor-pointer"
            aria-label="Undo"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={!canRedo}
            onClick={onRedo}
            className="p-1.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 disabled:opacity-40 cursor-pointer"
            aria-label="Redo"
          >
            <Redo2 className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowGrid((v) => !v)}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded cursor-pointer ${
              showGrid ? 'bg-zinc-800 text-teal-400' : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-400'
            }`}
          >
            <Grid className="w-3.5 h-3.5" /> Grid
          </button>
          <button
            type="button"
            onClick={() => setShowDimensions((v) => !v)}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded cursor-pointer ${
              showDimensions ? 'bg-zinc-800 text-teal-400' : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-400'
            }`}
          >
            <Ruler className="w-3.5 h-3.5" /> Dimensions
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.4, Number((z - 0.15).toFixed(2))))}
            className="p-1.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 cursor-pointer"
            aria-label="Zoom out"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <span className="text-xs font-mono tabular-nums text-zinc-400 px-1">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2.5, Number((z + 0.15).toFixed(2))))}
            className="p-1.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 cursor-pointer"
            aria-label="Zoom in"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main CAD Canvas + Validation Strip */}
      <div className="grid grid-cols-1 xl:grid-cols-4 gap-4">
        <div className="xl:col-span-3 rounded-lg border border-zinc-800 bg-[#0d1014] overflow-hidden relative">
          {/* Top Ruler */}
          <div className="h-6 bg-zinc-900 border-b border-zinc-800 px-8 flex items-center justify-between text-[10px] font-mono tabular-nums text-zinc-500">
            <span>0 cm</span>
            <span>25 cm</span>
            <span>50 cm</span>
            <span>75 cm</span>
            <span>100 cm</span>
            <span>125 cm</span>
          </div>

          <svg
            ref={svgRef}
            onMouseDown={(e) => {
              if (e.target === svgRef.current) {
                setDragState({
                  type: 'pan',
                  startX: e.clientX,
                  startY: e.clientY,
                  origPan: pan,
                });
              }
            }}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseUp}
            className="w-full h-[540px] cursor-crosshair select-none"
          >
            <defs>
              <pattern
                id="cadGrid"
                width={5 * PX_PER_CM * zoom}
                height={5 * PX_PER_CM * zoom}
                patternUnits="userSpaceOnUse"
              >
                <path
                  d={`M ${5 * PX_PER_CM * zoom} 0 L 0 0 0 ${5 * PX_PER_CM * zoom}`}
                  fill="none"
                  stroke="#1c222b"
                  strokeWidth="1"
                />
              </pattern>
            </defs>

            {showGrid && <rect width="100%" height="100%" fill="url(#cadGrid)" />}

            <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
              {/* 5x5 cm Scale Calibration Square */}
              <g transform="translate(0, -28)">
                <rect
                  x={0}
                  y={0}
                  width={5 * PX_PER_CM}
                  height={5 * PX_PER_CM}
                  fill="none"
                  stroke="#52525b"
                  strokeWidth="1"
                />
                <text x={5 * PX_PER_CM + 6} y={14} fill="#71717a" fontSize="10" fontFamily="monospace">
                  1:1 Calibration (5×5 cm)
                </text>
              </g>

              {pieces.map((p) => {
                const isSelected = p.id === selectedPiece?.id;
                const ox = (p.offsetX || 0) * PX_PER_CM;
                const oy = (p.offsetY || 0) * PX_PER_CM;
                const cutPoly = offsetPolygonOutward(p.points, p.seamAllowanceCm);

                const seamStr = p.points
                  .map((pt) => `${pt.x * PX_PER_CM},${pt.y * PX_PER_CM}`)
                  .join(' ');
                const cutStr = cutPoly
                  .map((pt) => `${pt.x * PX_PER_CM},${pt.y * PX_PER_CM}`)
                  .join(' ');

                return (
                  <g
                    key={p.id}
                    transform={`translate(${ox}, ${oy})`}
                    onClick={() => setSelectedPieceId(p.id)}
                  >
                    {/* Cut Line (with Seam Allowance) */}
                    <polygon
                      points={cutStr}
                      fill={isSelected ? 'rgba(20, 184, 166, 0.11)' : 'rgba(39, 39, 42, 0.35)'}
                      stroke={isSelected ? '#14b8a6' : '#52525b'}
                      strokeWidth={isSelected ? 1.8 : 1.2}
                      onMouseDown={(e) => {
                        if (tool !== 'select') return;
                        e.stopPropagation();
                        setSelectedPieceId(p.id);
                        const cm = clientToCm(e.clientX, e.clientY);
                        setDragState({
                          type: 'piece',
                          pieceId: p.id,
                          startX: cm.x,
                          startY: cm.y,
                          origOx: p.offsetX || 0,
                          origOy: p.offsetY || 0,
                        });
                      }}
                    />

                    {/* Net Seam Line */}
                    <polygon
                      points={seamStr}
                      fill="none"
                      stroke="#e4e4e7"
                      strokeWidth="1.2"
                      strokeDasharray="5,3"
                      pointerEvents="none"
                    />

                    {/* Clickable Edges for Adding Points & Edge Dimensions */}
                    {p.points.map((pt, idx) => {
                      const nextPt = p.points[(idx + 1) % p.points.length];
                      const edgeLen = polylineLength([pt, nextPt]);
                      const mx = ((pt.x + nextPt.x) / 2) * PX_PER_CM;
                      const my = ((pt.y + nextPt.y) / 2) * PX_PER_CM;
                      return (
                        <g key={`${p.id}-edge-${idx}`}>
                          {tool === 'add-point' && (
                            <line
                              x1={pt.x * PX_PER_CM}
                              y1={pt.y * PX_PER_CM}
                              x2={nextPt.x * PX_PER_CM}
                              y2={nextPt.y * PX_PER_CM}
                              stroke="transparent"
                              strokeWidth="10"
                              className="cursor-copy"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleEdgeClick(p.id, idx, (idx + 1) % p.points.length);
                              }}
                            />
                          )}
                          {showDimensions && edgeLen > 4 && (
                            <text
                              x={mx}
                              y={my - 4}
                              fill="#71717a"
                              fontSize="8.5"
                              fontFamily="monospace"
                              textAnchor="middle"
                              pointerEvents="none"
                            >
                              {edgeLen.toFixed(1)}
                            </text>
                          )}
                        </g>
                      );
                    })}

                    {/* Master Sloper Construction Reference Lines */}
                    {showDimensions &&
                      p.constructionLines?.map((cl, cIdx) => (
                        <g key={`${p.id}-cl-${cIdx}`} pointerEvents="none">
                          <line
                            x1={cl.x1 * PX_PER_CM}
                            y1={cl.y1 * PX_PER_CM}
                            x2={cl.x2 * PX_PER_CM}
                            y2={cl.y2 * PX_PER_CM}
                            stroke={cl.dashed ? '#334155' : '#f59e0b'}
                            strokeWidth={cl.dashed ? '0.9' : '1.1'}
                            strokeDasharray={cl.dashed ? '3,3' : undefined}
                          />
                          {cl.label && (
                            <text
                              x={((cl.x1 + cl.x2) / 2) * PX_PER_CM}
                              y={((cl.y1 + cl.y2) / 2) * PX_PER_CM - 3}
                              fill={cl.dashed ? '#64748b' : '#fbbf24'}
                              fontSize="7.5"
                              fontFamily="sans-serif"
                              textAnchor="middle"
                            >
                              {cl.label}
                            </text>
                          )}
                        </g>
                      ))}

                    {/* Grainline */}
                    <line
                      x1={p.grainline.start.x * PX_PER_CM}
                      y1={p.grainline.start.y * PX_PER_CM}
                      x2={p.grainline.end.x * PX_PER_CM}
                      y2={p.grainline.end.y * PX_PER_CM}
                      stroke="#38bdf8"
                      strokeWidth="1.4"
                      pointerEvents="none"
                    />

                    {/* Standard V-Darts */}
                    {p.darts.map((d) => (
                      <polyline
                        key={d.id}
                        points={`${d.legLeft.x * PX_PER_CM},${d.legLeft.y * PX_PER_CM} ${d.apex.x * PX_PER_CM},${d.apex.y * PX_PER_CM} ${d.legRight.x * PX_PER_CM},${d.legRight.y * PX_PER_CM}`}
                        fill="rgba(245, 158, 11, 0.14)"
                        stroke="#f59e0b"
                        strokeWidth="1.2"
                        pointerEvents="none"
                      />
                    ))}

                    {/* Back Diamond Darts (7cm UP · 1cm half-width) */}
                    {p.diamondDarts?.map((dd) => (
                      <g key={dd.id} pointerEvents="none">
                        <polygon
                          points={`${dd.top.x * PX_PER_CM},${dd.top.y * PX_PER_CM} ${dd.right.x * PX_PER_CM},${dd.right.y * PX_PER_CM} ${dd.bottom.x * PX_PER_CM},${dd.bottom.y * PX_PER_CM} ${dd.left.x * PX_PER_CM},${dd.left.y * PX_PER_CM}`}
                          fill="rgba(245, 158, 11, 0.16)"
                          stroke="#f59e0b"
                          strokeWidth="1.2"
                        />
                        <text
                          x={dd.right.x * PX_PER_CM + 4}
                          y={dd.right.y * PX_PER_CM + 3}
                          fill="#fbbf24"
                          fontSize="7.5"
                        >
                          {dd.label}
                        </text>
                      </g>
                    ))}

                    {/* Piece Label */}
                    <text
                      x={((p.grainline.start.x + p.grainline.end.x) / 2) * PX_PER_CM}
                      y={((p.grainline.start.y + p.grainline.end.y) / 2) * PX_PER_CM}
                      fill="#f4f4f5"
                      fontSize="10.5"
                      fontWeight="600"
                      textAnchor="middle"
                      pointerEvents="none"
                    >
                      {p.code} · {p.name}
                    </text>
                    <text
                      x={((p.grainline.start.x + p.grainline.end.x) / 2) * PX_PER_CM}
                      y={((p.grainline.start.y + p.grainline.end.y) / 2) * PX_PER_CM + 13}
                      fill="#94a3b8"
                      fontSize="8.5"
                      fontFamily="monospace"
                      textAnchor="middle"
                      pointerEvents="none"
                    >
                      Cut {p.cutQty} {p.unfolded ? '· UNFOLDED' : p.onFold ? '· ON FOLD' : ''} · SA {p.seamAllowanceCm}cm
                    </text>

                    {/* Vertices, Landmark Codes & Notches */}
                    {p.points.map((pt, idx) => (
                      <g key={`${p.id}-pt-${idx}`}>
                        {pt.notch && (
                          <circle
                            cx={pt.x * PX_PER_CM}
                            cy={pt.y * PX_PER_CM}
                            r={5.5}
                            fill="none"
                            stroke="#f59e0b"
                            strokeWidth="1.2"
                            pointerEvents="none"
                          />
                        )}
                        {showDimensions && pt.label && (
                          <text
                            x={pt.x * PX_PER_CM + 5}
                            y={pt.y * PX_PER_CM - 4}
                            fill="#94a3b8"
                            fontSize="7.5"
                            pointerEvents="none"
                          >
                            {pt.label}
                          </text>
                        )}
                        <circle
                          cx={pt.x * PX_PER_CM}
                          cy={pt.y * PX_PER_CM}
                          r={pt.label ? (isSelected ? 3.8 : 2.6) : 1.6}
                          fill={tool === 'remove-point' ? '#ef4444' : isSelected ? '#2dd4bf' : '#a1a1aa'}
                          className="cursor-pointer"
                          onMouseDown={(e) => {
                            if (tool === 'remove-point') {
                              e.stopPropagation();
                              handlePointClick(p.id, idx);
                              return;
                            }
                            if (tool !== 'select') return;
                            e.stopPropagation();
                            setSelectedPieceId(p.id);
                            const cm = clientToCm(e.clientX, e.clientY);
                            setDragState({
                              type: 'point',
                              pieceId: p.id,
                              ptIndex: idx,
                              startX: cm.x,
                              startY: cm.y,
                              origPt: pt,
                            });
                          }}
                        />
                      </g>
                    ))}
                  </g>
                );
              })}
            </g>
          </svg>
        </div>

        {/* Right Geometry Inspection & Export Panel */}
        <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Pattern Geometry &amp; Validation
            </h3>
            <p className="text-xs text-zinc-500 mt-1">
              True 1:1 parametric geometry. Seam lines are dashed; cutting lines include seam allowance.
            </p>
          </div>

          <div className="space-y-2 text-xs border-t border-zinc-200 dark:border-zinc-800 pt-3">
            <div className="flex justify-between">
              <span className="text-zinc-500">Finished Bust</span>
              <span className="font-mono tabular-nums font-medium">
                {validation.finishedMeasurementsCm.bust} cm
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-500">Finished Waist</span>
              <span className="font-mono tabular-nums font-medium">
                {validation.finishedMeasurementsCm.waist} cm
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-500">Finished Hip</span>
              <span className="font-mono tabular-nums font-medium">
                {validation.finishedMeasurementsCm.hip} cm
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-500">Side Seam Delta</span>
              <span className="font-mono tabular-nums font-medium">
                {validation.seamCheck.sideSeamDeltaCm} cm
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-500">Sleeve Cap Ease</span>
              <span className="font-mono tabular-nums font-medium">
                {validation.seamCheck.easeCapDeltaCm} cm
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-500">Total Net Area</span>
              <span className="font-mono tabular-nums font-medium">
                {(validation.totalPatternAreaCm2 / 10000).toFixed(2)} m²
              </span>
            </div>
          </div>

          {params.garmentCategory === 'skirt' ? (
            <div className="border-t border-zinc-200 dark:border-zinc-800 pt-3 space-y-1.5 text-[11px]">
              <span className="text-xs font-medium text-zinc-500 block">
                Skirt Sloper Formula (የጉርድ ቀመር)
              </span>
              <div className="flex justify-between">
                <span className="text-zinc-500">ሀ-ለ (የጉርድ ቁመት)</span>
                <span className="font-mono tabular-nums">{skirtSloper.skirtLengthCm} cm</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">ሀ-ሐ / ሀ-መ (ዳሌ/4+3)</span>
                <span className="font-mono tabular-nums">{skirtSloper.hipPanelWidthCm} cm</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">ሐ-ሠ / መ-ቀ (ወገብ–ዳሌ)</span>
                <span className="font-mono tabular-nums">{skirtSloper.waistToHipCm} cm</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">ሐ-ተ / መ-በ (ወገብ/4+3)</span>
                <span className="font-mono tabular-nums">{skirtSloper.waistPanelWidthCm} cm</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">በ/ተ Rise · ቸ Hip Rise</span>
                <span className="font-mono tabular-nums">+3 cm / +5 cm</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">ዳርት (የፊት / የኋላ × ስፋት)</span>
                <span className="font-mono tabular-nums">9 / 11 cm × 3 cm</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">CB ዚፕ · Gap · ስሊት</span>
                <span className="font-mono tabular-nums">15 / 5 / 17 cm</span>
              </div>
            </div>
          ) : params.garmentCategory !== 'trousers' ? (
            <div className="border-t border-zinc-200 dark:border-zinc-800 pt-3 space-y-1.5 text-[11px]">
              <span className="text-xs font-medium text-zinc-500 block">
                Master Sloper Formula (ቀመር)
              </span>
              <div className="flex justify-between">
                <span className="text-zinc-500">ሀ-ሐ / ነ-ዘ (ደረት/4)</span>
                <span className="font-mono tabular-nums">{sloper.chestLineDropCm} cm</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">ሀ-ሰ / ነ-ኘ (ደረት/12)</span>
                <span className="font-mono tabular-nums">{sloper.neckWidthCm} cm</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">ሀ-ሠ / ነ-ወ (ደረት/5)</span>
                <span className="font-mono tabular-nums">{sloper.acrossFrameCm} cm</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">ሐ-ቀ Front (ደረት/4+3)</span>
                <span className="font-mono tabular-nums">{sloper.frontChestWidthCm} cm</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">ዘ-ጀ Back (ደረት/4+2)</span>
                <span className="font-mono tabular-nums">{sloper.backChestWidthCm} cm</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">መ-በ / ዠ-ጠ (ወገብ/4+2)</span>
                <span className="font-mono tabular-nums">{sloper.waistWidthCm} cm</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">ዳርት ማረፊያ (ደረት/10)</span>
                <span className="font-mono tabular-nums">{sloper.dartCenterOffsetCm} cm</span>
              </div>
              {(params.garmentCategory === 'dress' ||
                params.garmentCategory === 'wedding_dress' ||
                params.garmentCategory === 'traditional' ||
                params.garmentCategory === 'abaya' ||
                params.garmentCategory === 'coat') && (
                <>
                  <div className="border-t border-zinc-200 dark:border-zinc-800 my-1.5 pt-1.5 text-[10px] font-medium text-teal-500">
                    Lower Dress / Skirt Formula (የታችኛው የጉርድ ቀመር)
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-500">ዳሌ (ዳሌ/4+3)</span>
                    <span className="font-mono tabular-nums">{skirtSloper.hipPanelWidthCm} cm</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-500">ቸ +5cm Hip Curve · Hem Flare</span>
                    <span className="font-mono tabular-nums">+5 cm / +{params.skirtFlareCm} cm</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-500">Lower Darts (Front / Back)</span>
                    <span className="font-mono tabular-nums">9 cm / 11 cm</span>
                  </div>
                </>
              )}
            </div>
          ) : (
            <div className="border-t border-zinc-200 dark:border-zinc-800 pt-3 space-y-1.5 text-[11px]">
              <span className="text-xs font-medium text-zinc-500 block">
                Trouser Formula (የመጀመሪያ ቤዚክ ሱሪ ቀመር)
              </span>
              <div className="flex justify-between">
                <span className="text-zinc-500">A-B-C-D (ዳሌ/4)</span>
                <span className="font-mono tabular-nums">{trouserSloper.frameWidthCm} cm</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">A-X / B-X (ወገብ/4)</span>
                <span className="font-mono tabular-nums">{trouserSloper.waistQuarterCm} cm</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">S-S1 / V-V1 (ጉልበት/4 · እግር/4)</span>
                <span className="font-mono tabular-nums">
                  {trouserSloper.kneeQuarterCm} / {trouserSloper.legOpeningQuarterCm} cm
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">A-M (ጉልበት) · D-D1</span>
                <span className="font-mono tabular-nums">{trouserSloper.kneeDropCm} cm · 7 cm UP</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">ዳርት K-O (የፊት / የኋላ)</span>
                <span className="font-mono tabular-nums">
                  {trouserSloper.frontDartLenCm} / {trouserSloper.backDartLenCm} cm × 3 cm
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">Patlet · Back X-X1</span>
                <span className="font-mono tabular-nums">
                  {trouserSloper.frontCrotchForkCm} cm / +{trouserSloper.backWaistRiseCm} cm
                </span>
              </div>
            </div>
          )}

          {validation.warnings.length > 0 ? (
            <div className="rounded border border-amber-500/40 bg-amber-500/10 p-2.5 space-y-1">
              {validation.warnings.map((w, i) => (
                <p key={i} className="text-xs text-amber-300">
                  {w}
                </p>
              ))}
            </div>
          ) : (
            <div className="rounded border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-xs text-emerald-400">
              Seam lengths, notches, and grainlines validated.
            </div>
          )}

          {/* Export Suite */}
          <div className="border-t border-zinc-200 dark:border-zinc-800 pt-3 space-y-2">
            <span className="text-xs font-medium text-zinc-500 block">
              1:1 Scale Exports
            </span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => exportPatternPDF(pieces, projectName, params, 'A4_TILED')}
                className="px-2.5 py-2 text-xs font-medium rounded bg-teal-600 text-white hover:bg-teal-500 cursor-pointer"
              >
                A4 Tiled PDF
              </button>
              <button
                type="button"
                onClick={() => exportPatternPDF(pieces, projectName, params, 'A3')}
                className="px-2.5 py-2 text-xs font-medium rounded bg-zinc-800 text-zinc-200 hover:bg-zinc-700 cursor-pointer"
              >
                A3 PDF
              </button>
              <button
                type="button"
                onClick={() => exportPatternPDF(pieces, projectName, params, 'A0')}
                className="px-2.5 py-2 text-xs font-medium rounded bg-zinc-800 text-zinc-200 hover:bg-zinc-700 cursor-pointer"
              >
                A0 Plotter PDF
              </button>
              <button
                type="button"
                onClick={() => exportPatternSVG(pieces, projectName, params)}
                className="px-2.5 py-2 text-xs font-medium rounded bg-zinc-800 text-zinc-200 hover:bg-zinc-700 cursor-pointer"
              >
                SVG Vector
              </button>
              <button
                type="button"
                onClick={() => exportPatternDXF(pieces, projectName)}
                className="px-2.5 py-2 text-xs font-medium rounded bg-zinc-800 text-zinc-200 hover:bg-zinc-700 cursor-pointer"
              >
                DXF CAD
              </button>
              <button
                type="button"
                onClick={() => exportPatternPNG(svgRef.current, projectName)}
                className="px-2.5 py-2 text-xs font-medium rounded bg-zinc-800 text-zinc-200 hover:bg-zinc-700 cursor-pointer"
              >
                PNG Image
              </button>
            </div>
            <button
              type="button"
              onClick={() =>
                exportTechPackPDF({
                  projectName,
                  workshopName,
                  measurements,
                  pieces,
                  params,
                  fabric,
                  fabricColor,
                })
              }
              className="w-full flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 hover:opacity-90 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              Export Tech Pack PDF
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
