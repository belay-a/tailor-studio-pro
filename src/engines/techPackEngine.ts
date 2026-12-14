import { jsPDF } from 'jspdf';
import type {
  BodyMeasurements,
  FabricItem,
  GarmentCategory,
  PatternParameters,
  PatternPiece2D,
  SizeCode,
} from '../types/tailor';
import { calculateMarkerLayout, type FabricCalculationResult } from './fabricCalculator';
import {
  CHILDRENS_GRADING_TABLE,
  gradePatternPieces,
  STANDARD_GRADING_TABLE,
} from './gradingEngine';
import { offsetPolygonOutward, polygonAreaCm2, polylineLength } from './patternEngine';

export interface TechPackExportInput {
  projectName: string;
  workshopName?: string;
  customerName?: string;
  measurements: BodyMeasurements;
  pieces: PatternPiece2D[];
  params: PatternParameters;
  fabric?: FabricItem | null;
  fabricColor?: string;
  fabricWidthCm?: number;
  pricePerMeter?: number;
  napDirectional?: boolean;
  printRepeatCm?: number;
  shrinkageAllowancePct?: number;
  sizeQuantities?: Partial<Record<Exclude<SizeCode, 'CUSTOM'>, number>>;
  gradeSystem?: 'adult' | 'childrens';
  trimsCostOverride?: number;
  currency?: string;
}

export interface BomLineItem {
  code: string;
  category: string;
  item: string;
  specification: string;
  placement: string;
  qtyPerGarment: string;
  batchQty: string;
  unitCost: number;
  extCost: number;
}

export interface CuttingPieceSpec {
  code: string;
  name: string;
  cutQty: number;
  onFold: boolean;
  mirrorPair: boolean;
  seamAllowanceCm: number;
  widthCm: number;
  heightCm: number;
  areaCm2: number;
  notes: string;
}

export interface GradedPomColumn {
  sizeLabel: string;
  subLabel: string;
  isBase: boolean;
  bustCircCm: number;
  waistCircCm: number;
  hipCircCm: number;
  shoulderCm: number;
  lengthCm: number;
  sleeveCm: number;
  armholeCm: number;
  totalAreaM2: number;
}

export interface TechPackData {
  styleCode: string;
  generatedDate: string;
  fabricColorHex: string;
  fabricName: string;
  fabricWeightGsm: number;
  fabricWidthCm: number;
  pricePerMeter: number;
  currency: string;
  totalBatchGarments: number;
  singleMarker: FabricCalculationResult;
  batchMarker: FabricCalculationResult;
  bom: BomLineItem[];
  totalMaterialCostPerGarment: number;
  totalBatchMaterialCost: number;
  cuttingSchedule: CuttingPieceSpec[];
  pomColumns: GradedPomColumn[];
  constructionNotes: string[];
}

