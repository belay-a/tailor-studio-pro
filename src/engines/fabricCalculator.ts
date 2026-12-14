import type { PatternPiece2D, Point2D } from '../types/tailor';
import { offsetPolygonOutward, polygonAreaCm2 } from './patternEngine';

export type NestingOrientation = 0 | 90 | 180 | 270;
export type NestingStrategy = 'auto' | 'interlock' | 'skyline' | 'shelf';

export interface MarkerPlacement {
  id: string;
  pieceId: string;
  pieceName: string;
  code: string;
  sizeLabel: string;
  xCm: number;
  yCm: number;
  widthCm: number;
  heightCm: number;
  areaCm2: number;
  bboxAreaCm2: number;
  rotationDeg: NestingOrientation;
  onFold: boolean;
  seamAllowanceCm: number;
  cutPolygonCm: Array<{ x: number; y: number }>;
  seamPolygonCm: Array<{ x: number; y: number }>;
  grainlineCm: { x1: number; y1: number; x2: number; y2: number };
}

export interface YieldBreakdown {
  patternNetPct: number;
  interPieceGapPct: number;
  selvedgeAndEndWastePct: number;
  largestOffcutLengthCm: number;
  largestOffcutWidthCm: number;
  largestOffcutAreaCm2: number;
}

export interface WidthComparisonPoint {
  widthCm: number;
  usableWidthCm: number;
  requiredLengthCm: number;
  requiredLengthMeters: number;
  efficiencyPct: number;
  wastePct: number;
  estimatedCost: number;
  isCurrent: boolean;
  isOptimal: boolean;
}

export interface FabricCalculationResult {
  fabricWidthCm: number;
  requiredLengthCm: number;
  requiredLengthMeters: number;
  requiredLengthYards: number;
  totalPatternAreaCm2: number;
  totalFabricAreaCm2: number;
  efficiencyPct: number;
  wastePct: number;
  wasteAreaCm2: number;
  estimatedFabricCost: number;
  placements: MarkerPlacement[];
  assumptions: string[];
  usableWidthCm: number;
  selvedgeCm: number;
  cuttingGapCm: number;
  strategyUsed: NestingStrategy;
  baselineLengthCm: number;
  baselineEfficiencyPct: number;
  savedLengthCm: number;
  savedLengthPct: number;
  savedCost: number;
  yieldBreakdown: YieldBreakdown;
}

export interface MarkerOptions {
  fabricWidthCm: number;
  pricePerMeter: number;
  napDirectional: boolean;
  printRepeatCm: number;
  shrinkageAllowancePct: number;
  sizeMultipliers: Array<{ sizeLabel: string; pieces: PatternPiece2D[]; garmentsCount: number }>;
  strategy?: NestingStrategy;
  allowCrossGrain?: boolean;
  cuttingGapCm?: number;
  selvedgeCm?: number;
  pieceRotations?: Record<string, NestingOrientation>;
}

interface OrientedVariant {
  rotationDeg: NestingOrientation;
  w: number;
  h: number;
  wCells: number;
  hCells: number;
  rowIntervals: Array<Array<[number, number]>>;
  cutPolyLocal: Array<{ x: number; y: number }>;
  seamPolyLocal: Array<{ x: number; y: number }>;
  grainlineLocal: { x1: number; y1: number; x2: number; y2: number };
}

interface PreparedPieceItem {
  id: string;
  pieceId: string;
  pieceName: string;
  code: string;
  sizeLabel: string;
  areaCm2: number;
  onFold: boolean;
  seamAllowanceCm: number;
  variants: Record<NestingOrientation, OrientedVariant>;
}

