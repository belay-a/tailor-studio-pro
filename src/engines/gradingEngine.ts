import type { PatternPiece2D, Point2D, SizeCode } from '../types/tailor';
import { polygonAreaCm2 } from './patternEngine';

export interface GradeStep {
  size: Exclude<SizeCode, 'CUSTOM'>;
  euSize: string;
  ukSize: string;
  usSize: string;
  bustDeltaCm: number;
  waistDeltaCm: number;
  hipDeltaCm: number;
  lengthDeltaCm: number;
}

export const STANDARD_GRADING_TABLE: GradeStep[] = [
  { size: 'XS', euSize: '34', ukSize: '6', usSize: '2', bustDeltaCm: -10, waistDeltaCm: -9, hipDeltaCm: -9, lengthDeltaCm: -3 },
  { size: 'S', euSize: '36', ukSize: '8', usSize: '4', bustDeltaCm: -5, waistDeltaCm: -4.5, hipDeltaCm: -4.5, lengthDeltaCm: -1.5 },
  { size: 'M', euSize: '38', ukSize: '10', usSize: '6', bustDeltaCm: 0, waistDeltaCm: 0, hipDeltaCm: 0, lengthDeltaCm: 0 },
  { size: 'L', euSize: '40-42', ukSize: '12-14', usSize: '8-10', bustDeltaCm: 6, waistDeltaCm: 6, hipDeltaCm: 6, lengthDeltaCm: 1.5 },
  { size: 'XL', euSize: '44', ukSize: '16', usSize: '12', bustDeltaCm: 13, waistDeltaCm: 13, hipDeltaCm: 13, lengthDeltaCm: 3 },
  { size: 'XXL', euSize: '46-48', ukSize: '18-20', usSize: '14-16', bustDeltaCm: 21, waistDeltaCm: 21, hipDeltaCm: 21, lengthDeltaCm: 4.5 },
];

export const CHILDRENS_GRADING_TABLE = [
  { label: '4Y (104 cm)', bustDeltaCm: -34, waistDeltaCm: -20, hipDeltaCm: -36, lengthDeltaCm: -32 },
  { label: '6Y (116 cm)', bustDeltaCm: -30, waistDeltaCm: -18, hipDeltaCm: -32, lengthDeltaCm: -26 },
  { label: '8Y (128 cm)', bustDeltaCm: -26, waistDeltaCm: -15, hipDeltaCm: -27, lengthDeltaCm: -20 },
  { label: '10Y (140 cm)', bustDeltaCm: -20, waistDeltaCm: -12, hipDeltaCm: -21, lengthDeltaCm: -14 },
  { label: '12Y (152 cm)', bustDeltaCm: -14, waistDeltaCm: -9, hipDeltaCm: -15, lengthDeltaCm: -8 },
];

export interface GradedPieceSet {
  sizeLabel: string;
  pieces: PatternPiece2D[];
  widthDeltaCm: number;
  lengthDeltaCm: number;
  totalAreaCm2: number;
}

export function gradePatternPieces(
  basePieces: PatternPiece2D[],
  bustDeltaCm: number,
  lengthDeltaCm: number,
  sizeLabel: string
): GradedPieceSet {
  const quarterWidthShift = bustDeltaCm / 4;

  const graded = basePieces.map((piece) => {
    const xs = piece.points.map((p) => p.x);
    const ys = piece.points.map((p) => p.y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const spanX = Math.max(1, maxX - minX);
    const spanY = Math.max(1, maxY - minY);

    const scalePoint = (pt: Point2D): Point2D => {
      const rx = (pt.x - minX) / spanX;
      const ry = (pt.y - minY) / spanY;
      const dx = rx * quarterWidthShift;
      const dy = ry * lengthDeltaCm;
      return {
        ...pt,
        x: Number((pt.x + dx).toFixed(2)),
        y: Number((pt.y + dy).toFixed(2)),
        cx1: pt.cx1 !== undefined ? Number((pt.cx1 + ((pt.cx1 - minX) / spanX) * quarterWidthShift).toFixed(2)) : undefined,
        cy1: pt.cy1 !== undefined ? Number((pt.cy1 + ((pt.cy1 - minY) / spanY) * lengthDeltaCm).toFixed(2)) : undefined,
        cx2: pt.cx2 !== undefined ? Number((pt.cx2 + ((pt.cx2 - minX) / spanX) * quarterWidthShift).toFixed(2)) : undefined,
        cy2: pt.cy2 !== undefined ? Number((pt.cy2 + ((pt.cy2 - minY) / spanY) * lengthDeltaCm).toFixed(2)) : undefined,
      };
    };

    return {
      ...piece,
      points: piece.points.map(scalePoint),
      grainline: {
        start: scalePoint(piece.grainline.start),
        end: scalePoint(piece.grainline.end),
      },
      darts: piece.darts.map((d) => ({
        ...d,
        apex: scalePoint(d.apex),
        legLeft: scalePoint(d.legLeft),
        legRight: scalePoint(d.legRight),
      })),
    };
  });

  const totalAreaCm2 = Math.round(
    graded.reduce((sum, p) => sum + polygonAreaCm2(p.points) * p.cutQty, 0)
  );

  return {
    sizeLabel,
    pieces: graded,
    widthDeltaCm: Number(quarterWidthShift.toFixed(2)),
    lengthDeltaCm: Number(lengthDeltaCm.toFixed(2)),
    totalAreaCm2,
  };
}