function ascii(str: string): string {
  return str
    .replace(/[—–]/g, '-')
    .replace(/[×]/g, 'x')
    .replace(/[Δ]/g, 'Delta ')
    .replace(/[±]/g, '+/-')
    .replace(/[°]/g, ' deg')
    .replace(/[²]/g, '2')
    .replace(/[^\x20-\x7E]/g, '')
    .trim();
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = (hex || '#0f766e').replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return [15, 118, 110];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function tintTowardWhite(rgb: [number, number, number], amount = 0.72): [number, number, number] {
  return [
    Math.round(rgb[0] + (255 - rgb[0]) * amount),
    Math.round(rgb[1] + (255 - rgb[1]) * amount),
    Math.round(rgb[2] + (255 - rgb[2]) * amount),
  ];
}

function formatCategoryLabel(category: GarmentCategory): string {
  return category.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function computePiecesPerimeterCm(pieces: PatternPiece2D[]): number {
  let total = 0;
  for (const p of pieces) {
    if (p.points.length < 2) continue;
    const perim = polylineLength([...p.points, p.points[0]]);
    total += perim * Math.max(1, p.cutQty);
  }
  return total;
}

export function buildTechPackData(input: TechPackExportInput): TechPackData {
  const fabricWidthCm = input.fabricWidthCm || input.fabric?.widthCm || 150;
  const pricePerMeter = input.pricePerMeter ?? input.fabric?.pricePerMeter ?? 28;
  const fabricWeightGsm = input.fabric?.weightGsm || 180;
  const fabricName = input.fabric?.name || 'Atelier Woven Shell';
  const fabricColorHex = input.fabricColor || input.fabric?.color || '#0f766e';
  const currency = input.currency || 'USD';
  const napDirectional = Boolean(input.napDirectional);
  const printRepeatCm = input.printRepeatCm || 0;
  const shrinkagePct = input.shrinkageAllowancePct ?? 2;

  const baseSizeKey: Exclude<SizeCode, 'CUSTOM'> =
    input.params.baseSize === 'CUSTOM' ? 'M' : input.params.baseSize;

  const qtyMap: Partial<Record<Exclude<SizeCode, 'CUSTOM'>, number>> =
    input.sizeQuantities && Object.values(input.sizeQuantities).some((v) => (v || 0) > 0)
      ? input.sizeQuantities
      : { [baseSizeKey]: 1 };

  const singleMarker = calculateMarkerLayout({
    fabricWidthCm,
    pricePerMeter,
    napDirectional,
    printRepeatCm,
    shrinkageAllowancePct: shrinkagePct,
    sizeMultipliers: [{ sizeLabel: baseSizeKey, pieces: input.pieces, garmentsCount: 1 }],
  });

  const batchMultipliers = STANDARD_GRADING_TABLE.filter(
    (row) => (qtyMap[row.size] || 0) > 0
  ).map((row) => {
    const graded = gradePatternPieces(
      input.pieces,
      row.bustDeltaCm,
      row.lengthDeltaCm,
      row.size
    );
    return {
      sizeLabel: row.size,
      pieces: graded.pieces,
      garmentsCount: qtyMap[row.size] || 0,
    };
  });

  const totalBatchGarments = Math.max(
    1,
    batchMultipliers.reduce((s, b) => s + b.garmentsCount, 0)
  );

  const batchMarker =
    batchMultipliers.length > 0
      ? calculateMarkerLayout({
          fabricWidthCm,
          pricePerMeter,
          napDirectional,
          printRepeatCm,
          shrinkageAllowancePct: shrinkagePct,
          sizeMultipliers: batchMultipliers,
        })
      : singleMarker;

  const cat = input.params.garmentCategory;
  const needsLining =
    cat === 'jacket' ||
    cat === 'coat' ||
    cat === 'suit' ||
    cat === 'wedding_dress' ||
    cat === 'dress' ||
    cat === 'skirt' ||
    input.params.pocketStyle !== 'none';

  const liningMetersPerUnit =
    cat === 'suit' || cat === 'coat'
      ? Number((singleMarker.requiredLengthMeters * 0.72).toFixed(2))
      : cat === 'jacket' || cat === 'wedding_dress' || cat === 'dress'
        ? Number((singleMarker.requiredLengthMeters * 0.6).toFixed(2))
        : cat === 'skirt'
          ? Number((singleMarker.requiredLengthMeters * 0.55).toFixed(2))
          : 0.35;

  const interfacingMetersPerUnit =
    cat === 'coat' || cat === 'jacket' || cat === 'suit'
      ? 0.85
      : input.params.necklineStyle === 'collar' ||
          input.params.necklineStyle === 'mandarin' ||
          input.params.closureType === 'buttons'
        ? 0.45
        : 0.25;

  const seamPerimeterCm = computePiecesPerimeterCm(input.pieces);
  const threadMetersPerUnit = Math.max(120, Math.round((seamPerimeterCm / 100) * 3.4));

  const isBottomOnly = cat === 'skirt' || cat === 'trousers';
  const closureQty =
    input.params.closureType === 'buttons'
      ? Math.max(1, input.params.buttonCount || 5)
      : input.params.closureType === 'none'
        ? 0
        : 1;

  const closureUnitCost =
    input.params.closureType === 'buttons'
      ? 0.45
      : input.params.closureType === 'zipper_back' || input.params.closureType === 'zipper_side'
        ? 2.8
        : input.params.closureType === 'wrap'
          ? 2.2
          : 0.9;

  const closureName =
    input.params.closureType === 'buttons'
      ? `Buttons (15mm Horn/Shell) x${closureQty}`
      : input.params.closureType === 'zipper_back'
        ? `Concealed YKK Zipper (${isBottomOnly ? '20 cm' : '55 cm'})`
        : input.params.closureType === 'zipper_side'
          ? `Side Seam Invisible Zipper (${isBottomOnly ? '20 cm' : '35 cm'})`
          : input.params.closureType === 'wrap'
            ? 'Self-Fabric Tie Belt + Inner Stay Button'
            : 'Bias Neck Stay Tape';

  const shellUnitCost = Number(singleMarker.estimatedFabricCost.toFixed(2));
  const liningUnitCost = needsLining ? Number((liningMetersPerUnit * 7.5).toFixed(2)) : 0;
  const interUnitCost = Number((interfacingMetersPerUnit * 4.2).toFixed(2));
  const threadUnitCost = Number(((threadMetersPerUnit / 100) * 0.65).toFixed(2));
  const closureExtUnitCost = Number((closureQty > 0 ? closureQty * closureUnitCost : closureUnitCost).toFixed(2));
  const packagingUnitCost = 1.65;

  const bom: BomLineItem[] = [
    {
      code: 'MAT-01',
      category: 'Shell Fabric',
      item: ascii(fabricName),
      specification: `${fabricWeightGsm} gsm | W:${fabricWidthCm}cm | ${fabricColorHex.toUpperCase()}`,
      placement: 'All Primary Body / Sleeve / Panel Pieces',
      qtyPerGarment: `${singleMarker.requiredLengthMeters.toFixed(2)} m`,
      batchQty: `${batchMarker.requiredLengthMeters.toFixed(2)} m`,
      unitCost: pricePerMeter,
      extCost: shellUnitCost,
    },
  ];

  if (needsLining) {
    bom.push({
      code: 'MAT-02',
      category: 'Lining / Pocketing',
      item: cat === 'trousers' ? 'Cotton Twill Pocketing' : 'Breathable Bemberg Lining',
      specification: '65-85 gsm | Dye-to-Match',
      placement:
        input.params.pocketStyle !== 'none' && cat === 'trousers'
          ? 'Pocket Bags & Fly Facing'
          : 'Interior Bodice / Skirt Lining',
      qtyPerGarment: `${liningMetersPerUnit.toFixed(2)} m`,
      batchQty: `${(liningMetersPerUnit * totalBatchGarments).toFixed(2)} m`,
      unitCost: 7.5,
      extCost: liningUnitCost,
    });
  }

  bom.push(
    {
      code: 'TRM-01',
      category: 'Interfacing',
      item: 'Fusible Woven Tricot Interfacing',
      specification: '45 gsm Medium Fusible (112cm W)',
      placement:
        cat === 'skirt' || cat === 'trousers'
          ? 'Waistband, Fly & Hem Facing'
          : 'Collar Stand, Placket, Cuff & Armhole Tape',
      qtyPerGarment: `${interfacingMetersPerUnit.toFixed(2)} m`,
      batchQty: `${(interfacingMetersPerUnit * totalBatchGarments).toFixed(2)} m`,
      unitCost: 4.2,
      extCost: interUnitCost,
    },
    {
      code: 'TRM-02',
      category: 'Thread',
      item: 'Core-Spun Polyester Thread (Tex 27)',
      specification: 'DTM Topstitch & 4-Thread Overlock',
      placement: 'All Construction & Topstitch Seams',
      qtyPerGarment: `${threadMetersPerUnit} m`,
      batchQty: `${(threadMetersPerUnit * totalBatchGarments).toLocaleString()} m`,
      unitCost: 0.65,
      extCost: threadUnitCost,
    },
    {
      code: 'HDW-01',
      category: 'Closures',
      item: closureName,
      specification:
        input.params.closureType === 'buttons'
          ? '4-Hole DTM Finish + Lockstitch Buttonholes'
          : 'Color-Matched Hardware',
      placement:
        input.params.closureType === 'zipper_back'
          ? 'Center Back Seam'
          : input.params.closureType === 'zipper_side'
            ? 'Left Side Seam'
            : 'Center Front Opening',
      qtyPerGarment: closureQty > 0 ? `${closureQty} pcs` : '0.40 m',
      batchQty:
        closureQty > 0
          ? `${closureQty * totalBatchGarments} pcs`
          : `${(0.4 * totalBatchGarments).toFixed(2)} m`,
      unitCost: closureUnitCost,
      extCost: closureExtUnitCost,
    },
    {
      code: 'PKG-01',
      category: 'Labels & Pack',
      item: 'Main Woven Label + Satin Care + Size Tab',
      specification: 'Damask Woven + Recycled Polybag',
      placement: 'CB Neck / Side Seam / Final Pack',
      qtyPerGarment: '1 set',
      batchQty: `${totalBatchGarments} sets`,
      unitCost: packagingUnitCost,
      extCost: packagingUnitCost,
    }
  );

  const computedPerGarment = bom.reduce((sum, line) => sum + line.extCost, 0);
  const totalMaterialCostPerGarment = Number(
    (input.trimsCostOverride !== undefined
      ? shellUnitCost + input.trimsCostOverride
      : computedPerGarment
    ).toFixed(2)
  );
  const totalBatchMaterialCost = Number(
    (
      batchMarker.estimatedFabricCost +
      (totalMaterialCostPerGarment - shellUnitCost) * totalBatchGarments
    ).toFixed(2)
  );

  const cuttingSchedule: CuttingPieceSpec[] = input.pieces.map((p) => {
    const cutPoly = offsetPolygonOutward(p.points, p.seamAllowanceCm);
    const xs = cutPoly.map((pt) => pt.x);
    const ys = cutPoly.map((pt) => pt.y);
    const w = xs.length ? Math.max(...xs) - Math.min(...xs) : 0;
    const h = ys.length ? Math.max(...ys) - Math.min(...ys) : 0;
    const area = Math.round(polygonAreaCm2(cutPoly) * Math.max(1, p.cutQty));
    return {
      code: ascii(p.code),
      name: ascii(p.name),
      cutQty: p.cutQty,
      onFold: p.onFold,
      mirrorPair: p.mirrorPair,
      seamAllowanceCm: p.seamAllowanceCm,
      widthCm: Number(w.toFixed(1)),
      heightCm: Number(h.toFixed(1)),
      areaCm2: area,
      notes: ascii(p.notes || (p.onFold ? 'Cut on fold line' : 'Cut grain-parallel')),
    };
  });

  const useChildrensGrade =
    input.gradeSystem === 'childrens' || input.params.garmentCategory === 'childrens';

  const pomColumns: GradedPomColumn[] = useChildrensGrade
    ? CHILDRENS_GRADING_TABLE.map((row) => {
        const graded = gradePatternPieces(
          input.pieces,
          row.bustDeltaCm,
          row.lengthDeltaCm,
          row.label
        );
        return {
          sizeLabel: row.label.split(' ')[0],
          subLabel: row.label.replace(/^\S+\s*/, '').replace(/[()]/g, ''),
          isBase: false,
          bustCircCm: Number(
            (input.measurements.bustChest + input.params.bustEaseCm + row.bustDeltaCm).toFixed(1)
          ),
          waistCircCm: Number(
            (input.measurements.waist + input.params.waistEaseCm + row.waistDeltaCm).toFixed(1)
          ),
          hipCircCm: Number(
            (input.measurements.hip + input.params.hipEaseCm + row.hipDeltaCm).toFixed(1)
          ),
          shoulderCm: Number(
            (input.measurements.shoulderWidth + row.bustDeltaCm * 0.18).toFixed(1)
          ),
          lengthCm: Number(Math.max(25, input.params.hemLengthCm + row.lengthDeltaCm).toFixed(1)),
          sleeveCm:
            input.params.sleeveType === 'none'
              ? 0
              : Number(Math.max(12, input.params.sleeveLengthCm + row.lengthDeltaCm * 0.45).toFixed(1)),
          armholeCm: Number(
            Math.max(12, input.measurements.armholeDepth + row.bustDeltaCm * 0.08).toFixed(1)
          ),
          totalAreaM2: Number((graded.totalAreaCm2 / 10000).toFixed(2)),
        };
      })
    : STANDARD_GRADING_TABLE.map((row) => {
        const graded = gradePatternPieces(
          input.pieces,
          row.bustDeltaCm,
          row.lengthDeltaCm,
          row.size
        );
        return {
          sizeLabel: row.size,
          subLabel: `EU ${row.euSize}`,
          isBase: row.size === baseSizeKey,
          bustCircCm: Number(
            (input.measurements.bustChest + input.params.bustEaseCm + row.bustDeltaCm).toFixed(1)
          ),
          waistCircCm: Number(
            (input.measurements.waist + input.params.waistEaseCm + row.waistDeltaCm).toFixed(1)
          ),
          hipCircCm: Number(
            (input.measurements.hip + input.params.hipEaseCm + row.hipDeltaCm).toFixed(1)
          ),
          shoulderCm: Number(
            (input.measurements.shoulderWidth + row.bustDeltaCm * 0.18).toFixed(1)
          ),
          lengthCm: Number((input.params.hemLengthCm + row.lengthDeltaCm).toFixed(1)),
          sleeveCm:
            input.params.sleeveType === 'none'
              ? 0
              : Number((input.params.sleeveLengthCm + row.lengthDeltaCm * 0.45).toFixed(1)),
          armholeCm: Number(
            (input.measurements.armholeDepth + row.bustDeltaCm * 0.08).toFixed(1)
          ),
          totalAreaM2: Number((graded.totalAreaCm2 / 10000).toFixed(2)),
        };
      });

  const constructionNotes = [
    `1. Seam Allowance: Standard ${input.params.seamAllowanceCm} cm across body/sleeve seams unless marked on pattern block; hem allowance 2.5 cm double-turn or blind-stitch.`,
    `2. Stitch Density: 12-14 SPI (4.5-5.5 stitches/cm) lockstitch ISO 301 for structural seams; 4-thread overlock ISO 514 on internal raw edges.`,
    `3. Neckline & Collar: ${formatCategoryLabel(cat)} with ${input.params.necklineStyle.replace(/_/g, ' ')} neckline (${input.params.necklineDepthCm} cm front drop), edge topstitch 2 mm.`,
    `4. Sleeve & Armscye: ${input.params.sleeveType === 'none' ? 'Sleeveless bound armhole with 6 mm stay tape' : `${input.params.sleeveType.replace(/_/g, ' ')} sleeve (${input.params.sleeveLengthCm} cm) eased evenly into armscye notches`}.`,
    `5. Closure & Trims: ${closureName}; ${input.params.pocketStyle === 'none' ? 'no external pockets' : `${input.params.pocketStyle.replace(/_/g, ' ')} pockets reinforced with bar-tacks at stress points`}.`,
    `6. Pressing & Tolerance: Steam press all darts toward center/down; finished garment tolerance +/- 0.5 cm on chest/waist/hip and +/- 1.0 cm on overall length.`,
  ];

  const cleanCode = input.projectName
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 14);

  return {
    styleCode: `ATP-${cleanCode || 'STYLE'}-${baseSizeKey}`,
    generatedDate: new Date().toISOString().slice(0, 10),
    fabricColorHex,
    fabricName: ascii(fabricName),
    fabricWeightGsm,
    fabricWidthCm,
    pricePerMeter,
    currency,
    totalBatchGarments,
    singleMarker,
    batchMarker,
    bom,
    totalMaterialCostPerGarment,
    totalBatchMaterialCost,
    cuttingSchedule,
    pomColumns,
    constructionNotes,
  };
}

function drawPolygon(
  doc: jsPDF,
  pts: Array<[number, number]>,
  style: 'FD' | 'S' | 'F' = 'FD'
) {
  if (pts.length < 2) return;
  const lines: Array<[number, number]> = [];
  for (let i = 1; i < pts.length; i++) {
    lines.push([pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]]);
  }
  doc.lines(lines, pts[0][0], pts[0][1], [1, 1], style, true);
}

