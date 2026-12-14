import { jsPDF } from 'jspdf';
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { OBJExporter } from 'three/examples/jsm/exporters/OBJExporter.js';
import { DEFAULT_MEASUREMENTS_CM } from '../lib/units';
import type {
  BodyMeasurements,
  OrderRecord,
  PatternParameters,
  PatternPiece2D,
} from '../types/tailor';
import { offsetPolygonOutward, polygonAreaCm2, polylineLength } from './patternEngine';

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function getLayoutBounds(pieces: PatternPiece2D[]) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const p of pieces) {
    const ox = p.offsetX || 0;
    const oy = p.offsetY || 0;
    const cut = offsetPolygonOutward(p.points, p.seamAllowanceCm);
    for (const pt of cut) {
      minX = Math.min(minX, pt.x + ox);
      minY = Math.min(minY, pt.y + oy);
      maxX = Math.max(maxX, pt.x + ox);
      maxY = Math.max(maxY, pt.y + oy);
    }
  }
  if (!Number.isFinite(minX)) {
    return { minX: 0, minY: 0, widthCm: 60, heightCm: 80 };
  }
  return {
    minX,
    minY,
    widthCm: Math.max(20, maxX - minX + 10),
    heightCm: Math.max(20, maxY - minY + 10),
  };
}