function normalizePolygonToRoll(
  poly: Point2D[],
  minX: number,
  minY: number,
  spanX: number,
  spanY: number,
  rotationDeg: NestingOrientation
): Array<{ x: number; y: number }> {
  // Pattern coordinates: y runs along garment length (grainline -> marker X), x runs across garment width (marker Y)
  return poly.map((p) => {
    const x0 = p.y - minY;
    const y0 = p.x - minX;
    if (rotationDeg === 0) return { x: x0, y: y0 };
    if (rotationDeg === 180) return { x: spanY - x0, y: spanX - y0 };
    if (rotationDeg === 90) return { x: spanX - y0, y: x0 };
    return { x: y0, y: spanY - x0 };
  });
}

function normalizeSegmentToRoll(
  start: Point2D,
  end: Point2D,
  minX: number,
  minY: number,
  spanX: number,
  spanY: number,
  rotationDeg: NestingOrientation
): { x1: number; y1: number; x2: number; y2: number } {
  const pts = normalizePolygonToRoll([start, end], minX, minY, spanX, spanY, rotationDeg);
  return { x1: pts[0].x, y1: pts[0].y, x2: pts[1].x, y2: pts[1].y };
}

function scanlineIntervalsForRow(
  poly: Array<{ x: number; y: number }>,
  ySample: number
): Array<[number, number]> {
  const xs: number[] = [];
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    if ((a.y <= ySample && b.y > ySample) || (b.y <= ySample && a.y > ySample)) {
      const t = (ySample - a.y) / (b.y - a.y);
      xs.push(a.x + t * (b.x - a.x));
    }
  }
  xs.sort((a, b) => a - b);
  const intervals: Array<[number, number]> = [];
  for (let i = 0; i + 1 < xs.length; i += 2) {
    if (xs[i + 1] >= xs[i]) {
      intervals.push([xs[i], xs[i + 1]]);
    }
  }
  return intervals;
}

function buildRowOccupancyIntervals(
  poly: Array<{ x: number; y: number }>,
  w: number,
  h: number,
  gapCm: number,
  repeatPadCm = 0
): { wCells: number; hCells: number; rowIntervals: Array<Array<[number, number]>> } {
  const halfGap = gapCm * 0.5;
  const wCells = Math.max(1, Math.ceil(w + gapCm + repeatPadCm));
  const hCells = Math.max(1, Math.ceil(h + gapCm));
  const rowIntervals: Array<Array<[number, number]>> = [];

  for (let dy = 0; dy < hCells; dy++) {
    const yMid = dy + 0.5 - halfGap;
    const samples = [yMid - 0.45, yMid, yMid + 0.45];
    let minX = Infinity;
    let maxX = -Infinity;
    for (const sy of samples) {
      const clampedY = Math.max(0.01, Math.min(h - 0.01, sy));
      const ivs = scanlineIntervalsForRow(poly, clampedY);
      for (const [a, b] of ivs) {
        if (a < minX) minX = a;
        if (b > maxX) maxX = b;
      }
    }
    if (!Number.isFinite(minX) || !Number.isFinite(maxX)) {
      rowIntervals.push([[0, wCells]]);
    } else {
      const xStart = Math.max(0, Math.floor(minX));
      const xEnd = Math.min(wCells, Math.ceil(maxX + gapCm + repeatPadCm));
      rowIntervals.push([[xStart, Math.max(xStart + 1, xEnd)]]);
    }
  }

  return { wCells, hCells, rowIntervals };
}