function drawPolyline(doc: jsPDF, pts: Array<[number, number]>) {
  for (let i = 0; i < pts.length - 1; i++) {
    doc.line(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
  }
}

function drawDashedLine(
  doc: jsPDF,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  dash = 1.1,
  gap = 0.9
) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);
  if (dist < 0.05) return;
  const ux = dx / dist;
  const uy = dy / dist;
  let pos = 0;
  while (pos < dist) {
    const end = Math.min(dist, pos + dash);
    doc.line(x1 + ux * pos, y1 + uy * pos, x1 + ux * end, y1 + uy * end);
    pos += dash + gap;
  }
}

function drawDimensionLine(
  doc: jsPDF,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  label: string,
  textOffset: [number, number] = [0, -1.2]
) {
  doc.setDrawColor(13, 148, 136);
  doc.setLineWidth(0.22);
  doc.line(x1, y1, x2, y2);
  const horizontal = Math.abs(x2 - x1) >= Math.abs(y2 - y1);
  if (horizontal) {
    doc.line(x1, y1 - 1.2, x1, y1 + 1.2);
    doc.line(x2, y2 - 1.2, x2, y2 + 1.2);
  } else {
    doc.line(x1 - 1.2, y1, x1 + 1.2, y1);
    doc.line(x2 - 1.2, y2, x2 + 1.2, y2);
  }
  doc.setFontSize(6.5);
  doc.setTextColor(15, 118, 110);
  doc.text(
    label,
    (x1 + x2) / 2 + textOffset[0],
    (y1 + y2) / 2 + textOffset[1],
    { align: 'center' }
  );
}

function drawSkirtFlat(
  doc: jsPDF,
  cx: number,
  topY: number,
  heightMm: number,
  view: 'front' | 'back',
  params: PatternParameters,
  fillRgb: [number, number, number]
) {
  const wbH = 4.5;
  const waistHalf = 14;
  const hipHalf = 18.5;
  const flareFactor = Math.min(18, Math.max(0, params.skirtFlareCm)) * 0.48;
  const hemHalf = hipHalf + flareFactor;
  const botY = topY + heightMm;
  const hipY = topY + Math.min(heightMm * 0.34, 18);

  doc.setFillColor(fillRgb[0], fillRgb[1], fillRgb[2]);
  doc.setDrawColor(24, 24, 27);
  doc.setLineWidth(0.42);

  // Main skirt body
  drawPolygon(doc, [
    [cx - waistHalf, topY + wbH],
    [cx + waistHalf, topY + wbH],
    [cx + hipHalf, hipY],
    [cx + hemHalf, botY],
    [cx - hemHalf, botY],
    [cx - hipHalf, hipY],
  ]);

  // Waistband
  drawPolygon(doc, [
    [cx - waistHalf, topY],
    [cx + waistHalf, topY],
    [cx + waistHalf, topY + wbH],
    [cx - waistHalf, topY + wbH],
  ]);

  // Topstitch waistband & hem
  doc.setDrawColor(71, 85, 105);
  doc.setLineWidth(0.2);
  drawDashedLine(doc, cx - waistHalf + 0.8, topY + wbH - 0.8, cx + waistHalf - 0.8, topY + wbH - 0.8);
  drawDashedLine(doc, cx - hemHalf + 1.2, botY - 2.4, cx + hemHalf - 1.2, botY - 2.4);

  // Darts or pleats
  if (params.pleatsCount > 0) {
    const count = Math.min(6, Math.max(2, params.pleatsCount));
    doc.setDrawColor(51, 65, 85);
    doc.setLineWidth(0.22);
    for (let i = 1; i <= count; i++) {
      const frac = i / (count + 1);
      const wx = cx - waistHalf + frac * waistHalf * 2;
      const hx = cx - hemHalf + frac * hemHalf * 2;
      doc.line(wx, topY + wbH, hx, botY);
    }
  } else {
    doc.setDrawColor(39, 39, 42);
    doc.setLineWidth(0.25);
    const dartLen = view === 'back' ? 12 : 9.5;
    doc.line(cx - 6.5, topY + wbH, cx - 6, topY + wbH + dartLen);
    doc.line(cx + 6.5, topY + wbH, cx + 6, topY + wbH + dartLen);
  }

  // Pockets / Zipper / Slit
  if (view === 'back') {
    doc.setDrawColor(24, 24, 27);
    doc.setLineWidth(0.32);
    const zipEnd = topY + wbH + 15;
    doc.line(cx, topY, cx, botY);
    drawDashedLine(doc, cx + 1.1, topY + wbH, cx + 1.1, zipEnd);
    doc.setFillColor(24, 24, 27);
    doc.rect(cx - 0.7, topY + 1, 1.4, 2.2, 'F');
  } else if (params.pocketStyle !== 'none') {
    doc.setDrawColor(51, 65, 85);
    doc.setLineWidth(0.25);
    doc.line(cx - waistHalf + 0.5, topY + wbH + 2, cx - hipHalf + 2.2, topY + wbH + 10);
    doc.line(cx + waistHalf - 0.5, topY + wbH + 2, cx + hipHalf - 2.2, topY + wbH + 10);
  }

  drawDimensionLine(doc, cx - hemHalf, botY + 4.5, cx + hemHalf, botY + 4.5, 'HEM SWEEP', [0, 3.2]);
  drawDimensionLine(
    doc,
    cx + hemHalf + 5,
    topY,
    cx + hemHalf + 5,
    botY,
    `${params.hemLengthCm}cm`,
    [6.5, 0]
  );
}