export function exportPatternSVG(
  pieces: PatternPiece2D[],
  projectName: string,
  params: PatternParameters
) {
  const bounds = getLayoutBounds(pieces);
  const pad = 5;
  const wMm = (bounds.widthCm + pad * 2) * 10;
  const hMm = (bounds.heightCm + pad * 2) * 10;

  const piecePaths = pieces
    .map((p) => {
      const ox = (p.offsetX || 0) - bounds.minX + pad;
      const oy = (p.offsetY || 0) - bounds.minY + pad;
      const seamPts = p.points.map((pt) => `${((pt.x + ox) * 10).toFixed(2)},${((pt.y + oy) * 10).toFixed(2)}`).join(' ');
      const cutPts = offsetPolygonOutward(p.points, p.seamAllowanceCm)
        .map((pt) => `${((pt.x + ox) * 10).toFixed(2)},${((pt.y + oy) * 10).toFixed(2)}`)
        .join(' ');

      const gx1 = ((p.grainline.start.x + ox) * 10).toFixed(2);
      const gy1 = ((p.grainline.start.y + oy) * 10).toFixed(2);
      const gx2 = ((p.grainline.end.x + ox) * 10).toFixed(2);
      const gy2 = ((p.grainline.end.y + oy) * 10).toFixed(2);

      const dartsSvg = p.darts
        .map(
          (d) =>
            `<polyline points="${((d.legLeft.x + ox) * 10).toFixed(2)},${((d.legLeft.y + oy) * 10).toFixed(2)} ${((d.apex.x + ox) * 10).toFixed(2)},${((d.apex.y + oy) * 10).toFixed(2)} ${((d.legRight.x + ox) * 10).toFixed(2)},${((d.legRight.y + oy) * 10).toFixed(2)}" fill="none" stroke="#f59e0b" stroke-width="1.2" />`
        )
        .join('');

      const diamondDartsSvg = (p.diamondDarts || [])
        .map(
          (dd) =>
            `<polygon points="${((dd.top.x + ox) * 10).toFixed(2)},${((dd.top.y + oy) * 10).toFixed(2)} ${((dd.right.x + ox) * 10).toFixed(2)},${((dd.right.y + oy) * 10).toFixed(2)} ${((dd.bottom.x + ox) * 10).toFixed(2)},${((dd.bottom.y + oy) * 10).toFixed(2)} ${((dd.left.x + ox) * 10).toFixed(2)},${((dd.left.y + oy) * 10).toFixed(2)}" fill="none" stroke="#f59e0b" stroke-width="1.2" />`
        )
        .join('');

      const cx = (((p.grainline.start.x + p.grainline.end.x) / 2 + ox) * 10).toFixed(2);
      const cy = (((p.grainline.start.y + p.grainline.end.y) / 2 + oy) * 10).toFixed(2);

      return `<g id="${p.id}">
        <polygon points="${cutPts}" fill="none" stroke="#0f766e" stroke-width="1.5" />
        <polygon points="${seamPts}" fill="none" stroke="#18181b" stroke-width="1.2" stroke-dasharray="6,4" />
        <line x1="${gx1}" y1="${gy1}" x2="${gx2}" y2="${gy2}" stroke="#0284c7" stroke-width="1.4" />
        ${dartsSvg}
        ${diamondDartsSvg}
        <text x="${cx}" y="${cy}" font-family="sans-serif" font-size="14" fill="#18181b" text-anchor="middle">${p.name} (${p.code}) - Cut ${p.cutQty}${p.onFold ? ' ON FOLD' : ''} - SA ${p.seamAllowanceCm}cm</text>
      </g>`;
    })
    .join('\n');

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${wMm.toFixed(1)}mm" height="${hMm.toFixed(1)}mm" viewBox="0 0 ${wMm.toFixed(1)} ${hMm.toFixed(1)}">
  <rect x="20" y="20" width="100" height="100" fill="none" stroke="#000" stroke-width="1.5" />
  <text x="70" y="75" font-family="sans-serif" font-size="11" text-anchor="middle">10x10 cm</text>
  <text x="140" y="55" font-family="sans-serif" font-size="18" font-weight="bold">${projectName} — Size ${params.baseSize} (1:1 Scale)</text>
  ${piecePaths}
</svg>`;

  downloadBlob(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), `${projectName.replace(/\s+/g, '_')}_pattern.svg`);
}

export function exportPatternDXF(pieces: PatternPiece2D[], projectName: string) {
  const bounds = getLayoutBounds(pieces);
  const lines: string[] = [
    '0', 'SECTION',
    '2', 'HEADER',
    '9', '$INSUNITS',
    '70', '5', // Centimeters
    '0', 'ENDSEC',
    '0', 'SECTION',
    '2', 'ENTITIES',
  ];

  const addLine = (x1: number, y1: number, x2: number, y2: number, layer: string) => {
    lines.push(
      '0', 'LINE',
      '8', layer,
      '10', x1.toFixed(3),
      '20', (-y1).toFixed(3),
      '30', '0.0',
      '11', x2.toFixed(3),
      '21', (-y2).toFixed(3),
      '31', '0.0'
    );
  };

  for (const p of pieces) {
    const ox = (p.offsetX || 0) - bounds.minX + 5;
    const oy = (p.offsetY || 0) - bounds.minY + 5;
    const cut = offsetPolygonOutward(p.points, p.seamAllowanceCm);

    for (let i = 0; i < p.points.length; i++) {
      const a = p.points[i];
      const b = p.points[(i + 1) % p.points.length];
      addLine(a.x + ox, a.y + oy, b.x + ox, b.y + oy, 'SEAM_LINE');
    }
    for (let i = 0; i < cut.length; i++) {
      const a = cut[i];
      const b = cut[(i + 1) % cut.length];
      addLine(a.x + ox, a.y + oy, b.x + ox, b.y + oy, 'CUT_LINE');
    }
    addLine(
      p.grainline.start.x + ox,
      p.grainline.start.y + oy,
      p.grainline.end.x + ox,
      p.grainline.end.y + oy,
      'GRAINLINE'
    );
    lines.push(
      '0', 'TEXT',
      '8', 'LABELS',
      '10', (p.grainline.start.x + ox + 1).toFixed(3),
      '20', (-(p.grainline.start.y + oy + 4)).toFixed(3),
      '40', '1.8',
      '1', `${p.code} ${p.name} CUT ${p.cutQty}`
    );
  }

  lines.push('0', 'ENDSEC', '0', 'EOF');
  downloadBlob(
    new Blob([lines.join('\n')], { type: 'application/dxf' }),
    `${projectName.replace(/\s+/g, '_')}_pattern.dxf`
  );
}

export interface A4PatternPieceSpec {
  code: string;
  name: string;
  cutQty: number;
  onFold: boolean;
  unfolded: boolean;
  seamAllowanceCm: number;
  widthCm: number;
  heightCm: number;
  areaCm2: number;
}

export interface A4PatternFitLayout {
  minXCm: number;
  minYCm: number;
  maxXCm: number;
  maxYCm: number;
  spanXCm: number;
  spanYCm: number;
  scaleMmPerCm: number;
  scaleRatio: number;
  offsetXMm: number;
  offsetYMm: number;
  pieceSpecs: A4PatternPieceSpec[];
}

function pdfAscii(text: string | undefined | null, fallback = ''): string {
  const cleaned = String(text || '')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || fallback;
}

function drawPdfDashedLine(
  doc: jsPDF,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  dashMm = 1.2,
  gapMm = 0.9
) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);
  if (dist < 0.05) return;
  const ux = dx / dist;
  const uy = dy / dist;
  let pos = 0;
  while (pos < dist) {
    const end = Math.min(dist, pos + dashMm);
    doc.line(x1 + ux * pos, y1 + uy * pos, x1 + ux * end, y1 + uy * end);
    pos += dashMm + gapMm;
  }
}

export function computeA4PatternFitLayout(
  pieces: PatternPiece2D[],
  boxXMm: number,
  boxYMm: number,
  boxWMm: number,
  boxHMm: number,
  padMm = 9
): A4PatternFitLayout {
  let minXCm = Infinity;
  let minYCm = Infinity;
  let maxXCm = -Infinity;
  let maxYCm = -Infinity;
  const pieceSpecs: A4PatternPieceSpec[] = [];

  for (const p of pieces) {
    const ox = p.offsetX || 0;
    const oy = p.offsetY || 0;
    const cut = offsetPolygonOutward(p.points, p.seamAllowanceCm);

    let pMinX = Infinity;
    let pMinY = Infinity;
    let pMaxX = -Infinity;
    let pMaxY = -Infinity;

    for (const pt of cut) {
      pMinX = Math.min(pMinX, pt.x);
      pMinY = Math.min(pMinY, pt.y);
      pMaxX = Math.max(pMaxX, pt.x);
      pMaxY = Math.max(pMaxY, pt.y);

      minXCm = Math.min(minXCm, pt.x + ox);
      minYCm = Math.min(minYCm, pt.y + oy);
      maxXCm = Math.max(maxXCm, pt.x + ox);
      maxYCm = Math.max(maxYCm, pt.y + oy);
    }

    for (const pt of p.points) {
      minXCm = Math.min(minXCm, pt.x + ox);
      minYCm = Math.min(minYCm, pt.y + oy);
      maxXCm = Math.max(maxXCm, pt.x + ox);
      maxYCm = Math.max(maxYCm, pt.y + oy);
    }

    pieceSpecs.push({
      code: p.code || 'PC',
      name: p.name || 'Pattern Piece',
      cutQty: Math.max(1, Number(p.cutQty) || 1),
      onFold: Boolean(p.onFold),
      unfolded: Boolean(p.unfolded),
      seamAllowanceCm: Number(p.seamAllowanceCm) || 0,
      widthCm: Number.isFinite(pMinX) ? Number((pMaxX - pMinX).toFixed(1)) : 0,
      heightCm: Number.isFinite(pMinY) ? Number((pMaxY - pMinY).toFixed(1)) : 0,
      areaCm2: Number(polygonAreaCm2(cut).toFixed(0)),
    });
  }

  if (!Number.isFinite(minXCm) || maxXCm <= minXCm || maxYCm <= minYCm) {
    minXCm = 0;
    minYCm = 0;
    maxXCm = 60;
    maxYCm = 80;
  }

  const spanXCm = Math.max(10, maxXCm - minXCm);
  const spanYCm = Math.max(10, maxYCm - minYCm);
  const availW = Math.max(20, boxWMm - padMm * 2);
  const availH = Math.max(20, boxHMm - padMm * 2);
  const scaleMmPerCm = Math.min(availW / spanXCm, availH / spanYCm);
  const scaleRatio = Number((10 / Math.max(0.05, scaleMmPerCm)).toFixed(1));
  const offsetXMm = boxXMm + (boxWMm - spanXCm * scaleMmPerCm) / 2 - minXCm * scaleMmPerCm;
  const offsetYMm = boxYMm + (boxHMm - spanYCm * scaleMmPerCm) / 2 - minYCm * scaleMmPerCm;

  return {
    minXCm,
    minYCm,
    maxXCm,
    maxYCm,
    spanXCm,
    spanYCm,
    scaleMmPerCm,
    scaleRatio,
    offsetXMm,
    offsetYMm,
    pieceSpecs,
  };
}

export function buildPatternA4FitPdfDoc(
  pieces: PatternPiece2D[],
  projectName: string,
  params: PatternParameters,
  measurements?: BodyMeasurements
): jsPDF {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const m: BodyMeasurements = { ...DEFAULT_MEASUREMENTS_CM, ...(measurements || {}) };

  const boxX = 10;
  const boxY = 69;
  const boxW = 190;
  const boxH = 158;
  const layout = computeA4PatternFitLayout(pieces, boxX, boxY, boxW, boxH, 10);

  // Page border & registration crosshairs
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.25);
  doc.rect(5, 5, 200, 287);

  // Top Header
  doc.setFillColor(15, 23, 42);
  doc.rect(10, 9, 190, 15, 'F');
  doc.setTextColor(248, 250, 252);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.text(pdfAscii(projectName, 'Garment Pattern'), 14, 15.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(148, 163, 184);
  doc.text(
    `Category: ${pdfAscii(params.garmentCategory).toUpperCase()}  |  Size: ${pdfAscii(params.baseSize)}  |  Fit: ${pdfAscii(params.fitEase)}  |  SA: ${params.seamAllowanceCm} cm  |  Pieces: ${pieces.length}`,
    14,
    21
  );

  // Scale Badge on Header Right
  doc.setFillColor(16, 185, 129);
  doc.roundedRect(156, 11.5, 40, 10, 1.5, 1.5, 'F');
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.text(`A4 FIT 1:${layout.scaleRatio}`, 176, 17.7, { align: 'center' });

  // Section 1: Body Measurements & Pattern Specs
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.3);
  doc.rect(10, 26.5, 190, 39.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(15, 118, 110);
  doc.text('BODY MEASUREMENTS & PATTERN SPECS (cm)', 13, 31.2);

  doc.setFont('courier', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(30, 41, 59);

  const measCols: Array<Array<[string, string]>> = [
    [
      ['Height', `${m.height} cm`],
      ['Neck', `${m.neck} cm`],
      ['Shoulder W', `${m.shoulderWidth} cm`],
      ['Back Width', `${m.backWidth} cm`],
      ['Shoulder Len', `${m.shoulderLength} cm`],
    ],
    [
      ['Bust / Chest', `${m.bustChest} cm`],
      ['Underbust', `${m.underbust} cm`],
      ['Waist', `${m.waist} cm`],
      ['Hip', `${m.hip} cm`],
      ['Armhole Depth', `${m.armholeDepth} cm`],
    ],
    [
      ['Front Length', `${m.frontLength} cm`],
      ['Back Length', `${m.backLength} cm`],
      ['Sleeve Len', `${params.sleeveLengthCm || m.sleeveLength} cm`],
      ['Upper Arm', `${m.upperArm} cm`],
      ['Wrist', `${m.wrist} cm`],
    ],
    [
      ['Bust Ease', `+${params.bustEaseCm} cm`],
      ['Waist Ease', `+${params.waistEaseCm} cm`],
      ['Hip Ease', `+${params.hipEaseCm} cm`],
      ['Hem Length', `${params.hemLengthCm} cm`],
      ['Outseam/Ins', `${m.outseam}/${m.inseam} cm`],
    ],
  ];

  measCols.forEach((col, cIdx) => {
    const x = 13 + cIdx * 47.2;
    col.forEach(([label, val], rIdx) => {
      const y = 36.5 + rIdx * 5.8;
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(100, 116, 139);
      doc.text(`${label}:`, x, y);
      doc.setFont('courier', 'bold');
      doc.setTextColor(15, 23, 42);
      doc.text(val, x + 23.5, y);
    });
  });

  // Section 2: Scaled Full Pattern Drawing Box
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.35);
  doc.rect(boxX, boxY, boxW, boxH, 'FD');

  // Subtle 10cm blueprint grid inside drawing box
  const gridStepMm = 10 * layout.scaleMmPerCm;
  if (gridStepMm >= 5) {
    doc.setDrawColor(241, 245, 249);
    doc.setLineWidth(0.15);
    for (let gx = boxX + gridStepMm; gx < boxX + boxW; gx += gridStepMm) {
      doc.line(gx, boxY + 5, gx, boxY + boxH - 6);
    }
    for (let gy = boxY + gridStepMm; gy < boxY + boxH - 5; gy += gridStepMm) {
      doc.line(boxX + 1, gy, boxX + boxW - 1, gy);
    }
  }

  // Drawing box header & legend
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(15, 118, 110);
  doc.text('FULL SCALED PATTERN LAYOUT (FITS A4)', boxX + 3, boxY + 4.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.2);
  doc.setTextColor(100, 116, 139);
  doc.text(
    'Teal Solid: Cut Line  |  Dark Dashed: Seam Line  |  Blue: Grainline  |  Amber: Darts & Notches',
    boxX + boxW - 3,
    boxY + 4.5,
    { align: 'right' }
  );

  const toX = (xCm: number, oxCm: number) => (xCm + oxCm) * layout.scaleMmPerCm + layout.offsetXMm;
  const toY = (yCm: number, oyCm: number) => (yCm + oyCm) * layout.scaleMmPerCm + layout.offsetYMm;

  pieces.forEach((p, idx) => {
    const ox = p.offsetX || 0;
    const oy = p.offsetY || 0;
    const cut = offsetPolygonOutward(p.points, p.seamAllowanceCm);
    const spec = layout.pieceSpecs[idx];

    // Cut outline (filled subtle teal + solid stroke)
    if (cut.length >= 3) {
      const cutPts = cut.map((pt) => [toX(pt.x, ox), toY(pt.y, oy)] as [number, number]);
      const lines: Array<[number, number]> = [];
      for (let i = 1; i < cutPts.length; i++) {
        lines.push([cutPts[i][0] - cutPts[i - 1][0], cutPts[i][1] - cutPts[i - 1][1]]);
      }
      doc.setFillColor(240, 253, 250);
      doc.setDrawColor(15, 118, 110);
      doc.setLineWidth(0.4);
      doc.lines(lines, cutPts[0][0], cutPts[0][1], [1, 1], 'FD', true);
    }

    // Net Seam outline (dashed)
    doc.setDrawColor(30, 41, 59);
    doc.setLineWidth(0.24);
    for (let i = 0; i < p.points.length; i++) {
      const a = p.points[i];
      const b = p.points[(i + 1) % p.points.length];
      drawPdfDashedLine(doc, toX(a.x, ox), toY(a.y, oy), toX(b.x, ox), toY(b.y, oy), 1.1, 0.8);
    }

    // Edge length measurements on major edges (>= 8 cm)
    doc.setFont('courier', 'normal');
    doc.setFontSize(5.2);
    doc.setTextColor(71, 85, 105);
    for (let i = 0; i < p.points.length; i++) {
      const a = p.points[i];
      const b = p.points[(i + 1) % p.points.length];
      const edgeLen = polylineLength([a, b]);
      if (edgeLen >= 8) {
        const mx = (toX(a.x, ox) + toX(b.x, ox)) / 2;
        const my = (toY(a.y, oy) + toY(b.y, oy)) / 2;
        doc.text(`${edgeLen.toFixed(1)}cm`, mx, my - 0.8, { align: 'center' });
      }
    }

    // Grainline
    const gx1 = toX(p.grainline.start.x, ox);
    const gy1 = toY(p.grainline.start.y, oy);
    const gx2 = toX(p.grainline.end.x, ox);
    const gy2 = toY(p.grainline.end.y, oy);
    doc.setDrawColor(2, 132, 199);
    doc.setLineWidth(0.28);
    doc.line(gx1, gy1, gx2, gy2);

    // V-Darts
    doc.setDrawColor(217, 119, 6);
    doc.setLineWidth(0.25);
    for (const d of p.darts || []) {
      doc.line(toX(d.legLeft.x, ox), toY(d.legLeft.y, oy), toX(d.apex.x, ox), toY(d.apex.y, oy));
      doc.line(toX(d.apex.x, ox), toY(d.apex.y, oy), toX(d.legRight.x, ox), toY(d.legRight.y, oy));
    }

    // Diamond Darts
    for (const dd of p.diamondDarts || []) {
      const pts: Array<[number, number]> = [
        [toX(dd.top.x, ox), toY(dd.top.y, oy)],
        [toX(dd.right.x, ox), toY(dd.right.y, oy)],
        [toX(dd.bottom.x, ox), toY(dd.bottom.y, oy)],
        [toX(dd.left.x, ox), toY(dd.left.y, oy)],
      ];
      for (let i = 0; i < pts.length; i++) {
        const n = pts[(i + 1) % pts.length];
        doc.line(pts[i][0], pts[i][1], n[0], n[1]);
      }
    }

    // Notches
    for (const pt of p.points) {
      if (pt.notch) {
        doc.setDrawColor(217, 119, 6);
        doc.setLineWidth(0.25);
        doc.circle(toX(pt.x, ox), toY(pt.y, oy), 0.9, 'S');
      }
    }

    // Piece label + dimensions inside piece (compact on small pieces like pockets/collars)
    const pieceWidthMm = spec.widthCm * layout.scaleMmPerCm;
    const lx = (gx1 + gx2) / 2;
    const ly = (gy1 + gy2) / 2;
    const primaryLabel =
      pieceWidthMm < 28
        ? pdfAscii(p.code)
        : `${pdfAscii(p.code)}: ${pdfAscii(p.name)}`;
    const secondaryLabel =
      pieceWidthMm < 28
        ? `${spec.widthCm}x${spec.heightCm}cm`
        : `Cut ${p.cutQty}${p.onFold ? ' ON FOLD' : ''} | ${spec.widthCm}x${spec.heightCm}cm`;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(pieceWidthMm < 28 ? 5.6 : 6.3);
    doc.setTextColor(15, 23, 42);
    doc.text(primaryLabel, lx, ly - 1.0, { align: 'center' });

    doc.setFont('courier', 'bold');
    doc.setFontSize(pieceWidthMm < 28 ? 4.8 : 5.5);
    doc.setTextColor(15, 118, 110);
    doc.text(secondaryLabel, lx, ly + 2.2, { align: 'center' });
  });

  // 10 cm reference scale bar at bottom-left of drawing box
  const barLenMm = Math.min(50, Math.max(6, 10 * layout.scaleMmPerCm));
  const barY = boxY + boxH - 4.5;
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.45);
  doc.line(boxX + 4, barY, boxX + 4 + barLenMm, barY);
  doc.line(boxX + 4, barY - 1.3, boxX + 4, barY + 1.3);
  doc.line(boxX + 4 + barLenMm, barY - 1.3, boxX + 4 + barLenMm, barY + 1.3);
  doc.setFont('courier', 'bold');
  doc.setFontSize(6);
  doc.setTextColor(15, 23, 42);
  doc.text(`10 cm ref (Scale 1:${layout.scaleRatio})`, boxX + 4 + barLenMm + 2, barY + 1);

  // Section 3: Pattern Pieces & Cut Dimensions Schedule
  const drawTableHeader = (topY: number) => {
    doc.setFillColor(15, 23, 42);
    doc.rect(10, topY, 190, 6.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(248, 250, 252);
    doc.text('CODE', 12, topY + 4.4);
    doc.text('PATTERN PIECE', 30, topY + 4.4);
    doc.text('CUT QTY', 96, topY + 4.4);
    doc.text('DIMENSIONS (W x H)', 118, topY + 4.4);
    doc.text('SEAM ALLOW.', 158, topY + 4.4);
    doc.text('AREA', 186, topY + 4.4);
  };

  let tableY = 230.5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(15, 118, 110);
  doc.text('PATTERN PIECE DIMENSIONS & CUTTING SCHEDULE', 10, tableY);
  tableY += 2;
  drawTableHeader(tableY);
  tableY += 6.5;

  layout.pieceSpecs.forEach((spec, idx) => {
    if (tableY + 6.2 > 286) {
      doc.addPage('a4', 'portrait');
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.25);
      doc.rect(5, 5, 200, 287);
      tableY = 14;
      drawTableHeader(tableY);
      tableY += 6.5;
    }

    if (idx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(10, tableY, 190, 6, 'F');
    }
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.2);
    doc.line(10, tableY + 6, 200, tableY + 6);

    doc.setFont('courier', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(15, 23, 42);
    doc.text(pdfAscii(spec.code), 12, tableY + 4.2);

    doc.setFont('helvetica', 'normal');
    doc.text(
      pdfAscii(`${spec.name}${spec.onFold ? ' (On Fold)' : spec.unfolded ? ' (Unfolded)' : ''}`).slice(0, 34),
      30,
      tableY + 4.2
    );

    doc.setFont('courier', 'normal');
    doc.text(`${spec.cutQty} pc${spec.cutQty > 1 ? 's' : ''}`, 96, tableY + 4.2);
    doc.text(`${spec.widthCm.toFixed(1)} x ${spec.heightCm.toFixed(1)} cm`, 118, tableY + 4.2);
    doc.text(`${spec.seamAllowanceCm.toFixed(1)} cm`, 158, tableY + 4.2);
    doc.text(`${spec.areaCm2} cm2`, 186, tableY + 4.2);

    tableY += 6;
  });

  return doc;
}

export function exportPatternPDF(
  pieces: PatternPiece2D[],
  projectName: string,
  params: PatternParameters,
  format: 'A4_FIT' | 'A4_TILED' | 'A3' | 'A0' = 'A4_FIT',
  measurements?: BodyMeasurements
) {
  if (format === 'A4_FIT') {
    const doc = buildPatternA4FitPdfDoc(pieces, projectName, params, measurements);
    doc.save(`${projectName.replace(/\s+/g, '_')}_A4_Fit_Pattern.pdf`);
    return;
  }
  const bounds = getLayoutBounds(pieces);

  const drawSheet = (
    doc: jsPDF,
    originXmm: number,
    originYmm: number,
    pageWmm: number,
    pageHmm: number,
    tileLabel: string
  ) => {
    doc.setDrawColor(180);
    doc.setLineWidth(0.2);
    doc.rect(5, 5, pageWmm - 10, pageHmm - 10);

    // Registration crosshairs at corners
    const corners = [
      [10, 10],
      [pageWmm - 10, 10],
      [10, pageHmm - 10],
      [pageWmm - 10, pageHmm - 10],
    ];
    for (const [cx, cy] of corners) {
      doc.line(cx - 3, cy, cx + 3, cy);
      doc.line(cx, cy - 3, cx, cy + 3);
    }

    doc.setFontSize(8);
    doc.setTextColor(60);
    doc.text(`${projectName} | Size ${params.baseSize} | 1:1 True Scale | ${tileLabel}`, 14, 12);

    // 5x5 cm Calibration Square on first tile / full sheet
    if (tileLabel === 'R1-C1' || format !== 'A4_TILED') {
      doc.setDrawColor(0);
      doc.setLineWidth(0.4);
      doc.rect(14, 16, 50, 50);
      doc.setFontSize(7);
      doc.text('5 cm x 5 cm', 28, 42);
      doc.text('Calibration Square', 20, 47);
    }

    for (const p of pieces) {
      const ox = (p.offsetX || 0) - bounds.minX + 5;
      const oy = (p.offsetY || 0) - bounds.minY + 5;
      const cut = offsetPolygonOutward(p.points, p.seamAllowanceCm);

      // Cut line (solid teal/black)
      doc.setDrawColor(15, 118, 110);
      doc.setLineWidth(0.45);
      for (let i = 0; i < cut.length; i++) {
        const a = cut[i];
        const b = cut[(i + 1) % cut.length];
        doc.line(
          (a.x + ox) * 10 - originXmm + 10,
          (a.y + oy) * 10 - originYmm + 15,
          (b.x + ox) * 10 - originXmm + 10,
          (b.y + oy) * 10 - originYmm + 15
        );
      }

      // Seam line (dashed dark)
      doc.setDrawColor(30, 30, 35);
      doc.setLineWidth(0.3);
      for (let i = 0; i < p.points.length; i++) {
        const a = p.points[i];
        const b = p.points[(i + 1) % p.points.length];
        doc.line(
          (a.x + ox) * 10 - originXmm + 10,
          (a.y + oy) * 10 - originYmm + 15,
          (b.x + ox) * 10 - originXmm + 10,
          (b.y + oy) * 10 - originYmm + 15
        );
      }

      // Grainline
      doc.setDrawColor(2, 132, 199);
      doc.line(
        (p.grainline.start.x + ox) * 10 - originXmm + 10,
        (p.grainline.start.y + oy) * 10 - originYmm + 15,
        (p.grainline.end.x + ox) * 10 - originXmm + 10,
        (p.grainline.end.y + oy) * 10 - originYmm + 15
      );

      // Piece label
      const lx = ((p.grainline.start.x + p.grainline.end.x) / 2 + ox) * 10 - originXmm + 12;
      const ly = ((p.grainline.start.y + p.grainline.end.y) / 2 + oy) * 10 - originYmm + 15;
      if (lx > 5 && lx < pageWmm - 10 && ly > 15 && ly < pageHmm - 10) {
        doc.setFontSize(9);
        doc.setTextColor(20);
        doc.text(`${p.code}: ${p.name}`, lx, ly);
        doc.setFontSize(7.5);
        doc.text(`Cut ${p.cutQty}${p.onFold ? ' (On Fold)' : ''} | SA ${p.seamAllowanceCm}cm`, lx, ly + 4.5);
      }
    }
  };

  if (format === 'A0') {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: [841, 1189] });
    drawSheet(doc, 0, 0, 841, 1189, 'A0 Plotter Sheet');
    doc.save(`${projectName.replace(/\s+/g, '_')}_A0_1to1.pdf`);
    return;
  }

  if (format === 'A3') {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a3' });
    const cols = Math.max(1, Math.ceil((bounds.widthCm * 10) / 270));
    const rows = Math.max(1, Math.ceil((bounds.heightCm * 10) / 390));
    let first = true;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (!first) doc.addPage('a3', 'portrait');
        first = false;
        drawSheet(doc, c * 270, r * 390, 297, 420, `A3 R${r + 1}-C${c + 1}`);
      }
    }
    doc.save(`${projectName.replace(/\s+/g, '_')}_A3_1to1.pdf`);
    return;
  }

  // A4 Tiled 1:1
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const tileW = 185;
  const tileH = 265;
  const cols = Math.max(1, Math.ceil((bounds.widthCm * 10) / tileW));
  const rows = Math.max(1, Math.ceil((bounds.heightCm * 10) / tileH));
  let first = true;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (!first) doc.addPage('a4', 'portrait');
      first = false;
      drawSheet(doc, c * tileW, r * tileH, 210, 297, `R${r + 1}-C${c + 1}`);
    }
  }
  doc.save(`${projectName.replace(/\s+/g, '_')}_A4_Tiled_1to1.pdf`);
}

export function exportPatternPNG(svgElement: SVGSVGElement | null, projectName: string) {
  if (!svgElement) return;
  const serializer = new XMLSerializer();
  const svgStr = serializer.serializeToString(svgElement);
  const img = new Image();
  const svgBlob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  img.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 2000;
    canvas.height = 1400;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#0f1215';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((blob) => {
        if (blob) downloadBlob(blob, `${projectName.replace(/\s+/g, '_')}_pattern.png`);
        URL.revokeObjectURL(url);
      }, 'image/png');
    } else {
      URL.revokeObjectURL(url);
    }
  };
  img.src = url;
}

export function export3DObjectOBJ(root: THREE.Object3D, filename: string) {
  const exporter = new OBJExporter();
  const objText = exporter.parse(root);
  downloadBlob(new Blob([objText], { type: 'text/plain;charset=utf-8' }), `${filename}.obj`);
}

export function export3DObjectGLB(root: THREE.Object3D, filename: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const exporter = new GLTFExporter();
    exporter.parse(
      root,
      (result) => {
        if (result instanceof ArrayBuffer) {
          downloadBlob(new Blob([result], { type: 'model/gltf-binary' }), `${filename}.glb`);
        } else {
          const json = JSON.stringify(result);
          downloadBlob(new Blob([json], { type: 'model/gltf+json' }), `${filename}.gltf`);
        }
        resolve();
      },
      (err) => reject(err),
      { binary: true }
    );
  });
}

export function exportInvoicePDF(order: OrderRecord, workshopName = 'Tailor Studio Pro Atelier') {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  doc.setFontSize(18);
  doc.text(workshopName, 20, 24);
  doc.setFontSize(11);
  doc.setTextColor(90);
  doc.text(`Invoice / Order #${order.orderNumber}`, 20, 33);
  doc.line(20, 38, 190, 38);

  doc.setTextColor(20);
  doc.setFontSize(11);
  doc.text(`Customer: ${order.customerName}`, 20, 48);
  doc.text(`Project: ${order.projectName}`, 20, 56);
  doc.text(`Status: ${order.status.toUpperCase()}`, 20, 64);
  doc.text(`Due Date: ${order.dueDate || 'TBD'}`, 20, 72);
  if (typeof order.quantity === 'number' && order.quantity > 0) {
    const unitTxt =
      typeof order.unitCost === 'number' && order.unitCost > 0
        ? ` | Unit Garment Price: ${order.unitCost.toFixed(2)} ${order.currency}`
        : '';
    doc.text(`Garment Quantity: ${order.quantity} pcs${unitTxt}`, 20, 80);
  }

  const tableTop = typeof order.quantity === 'number' && order.quantity > 0 ? 90 : 82;
  doc.line(20, tableTop, 190, tableTop);
  doc.text('Description', 20, tableTop + 8);
  doc.text('Amount', 160, tableTop + 8);
  doc.line(20, tableTop + 11, 190, tableTop + 11);

  doc.text('Materials & Fabric Consumption', 20, tableTop + 20);
  doc.text(`${order.materialCost.toFixed(2)} ${order.currency}`, 160, tableTop + 20);

  doc.text('Tailoring & Pattern Engineering Labor', 20, tableTop + 29);
  doc.text(`${order.laborCost.toFixed(2)} ${order.currency}`, 160, tableTop + 29);

  doc.line(20, tableTop + 38, 190, tableTop + 38);
  doc.setFontSize(13);
  doc.text('Total Due', 20, tableTop + 48);
  doc.text(`${order.totalAmount.toFixed(2)} ${order.currency}`, 160, tableTop + 48);

  if (order.notes) {
    doc.setFontSize(10);
    doc.setTextColor(80);
    doc.text(`Notes: ${order.notes}`, 20, tableTop + 66, { maxWidth: 170 });
  }

  doc.save(`Invoice_${order.orderNumber}.pdf`);
}

export function exportPatternJSON(name: string, payload: unknown) {
  const safeName = (name.trim() || 'pattern').replace(/\s+/g, '_');
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  downloadBlob(blob, `${safeName}_pattern.json`);
}

export { exportTechPackPDF, type TechPackExportInput } from './techPackEngine';