function buildOrientedVariant(
  piece: PatternPiece2D,
  cutPoly: Point2D[],
  minX: number,
  minY: number,
  spanX: number,
  spanY: number,
  repeatPadCm: number,
  gapCm: number,
  rotationDeg: NestingOrientation
): OrientedVariant {
  const cutLocal = normalizePolygonToRoll(cutPoly, minX, minY, spanX, spanY, rotationDeg);
  const seamLocal = normalizePolygonToRoll(piece.points, minX, minY, spanX, spanY, rotationDeg);
  const grainLocal = normalizeSegmentToRoll(
    piece.grainline?.start || { x: minX + spanX * 0.5, y: minY + 4 },
    piece.grainline?.end || { x: minX + spanX * 0.5, y: minY + Math.max(6, spanY - 4) },
    minX,
    minY,
    spanX,
    spanY,
    rotationDeg
  );

  const isVerticalSwap = rotationDeg === 90 || rotationDeg === 270;
  const w = Number(((isVerticalSwap ? spanX : spanY) + repeatPadCm).toFixed(1));
  const h = Number((isVerticalSwap ? spanY : spanX).toFixed(1));
  const mask = buildRowOccupancyIntervals(cutLocal, isVerticalSwap ? spanX : spanY, h, gapCm, repeatPadCm);

  return {
    rotationDeg,
    w,
    h,
    wCells: Math.max(mask.wCells, Math.ceil(w + gapCm)),
    hCells: mask.hCells,
    rowIntervals: mask.rowIntervals,
    cutPolyLocal: cutLocal.map((p) => ({ x: Number(p.x.toFixed(2)), y: Number(p.y.toFixed(2)) })),
    seamPolyLocal: seamLocal.map((p) => ({ x: Number(p.x.toFixed(2)), y: Number(p.y.toFixed(2)) })),
    grainlineLocal: {
      x1: Number(grainLocal.x1.toFixed(2)),
      y1: Number(grainLocal.y1.toFixed(2)),
      x2: Number(grainLocal.x2.toFixed(2)),
      y2: Number(grainLocal.y2.toFixed(2)),
    },
  };
}

function materializePlacement(
  item: PreparedPieceItem,
  variant: OrientedVariant,
  xCm: number,
  yCm: number
): MarkerPlacement {
  const rx = Number(xCm.toFixed(1));
  const ry = Number(yCm.toFixed(1));
  return {
    id: item.id,
    pieceId: item.pieceId,
    pieceName: item.pieceName,
    code: item.code,
    sizeLabel: item.sizeLabel,
    xCm: rx,
    yCm: ry,
    widthCm: variant.w,
    heightCm: variant.h,
    areaCm2: Math.round(item.areaCm2),
    bboxAreaCm2: Math.round(variant.w * variant.h),
    rotationDeg: variant.rotationDeg,
    onFold: item.onFold,
    seamAllowanceCm: item.seamAllowanceCm,
    cutPolygonCm: variant.cutPolyLocal.map((p) => ({
      x: Number((rx + p.x).toFixed(2)),
      y: Number((ry + p.y).toFixed(2)),
    })),
    seamPolygonCm: variant.seamPolyLocal.map((p) => ({
      x: Number((rx + p.x).toFixed(2)),
      y: Number((ry + p.y).toFixed(2)),
    })),
    grainlineCm: {
      x1: Number((rx + variant.grainlineLocal.x1).toFixed(2)),
      y1: Number((ry + variant.grainlineLocal.y1).toFixed(2)),
      x2: Number((rx + variant.grainlineLocal.x2).toFixed(2)),
      y2: Number((ry + variant.grainlineLocal.y2).toFixed(2)),
    },
  };
}

function runShelfLayout(
  items: PreparedPieceItem[],
  usableWidth: number,
  selvedgeCm: number,
  gapCm: number,
  pieceRotations?: Record<string, NestingOrientation>
): { placements: MarkerPlacement[]; baseLengthCm: number } {
  const sorted = [...items].sort((a, b) => b.variants[0].h - a.variants[0].h);
  const placements: MarkerPlacement[] = [];
  let cursorX = 0;
  let cursorY = 0;
  let shelfWidthX = 0;

  for (const item of sorted) {
    const manualRot = pieceRotations?.[item.id];
    const variant = manualRot !== undefined ? item.variants[manualRot] : item.variants[0];
    const clampedH = Math.min(usableWidth, variant.h);
    if (cursorY + clampedH > usableWidth && cursorY > 0) {
      cursorX += shelfWidthX + gapCm;
      cursorY = 0;
      shelfWidthX = 0;
    }
    placements.push(materializePlacement(item, variant, cursorX, cursorY + selvedgeCm));
    cursorY += clampedH + gapCm;
    shelfWidthX = Math.max(shelfWidthX, variant.w);
  }

  const baseLengthCm = placements.length > 0 ? cursorX + shelfWidthX + 2 : 0;
  return { placements, baseLengthCm };
}