function drawTrouserFlat(
  doc: jsPDF,
  cx: number,
  topY: number,
  heightMm: number,
  view: 'front' | 'back',
  params: PatternParameters,
  fillRgb: [number, number, number]
) {
  const wbH = 4.5;
  const waistHalf = 14.5;
  const hipHalf = 17.5;
  const crotchY = topY + heightMm * 0.31;
  const botY = topY + heightMm;
  const legOuter = 16.2;
  const legInner = 2.4;

  doc.setFillColor(fillRgb[0], fillRgb[1], fillRgb[2]);
  doc.setDrawColor(24, 24, 27);
  doc.setLineWidth(0.42);

  // Full trouser silhouette
  drawPolygon(doc, [
    [cx - waistHalf, topY + wbH],
    [cx + waistHalf, topY + wbH],
    [cx + hipHalf, topY + heightMm * 0.22],
    [cx + legOuter, botY],
    [cx + legInner, botY],
    [cx, crotchY],
    [cx - legInner, botY],
    [cx - legOuter, botY],
    [cx - hipHalf, topY + heightMm * 0.22],
  ]);

  // Waistband + belt loops
  drawPolygon(doc, [
    [cx - waistHalf, topY],
    [cx + waistHalf, topY],
    [cx + waistHalf, topY + wbH],
    [cx - waistHalf, topY + wbH],
  ]);
  for (const lx of [-10.5, -4, 4, 10.5]) {
    doc.rect(cx + lx - 0.55, topY - 0.3, 1.1, wbH + 0.6, 'FD');
  }

  // Center seam + crease / pockets
  doc.setDrawColor(71, 85, 105);
  doc.setLineWidth(0.2);
  drawDashedLine(doc, cx - legOuter + 0.8, botY - 2.2, cx - legInner - 0.5, botY - 2.2);
  drawDashedLine(doc, cx + legInner + 0.5, botY - 2.2, cx + legOuter - 0.8, botY - 2.2);

  if (view === 'front') {
    // Fly J-stitch
    doc.setDrawColor(24, 24, 27);
    doc.setLineWidth(0.32);
    doc.line(cx, topY, cx, crotchY);
    drawDashedLine(doc, cx + 2.2, topY + wbH, cx + 2.2, crotchY - 3.5);
    drawDashedLine(doc, cx + 2.2, crotchY - 3.5, cx, crotchY - 1.5);
    // Side slant pockets
    if (params.pocketStyle !== 'none') {
      doc.setLineWidth(0.28);
      doc.line(cx - waistHalf + 2.5, topY + wbH, cx - hipHalf + 1.2, topY + wbH + 10);
      doc.line(cx + waistHalf - 2.5, topY + wbH, cx + hipHalf - 1.2, topY + wbH + 10);
    }
    // Center leg press creases
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.18);
    drawDashedLine(doc, cx - 9.3, topY + wbH + 6, cx - 9.3, botY - 3, 2, 1.5);
    drawDashedLine(doc, cx + 9.3, topY + wbH + 6, cx + 9.3, botY - 3, 2, 1.5);
  } else {
    // Center back seat seam + back darts & welt pockets
    doc.setDrawColor(24, 24, 27);
    doc.setLineWidth(0.32);
    doc.line(cx, topY, cx, crotchY);
    doc.setLineWidth(0.25);
    doc.line(cx - 7.5, topY + wbH, cx - 7.5, topY + wbH + 6.5);
    doc.line(cx + 7.5, topY + wbH, cx + 7.5, topY + wbH + 6.5);
    doc.rect(cx - 11.2, topY + wbH + 7.5, 7, 1.4, 'FD');
    doc.rect(cx + 4.2, topY + wbH + 7.5, 7, 1.4, 'FD');
  }

  drawDimensionLine(
    doc,
    cx + hipHalf + 5,
    topY,
    cx + hipHalf + 5,
    botY,
    `OUTSEAM`,
    [7.2, 0]
  );
}

