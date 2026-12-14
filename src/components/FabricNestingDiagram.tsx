import { useMemo, useState } from 'react';
import { FlipHorizontal, RotateCw, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import type {
  FabricCalculationResult,
  MarkerPlacement,
  NestingOrientation,
  NestingStrategy,
  WidthComparisonPoint,
} from '../engines/fabricCalculator';

interface FabricNestingDiagramProps {
  result: FabricCalculationResult;
  widthComparisons: WidthComparisonPoint[];
  fabricName: string;
  fabricColor: string;
  availableStockMeters?: number;
  strategy: NestingStrategy;
  onStrategyChange: (strategy: NestingStrategy) => void;
  allowCrossGrain: boolean;
  onToggleCrossGrain: (allow: boolean) => void;
  napDirectional: boolean;
  printRepeatCm: number;
  pieceRotations: Record<string, NestingOrientation>;
  onRotatePiece: (placementId: string, nextRot: NestingOrientation) => void;
  onResetRotations: () => void;
  onSelectWidthCm: (widthCm: number) => void;
  selectedId: string | null;
  onSelectPiece: (id: string | null) => void;
  currency?: string;
}

const SIZE_PALETTE: Record<string, { fill: string; stroke: string; text: string }> = {
  XS: { fill: 'rgba(14, 165, 233, 0.24)', stroke: '#0284c7', text: '#e0f2fe' },
  S: { fill: 'rgba(16, 185, 129, 0.24)', stroke: '#059669', text: '#d1fae5' },
  M: { fill: 'rgba(20, 184, 166, 0.26)', stroke: '#0d9488', text: '#ccfbf1' },
  L: { fill: 'rgba(245, 158, 11, 0.24)', stroke: '#d97706', text: '#fef3c7' },
  XL: { fill: 'rgba(139, 92, 246, 0.24)', stroke: '#7c3aed', text: '#ede9fe' },
  XXL: { fill: 'rgba(244, 63, 94, 0.24)', stroke: '#e11d48', text: '#ffe4e6' },
};

const DEFAULT_STYLE = { fill: 'rgba(20, 184, 166, 0.24)', stroke: '#0d9488', text: '#ccfbf1' };

function pointsToSvgString(pts: Array<{ x: number; y: number }>): string {
  return pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
}

export function FabricNestingDiagram({
  result,
  widthComparisons,
  fabricName,
  fabricColor,
  availableStockMeters,
  strategy,
  onStrategyChange,
  allowCrossGrain,
  onToggleCrossGrain,
  napDirectional,
  printRepeatCm,
  pieceRotations,
  onRotatePiece,
  onResetRotations,
  onSelectWidthCm,
  selectedId,
  onSelectPiece,
  currency = 'ETB',
}: FabricNestingDiagramProps) {
  const [zoomScale, setZoomScale] = useState<1 | 1.35 | 1.75>(1);
  const [showSeamLines, setShowSeamLines] = useState(true);
  const [showOffcutHighlight, setShowOffcutHighlight] = useState(true);
  const [activeBottomTab, setActiveBottomTab] = useState<'pieces' | 'widths'>('pieces');

  const selectedPlacement: MarkerPlacement | null = useMemo(
    () => result.placements.find((p) => p.id === selectedId) || null,
    [result.placements, selectedId]
  );

  const overrideCount = Object.keys(pieceRotations).length;
  const maxPlacedX = useMemo(
    () => result.placements.reduce((m, p) => Math.max(m, p.xCm + p.widthCm), 0),
    [result.placements]
  );

  const rollDisplayLength = Math.max(
    140,
    result.requiredLengthCm,
    result.savedLengthCm > 1 ? result.baselineLengthCm + 8 : 0
  );
  const rulerTop = 20;
  const rulerLeft = 28;
  const vbWidth = rulerLeft + rollDisplayLength + 16;
  const vbHeight = rulerTop + result.fabricWidthCm + 18;

  const xTicks = useMemo(() => {
    const step = rollDisplayLength > 480 ? 50 : rollDisplayLength > 240 ? 25 : 20;
    const ticks: number[] = [];
    for (let x = 0; x <= rollDisplayLength; x += step) {
      ticks.push(x);
    }
    return ticks;
  }, [rollDisplayLength]);

  const yTicks = useMemo(() => {
    const step = result.fabricWidthCm > 160 ? 40 : 30;
    const ticks: number[] = [];
    for (let y = 0; y <= result.fabricWidthCm; y += step) {
      ticks.push(y);
    }
    if (ticks[ticks.length - 1] !== result.fabricWidthCm) {
      ticks.push(result.fabricWidthCm);
    }
    return ticks;
  }, [result.fabricWidthCm]);

  const repeatLines = useMemo(() => {
    if (printRepeatCm <= 0) return [];
    const lines: number[] = [];
    const step = Math.max(2, printRepeatCm);
    for (let x = step; x < result.requiredLengthCm; x += step) {
      lines.push(Number(x.toFixed(1)));
    }
    return lines;
  }, [printRepeatCm, result.requiredLengthCm]);

  const strategyTabs: Array<{ id: NestingStrategy; label: string }> = [
    { id: 'auto', label: 'Auto Optimal' },
    { id: 'interlock', label: 'Two-Way Interlock' },
    { id: 'skyline', label: '0° Grain Skyline' },
    { id: 'shelf', label: 'Baseline Shelf' },
  ];

  const stockDiff =
    availableStockMeters !== undefined ? Number((availableStockMeters - result.requiredLengthMeters).toFixed(2)) : null;

  return (
    <div className="space-y-4">
      {/* Main Marker Roll Canvas */}
      <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 space-y-3">
        {/* Header + Strategy Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Visual Fabric Yield &amp; Nesting Layout
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5 font-mono tabular-nums">
              {fabricName} · {result.fabricWidthCm} cm × {result.requiredLengthCm} cm ·{' '}
              {result.placements.length} pieces · {result.efficiencyPct}% yield
              {result.savedLengthCm > 0.4 && (
                <span className="text-teal-600 dark:text-teal-400 font-medium">
                  {' '}
                  · Saved {result.savedLengthCm} cm ({result.savedLengthPct}%) vs shelf
                </span>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Nesting strategy"
              className="inline-flex items-center p-0.5 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-950"
            >
              {strategyTabs.map((tab) => {
                const active = strategy === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => onStrategyChange(tab.id)}
                    className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-teal-600 text-white'
                        : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Secondary Canvas Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-zinc-200 dark:border-zinc-800 text-xs">
          <div className="flex flex-wrap items-center gap-4">
            <label
              className={`inline-flex items-center gap-1.5 ${
                napDirectional ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
              }`}
              title={
                napDirectional
                  ? 'Disabled while One-Way Nap Direction is enforced'
                  : 'Permit 90° cross-grain rotation on non-directional fabrics'
              }
            >
              <input
                type="checkbox"
                checked={allowCrossGrain && !napDirectional}
                disabled={napDirectional}
                onChange={(e) => onToggleCrossGrain(e.target.checked)}
                className="w-3.5 h-3.5 accent-teal-600"
              />
              <span className="text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                Allow 90° Cross-Grain
              </span>
            </label>

            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={showSeamLines}
                onChange={(e) => setShowSeamLines(e.target.checked)}
                className="w-3.5 h-3.5 accent-teal-600"
              />
              <span className="text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                Seam &amp; Grainlines
              </span>
            </label>

            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={showOffcutHighlight}
                onChange={(e) => setShowOffcutHighlight(e.target.checked)}
                className="w-3.5 h-3.5 accent-teal-600"
              />
              <span className="text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                Remnant Offcut Zone
              </span>
            </label>
          </div>

          <div className="flex items-center gap-1.5">
            {overrideCount > 0 && (
              <button
                type="button"
                onClick={onResetRotations}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:border-teal-500 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                Reset {overrideCount} Rotation{overrideCount > 1 ? 's' : ''}
              </button>
            )}
            <div className="inline-flex items-center rounded border border-zinc-300 dark:border-zinc-700 overflow-hidden">
              <button
                type="button"
                onClick={() => setZoomScale((z) => (z === 1.75 ? 1.35 : 1))}
                disabled={zoomScale === 1}
                aria-label="Zoom out marker"
                className="p-1.5 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 cursor-pointer"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="px-2 text-[11px] font-mono tabular-nums text-zinc-600 dark:text-zinc-300 border-x border-zinc-300 dark:border-zinc-700">
                {Math.round(zoomScale * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoomScale((z) => (z === 1 ? 1.35 : 1.75))}
                disabled={zoomScale === 1.75}
                aria-label="Zoom in marker"
                className="p-1.5 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 cursor-pointer"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* SVG Nesting Roll Canvas */}
        {result.placements.length === 0 ? (
          <div className="rounded-md border border-dashed border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 py-12 px-6 text-center space-y-2">
            <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
              No garments queued in the cutting batch
            </p>
            <p className="text-xs text-zinc-500 max-w-md mx-auto">
              Set at least one size quantity (XS–XXL) in Marker &amp; Order Batch Settings to generate the nesting layout and yield metrics.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-950">
            <svg
              viewBox={`0 0 ${vbWidth} ${vbHeight}`}
              style={{ width: `${Math.round(zoomScale * 100)}%`, minWidth: '680px' }}
              className="h-[320px] select-none block"
              role="img"
              aria-label="Fabric marker nesting layout diagram"
              onClick={() => onSelectPiece(null)}
            >
              <defs>
                <pattern
                  id="offcut-hatch"
                  width="6"
                  height="6"
                  patternTransform="rotate(45 0 0)"
                  patternUnits="userSpaceOnUse"
                >
                  <line x1="0" y1="0" x2="0" y2="6" stroke="rgba(245, 158, 11, 0.25)" strokeWidth="1.2" />
                </pattern>
                <pattern
                  id="selvedge-hatch"
                  width="4"
                  height="4"
                  patternTransform="rotate(-45 0 0)"
                  patternUnits="userSpaceOnUse"
                >
                  <line x1="0" y1="0" x2="0" y2="4" stroke="rgba(161, 161, 170, 0.22)" strokeWidth="1" />
                </pattern>
                <marker
                  id="grain-arrow"
                  viewBox="0 0 6 6"
                  refX="5"
                  refY="3"
                  markerWidth="3.5"
                  markerHeight="3.5"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 0 L 6 3 L 0 6 z" fill="rgba(228, 228, 231, 0.72)" />
                </marker>
              </defs>

              {/* Top Length Ruler */}
              {xTicks.map((x) => (
                <g key={`xt-${x}`} transform={`translate(${rulerLeft + x}, 0)`}>
                  <line x1={0} y1={rulerTop - 4} x2={0} y2={rulerTop} stroke="#52525b" strokeWidth="0.6" />
                  <text
                    x={0}
                    y={rulerTop - 7}
                    fill="#a1a1aa"
                    fontSize="5.2"
                    fontFamily="JetBrains Mono, monospace"
                    textAnchor="middle"
                  >
                    {x}
                  </text>
                </g>
              ))}
              <text
                x={rulerLeft + rollDisplayLength}
                y={10}
                fill="#71717a"
                fontSize="4.8"
                fontFamily="JetBrains Mono, monospace"
                textAnchor="end"
              >
                cm (length)
              </text>

              {/* Left Width Ruler */}
              {yTicks.map((y) => (
                <g key={`yt-${y}`} transform={`translate(0, ${rulerTop + y})`}>
                  <line x1={rulerLeft - 4} y1={0} x2={rulerLeft} y2={0} stroke="#52525b" strokeWidth="0.6" />
                  <text
                    x={rulerLeft - 6}
                    y={1.6}
                    fill="#a1a1aa"
                    fontSize="5"
                    fontFamily="JetBrains Mono, monospace"
                    textAnchor="end"
                  >
                    {y}
                  </text>
                </g>
              ))}

              {/* Main Fabric Bolt Coordinate Group */}
              <g transform={`translate(${rulerLeft}, ${rulerTop})`}>
                {/* Roll Base */}
                <rect
                  x={0}
                  y={0}
                  width={result.requiredLengthCm}
                  height={result.fabricWidthCm}
                  fill="#101419"
                  stroke="#3f3f46"
                  strokeWidth="0.8"
                />

                {/* Subtle Fabric Swatch Tint Overlay */}
                <rect
                  x={0}
                  y={0}
                  width={result.requiredLengthCm}
                  height={result.fabricWidthCm}
                  fill={fabricColor || '#0f766e'}
                  fillOpacity={0.07}
                />

                {/* Gridlines inside fabric roll */}
                {xTicks
                  .filter((x) => x > 0 && x < result.requiredLengthCm)
                  .map((x) => (
                    <line
                      key={`gx-${x}`}
                      x1={x}
                      y1={0}
                      x2={x}
                      y2={result.fabricWidthCm}
                      stroke="rgba(255,255,255,0.04)"
                      strokeWidth="0.4"
                    />
                  ))}
                {yTicks
                  .filter((y) => y > 0 && y < result.fabricWidthCm)
                  .map((y) => (
                    <line
                      key={`gy-${y}`}
                      x1={0}
                      y1={y}
                      x2={result.requiredLengthCm}
                      y2={y}
                      stroke="rgba(255,255,255,0.04)"
                      strokeWidth="0.4"
                    />
                  ))}

                {/* Print Repeat Vertical Guides */}
                {repeatLines.map((rx) => (
                  <line
                    key={`rep-${rx}`}
                    x1={rx}
                    y1={0}
                    x2={rx}
                    y2={result.fabricWidthCm}
                    stroke="rgba(56, 189, 248, 0.3)"
                    strokeWidth="0.5"
                    strokeDasharray="1.5 1.5"
                  />
                ))}

                {/* Top & Bottom Selvedge Bands */}
                {result.selvedgeCm > 0 && (
                  <>
                    <rect
                      x={0}
                      y={0}
                      width={result.requiredLengthCm}
                      height={result.selvedgeCm}
                      fill="url(#selvedge-hatch)"
                    />
                    <line
                      x1={0}
                      y1={result.selvedgeCm}
                      x2={result.requiredLengthCm}
                      y2={result.selvedgeCm}
                      stroke="#52525b"
                      strokeWidth="0.5"
                      strokeDasharray="2 1.5"
                    />
                    <rect
                      x={0}
                      y={result.fabricWidthCm - result.selvedgeCm}
                      width={result.requiredLengthCm}
                      height={result.selvedgeCm}
                      fill="url(#selvedge-hatch)"
                    />
                    <line
                      x1={0}
                      y1={result.fabricWidthCm - result.selvedgeCm}
                      x2={result.requiredLengthCm}
                      y2={result.fabricWidthCm - result.selvedgeCm}
                      stroke="#52525b"
                      strokeWidth="0.5"
                      strokeDasharray="2 1.5"
                    />
                  </>
                )}

                {/* Trailing End Remnant / Offcut Highlight */}
                {showOffcutHighlight && result.requiredLengthCm - maxPlacedX > 2 && (
                  <g>
                    <rect
                      x={maxPlacedX}
                      y={result.selvedgeCm}
                      width={Math.max(0, result.requiredLengthCm - maxPlacedX)}
                      height={result.usableWidthCm}
                      fill="url(#offcut-hatch)"
                      stroke="rgba(245, 158, 11, 0.35)"
                      strokeWidth="0.5"
                      strokeDasharray="1.8 1.4"
                    />
                  </g>
                )}

                {/* Baseline Shelf Comparison Reference Line */}
                {result.savedLengthCm > 1 && (
                  <g>
                    <rect
                      x={result.requiredLengthCm}
                      y={0}
                      width={Math.max(0, result.baselineLengthCm - result.requiredLengthCm)}
                      height={result.fabricWidthCm}
                      fill="rgba(20, 184, 166, 0.06)"
                    />
                    <line
                      x1={result.baselineLengthCm}
                      y1={-4}
                      x2={result.baselineLengthCm}
                      y2={result.fabricWidthCm + 4}
                      stroke="#f59e0b"
                      strokeWidth="0.8"
                      strokeDasharray="2.2 1.5"
                    />
                    <text
                      x={result.baselineLengthCm - 2}
                      y={result.fabricWidthCm + 11}
                      fill="#fbbf24"
                      fontSize="4.8"
                      fontFamily="JetBrains Mono, monospace"
                      textAnchor="end"
                    >
                      Baseline shelf {result.baselineLengthCm} cm (-{result.savedLengthCm} cm saved)
                    </text>
                  </g>
                )}

                {/* Contoured Pattern Pieces */}
                {result.placements.map((pl) => {
                  const palette = SIZE_PALETTE[pl.sizeLabel] || DEFAULT_STYLE;
                  const isSelected = selectedId === pl.id;
                  const minDim = Math.min(pl.widthCm, pl.heightCm);
                  const fontSize = Math.max(3.6, Math.min(6.2, minDim * 0.24));
                  const cx = pl.xCm + pl.widthCm / 2;
                  const cy = pl.yCm + pl.heightCm / 2;
                  const rotTag = pl.rotationDeg !== 0 ? ` · ${pl.rotationDeg}°` : '';
                  const foldTag = pl.onFold ? ' · FOLD' : '';

                  return (
                    <g
                      key={pl.id}
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectPiece(isSelected ? null : pl.id);
                      }}
                      className="cursor-pointer"
                    >
                      {/* Bounding box subtle guide */}
                      <rect
                        x={pl.xCm}
                        y={pl.yCm}
                        width={pl.widthCm}
                        height={pl.heightCm}
                        fill="transparent"
                        stroke={isSelected ? 'rgba(255,255,255,0.4)' : 'rgba(255,255,255,0.06)'}
                        strokeWidth={isSelected ? '0.6' : '0.35'}
                        strokeDasharray="1.5 1.5"
                      />

                      {/* Contoured Cut Polygon */}
                      <polygon
                        points={pointsToSvgString(pl.cutPolygonCm)}
                        fill={palette.fill}
                        stroke={isSelected ? '#ffffff' : palette.stroke}
                        strokeWidth={isSelected ? '1.2' : '0.75'}
                        strokeLinejoin="round"
                      />

                      {/* Inner Stitching Seamline */}
                      {showSeamLines && pl.seamPolygonCm.length >= 3 && (
                        <polygon
                          points={pointsToSvgString(pl.seamPolygonCm)}
                          fill="none"
                          stroke="rgba(255,255,255,0.36)"
                          strokeWidth="0.4"
                          strokeDasharray="1.4 1.1"
                          pointerEvents="none"
                        />
                      )}

                      {/* Grainline Vector */}
                      {showSeamLines && (
                        <line
                          x1={pl.grainlineCm.x1}
                          y1={pl.grainlineCm.y1}
                          x2={pl.grainlineCm.x2}
                          y2={pl.grainlineCm.y2}
                          stroke="rgba(228, 228, 231, 0.55)"
                          strokeWidth="0.45"
                          markerStart="url(#grain-arrow)"
                          markerEnd="url(#grain-arrow)"
                          pointerEvents="none"
                        />
                      )}

                      {/* Piece Label */}
                      <text
                        x={cx}
                        y={cy - fontSize * 0.25}
                        fill={isSelected ? '#ffffff' : palette.text}
                        fontSize={fontSize}
                        fontWeight="600"
                        fontFamily="JetBrains Mono, monospace"
                        textAnchor="middle"
                        dominantBaseline="middle"
                        pointerEvents="none"
                      >
                        {pl.code} ({pl.sizeLabel})
                      </text>
                      {minDim >= 12 && (
                        <text
                          x={cx}
                          y={cy + fontSize * 0.95}
                          fill="rgba(228, 228, 231, 0.72)"
                          fontSize={Math.max(3.1, fontSize * 0.72)}
                          fontFamily="JetBrains Mono, monospace"
                          textAnchor="middle"
                          dominantBaseline="middle"
                          pointerEvents="none"
                        >
                          {pl.widthCm}×{pl.heightCm}
                          {rotTag}
                          {foldTag}
                        </text>
                      )}
                    </g>
                  );
                })}
              </g>
            </svg>
          </div>
        )}

        {/* Selected Piece Inspector + Manual Orientation Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3.5 py-2.5 text-xs">
          {selectedPlacement ? (
            <>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-zinc-700 dark:text-zinc-300">
                <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                  {selectedPlacement.code} · {selectedPlacement.pieceName}
                </span>
                <span className="text-zinc-400">·</span>
                <span className="font-mono tabular-nums">Size {selectedPlacement.sizeLabel}</span>
                <span className="text-zinc-400">·</span>
                <span className="font-mono tabular-nums">
                  {selectedPlacement.widthCm} × {selectedPlacement.heightCm} cm
                </span>
                <span className="text-zinc-400">·</span>
                <span className="font-mono tabular-nums">
                  Net {selectedPlacement.areaCm2} cm² (
                  {result.totalFabricAreaCm2 > 0
                    ? ((selectedPlacement.areaCm2 / result.totalFabricAreaCm2) * 100).toFixed(1)
                    : '0.0'}
                  % of roll)
                </span>
                <span className="text-zinc-400">·</span>
                <span className="font-mono tabular-nums">
                  Pos ({selectedPlacement.xCm}, {selectedPlacement.yCm}) cm · {selectedPlacement.rotationDeg}°
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={napDirectional}
                  onClick={() => {
                    const next: NestingOrientation =
                      selectedPlacement.rotationDeg === 0
                        ? 180
                        : selectedPlacement.rotationDeg === 180
                          ? 0
                          : selectedPlacement.rotationDeg === 90
                            ? 270
                            : 90;
                    onRotatePiece(selectedPlacement.id, next);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 hover:border-teal-500 disabled:opacity-40 whitespace-nowrap cursor-pointer"
                >
                  <FlipHorizontal className="w-3.5 h-3.5" />
                  Flip 180°
                </button>
                <button
                  type="button"
                  disabled={napDirectional}
                  onClick={() => {
                    const next = (((selectedPlacement.rotationDeg + 90) % 360) as NestingOrientation);
                    onRotatePiece(selectedPlacement.id, next);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 hover:border-teal-500 disabled:opacity-40 whitespace-nowrap cursor-pointer"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  Rotate 90°
                </button>
              </div>
            </>
          ) : (
            <div className="flex flex-wrap items-center justify-between w-full gap-2 text-zinc-500">
              <span>
                Click any nested pattern piece in the diagram or breakdown table to inspect its cut area and flip/rotate orientation.
              </span>
              {stockDiff !== null && (
                <span
                  className={`font-mono tabular-nums font-medium ${
                    stockDiff >= 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {stockDiff >= 0
                    ? `Roll Stock: ${availableStockMeters?.toFixed(1)} m available · ${stockDiff.toFixed(2)} m surplus`
                    : `Roll Stock Shortfall: ${Math.abs(stockDiff).toFixed(2)} m extra needed (${availableStockMeters?.toFixed(1)} m in stock)`}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Yield Composition & Remnant Bar */}
        <div className="space-y-2 pt-1">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-medium text-zinc-700 dark:text-zinc-300">
              Fabric Roll Area Breakdown
            </span>
            <span className="font-mono tabular-nums text-zinc-500">
              Largest recoverable remnant: {result.yieldBreakdown.largestOffcutLengthCm} ×{' '}
              {result.yieldBreakdown.largestOffcutWidthCm} cm (
              {(result.yieldBreakdown.largestOffcutAreaCm2 / 10000).toFixed(2)} m²)
            </span>
          </div>

          <div
            className="h-3 w-full rounded overflow-hidden flex bg-zinc-200 dark:bg-zinc-800"
            role="img"
            aria-label={`Yield breakdown: ${result.yieldBreakdown.patternNetPct}% pattern net area, ${result.yieldBreakdown.interPieceGapPct}% curve and gap loss, ${result.yieldBreakdown.selvedgeAndEndWastePct}% selvedge and end waste`}
          >
            <div
              className="bg-teal-600 h-full transition-all"
              style={{ width: `${Math.min(100, result.yieldBreakdown.patternNetPct)}%` }}
            />
            <div
              className="bg-amber-500 h-full transition-all"
              style={{ width: `${Math.min(100, result.yieldBreakdown.interPieceGapPct)}%` }}
            />
            <div
              className="bg-zinc-400 dark:bg-zinc-600 h-full transition-all"
              style={{ width: `${Math.min(100, result.yieldBreakdown.selvedgeAndEndWastePct)}%` }}
            />
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-zinc-600 dark:text-zinc-400 font-mono tabular-nums">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-teal-600 inline-block" />
              Pattern Net Yield {result.yieldBreakdown.patternNetPct}% (
              {(result.totalPatternAreaCm2 / 10000).toFixed(2)} m²)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-amber-500 inline-block" />
              Inter-Piece &amp; Curve Loss {result.yieldBreakdown.interPieceGapPct}%
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-zinc-400 dark:bg-zinc-600 inline-block" />
              Selvedge &amp; End Remnant {result.yieldBreakdown.selvedgeAndEndWastePct}%
            </span>
          </div>
        </div>
      </div>

      {/* Piece Breakdown & Bolt Width Optimizer */}
      <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center p-0.5 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-950">
            <button
              type="button"
              onClick={() => setActiveBottomTab('pieces')}
              className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeBottomTab === 'pieces'
                  ? 'bg-teal-600 text-white'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
              }`}
            >
              Placed Pieces ({result.placements.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveBottomTab('widths')}
              className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeBottomTab === 'widths'
                  ? 'bg-teal-600 text-white'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
              }`}
            >
              Bolt Width Yield Comparison ({widthComparisons.length})
            </button>
          </div>
          <span className="text-xs text-zinc-500">
            {activeBottomTab === 'pieces'
              ? 'Select a row to highlight its position in the marker diagram'
              : 'Click any bolt width row to apply it to the marker layout'}
          </span>
        </div>

        {activeBottomTab === 'pieces' ? (
          <div className="overflow-x-auto max-h-[260px] overflow-y-auto border border-zinc-200 dark:border-zinc-800 rounded-md">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-zinc-50 dark:bg-zinc-950 text-zinc-500 sticky top-0 border-b border-zinc-200 dark:border-zinc-800">
                <tr>
                  <th className="py-2 px-3 font-medium">Code</th>
                  <th className="py-2 px-3 font-medium">Pattern Piece</th>
                  <th className="py-2 px-3 font-medium">Size</th>
                  <th className="py-2 px-3 font-medium text-right">Cut Box (cm)</th>
                  <th className="py-2 px-3 font-medium text-right">Net Area</th>
                  <th className="py-2 px-3 font-medium text-right">Yield Share</th>
                  <th className="py-2 px-3 font-medium text-right">Grain Angle</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {result.placements.map((pl) => {
                  const active = selectedId === pl.id;
                  const sharePct =
                    result.totalFabricAreaCm2 > 0
                      ? ((pl.areaCm2 / result.totalFabricAreaCm2) * 100).toFixed(1)
                      : '0.0';
                  return (
                    <tr
                      key={pl.id}
                      onClick={() => onSelectPiece(active ? null : pl.id)}
                      className={`cursor-pointer transition-colors ${
                        active
                          ? 'bg-teal-50 dark:bg-teal-950/40 text-zinc-900 dark:text-zinc-100'
                          : 'hover:bg-zinc-50 dark:hover:bg-zinc-800/50 text-zinc-700 dark:text-zinc-300'
                      }`}
                    >
                      <td className="py-2 px-3 font-mono font-medium text-teal-600 dark:text-teal-400">
                        {pl.code}
                      </td>
                      <td className="py-2 px-3">
                        {pl.pieceName}
                        {pl.onFold ? ' (On Fold)' : ''}
                      </td>
                      <td className="py-2 px-3 font-mono tabular-nums">{pl.sizeLabel}</td>
                      <td className="py-2 px-3 font-mono tabular-nums text-right">
                        {pl.widthCm} × {pl.heightCm}
                      </td>
                      <td className="py-2 px-3 font-mono tabular-nums text-right">
                        {pl.areaCm2} cm²
                      </td>
                      <td className="py-2 px-3 font-mono tabular-nums text-right">{sharePct}%</td>
                      <td className="py-2 px-3 font-mono tabular-nums text-right">
                        {pl.rotationDeg}°
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto border border-zinc-200 dark:border-zinc-800 rounded-md">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-zinc-50 dark:bg-zinc-950 text-zinc-500 border-b border-zinc-200 dark:border-zinc-800">
                <tr>
                  <th className="py-2 px-3 font-medium">Bolt Width</th>
                  <th className="py-2 px-3 font-medium text-right">Usable Width</th>
                  <th className="py-2 px-3 font-medium text-right">Required Length</th>
                  <th className="py-2 px-3 font-medium">Marker Efficiency</th>
                  <th className="py-2 px-3 font-medium text-right">Waste</th>
                  <th className="py-2 px-3 font-medium text-right">Est. Cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {widthComparisons.map((row) => (
                  <tr
                    key={row.widthCm}
                    onClick={() => onSelectWidthCm(row.widthCm)}
                    className={`cursor-pointer transition-colors ${
                      row.isCurrent
                        ? 'bg-teal-50 dark:bg-teal-950/40 text-zinc-900 dark:text-zinc-100'
                        : 'hover:bg-zinc-50 dark:hover:bg-zinc-800/50 text-zinc-700 dark:text-zinc-300'
                    }`}
                  >
                    <td className="py-2.5 px-3 font-mono tabular-nums font-medium">
                      {row.widthCm} cm
                      {row.isCurrent ? ' · Active' : ''}
                      {row.isOptimal ? ' · Best Yield' : ''}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-right">
                      {row.usableWidthCm} cm
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-right">
                      {row.requiredLengthMeters} m ({row.requiredLengthCm} cm)
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-2.5">
                        <div className="flex-1 h-2 rounded bg-zinc-200 dark:bg-zinc-800 overflow-hidden min-w-[80px]">
                          <div
                            className={`h-full ${row.isOptimal ? 'bg-teal-500' : 'bg-zinc-500 dark:bg-teal-700'}`}
                            style={{ width: `${Math.min(100, row.efficiencyPct)}%` }}
                          />
                        </div>
                        <span className="font-mono tabular-nums w-12 text-right font-medium">
                          {row.efficiencyPct}%
                        </span>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-right">
                      {row.wastePct}%
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-right font-medium">
                      {row.estimatedCost.toFixed(2)} {currency}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