function runPolygonGridPack(
  orderedItems: PreparedPieceItem[],
  allowedOrientations: NestingOrientation[],
  usableWidth: number,
  selvedgeCm: number,
  gapCm: number,
  pieceRotations?: Record<string, NestingOrientation>
): { placements: MarkerPlacement[]; baseLengthCm: number; occGrid: Uint8Array; gridW: number; gridH: number } {
  const gridH = Math.max(1, Math.floor(usableWidth + gapCm));
  const maxTheoreticalLen = Math.max(
    140,
    Math.ceil(orderedItems.reduce((s, it) => s + Math.max(it.variants[0].w, it.variants[0].h) + gapCm, 24))
  );
  const gridW = maxTheoreticalLen;
  const occGrid = new Uint8Array(gridH * gridW);

  const canFit = (variant: OrientedVariant, gx: number, gy: number): boolean => {
    if (gx < 0 || gy < 0 || gx + variant.wCells > gridW) return false;
    if (gy + variant.h > usableWidth + 0.3) return false;
    const rows = variant.rowIntervals;
    for (let dy = 0; dy < rows.length; dy++) {
      const yRow = gy + dy;
      if (yRow >= gridH) return false;
      const rowOffset = yRow * gridW;
      const ivs = rows[dy];
      for (let k = 0; k < ivs.length; k++) {
        const [x0, x1] = ivs[k];
        const start = gx + x0;
        const end = Math.min(gridW, gx + x1);
        for (let cx = start; cx < end; cx++) {
          if (occGrid[rowOffset + cx] !== 0) return false;
        }
      }
    }
    return true;
  };

  const stamp = (variant: OrientedVariant, gx: number, gy: number) => {
    const rows = variant.rowIntervals;
    for (let dy = 0; dy < rows.length; dy++) {
      const yRow = gy + dy;
      if (yRow >= gridH) continue;
      const rowOffset = yRow * gridW;
      const ivs = rows[dy];
      for (let k = 0; k < ivs.length; k++) {
        const [x0, x1] = ivs[k];
        const start = gx + x0;
        const end = Math.min(gridW, gx + x1);
        occGrid.fill(1, rowOffset + start, rowOffset + end);
      }
    }
  };

  const placements: MarkerPlacement[] = [];
  let maxUsedX = 0;
  let earliestOpenX = 0;
  const xStep = orderedItems.length > 12 ? 2 : 1;
  const yStep = orderedItems.length > 18 ? 2 : 1;

  for (const item of orderedItems) {
    const manualRot = pieceRotations?.[item.id];
    const candidateRots: NestingOrientation[] =
      manualRot !== undefined ? [manualRot] : allowedOrientations;

    let bestChoice: {
      variant: OrientedVariant;
      gx: number;
      gy: number;
      rightEdge: number;
      score: number;
    } | null = null;

    for (const rot of candidateRots) {
      const variant = item.variants[rot];
      // If a piece is wider than usableWidth in this orientation, skip unless it's the sole fallback
      if (variant.h > usableWidth + 0.3 && candidateRots.length > 1) continue;

      const maxGy = Math.max(0, Math.floor(usableWidth - Math.min(usableWidth, variant.h)));
      const searchBoundX = bestChoice ? Math.min(gridW - variant.wCells, bestChoice.rightEdge) : gridW - variant.wCells;

      for (let gx = earliestOpenX; gx <= searchBoundX; gx += xStep) {
        if (bestChoice && gx + variant.w > bestChoice.rightEdge + 0.5) break;
        let placedThisRot = false;
        for (let gy = 0; gy <= maxGy; gy += yStep) {
          if (canFit(variant, gx, gy)) {
            // Refine 1 cm left and 1 cm up if coarse steps skipped a tighter fit
            let exactGx = gx;
            let exactGy = gy;
            if (xStep > 1 && exactGx > 0 && canFit(variant, exactGx - 1, exactGy)) {
              exactGx -= 1;
            }
            if (yStep > 1 && exactGy > 0 && canFit(variant, exactGx, exactGy - 1)) {
              exactGy -= 1;
            }
            const rightEdge = exactGx + variant.w;
            const expandedMax = Math.max(maxUsedX, rightEdge);
            // Primary objective: minimize marker roll extension; secondary: leftmost X, then bottom-most Y
            const score = expandedMax * 10000 + exactGx * 10 + exactGy * 0.1;
            if (!bestChoice || score < bestChoice.score) {
              bestChoice = { variant, gx: exactGx, gy: exactGy, rightEdge, score };
            }
            placedThisRot = true;
            break;
          }
        }
        if (placedThisRot) break;
      }
    }

    if (!bestChoice) {
      const fallbackVar = item.variants[candidateRots[0] || 0];
      const gx = Math.min(gridW - fallbackVar.wCells, Math.ceil(maxUsedX + gapCm));
      bestChoice = {
        variant: fallbackVar,
        gx: Math.max(0, gx),
        gy: 0,
        rightEdge: Math.max(0, gx) + fallbackVar.w,
        score: 0,
      };
    }

    stamp(bestChoice.variant, bestChoice.gx, bestChoice.gy);
    placements.push(
      materializePlacement(item, bestChoice.variant, bestChoice.gx, bestChoice.gy + selvedgeCm)
    );
    maxUsedX = Math.max(maxUsedX, bestChoice.rightEdge);

    while (earliestOpenX < maxUsedX) {
      let colFull = true;
      for (let y = 0; y < Math.floor(usableWidth); y++) {
        if (occGrid[y * gridW + earliestOpenX] === 0) {
          colFull = false;
          break;
        }
      }
      if (!colFull) break;
      earliestOpenX++;
    }
  }

  const baseLengthCm = placements.length > 0 ? maxUsedX + 2 : 0;
  return { placements, baseLengthCm, occGrid, gridW, gridH };
}