function drawUpperOrDressFlat(
  doc: jsPDF,
  cx: number,
  topY: number,
  maxH: number,
  view: 'front' | 'back',
  params: PatternParameters,
  fillRgb: [number, number, number],
  forceUpperOnly = false
) {
  const cat = params.garmentCategory;
  const isFullDress =
    !forceUpperOnly &&
    (cat === 'dress' ||
      cat === 'abaya' ||
      cat === 'wedding_dress' ||
      cat === 'traditional' ||
      cat === 'childrens');

  const neckHalf = 5.2;
  const shoulderHalf = 14.5;
  const chestHalf = 15.8;
  const waistHalf = cat === 'abaya' || cat === 'coat' ? 16.4 : 12.8;
  const hipHalf = 16.5;
  const flare = isFullDress
    ? Math.min(18, Math.max(2, params.skirtFlareCm)) * 0.55
    : cat === 'coat'
      ? 3.5
      : 0.8;
  const hemHalf = hipHalf + flare;

  const shoulderDrop = 2.6;
  const armholeY = topY + 15.5;
  const waistY = topY + 31;
  const bodyH = isFullDress
    ? Math.min(maxH, Math.max(58, params.hemLengthCm * 0.62))
    : Math.min(maxH, cat === 'coat' ? 62 : 48);
  const botY = topY + bodyH;

  const backNeckDrop = params.necklineStyle === 'collar' || params.necklineStyle === 'mandarin' ? 1.5 : 2.2;
  const frontNeckDrop =
    params.necklineStyle === 'v_neck'
      ? 9.5
      : params.necklineStyle === 'sweetheart'
        ? 8.5
        : params.necklineStyle === 'boat'
          ? 3.0
          : params.necklineStyle === 'collar' || params.necklineStyle === 'mandarin'
            ? 4.0
            : Math.min(9, Math.max(4, params.necklineDepthCm * 0.72));

  // Sleeves first so body overlaps cleanly at armhole seam
  if (params.sleeveType !== 'none') {
    const sleeveLenRatio =
      params.sleeveType === 'short'
        ? 0.42
        : params.sleeveType === 'three_quarter'
          ? 0.74
          : 1.0;
    const slLen = 29 * sleeveLenRatio;
    const slAngle = 0.42;
    const cuffW =
      params.sleeveType === 'bell' ? 8.2 : params.sleeveType === 'short' ? 6.2 : 4.5;

    for (const side of [-1, 1] as const) {
      const shX = cx + side * shoulderHalf;
      const shY = topY + shoulderDrop;
      const ahX = cx + side * chestHalf;
      const ahY = armholeY;

      const outX = shX + side * slLen * Math.sin(slAngle);
      const outY = shY + slLen * Math.cos(slAngle);
      const inX = outX - side * cuffW * Math.cos(slAngle);
      const inY = outY + cuffW * Math.sin(slAngle);

      doc.setFillColor(fillRgb[0], fillRgb[1], fillRgb[2]);
      doc.setDrawColor(24, 24, 27);
      doc.setLineWidth(0.4);
      drawPolygon(doc, [
        [shX, shY],
        [outX, outY],
        [inX, inY],
        [ahX, ahY],
      ]);

      // Sleeve cuff topstitch
      doc.setDrawColor(71, 85, 105);
      doc.setLineWidth(0.2);
      drawDashedLine(
        doc,
        outX - side * 1.1,
        outY - 1.2,
        inX + side * 0.8,
        inY - 1.2
      );
    }
  }

  // Main bodice + skirt/hem body
  doc.setFillColor(fillRgb[0], fillRgb[1], fillRgb[2]);
  doc.setDrawColor(24, 24, 27);
  doc.setLineWidth(0.45);

  const outlinePts: Array<[number, number]> = [
    [cx - neckHalf, topY],
    [cx - shoulderHalf, topY + shoulderDrop],
    [cx - chestHalf, armholeY],
    [cx - waistHalf, waistY],
  ];
  if (isFullDress) {
    outlinePts.push([cx - hemHalf, botY], [cx + hemHalf, botY]);
  } else {
    outlinePts.push([cx - hemHalf, botY], [cx + hemHalf, botY]);
  }
  outlinePts.push(
    [cx + waistHalf, waistY],
    [cx + chestHalf, armholeY],
    [cx + shoulderHalf, topY + shoulderDrop],
    [cx + neckHalf, topY]
  );

  // Close neckline curve via polyline points
  if (view === 'back') {
    outlinePts.push([cx, topY + backNeckDrop]);
  } else if (params.necklineStyle === 'v_neck') {
    outlinePts.push([cx, topY + frontNeckDrop]);
  } else if (params.necklineStyle === 'sweetheart') {
    outlinePts.push(
      [cx + neckHalf * 0.45, topY + frontNeckDrop * 0.65],
      [cx, topY + frontNeckDrop],
      [cx - neckHalf * 0.45, topY + frontNeckDrop * 0.65]
    );
  } else {
    outlinePts.push(
      [cx + neckHalf * 0.65, topY + frontNeckDrop * 0.78],
      [cx, topY + frontNeckDrop],
      [cx - neckHalf * 0.65, topY + frontNeckDrop * 0.78]
    );
  }

  drawPolygon(doc, outlinePts);

  // Raglan seams if raglan sleeve
  if (params.sleeveType === 'raglan') {
    doc.setDrawColor(39, 39, 42);
    doc.setLineWidth(0.28);
    doc.line(cx - neckHalf, topY, cx - chestHalf, armholeY);
    doc.line(cx + neckHalf, topY, cx + chestHalf, armholeY);
  }

  // Collar / Mandarin detail
  if (params.necklineStyle === 'collar') {
    doc.setFillColor(fillRgb[0], fillRgb[1], fillRgb[2]);
    doc.setDrawColor(24, 24, 27);
    doc.setLineWidth(0.35);
    if (view === 'front') {
      drawPolygon(doc, [
        [cx - neckHalf, topY],
        [cx - neckHalf - 2.6, topY + 4.8],
        [cx - 0.5, topY + 3.2],
        [cx, topY + 1.8],
      ]);
      drawPolygon(doc, [
        [cx + neckHalf, topY],
        [cx + neckHalf + 2.6, topY + 4.8],
        [cx + 0.5, topY + 3.2],
        [cx, topY + 1.8],
      ]);
    } else {
      drawPolygon(doc, [
        [cx - neckHalf, topY],
        [cx + neckHalf, topY],
        [cx + neckHalf + 0.6, topY - 2.3],
        [cx - neckHalf - 0.6, topY - 2.3],
      ]);
    }
  } else if (params.necklineStyle === 'mandarin') {
    doc.setFillColor(fillRgb[0], fillRgb[1], fillRgb[2]);
    doc.setDrawColor(24, 24, 27);
    doc.setLineWidth(0.35);
    drawPolygon(doc, [
      [cx - neckHalf, topY],
      [cx + neckHalf, topY],
      [cx + neckHalf - 0.4, topY - 2.5],
      [cx - neckHalf + 0.4, topY - 2.5],
    ]);
  }

  // Waist seam / pleats on full dresses
  if (isFullDress) {
    doc.setDrawColor(39, 39, 42);
    doc.setLineWidth(0.26);
    doc.line(cx - waistHalf, waistY, cx + waistHalf, waistY);
    if (params.pleatsCount > 0) {
      const count = Math.min(6, Math.max(2, params.pleatsCount));
      doc.setLineWidth(0.2);
      for (let i = 1; i <= count; i++) {
        const frac = i / (count + 1);
        const wx = cx - waistHalf + frac * waistHalf * 2;
        const hx = cx - hemHalf + frac * hemHalf * 2;
        doc.line(wx, waistY, hx, botY);
      }
    }
  }

  // Darts (waist / bust)
  if (params.dartIntakeCm > 0.4) {
    doc.setDrawColor(51, 65, 85);
    doc.setLineWidth(0.22);
    for (const s of [-1, 1] as const) {
      doc.line(cx + s * 6.2, waistY - 9.5, cx + s * 6.6, waistY);
      doc.line(cx + s * 6.6, waistY, cx + s * 6.0, waistY + 7.5);
    }
  }

  // Topstitch lines at neck & hem
  doc.setDrawColor(71, 85, 105);
  doc.setLineWidth(0.2);
  drawDashedLine(doc, cx - hemHalf + 1.2, botY - 2.2, cx + hemHalf - 1.2, botY - 2.2);

  // Closures & Pockets
  if (view === 'front') {
    if (params.closureType === 'buttons') {
      const btnN = Math.min(8, Math.max(3, params.buttonCount || 5));
      doc.setDrawColor(24, 24, 27);
      doc.setLineWidth(0.25);
      doc.line(cx - 1.4, topY + frontNeckDrop, cx - 1.4, botY - (isFullDress ? 12 : 1));
      doc.line(cx + 1.4, topY + frontNeckDrop, cx + 1.4, botY - (isFullDress ? 12 : 1));
      for (let i = 0; i < btnN; i++) {
        const by = topY + frontNeckDrop + 3 + (i / Math.max(1, btnN - 1)) * Math.min(34, botY - topY - frontNeckDrop - 8);
        doc.circle(cx, by, 0.75, 'FD');
      }
    } else if (params.closureType === 'wrap') {
      doc.setDrawColor(24, 24, 27);
      doc.setLineWidth(0.32);
      doc.line(cx + neckHalf, topY, cx - waistHalf + 2, waistY);
      doc.line(cx - waistHalf, waistY, cx + waistHalf, waistY);
      // Tie sash
      doc.rect(cx + waistHalf - 1.2, waistY - 1.2, 3.2, 8, 'FD');
    }

    if (params.pocketStyle === 'patch') {
      doc.setFillColor(fillRgb[0], fillRgb[1], fillRgb[2]);
      doc.setDrawColor(24, 24, 27);
      doc.setLineWidth(0.28);
      if (cat === 'shirt' || cat === 'uniform') {
        doc.rect(cx + 4.8, topY + 13, 5.2, 6.2, 'FD');
      } else {
        doc.rect(cx - 12.2, waistY + 5, 5.8, 6.8, 'FD');
        doc.rect(cx + 6.4, waistY + 5, 5.8, 6.8, 'FD');
      }
    } else if (params.pocketStyle === 'welt') {
      doc.setDrawColor(24, 24, 27);
      doc.setLineWidth(0.3);
      doc.rect(cx - 12, waistY + 6, 6.2, 1.3, 'FD');
      doc.rect(cx + 5.8, waistY + 6, 6.2, 1.3, 'FD');
    }
  } else {
    // Back yoke or center seam + zipper
    if (cat === 'shirt' || cat === 'jacket' || cat === 'coat') {
      doc.setDrawColor(51, 65, 85);
      doc.setLineWidth(0.24);
      doc.line(cx - chestHalf + 1.2, topY + 8.5, cx + chestHalf - 1.2, topY + 8.5);
    }
    if (params.closureType === 'zipper_back' || isFullDress) {
      doc.setDrawColor(24, 24, 27);
      doc.setLineWidth(0.3);
      const zipLen = isFullDress ? 34 : 26;
      doc.line(cx, topY + backNeckDrop, cx, topY + backNeckDrop + zipLen);
      drawDashedLine(doc, cx + 1.0, topY + backNeckDrop, cx + 1.0, topY + backNeckDrop + zipLen);
      doc.setFillColor(24, 24, 27);
      doc.rect(cx - 0.7, topY + backNeckDrop + 0.5, 1.4, 2.0, 'F');
    }
  }

  // Dimension callouts
  const outerOffset = params.sleeveType === 'none' ? hemHalf + 5 : chestHalf + 15;
  drawDimensionLine(
    doc,
    cx + outerOffset,
    topY,
    cx + outerOffset,
    botY,
    `${params.hemLengthCm}cm`,
    [0, -2]
  );
  drawDimensionLine(
    doc,
    cx - shoulderHalf,
    topY - 3.8,
    cx + shoulderHalf,
    topY - 3.8,
    'SHOULDER',
    [0, -1.2]
  );
}

export function drawTechnicalFlatSketch(
  doc: jsPDF,
  boxX: number,
  boxY: number,
  boxW: number,
  boxH: number,
  view: 'front' | 'back',
  params: PatternParameters,
  fabricColorHex: string
) {
  // Subtle drafting grid inside sketch frame
  doc.setFillColor(250, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.3);
  doc.rect(boxX, boxY, boxW, boxH, 'FD');

  doc.setFillColor(241, 245, 249);
  doc.rect(boxX, boxY, boxW, 7, 'F');
  doc.setDrawColor(203, 213, 225);
  doc.line(boxX, boxY + 7, boxX + boxW, boxY + 7);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(15, 23, 42);
  doc.text(
    view === 'front' ? 'FRONT TECHNICAL FLAT' : 'BACK TECHNICAL FLAT',
    boxX + 3,
    boxY + 4.8
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(100, 116, 139);
  doc.text('NOT TO SCALE', boxX + boxW - 3, boxY + 4.8, { align: 'right' });

  const cx = boxX + boxW * 0.48;
  const contentTop = boxY + 14;
  const contentH = boxH - 24;

  // Faint center construction axis
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.18);
  drawDashedLine(doc, cx, contentTop - 4, cx, boxY + boxH - 4, 2, 1.5);

  const baseRgb = hexToRgb(fabricColorHex);
  const fillRgb = tintTowardWhite(baseRgb, 0.72);
  const cat = params.garmentCategory;

  if (cat === 'skirt') {
    drawSkirtFlat(doc, cx, contentTop + 4, Math.min(64, contentH - 8), view, params, fillRgb);
  } else if (cat === 'trousers') {
    drawTrouserFlat(doc, cx, contentTop + 2, Math.min(72, contentH - 4), view, params, fillRgb);
  } else if (cat === 'suit') {
    drawUpperOrDressFlat(doc, cx, contentTop + 1, 38, view, params, fillRgb, true);
    drawTrouserFlat(doc, cx, contentTop + 44, Math.max(36, contentH - 46), view, params, fillRgb);
  } else {
    drawUpperOrDressFlat(doc, cx, contentTop + 2, contentH - 4, view, params, fillRgb, false);
  }
}