function findLargestOffcut(
  occGrid: Uint8Array | null,
  gridW: number,
  usableWidth: number,
  maxPlacedX: number,
  totalLengthCm: number
): { lengthCm: number; widthCm: number; areaCm2: number } {
  const endTailLen = Math.max(0, totalLengthCm - maxPlacedX);
  let bestArea = endTailLen * usableWidth;
  let bestLen = endTailLen;
  let bestWid = usableWidth;

  if (!occGrid || maxPlacedX <= 1) {
    return {
      lengthCm: Number(bestLen.toFixed(1)),
      widthCm: Number(bestWid.toFixed(1)),
      areaCm2: Math.round(bestArea),
    };
  }

  // Scan contiguous free rectangle in trailing region of placed length using histogram stack
  const scanW = Math.min(gridW, Math.ceil(maxPlacedX));
  const scanH = Math.max(1, Math.floor(usableWidth));
  const heights = new Int32Array(scanW);

  for (let y = 0; y < scanH; y++) {
    const rowOff = y * gridW;
    for (let x = 0; x < scanW; x++) {
      heights[x] = occGrid[rowOff + x] === 0 ? heights[x] + 1 : 0;
    }
    const stack: number[] = [];
    for (let x = 0; x <= scanW; x++) {
      const curH = x === scanW ? 0 : heights[x];
      while (stack.length > 0 && heights[stack[stack.length - 1]] > curH) {
        const h = heights[stack.pop()!];
        const w = stack.length === 0 ? x : x - stack[stack.length - 1] - 1;
        const area = w * h;
        if (w >= 12 && h >= 12 && area > bestArea) {
          bestArea = area;
          bestLen = w;
          bestWid = h;
        }
      }
      stack.push(x);
    }
  }

  return {
    lengthCm: Number(bestLen.toFixed(1)),
    widthCm: Number(bestWid.toFixed(1)),
    areaCm2: Math.round(bestArea),
  };
}