function drawPageHeaderAndFooter(
  doc: jsPDF,
  data: TechPackData,
  input: TechPackExportInput,
  pageNum: number,
  totalPages: number,
  pageTitle: string
) {
  const pageW = 210;
  const pageH = 297;

  // Top header band
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageW, 20, 'F');
  doc.setFillColor(13, 148, 136);
  doc.rect(0, 20, pageW, 1.4, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(255, 255, 255);
  doc.text(ascii(input.workshopName || 'AI TAILOR PRO ATELIER'), 12, 8.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(148, 163, 184);
  doc.text(
    `MANUFACTURING TECH PACK  |  ${pageTitle}  |  STYLE: ${data.styleCode}`,
    12,
    14.8
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(45, 212, 191);
  doc.text(`PAGE ${pageNum} / ${totalPages}`, pageW - 12, 9.5, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(203, 213, 225);
  doc.text(`DATE: ${data.generatedDate}`, pageW - 12, 14.8, { align: 'right' });

  // Footer
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.25);
  doc.line(12, pageH - 12, pageW - 12, pageH - 12);
  doc.setFontSize(7);
  doc.setTextColor(100, 116, 139);
  doc.text(
    ascii(`${input.projectName} - ${formatCategoryLabel(input.params.garmentCategory)} - Base Size ${input.params.baseSize}`),
    12,
    pageH - 7.2
  );
  doc.text(
    'Generated by Tailor Studio Pro CAD & Garment Engineering',
    pageW - 12,
    pageH - 7.2,
    { align: 'right' }
  );
}

export function buildTechPackPdfDoc(input: TechPackExportInput): jsPDF {
  const data = buildTechPackData(input);
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const totalPages = 3;

  // ======================== PAGE 1: COVER, SPEC & FLAT SKETCHES ========================
  drawPageHeaderAndFooter(
    doc,
    data,
    input,
    1,
    totalPages,
    'STYLE SUMMARY & TECHNICAL FLATS'
  );

  // Style Information Strip
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.3);
  doc.rect(12, 25, 138, 30, 'FD');

  const metaRows: Array<[string, string, string, string]> = [
    ['Style Name:', ascii(input.projectName), 'Category:', formatCategoryLabel(input.params.garmentCategory)],
    ['Base Size:', `${input.params.baseSize} (${input.params.fitEase} fit)`, 'Seam Allow:', `${input.params.seamAllowanceCm} cm`],
    ['Client / Batch:', ascii(input.customerName || `${data.totalBatchGarments} pc(s) Run`), 'Closure:', input.params.closureType.replace(/_/g, ' ')],
    ['Primary Fabric:', `${data.fabricName} (${data.fabricWeightGsm}gsm)`, 'Roll Width:', `${data.fabricWidthCm} cm`],
  ];

  let my = 31.5;
  for (const [k1, v1, k2, v2] of metaRows) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(k1, 15, my);
    doc.text(k2, 86, my);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(15, 23, 42);
    doc.text(v1.slice(0, 28), 37, my);
    doc.text(v2.slice(0, 24), 107, my);
    my += 6.5;
  }

  // Swatch card on right
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.rect(154, 25, 44, 30, 'FD');
  const swatchRgb = hexToRgb(data.fabricColorHex);
  doc.setFillColor(swatchRgb[0], swatchRgb[1], swatchRgb[2]);
  doc.setDrawColor(71, 85, 105);
  doc.rect(158, 29, 36, 14, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(15, 23, 42);
  doc.text('FABRIC SWATCH', 176, 48, { align: 'center' });
  doc.setFont('courier', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(71, 85, 105);
  doc.text(data.fabricColorHex.toUpperCase(), 176, 52.5, { align: 'center' });

  // Front & Back Technical Flats
  drawTechnicalFlatSketch(doc, 12, 60, 91, 118, 'front', input.params, data.fabricColorHex);
  drawTechnicalFlatSketch(doc, 107, 60, 91, 118, 'back', input.params, data.fabricColorHex);

  // Sketch legend bar
  doc.setFillColor(241, 245, 249);
  doc.rect(12, 181, 186, 7, 'F');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(71, 85, 105);
  doc.text(
    'SKETCH LEGEND:  Solid Line = Seam/Cut Outline    |    Dashed Line = Topstitching / Zipper Stitch    |    Teal = Dimension Callout',
    15,
    185.6
  );

  // Construction & QA Notes Box
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.3);
  doc.rect(12, 192, 186, 86, 'FD');
  doc.setFillColor(15, 23, 42);
  doc.rect(12, 192, 186, 7.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(255, 255, 255);
  doc.text('CONSTRUCTION & WORKMANSHIP SPECIFICATIONS', 15, 197.2);

  let ny = 206;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(30, 41, 59);
  for (const note of data.constructionNotes) {
    const wrapped = doc.splitTextToSize(ascii(note), 178);
    doc.text(wrapped, 15, ny);
    ny += wrapped.length * 4.1 + 2.2;
  }

  // ======================== PAGE 2: BILL OF MATERIALS & CUTTING SCHEDULE ========================
  doc.addPage('a4', 'portrait');
  drawPageHeaderAndFooter(
    doc,
    data,
    input,
    2,
    totalPages,
    'BILL OF MATERIALS & CUTTING SCHEDULE'
  );

  // Marker Consumption Summary Strip
  const metricBoxes = [
    { label: 'SHELL / GARMENT', val: `${data.singleMarker.requiredLengthMeters.toFixed(2)} m`, sub: `${data.singleMarker.requiredLengthYards.toFixed(2)} yds` },
    { label: `BATCH (${data.totalBatchGarments} PCS)`, val: `${data.batchMarker.requiredLengthMeters.toFixed(2)} m`, sub: `${data.batchMarker.requiredLengthYards.toFixed(2)} yds` },
    { label: 'MARKER EFFICIENCY', val: `${data.batchMarker.efficiencyPct.toFixed(1)}%`, sub: `Waste ${data.batchMarker.wastePct.toFixed(1)}%` },
    { label: 'MAT. COST / UNIT', val: `${data.totalMaterialCostPerGarment.toFixed(2)} ${data.currency}`, sub: `Batch ${data.totalBatchMaterialCost.toFixed(2)} ${data.currency}` },
  ];

  metricBoxes.forEach((m, i) => {
    const mx = 12 + i * 47.2;
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.rect(mx, 25, 44.5, 20, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.6);
    doc.setTextColor(100, 116, 139);
    doc.text(m.label, mx + 3, 30.5);
    doc.setFontSize(10.5);
    doc.setTextColor(15, 118, 110);
    doc.text(m.val, mx + 3, 37.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(71, 85, 105);
    doc.text(m.sub, mx + 3, 42.5);
  });

  // Bill of Materials (BOM) Table
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text('1. BILL OF MATERIALS (BOM)', 12, 54);

  const bomCols = [12, 27, 54, 104, 138, 158, 178, 198];
  const bomHeaders = ['Code', 'Category', 'Material & Spec', 'Placement', 'Unit Qty', 'Batch', `Cost (${data.currency})`];

  doc.setFillColor(15, 23, 42);
  doc.rect(12, 57, 186, 7.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(255, 255, 255);
  bomHeaders.forEach((h, i) => {
    const alignRight = i >= 4;
    doc.text(h, alignRight ? bomCols[i + 1] - 2 : bomCols[i] + 1.5, 62, {
      align: alignRight ? 'right' : 'left',
    });
  });

  let by = 64.5;
  data.bom.forEach((row, idx) => {
    const rowH = 11.5;
    if (idx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(12, by, 186, rowH, 'F');
    }
    doc.setDrawColor(226, 232, 240);
    doc.line(12, by + rowH, 198, by + rowH);

    doc.setFont('courier', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(15, 118, 110);
    doc.text(row.code, bomCols[0] + 1.5, by + 4.8);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(30, 41, 59);
    doc.text(row.category.slice(0, 16), bomCols[1] + 1.5, by + 4.8);

    doc.setFont('helvetica', 'bold');
    doc.text(row.item.slice(0, 31), bomCols[2] + 1.5, by + 4.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(100, 116, 139);
    doc.text(row.specification.slice(0, 35), bomCols[2] + 1.5, by + 8.8);

    doc.setTextColor(51, 65, 85);
    const placeLines = doc.splitTextToSize(row.placement, 31);
    doc.text(placeLines.slice(0, 2), bomCols[3] + 1.5, by + 4.6);

    doc.setFont('courier', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(15, 23, 42);
    doc.text(row.qtyPerGarment, bomCols[5] - 2, by + 6.2, { align: 'right' });
    doc.text(row.batchQty, bomCols[6] - 2, by + 6.2, { align: 'right' });
    doc.text(row.extCost.toFixed(2), bomCols[7] - 2, by + 6.2, { align: 'right' });

    by += rowH;
  });

  // BOM Total strip
  doc.setFillColor(240, 253, 250);
  doc.setDrawColor(13, 148, 136);
  doc.rect(12, by, 186, 8, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(15, 118, 110);
  doc.text('ESTIMATED TOTAL MATERIAL COST (PER GARMENT / BATCH):', 15, by + 5.2);
  doc.setFont('courier', 'bold');
  doc.text(
    `${data.totalMaterialCostPerGarment.toFixed(2)} ${data.currency} / unit   (${data.totalBatchMaterialCost.toFixed(2)} ${data.currency} batch)`,
    196,
    by + 5.2,
    { align: 'right' }
  );

  // Pattern Piece Cutting Schedule
  const cutStartY = by + 16;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text('2. PATTERN PIECE CUTTING SCHEDULE', 12, cutStartY);

  const cutCols = [12, 27, 74, 90, 108, 124, 150, 172, 198];
  const cutHeaders = ['Code', 'Pattern Piece', 'Qty', 'Fold', 'SA', 'Size (W x H)', 'Area', 'Cutting Notes'];

  doc.setFillColor(15, 23, 42);
  doc.rect(12, cutStartY + 3, 186, 7.2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(255, 255, 255);
  cutHeaders.forEach((h, i) => {
    const right = i >= 2 && i <= 6;
    doc.text(h, right ? cutCols[i + 1] - 2 : cutCols[i] + 1.5, cutStartY + 7.8, {
      align: right ? 'right' : 'left',
    });
  });

  let cy = cutStartY + 10.2;
  const maxCutRows = Math.min(data.cuttingSchedule.length, 14);
  for (let i = 0; i < maxCutRows; i++) {
    const piece = data.cuttingSchedule[i];
    const rowH = 7.4;
    if (cy + rowH > 280) break;
    if (i % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(12, cy, 186, rowH, 'F');
    }
    doc.setDrawColor(226, 232, 240);
    doc.line(12, cy + rowH, 198, cy + rowH);

    doc.setFont('courier', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(15, 118, 110);
    doc.text(piece.code, cutCols[0] + 1.5, cy + 5);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(15, 23, 42);
    doc.text(piece.name.slice(0, 26), cutCols[1] + 1.5, cy + 5);

    doc.setFont('courier', 'normal');
    doc.text(`x${piece.cutQty}`, cutCols[3] - 2, cy + 5, { align: 'right' });
    doc.text(piece.onFold ? 'YES' : 'NO', cutCols[4] - 2, cy + 5, { align: 'right' });
    doc.text(`${piece.seamAllowanceCm}cm`, cutCols[5] - 2, cy + 5, { align: 'right' });
    doc.text(`${piece.widthCm}x${piece.heightCm}`, cutCols[6] - 2, cy + 5, { align: 'right' });
    doc.text(`${piece.areaCm2}`, cutCols[7] - 2, cy + 5, { align: 'right' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.6);
    doc.setTextColor(100, 116, 139);
    doc.text(piece.notes.slice(0, 20), cutCols[7] + 1.5, cy + 5);
    cy += rowH;
  }

  // ======================== PAGE 3: GRADED POM CHART & 2D BLOCK OVERVIEW ========================
  doc.addPage('a4', 'portrait');
  drawPageHeaderAndFooter(
    doc,
    data,
    input,
    3,
    totalPages,
    'GRADED SIZE SPEC (POM) & PATTERN BLOCK MAP'
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text('1. GRADED POINT-OF-MEASUREMENT (POM) SPECIFICATION (CM)', 12, 30);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `Finished garment measurements including fit ease (Bust +${input.params.bustEaseCm}cm, Waist +${input.params.waistEaseCm}cm, Hip +${input.params.hipEaseCm}cm). Base size highlighted.`,
    12,
    34.8
  );

  const pomCols = data.pomColumns;
  const labelW = 68;
  const colW = (186 - labelW) / Math.max(1, pomCols.length);

  // Header row
  doc.setFillColor(15, 23, 42);
  doc.rect(12, 38, 186, 10.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(255, 255, 255);
  doc.text('Point of Measurement (POM)', 15, 44.5);

  pomCols.forEach((col, i) => {
    const cx = 12 + labelW + i * colW;
    if (col.isBase) {
      doc.setFillColor(13, 148, 136);
      doc.rect(cx, 38, colW, 10.5, 'F');
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(255, 255, 255);
    doc.text(col.isBase ? `${col.sizeLabel}*` : col.sizeLabel, cx + colW / 2, 42.8, {
      align: 'center',
    });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.2);
    doc.setTextColor(226, 232, 240);
    doc.text(col.subLabel, cx + colW / 2, 46.8, { align: 'center' });
  });

  const pomRows: Array<{ label: string; tol: string; values: string[] }> = [
    {
      label: 'A. Bust / Chest Circumference (Finished)',
      tol: '+/- 0.5',
      values: pomCols.map((c) => c.bustCircCm.toFixed(1)),
    },
    {
      label: 'B. Waist Circumference (Finished)',
      tol: '+/- 0.5',
      values: pomCols.map((c) => c.waistCircCm.toFixed(1)),
    },
    {
      label: 'C. Hip Circumference (Finished)',
      tol: '+/- 0.5',
      values: pomCols.map((c) => c.hipCircCm.toFixed(1)),
    },
    {
      label: 'D. Across Shoulder Width',
      tol: '+/- 0.4',
      values: pomCols.map((c) => c.shoulderCm.toFixed(1)),
    },
    {
      label: 'E. Center Back / Garment Length',
      tol: '+/- 1.0',
      values: pomCols.map((c) => c.lengthCm.toFixed(1)),
    },
    {
      label: 'F. Sleeve Length (from Shoulder Point)',
      tol: '+/- 0.5',
      values: pomCols.map((c) => (c.sleeveCm > 0 ? c.sleeveCm.toFixed(1) : 'N/A')),
    },
    {
      label: 'G. Armhole Straight Depth',
      tol: '+/- 0.4',
      values: pomCols.map((c) => c.armholeCm.toFixed(1)),
    },
    {
      label: 'H. Neckline Front Drop',
      tol: '+/- 0.3',
      values: pomCols.map(() => input.params.necklineDepthCm.toFixed(1)),
    },
    {
      label: 'I. Total Net Pattern Area (m2)',
      tol: 'Ref',
      values: pomCols.map((c) => c.totalAreaM2.toFixed(2)),
    },
  ];

  let py = 48.5;
  pomRows.forEach((r, idx) => {
    const rowH = 8.2;
    if (idx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(12, py, 186, rowH, 'F');
    }
    pomCols.forEach((col, cIdx) => {
      if (col.isBase) {
        doc.setFillColor(240, 253, 250);
        doc.rect(12 + labelW + cIdx * colW, py, colW, rowH, 'F');
      }
    });
    doc.setDrawColor(226, 232, 240);
    doc.line(12, py + rowH, 198, py + rowH);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(30, 41, 59);
    doc.text(r.label, 14.5, py + 5.3);

    doc.setFont('courier', 'normal');
    doc.setFontSize(6.4);
    doc.setTextColor(100, 116, 139);
    doc.text(r.tol, 12 + labelW - 2, py + 5.3, { align: 'right' });

    r.values.forEach((val, cIdx) => {
      const cx = 12 + labelW + cIdx * colW;
      const isBase = pomCols[cIdx]?.isBase;
      doc.setFont('courier', isBase ? 'bold' : 'normal');
      doc.setFontSize(7.6);
      if (isBase) {
        doc.setTextColor(15, 118, 110);
      } else {
        doc.setTextColor(15, 23, 42);
      }
      doc.text(val, cx + colW / 2, py + 5.3, { align: 'center' });
    });

    py += rowH;
  });

  // 2D Pattern Block Layout Overview Map
  const mapTop = py + 11;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text('2. DRAFTED 2D PATTERN BLOCK OVERVIEW (SCALED REFERENCE)', 12, mapTop);

  const mapX = 12;
  const mapY = mapTop + 4;
  const mapW = 186;
  const mapH = Math.max(70, 276 - mapY);

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.35);
  doc.rect(mapX, mapY, mapW, mapH, 'FD');

  // Compute bounding box of all pieces
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of input.pieces) {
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

  if (Number.isFinite(minX) && maxX > minX && maxY > minY) {
    const spanX = maxX - minX;
    const spanY = maxY - minY;
    const pad = 8;
    const scale = Math.min((mapW - pad * 2) / spanX, (mapH - pad * 2) / spanY);
    const drawOffsetX = mapX + (mapW - spanX * scale) / 2 - minX * scale;
    const drawOffsetY = mapY + (mapH - spanY * scale) / 2 - minY * scale;

    const toPdfX = (x: number, ox: number) => (x + ox) * scale + drawOffsetX;
    const toPdfY = (y: number, oy: number) => (y + oy) * scale + drawOffsetY;

    for (const p of input.pieces) {
      const ox = p.offsetX || 0;
      const oy = p.offsetY || 0;
      const cut = offsetPolygonOutward(p.points, p.seamAllowanceCm);

      // Cut outline
      doc.setFillColor(240, 253, 250);
      doc.setDrawColor(13, 148, 136);
      doc.setLineWidth(0.35);
      drawPolygon(
        doc,
        cut.map((pt) => [toPdfX(pt.x, ox), toPdfY(pt.y, oy)] as [number, number])
      );

      // Seam outline
      doc.setDrawColor(30, 41, 59);
      doc.setLineWidth(0.22);
      drawPolyline(
        doc,
        [...p.points, p.points[0]].map(
          (pt) => [toPdfX(pt.x, ox), toPdfY(pt.y, oy)] as [number, number]
        )
      );

      // Grainline
      doc.setDrawColor(2, 132, 199);
      doc.setLineWidth(0.2);
      doc.line(
        toPdfX(p.grainline.start.x, ox),
        toPdfY(p.grainline.start.y, oy),
        toPdfX(p.grainline.end.x, ox),
        toPdfY(p.grainline.end.y, oy)
      );

      // Code label
      const lx = (toPdfX(p.grainline.start.x, ox) + toPdfX(p.grainline.end.x, ox)) / 2;
      const ly = (toPdfY(p.grainline.start.y, oy) + toPdfY(p.grainline.end.y, oy)) / 2;
      doc.setFont('courier', 'bold');
      doc.setFontSize(6.5);
      doc.setTextColor(15, 23, 42);
      doc.text(`${ascii(p.code)} x${p.cutQty}`, lx, ly, { align: 'center' });
    }
  }

  return doc;
}

export function exportTechPackPDF(input: TechPackExportInput) {
  const doc = buildTechPackPdfDoc(input);
  const safeName = (input.projectName || 'Garment').replace(/\s+/g, '_');
  doc.save(`${safeName}_TechPack_${input.params.baseSize}.pdf`);
}