function prepareMarkerItems(options: MarkerOptions, gapCm: number): PreparedPieceItem[] {
  const items: PreparedPieceItem[] = [];
  const repeatPad = options.printRepeatCm > 0 ? options.printRepeatCm * 0.25 : 0;

  for (const batch of options.sizeMultipliers) {
    if (batch.garmentsCount <= 0) continue;
    for (const piece of batch.pieces) {
      const cutPoly = offsetPolygonOutward(piece.points, piece.seamAllowanceCm);
      const xs = cutPoly.map((p) => p.x);
      const ys = cutPoly.map((p) => p.y);
      const minX = Math.min(...xs);
      const minY = Math.min(...ys);
      const spanX = Math.max(4, Math.max(...xs) - minX);
      const spanY = Math.max(4, Math.max(...ys) - minY);
      const area = polygonAreaCm2(cutPoly);
      const qty = Math.max(1, piece.cutQty);
      const sharedVariants = {
        0: buildOrientedVariant(piece, cutPoly, minX, minY, spanX, spanY, repeatPad, gapCm, 0),
        90: buildOrientedVariant(piece, cutPoly, minX, minY, spanX, spanY, repeatPad, gapCm, 90),
        180: buildOrientedVariant(piece, cutPoly, minX, minY, spanX, spanY, repeatPad, gapCm, 180),
        270: buildOrientedVariant(piece, cutPoly, minX, minY, spanX, spanY, repeatPad, gapCm, 270),
      };
      const onFold = Boolean(piece.onFold && !piece.unfolded);

      for (let g = 0; g < batch.garmentsCount; g++) {
        for (let q = 0; q < qty; q++) {
          items.push({
            id: `${batch.sizeLabel}-${piece.id}-${g}-${q}`,
            pieceId: piece.id,
            pieceName: piece.name,
            code: piece.code,
            sizeLabel: batch.sizeLabel,
            areaCm2: area,
            onFold,
            seamAllowanceCm: piece.seamAllowanceCm,
            variants: sharedVariants,
          });
        }
      }
    }
  }

  return items;
}

export function calculateMarkerLayout(options: MarkerOptions): FabricCalculationResult {
  const gapCm = Math.max(0.2, options.cuttingGapCm ?? 1.2);
  const items = prepareMarkerItems(options, gapCm);
  return calculateMarkerLayoutFromItems(options, items, gapCm);
}

function calculateMarkerLayoutFromItems(
  options: MarkerOptions,
  items: PreparedPieceItem[],
  gapCm: number
): FabricCalculationResult {
  const selvedgeCm = Math.max(0, options.selvedgeCm ?? 1.5);
  const usableWidth = Math.max(36, options.fabricWidthCm - selvedgeCm * 2);
  const requestedStrategy: NestingStrategy = options.strategy || 'auto';
  const allowCrossGrain = Boolean(options.allowCrossGrain) && !options.napDirectional;

  const totalPatternAreaCm2 = items.reduce((s, it) => s + it.areaCm2, 0);

  // Baseline shelf run (without manual overrides if comparing, or respecting options)
  const shelfRun = runShelfLayout(items, usableWidth, selvedgeCm, gapCm, options.pieceRotations);

  const effectiveStrategy: NestingStrategy =
    requestedStrategy === 'auto'
      ? options.napDirectional
        ? 'skyline'
        : 'interlock'
      : requestedStrategy;

  let chosenPlacements = shelfRun.placements;
  let chosenBaseLengthCm = shelfRun.baseLengthCm;
  let chosenGrid: { occGrid: Uint8Array; gridW: number } | null = null;

  if (effectiveStrategy !== 'shelf' && items.length > 0) {
    const allowedRots: NestingOrientation[] =
      effectiveStrategy === 'skyline' || options.napDirectional
        ? [0]
        : allowCrossGrain
          ? [0, 180, 90, 270]
          : [0, 180];

    const orderings: PreparedPieceItem[][] = [
      [...items].sort((a, b) => b.variants[0].h - a.variants[0].h || b.areaCm2 - a.areaCm2),
      [...items].sort((a, b) => b.areaCm2 - a.areaCm2 || b.variants[0].w - a.variants[0].w),
      [...items].sort(
        (a, b) =>
          b.variants[0].w + b.variants[0].h - (a.variants[0].w + a.variants[0].h)
      ),
    ];

    let bestRun: ReturnType<typeof runPolygonGridPack> | null = null;
    for (const ordered of orderings) {
      const candidate = runPolygonGridPack(
        ordered,
        allowedRots,
        usableWidth,
        selvedgeCm,
        gapCm,
        options.pieceRotations
      );
      if (!bestRun || candidate.baseLengthCm < bestRun.baseLengthCm) {
        bestRun = candidate;
      }
    }

    if (bestRun && (bestRun.baseLengthCm <= shelfRun.baseLengthCm || Object.keys(options.pieceRotations || {}).length > 0)) {
      chosenPlacements = bestRun.placements;
      chosenBaseLengthCm = bestRun.baseLengthCm;
      chosenGrid = { occGrid: bestRun.occGrid, gridW: bestRun.gridW };
    }
  }

  const napMultiplier = options.napDirectional ? 1.06 : 1.0;
  const shrinkageMultiplier = 1 + Math.max(0, options.shrinkageAllowancePct) / 100;
  const totalMultiplier = napMultiplier * shrinkageMultiplier;

  const requiredLengthCm = Number((chosenBaseLengthCm * totalMultiplier).toFixed(1));
  const requiredLengthMeters = Number((requiredLengthCm / 100).toFixed(2));
  const requiredLengthYards = Number((requiredLengthMeters * 1.09361).toFixed(2));

  const baselineLengthCm = Number((shelfRun.baseLengthCm * totalMultiplier).toFixed(1));
  const baselineTotalAreaCm2 = Math.max(1, baselineLengthCm * options.fabricWidthCm);
  const baselineEfficiencyPct =
    items.length > 0
      ? Math.min(98, Number(((totalPatternAreaCm2 / baselineTotalAreaCm2) * 100).toFixed(1)))
      : 0;

  const totalFabricAreaCm2 = Math.max(1, requiredLengthCm * options.fabricWidthCm);
  const efficiencyPct =
    items.length > 0
      ? Math.min(98, Number(((totalPatternAreaCm2 / totalFabricAreaCm2) * 100).toFixed(1)))
      : 0;
  const wastePct = items.length > 0 ? Number((100 - efficiencyPct).toFixed(1)) : 0;
  const wasteAreaCm2 =
    items.length > 0 ? Math.max(0, Math.round(totalFabricAreaCm2 - totalPatternAreaCm2)) : 0;
  const estimatedFabricCost = Number((requiredLengthMeters * options.pricePerMeter).toFixed(2));

  const savedLengthCm = Number(Math.max(0, baselineLengthCm - requiredLengthCm).toFixed(1));
  const savedLengthPct =
    baselineLengthCm > 0 ? Number(((savedLengthCm / baselineLengthCm) * 100).toFixed(1)) : 0;
  const savedCost = Number(((savedLengthCm / 100) * options.pricePerMeter).toFixed(2));

  const selvedgeAreaCm2 = requiredLengthCm * (selvedgeCm * 2);
  const maxPlacedX = chosenPlacements.reduce((m, p) => Math.max(m, p.xCm + p.widthCm), 0);
  const endTailAreaCm2 = Math.max(0, (requiredLengthCm - maxPlacedX) * usableWidth);
  const selvedgeAndEndWastePct =
    items.length > 0
      ? Number(
          Math.min(
            wastePct,
            ((selvedgeAreaCm2 + endTailAreaCm2) / totalFabricAreaCm2) * 100
          ).toFixed(1)
        )
      : 0;
  const interPieceGapPct =
    items.length > 0
      ? Number(Math.max(0, wastePct - selvedgeAndEndWastePct).toFixed(1))
      : 0;

  const offcut = findLargestOffcut(
    chosenGrid?.occGrid || null,
    chosenGrid?.gridW || 0,
    usableWidth,
    maxPlacedX,
    requiredLengthCm
  );

  const assumptions = [
    `Usable width ${usableWidth.toFixed(1)} cm (${(selvedgeCm * 2).toFixed(1)} cm subtracted for ${selvedgeCm} cm selvedges).`,
    `Cutting buffer ${gapCm.toFixed(1)} cm between nested pattern silhouettes.`,
    options.napDirectional
      ? 'One-way directional nap/pile layout enforced (0° grain only, +6% allowance).'
      : allowCrossGrain
        ? 'Two-way interlock + 90° cross-grain rotation permitted.'
        : 'Two-way grain-aligned interlock (0° / 180°) permitted.',
    options.printRepeatCm > 0
      ? `Print matching allowance included for ${options.printRepeatCm} cm repeat.`
      : 'Solid / non-directional print alignment.',
    `Pre-shrinkage allowance: ${options.shrinkageAllowancePct}%.`,
  ];

  return {
    fabricWidthCm: options.fabricWidthCm,
    requiredLengthCm,
    requiredLengthMeters,
    requiredLengthYards,
    totalPatternAreaCm2: Math.round(totalPatternAreaCm2),
    totalFabricAreaCm2: Math.round(totalFabricAreaCm2),
    efficiencyPct,
    wastePct,
    wasteAreaCm2,
    estimatedFabricCost,
    placements: chosenPlacements,
    assumptions,
    usableWidthCm: Number(usableWidth.toFixed(1)),
    selvedgeCm,
    cuttingGapCm: gapCm,
    strategyUsed: effectiveStrategy,
    baselineLengthCm,
    baselineEfficiencyPct,
    savedLengthCm,
    savedLengthPct,
    savedCost,
    yieldBreakdown: {
      patternNetPct: efficiencyPct,
      interPieceGapPct,
      selvedgeAndEndWastePct,
      largestOffcutLengthCm: offcut.lengthCm,
      largestOffcutWidthCm: offcut.widthCm,
      largestOffcutAreaCm2: offcut.areaCm2,
    },
  };
}

export function compareFabricWidths(
  options: MarkerOptions,
  standardWidths = [115, 135, 145, 150, 160]
): WidthComparisonPoint[] {
  const unique = Array.from(
    new Set([...standardWidths, Math.round(options.fabricWidthCm)].filter((w) => w >= 50))
  ).sort((a, b) => a - b);

  const gapCm = Math.max(0.2, options.cuttingGapCm ?? 1.2);
  const preparedItems = prepareMarkerItems(options, gapCm);

  const runs = unique.map((widthCm) => {
    const res = calculateMarkerLayoutFromItems(
      {
        ...options,
        fabricWidthCm: widthCm,
        pieceRotations: undefined,
      },
      preparedItems,
      gapCm
    );
    return {
      widthCm,
      usableWidthCm: res.usableWidthCm,
      requiredLengthCm: res.requiredLengthCm,
      requiredLengthMeters: res.requiredLengthMeters,
      efficiencyPct: res.efficiencyPct,
      wastePct: res.wastePct,
      estimatedCost: res.estimatedFabricCost,
      isCurrent: Math.abs(widthCm - options.fabricWidthCm) < 0.6,
      isOptimal: false,
    };
  });

  if (runs.length > 0) {
    let bestIdx = 0;
    for (let i = 1; i < runs.length; i++) {
      if (runs[i].efficiencyPct > runs[bestIdx].efficiencyPct) {
        bestIdx = i;
      }
    }
    runs[bestIdx].isOptimal = true;
  }

  return runs;
}
