import type {
  BodyMeasurements,
  ConstructionLine2D,
  Dart2D,
  DiamondDart2D,
  MasterSloperBreakdown,
  PatternParameters,
  PatternPiece2D,
  Point2D,
  SkirtSloperBreakdown,
  TrouserSloperBreakdown,
} from '../types/tailor';

export const DEFAULT_PATTERN_PARAMS: PatternParameters = {
  garmentCategory: 'dress',
  baseSize: 'M',
  fitEase: 'regular',
  bustEaseCm: 6,
  waistEaseCm: 4,
  hipEaseCm: 6,
  seamAllowanceCm: 1.5,
  necklineStyle: 'boat',
  necklineDepthCm: 7,
  sleeveType: 'three_quarter',
  sleeveLengthCm: 44,
  hemLengthCm: 102,
  skirtFlareCm: 14,
  waistSuppressionCm: 3.5,
  dartIntakeCm: 2,
  pleatsCount: 0,
  pocketStyle: 'side_seam',
  closureType: 'zipper_back',
  buttonCount: 0,
};

export interface PatternValidationReport {
  isValid: boolean;
  warnings: string[];
  finishedMeasurementsCm: {
    bust: number;
    waist: number;
    hip: number;
    length: number;
  };
  seamCheck: {
    frontSideSeamCm: number;
    backSideSeamCm: number;
    sideSeamDeltaCm: number;
    armholeTotalCm: number;
    sleeveCapCm: number;
    easeCapDeltaCm: number;
  };
  totalPatternAreaCm2: number;
}

export function polygonAreaCm2(points: Point2D[]): number {
  if (points.length < 3) return 0;
  let area = 0;
  for (let i = 0; i < points.length; i++) {
    const j = (i + 1) % points.length;
    area += points[i].x * points[j].y;
    area -= points[j].x * points[i].y;
  }
  return Math.abs(area) / 2;
}

export function polylineLength(points: Point2D[]): number {
  let len = 0;
  for (let i = 1; i < points.length; i++) {
    const dx = points[i].x - points[i - 1].x;
    const dy = points[i].y - points[i - 1].y;
    len += Math.hypot(dx, dy);
  }
  return len;
}

function sampleQuadraticBezier(p0: Point2D, p1: Point2D, p2: Point2D, steps = 5): Point2D[] {
  const pts: Point2D[] = [];
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const mt = 1 - t;
    pts.push({
      x: Number((mt * mt * p0.x + 2 * mt * t * p1.x + t * t * p2.x).toFixed(2)),
      y: Number((mt * mt * p0.y + 2 * mt * t * p1.y + t * t * p2.y).toFixed(2)),
    });
  }
  return pts;
}

function sampleCubicBezier(
  p0: Point2D,
  p1: Point2D,
  p2: Point2D,
  p3: Point2D,
  steps = 6
): Point2D[] {
  const pts: Point2D[] = [];
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const mt = 1 - t;
    pts.push({
      x: Number(
        (
          mt * mt * mt * p0.x +
          3 * mt * mt * t * p1.x +
          3 * mt * t * t * p2.x +
          t * t * t * p3.x
        ).toFixed(2)
      ),
      y: Number(
        (
          mt * mt * mt * p0.y +
          3 * mt * mt * t * p1.y +
          3 * mt * t * t * p2.y +
          t * t * t * p3.y
        ).toFixed(2)
      ),
    });
  }
  return pts;
}

export function computeMasterSloperBreakdown(
  m: BodyMeasurements,
  params: PatternParameters
): MasterSloperBreakdown {
  const chest = Math.max(12, m.bustChest || 94);
  const waist = Math.max(12, m.waist || 74);
  const acrossShoulder = Math.max(8, m.shoulderWidth || 41);
  const cat = params.garmentCategory;

  const isFullLength =
    cat === 'dress' ||
    cat === 'abaya' ||
    cat === 'wedding_dress' ||
    cat === 'coat' ||
    cat === 'traditional';

  const shirtLengthCm = Number(
    Math.max(14, params.hemLengthCm > 0 ? params.hemLengthCm : isFullLength ? 102 : 70).toFixed(1)
  );

  const chestLineDropCm = Number((chest / 4).toFixed(2)); // ሀ-ሐ፣ ነ-ዘ = ደረት/4
  const neckWidthCm = Number((chest / 12).toFixed(2)); // ሀ-ሰ፣ ነ-ኘ = ደረት/12
  const frontNeckDepthCm = Number(
    (params.necklineStyle === 'v_neck'
      ? Math.min(20, Math.max(chest / 12 + 3.5, params.necklineDepthCm || chest / 12 + 5))
      : params.necklineStyle === 'sweetheart'
        ? Math.min(18, Math.max(chest / 12 + 2, params.necklineDepthCm || chest / 12 + 3.5))
        : params.necklineStyle === 'boat'
          ? Math.max(3.4, chest / 18)
          : params.necklineStyle === 'collar' || params.necklineStyle === 'mandarin'
            ? Math.min(10.5, Math.max(chest / 12, params.necklineDepthCm > 0 && params.necklineDepthCm <= 13 ? params.necklineDepthCm : chest / 12))
            : Math.min(15, Math.max(chest / 12, params.necklineDepthCm || chest / 12))
    ).toFixed(2)
  ); // ሀ-ረ = ደረት/12 (base, contoured without widening)
  const backNeckRiseCm = Number(Math.min(3.0, Math.max(1.5, chest / 30)).toFixed(2)); // ኘ-አ
  const acrossFrameCm = Number((chest / 5).toFixed(2)); // ሀ-ሠ፣ ሐ-ሸ፣ ነ-ወ፣ ዘ-ደ = ደረት/5

  const halfShoulder = Math.max(neckWidthCm + 2, acrossShoulder / 2);
  const derivedShoulderLen = Math.hypot(halfShoulder - neckWidthCm, 2.0);
  const shoulderLengthCm = Number(
    (m.shoulderLength > 0 ? m.shoulderLength : derivedShoulderLen).toFixed(2)
  );

  // Additional fit ease only if relaxed/outerwear beyond standard block
  const extraPanelEase =
    cat === 'coat'
      ? 2.5
      : cat === 'jacket' || cat === 'suit'
        ? 1.5
        : cat === 'abaya' || params.fitEase === 'relaxed'
          ? 2.0
          : 0;

  // ሐ-ቀ፣ ለ-ተ = ደረት/4 + 2 (dart) + 1 (bust)
  const frontChestWidthCm = Number((chest / 4 + 2 + 1 + extraPanelEase).toFixed(2));
  // ዘ-ጀ፣ የ-ጨ = ደረት/4 + 2 (dart)
  const backChestWidthCm = Number((chest / 4 + 2 + extraPanelEase).toFixed(2));
  // መ-በ፣ ዠ-ጠ = ወገብ/4 + 2 (dart)
  const waistWidthCm = Number((waist / 4 + 2 + extraPanelEase).toFixed(2));
  // ዳርት ማረፊያ ቦታ ሐ-ሸ / ዘ-ደ እኩል ማካፈል = (ደረት/5)/2 = ደረት/10
  const dartCenterOffsetCm = Number((acrossFrameCm / 2).toFixed(2));
  const neckToWaistCm = Number(
    Math.max(10, Math.min(shirtLengthCm - 3, m.backLength || 41)).toFixed(1)
  );

  return {
    shirtLengthCm,
    bustChestCm: chest,
    waistCm: waist,
    acrossShoulderCm: acrossShoulder,
    chestLineDropCm,
    neckWidthCm,
    frontNeckDepthCm,
    backNeckRiseCm,
    acrossFrameCm,
    shoulderLengthCm,
    frontChestWidthCm,
    backChestWidthCm,
    waistWidthCm,
    dartCenterOffsetCm,
    neckToWaistCm,
  };
}

export function computeSkirtSloperBreakdown(
  m: BodyMeasurements,
  params: PatternParameters
): SkirtSloperBreakdown {
  const skirtLengthCm = Number(
    Math.max(10, params.hemLengthCm > 0 ? params.hemLengthCm : 62).toFixed(1)
  ); // ሀ-ለ = የጉርድ ቁመት
  const hipCm = Math.max(12, m.hip || 98);
  const waistCm = Math.max(12, m.waist || 74);
  const waistToHipCm = Number(Math.min(24, Math.max(6, skirtLengthCm * 0.42)).toFixed(1)); // ሐ-ሠ፣ መ-ቀ = ከወገብ እስከ ዳሌ
  const hipPanelWidthCm = Number((hipCm / 4 + 3).toFixed(2)); // ሀ-ሐ፣ ሀ-መ፣ ለ-ሰ፣ ለ-ረ = ዳሌ/4 + 3
  const waistPanelWidthCm = Number((waistCm / 4 + 3).toFixed(2)); // ሐ-ተ፣ መ-በ = ወገብ/4 + 3

  return {
    skirtLengthCm,
    hipCm,
    waistCm,
    waistToHipCm,
    hipPanelWidthCm,
    waistPanelWidthCm,
    waistSideRiseCm: 3, // ከ በ እና ተ ወደ ላይ 3cm
    hipSideRiseCm: 5, // ቸ ወደ ላይ 5cm
    frontDartLengthCm: Math.min(9, Math.max(4, skirtLengthCm * 0.25)), // የፊት ዳርት ርዝመት
    backDartLengthCm: Math.min(11, Math.max(5, skirtLengthCm * 0.3)), // የኋላ ዳርት ርዝመት
    dartWidthCm: 3, // ዳርት ስፋት = 3cm
    zipperLenCm: 15, // ዚፕ = 15cm
    middleGapCm: 5, // 5cm
    slitLenCm: 17, // ስሊት = 17cm
  };
}

export function computeTrouserSloperBreakdown(
  m: BodyMeasurements,
  params: PatternParameters
): TrouserSloperBreakdown {
  const trouserLengthCm = Number(
    Math.max(14, params.hemLengthCm > 0 ? params.hemLengthCm : m.outseam || 102).toFixed(1)
  ); // A-E, B-F = ቁመት
  const waistCm = Math.max(12, m.waist || 74);
  const hipCm = Math.max(12, m.hip || 98);
  const baseOpening = m.ankle > 0 ? m.ankle : 36;
  const legOpeningCm = Number(
    Math.max(8, baseOpening + Math.max(0, params.skirtFlareCm * 0.6)).toFixed(1)
  ); // የእግር ማስገብያ / ቁርጭምጭሚት ዙሪያ
  const frameWidthCm = Number((hipCm / 4).toFixed(2)); // A-B, C-D = ዳሌ/4
  const crotchDepthCm = Number(
    (hipCm / 4 + (params.fitEase === 'relaxed' ? 2 : 0)).toFixed(2)
  ); // A-C, B-D = ዳሌ/4
  const waistToHipCm = Number(Math.max(5, crotchDepthCm - 7).toFixed(2)); // X1-Y (C-C1 = 7cm)
  const kneeDropCm = Number(
    (crotchDepthCm + Math.max(4, trouserLengthCm - crotchDepthCm) * 0.45).toFixed(1)
  ); // A-M, B-N = ከወገብ - ጉልበት
  const waistQuarterCm = Number((waistCm / 4).toFixed(2)); // A-X, B-X = ወገብ/4
  const legOpeningQuarterCm = Number((legOpeningCm / 4).toFixed(2)); // V-V1, V-V2 = ቁርጭምጭሚት/4
  const kneeQuarterCm = Number(
    Math.max(legOpeningQuarterCm + 1.2, Math.min(frameWidthCm * 0.72, (hipCm * 0.42) / 4)).toFixed(2)
  ); // S-S1, S-S2 = ጉልበት/4

  const frontCrotchForkCm = Number(Math.max(2.5, (params.fitEase === 'tailored' ? 6 : 7) * Math.min(1.2, hipCm / 98)).toFixed(2));
  const backCrotchForkCm = Number(Math.max(3.5, (params.fitEase === 'tailored' ? 8.5 : 10) * Math.min(1.2, hipCm / 98)).toFixed(2));

  return {
    trouserLengthCm,
    waistCm,
    hipCm,
    legOpeningCm,
    frameWidthCm,
    crotchDepthCm,
    waistToHipCm,
    kneeDropCm,
    waistQuarterCm,
    kneeQuarterCm,
    legOpeningQuarterCm,
    frontDartLenCm: Math.min(9, Math.max(4, waistToHipCm * 0.6)),
    backDartLenCm: Math.min(11, Math.max(5, waistToHipCm * 0.75)),
    dartHalfWidthCm: 1.5, // K-I, K-J = 1.5cm
    frontCrotchForkCm,
    backCrotchForkCm,
    backWaistRiseCm: 3, // Back X-X1 = 3cm
  };
}

export function offsetPolygonOutward(points: Point2D[], marginCm: number): Point2D[] {
  if (points.length < 3 || marginCm <= 0) return points;
  let signedArea = 0;
  for (let i = 0; i < points.length; i++) {
    const j = (i + 1) % points.length;
    signedArea += points[i].x * points[j].y - points[j].x * points[i].y;
  }
  const dir = signedArea >= 0 ? 1 : -1;

  const result: Point2D[] = [];
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const prev = points[(i - 1 + n) % n];
    const curr = points[i];
    const next = points[(i + 1) % n];

    const e1x = curr.x - prev.x;
    const e1y = curr.y - prev.y;
    const l1 = Math.hypot(e1x, e1y) || 1;
    const n1x = (dir * e1y) / l1;
    const n1y = (-dir * e1x) / l1;

    const e2x = next.x - curr.x;
    const e2y = next.y - curr.y;
    const l2 = Math.hypot(e2x, e2y) || 1;
    const n2x = (dir * e2y) / l2;
    const n2y = (-dir * e2x) / l2;

    let bx = n1x + n2x;
    let by = n1y + n2y;
    const bLen = Math.hypot(bx, by);
    if (bLen < 0.001) {
      result.push({ x: curr.x + n1x * marginCm, y: curr.y + n1y * marginCm });
    } else {
      bx /= bLen;
      by /= bLen;
      const cosHalf = bx * n1x + by * n1y;
      const miter = Math.min(marginCm / Math.max(cosHalf, 0.35), marginCm * 2.2);
      result.push({
        x: Number((curr.x + bx * miter).toFixed(2)),
        y: Number((curr.y + by * miter).toFixed(2)),
      });
    }
  }
  return result;
}

export function generatePatternPieces(
  m: BodyMeasurements,
  params: PatternParameters
): PatternPiece2D[] {
  const sa = Math.max(0, Math.min(5, params.seamAllowanceCm));
  const halfWaist = (m.waist + params.waistEaseCm) / 2;
  const halfHip = (m.hip + params.hipEaseCm) / 2;
  const qWaist = halfWaist / 2;
  const qHip = halfHip / 2;
  const cat = params.garmentCategory;

  if (cat === 'trousers') {
    const tr = computeTrouserSloperBreakdown(m, params);
    const frameW = tr.frameWidthCm; // ዳሌ / 4
    const crotchD = tr.crotchDepthCm; // ዳሌ / 4
    const totalLen = tr.trouserLengthCm; // ቁመት
    const kneeDrop = tr.kneeDropCm; // ከወገብ - ጉልበት
    const kneeQ = tr.kneeQuarterCm; // ጉልበት / 4
    const legQ = tr.legOpeningQuarterCm; // ቁርጭምጭሚት / 4
    const pleatExtra = params.pleatsCount > 0 ? 4 : 0;
    const dartW = params.pleatsCount > 0 ? 0 : tr.dartHalfWidthCm * 2; // 3 cm
    const waistW = tr.waistQuarterCm + dartW + pleatExtra; // ወገብ/4 + 3cm dart

    // =========================================================================
    // FRONT TROUSER (የፊት ሱሪ): Crotch (A-C-M-E) on Left, Side (B-D-N-F) on Right
    // =========================================================================
    const fFork = tr.frontCrotchForkCm; // 7 cm (A2-A)
    const fBaseY = 1; // Leaves room for X1 (1cm UP) at y = 0
    const fxA = Math.max(fFork, legQ - frameW / 2 + 1); // Ensures V2 never < 0 on wide-leg
    const fxB = Number((fxA + frameW).toFixed(2));
    const fxK = Number((fxA + frameW / 2).toFixed(2)); // A-K / B-K / E-V / F-V = ሴንተር
    const fyHip = Number((fBaseY + crotchD - 7).toFixed(2)); // C-C1 / D-D1 = 7cm
    const fyCrotch = Number((fBaseY + crotchD).toFixed(2));
    const fyKnee = Number((fBaseY + kneeDrop).toFixed(2));
    const fyHem = Number((fBaseY + totalLen).toFixed(2));

    const fxSideWaist = Number((fxA + waistW).toFixed(2));
    const frontA1: Point2D = { x: fxA, y: fBaseY + 1, label: 'A1 CF Waist' }; // A-A1 = 1cm DOWN
    const frontX1: Point2D = { x: fxSideWaist, y: 0, label: 'X1 Side Waist', notch: true }; // X-X1 = 1cm UP
    const frontWaistCurve = sampleQuadraticBezier(
      frontA1,
      { x: Number(((fxA + fxSideWaist) / 2).toFixed(2)), y: fBaseY + 0.6 },
      frontX1,
      4
    );
    const frontD1: Point2D = { x: fxB, y: fyHip, label: 'D1 Hip', notch: true };
    const frontSideCurve = sampleQuadraticBezier(
      frontX1,
      { x: Number((fxSideWaist * 0.2 + fxB * 0.8).toFixed(2)), y: Number((fyHip * 0.5).toFixed(2)) },
      frontD1,
      4
    );
    const frontD: Point2D = { x: fxB, y: fyCrotch, label: 'D Crotch' };
    const frontS1: Point2D = { x: Number((fxK + kneeQ).toFixed(2)), y: fyKnee, label: 'S1 Out Knee' };
    const frontV1: Point2D = { x: Number((fxK + legQ).toFixed(2)), y: fyHem, label: 'V1 Side Hem' };
    const frontV: Point2D = { x: fxK, y: fyHem, label: 'V Crease' };
    const frontV2: Point2D = { x: Number((fxK - legQ).toFixed(2)), y: fyHem, label: 'V2 In Hem' };
    const frontS2: Point2D = { x: Number((fxK - kneeQ).toFixed(2)), y: fyKnee, label: 'S2 In Knee' };
    const frontC2: Point2D = { x: Number((fxA - fFork).toFixed(2)), y: fyCrotch, label: 'C2 Front Patlet' };
    const frontInseamCurve = sampleQuadraticBezier(
      frontS2,
      { x: Number(((frontS2.x + frontC2.x) / 2 + 1.4).toFixed(2)), y: Number(((fyKnee + fyCrotch) / 2).toFixed(2)) },
      frontC2,
      4
    );
    const frontC1: Point2D = { x: fxA, y: fyHip, label: 'C1 (7cm UP)', notch: true };
    const frontCrotchCurve = sampleQuadraticBezier(
      frontC2,
      { x: Number((fxA - 0.6).toFixed(2)), y: Number((fyCrotch - 0.8).toFixed(2)) },
      frontC1,
      4
    );

    const frontLeg: PatternPiece2D = {
      id: 'front-trouser',
      name: 'የፊት ሱሪ / Front Trouser',
      code: 'TR-F1',
      cutQty: 2,
      onFold: false,
      mirrorPair: true,
      seamAllowanceCm: sa,
      grainline: { start: { x: fxK, y: fBaseY + 11 }, end: { x: fxK, y: fyHem - 8 } },
      points: [
        frontA1,
        ...frontWaistCurve,
        frontX1,
        ...frontSideCurve,
        frontD1,
        frontD,
        frontS1,
        frontV1,
        frontV,
        frontV2,
        frontS2,
        ...frontInseamCurve,
        frontC2,
        ...frontCrotchCurve,
        frontC1,
      ],
      darts:
        params.pleatsCount > 0
          ? []
          : [
              {
                id: 'front-trouser-dart',
                label: 'Front Dart (K-O 9cm · 1.5cm)',
                apex: { x: fxK, y: Number((fBaseY + tr.frontDartLenCm).toFixed(2)) },
                legLeft: { x: Number((fxK - tr.dartHalfWidthCm).toFixed(2)), y: fBaseY + 0.5 },
                legRight: { x: Number((fxK + tr.dartHalfWidthCm).toFixed(2)), y: fBaseY + 0.5 },
              },
            ],
      constructionLines: [
        { x1: fxA, y1: fBaseY, x2: fxB, y2: fBaseY, label: 'A-B (ዳሌ/4)', dashed: true },
        { x1: fxA, y1: fyHip, x2: fxB, y2: fyHip, label: 'C1-D1 (7cm UP)', dashed: true },
        { x1: fxA - fFork, y1: fyCrotch, x2: fxB, y2: fyCrotch, label: 'C2-C-D Crotch', dashed: true },
        { x1: fxA, y1: fyKnee, x2: fxB, y2: fyKnee, label: 'M-N Knee (ጉልበት/4)', dashed: true },
        { x1: fxK, y1: fBaseY, x2: fxK, y2: fyHem, label: 'K-S-V ሴንተር', dashed: true },
      ],
      pleatsCount: params.pleatsCount,
      offsetX: 0,
      offsetY: tr.backWaistRiseCm - fBaseY, // Aligns A-B horizontally with Back B-A
    };

    // =========================================================================
    // BACK TROUSER (የኋላ ሱሪ): Side (B-D-N-F) on Left, CB/Crotch (A-C-M-E) on Right
    // =========================================================================
    const bFork = tr.backCrotchForkCm; // 7cm + 3cm = 10cm
    const bRise = tr.backWaistRiseCm; // X-X1 = 3cm UP
    const bxB = Number(Math.max(4, legQ - frameW / 2 + 2).toFixed(2));
    const bxA = Number((bxB + frameW).toFixed(2));
    const bxK = Number((bxB + frameW / 2).toFixed(2)); // K-S-V ሴንተር
    const byHip = Number((bRise + crotchD - 7).toFixed(2));
    const byCrotch = Number((bRise + crotchD).toFixed(2));
    const byKnee = Number((bRise + kneeDrop).toFixed(2));
    const byHem = Number((bRise + totalLen).toFixed(2));

    const bxCbWaist = Number((bxB + waistW).toFixed(2)); // B-X = ወገብ/4 + dart
    const backB: Point2D = { x: bxB, y: bRise, label: 'B Side Waist', notch: true };
    const backX1: Point2D = { x: bxCbWaist, y: 0, label: 'X1 CB Waist (+3cm)' };
    const backC1: Point2D = { x: bxA, y: byHip, label: 'C1 (7cm UP)', notch: true };
    const backC2: Point2D = {
      x: Number((bxA + bFork).toFixed(2)),
      y: Number((byCrotch + 0.6).toFixed(2)),
      label: 'C2 Back Patlet',
    };
    const backCrotchCurve = sampleQuadraticBezier(
      backC1,
      { x: Number((bxA + 0.8).toFixed(2)), y: Number((byCrotch - 0.5).toFixed(2)) },
      backC2,
      4
    );
    const backS1: Point2D = {
      x: Number((bxK + kneeQ + 1).toFixed(2)),
      y: byKnee,
      label: 'S1 In Knee',
    };
    const backInseamCurve = sampleQuadraticBezier(
      backC2,
      { x: Number(((backC2.x + backS1.x) / 2 - 1.6).toFixed(2)), y: Number(((byCrotch + byKnee) / 2).toFixed(2)) },
      backS1,
      4
    );
    const backV1: Point2D = { x: Number((bxK + legQ).toFixed(2)), y: byHem, label: 'V1 In Hem' };
    const backV: Point2D = { x: bxK, y: byHem, label: 'V Crease' };
    const backV2: Point2D = { x: Number((bxK - legQ).toFixed(2)), y: byHem, label: 'V2 Side Hem' };
    const backS2: Point2D = {
      x: Number((bxK - kneeQ - 1).toFixed(2)),
      y: byKnee,
      label: 'S2 Out Knee',
    };
    const backD: Point2D = { x: bxB, y: byCrotch, label: 'D Crotch' };
    const backD1: Point2D = { x: bxB, y: byHip, label: 'D1 Hip', notch: true };

    const backDartY = Number((bRise - (bxK - bxB) * (bRise / Math.max(12, bxCbWaist - bxB))).toFixed(2));
    const backLeg: PatternPiece2D = {
      id: 'back-trouser',
      name: 'የኋላ ሱሪ / Back Trouser',
      code: 'TR-B1',
      cutQty: 2,
      onFold: false,
      mirrorPair: true,
      seamAllowanceCm: sa,
      grainline: { start: { x: bxK, y: bRise + 13 }, end: { x: bxK, y: byHem - 8 } },
      points: [
        backB,
        backX1,
        backC1,
        ...backCrotchCurve,
        backC2,
        ...backInseamCurve,
        backS1,
        backV1,
        backV,
        backV2,
        backS2,
        backD,
        backD1,
      ],
      darts:
        params.pleatsCount > 0
          ? []
          : [
              {
                id: 'back-trouser-dart',
                label: 'Back Dart (K-O 11cm · 1.5cm)',
                apex: { x: bxK, y: Number((backDartY + tr.backDartLenCm).toFixed(2)) },
                legLeft: { x: Number((bxK - tr.dartHalfWidthCm).toFixed(2)), y: backDartY },
                legRight: { x: Number((bxK + tr.dartHalfWidthCm).toFixed(2)), y: backDartY },
              },
            ],
      constructionLines: [
        { x1: bxB, y1: bRise, x2: bxA, y2: bRise, label: 'B-A (ዳሌ/4)', dashed: true },
        { x1: bxCbWaist, y1: 0, x2: bxCbWaist, y2: bRise, label: 'X-X1 (+3cm)', dashed: false },
        { x1: bxB, y1: byHip, x2: bxA, y2: byHip, label: 'D1-C1 (7cm UP)', dashed: true },
        { x1: bxB, y1: byCrotch, x2: bxA + bFork, y2: byCrotch, label: 'D-C-C2 Back Fork', dashed: true },
        { x1: bxB, y1: byKnee, x2: bxA, y2: byKnee, label: 'N-M Knee (ጉልበት/4)', dashed: true },
        { x1: bxK, y1: bRise, x2: bxK, y2: byHem, label: 'K-S-V ሴንተር', dashed: true },
      ],
      offsetX: Math.ceil(Math.max(fxB, frontV1.x) + 12),
      offsetY: 0,
    };

    const waistband: PatternPiece2D = {
      id: 'waistband',
      name: 'Contoured Waistband',
      code: 'WB-1',
      cutQty: 2,
      onFold: true,
      mirrorPair: false,
      seamAllowanceCm: sa,
      grainline: { start: { x: 4, y: 4 }, end: { x: tr.waistCm / 2 + 2, y: 4 } },
      points: [
        { x: 0, y: 0, label: 'Fold' },
        { x: Number((tr.waistCm / 2 + 5).toFixed(2)), y: 0, label: 'Extension' },
        { x: Number((tr.waistCm / 2 + 5).toFixed(2)), y: 8, label: 'Bottom' },
        { x: 0, y: 8, label: 'Fold Bottom' },
      ],
      darts: [],
      offsetX: Math.ceil(Math.max(fxB, frontV1.x) + bxA + bFork + 24),
      offsetY: 0,
    };

    const pocketBag: PatternPiece2D = {
      id: 'pocket-bag',
      name: 'Side Slash Pocket Bag',
      code: 'PK-1',
      cutQty: 4,
      onFold: false,
      mirrorPair: true,
      seamAllowanceCm: sa,
      grainline: { start: { x: 8, y: 3 }, end: { x: 8, y: 24 } },
      points: [
        { x: 0, y: 0 },
        { x: 16, y: 0 },
        { x: 18, y: 18 },
        { x: 13, y: 27 },
        { x: 0, y: 25 },
      ],
      darts: [],
      offsetX: Math.ceil(Math.max(fxB, frontV1.x) + bxA + bFork + 24),
      offsetY: 16,
    };

    const trouserPieces = [frontLeg, backLeg, waistband, pocketBag];
    return params.unfoldOnFold ? unfoldPatternPieces(trouserPieces) : trouserPieces;
  }

  if (cat === 'skirt') {
    const sk = computeSkirtSloperBreakdown(m, params);
    const skirtLen = sk.skirtLengthCm; // ሀ-ለ
    const hipW = sk.hipPanelWidthCm; // ዳሌ/4 + 3
    const waistW = Math.min(hipW - 0.5, sk.waistPanelWidthCm); // ወገብ/4 + 3
    const waistRise = sk.waistSideRiseCm; // 3 cm UP
    const waistToHip = sk.waistToHipCm; // ከወገብ እስከ ዳሌ
    const hipSideY = waistRise + waistToHip; // ቸ line
    const hipUpY = Math.max(waistRise + 4, hipSideY - sk.hipSideRiseCm); // ቸ ወደ ላይ 5 cm
    const hemY = waistRise + skirtLen;
    const flare = Math.max(0, params.skirtFlareCm);

    // =========================================================================
    // FRONT SKIRT (የፊት ጉርድ): CF (መ-ቀ-ረ) on Left, Side (ሀ-ቸ-ለ) on Right
    // =========================================================================
    const frontCfWaist: Point2D = { x: 0, y: waistRise, label: 'መ CF Waist' };
    const frontWaistSide: Point2D = { x: waistW, y: 0, label: 'በ+3 Waist Side', notch: true };
    const frontWaistCurve = sampleQuadraticBezier(
      frontCfWaist,
      { x: Number((waistW * 0.55).toFixed(2)), y: waistRise },
      frontWaistSide,
      5
    );
    const frontHipUp: Point2D = { x: hipW, y: hipUpY, label: 'ቸ+5cm UP' };
    const frontHipCurve = sampleQuadraticBezier(
      frontWaistSide,
      { x: Number((waistW * 0.15 + hipW * 0.85).toFixed(2)), y: Number((hipUpY * 0.42).toFixed(2)) },
      frontHipUp,
      5
    );

    const frontDartX = Number((waistW / 2).toFixed(2));
    const frontSkirt: PatternPiece2D = {
      id: 'front-skirt',
      name: 'የፊት ጉርድ / Front Skirt',
      code: 'SK-F1',
      cutQty: 1,
      onFold: true,
      mirrorPair: false,
      seamAllowanceCm: sa,
      grainline: { start: { x: 4, y: waistRise + 8 }, end: { x: 4, y: hemY - 6 } },
      points: [
        frontCfWaist,
        ...frontWaistCurve,
        frontWaistSide,
        ...frontHipCurve,
        frontHipUp,
        { x: hipW, y: hipSideY, label: 'ቸ Hip Side', notch: true },
        { x: Number((hipW + flare).toFixed(2)), y: hemY, label: 'ለ Side Hem' },
        { x: 0, y: hemY, label: 'ረ CF Hem' },
      ],
      darts:
        params.pleatsCount > 0
          ? []
          : [
              {
                id: 'front-skirt-dart',
                label: 'የፊት ዳርት (9cm · 3cm)',
                apex: { x: frontDartX, y: Number((2.2 + sk.frontDartLengthCm).toFixed(2)) },
                legLeft: { x: Number((frontDartX - 1.5).toFixed(2)), y: 2.35 },
                legRight: { x: Number((frontDartX + 1.5).toFixed(2)), y: 2.05 },
              },
            ],
      constructionLines: [
        { x1: 0, y1: waistRise, x2: hipW, y2: waistRise, label: 'መ-ሀ (ዳሌ/4+3)', dashed: true },
        { x1: waistW, y1: 0, x2: waistW, y2: waistRise, label: 'በ 3cm UP', dashed: false },
        { x1: 0, y1: hipSideY, x2: hipW, y2: hipSideY, label: 'ቀ-ቸ (ዳሌ)', dashed: true },
        { x1: hipW, y1: hipUpY, x2: hipW, y2: hipSideY, label: 'ቸ 5cm UP', dashed: false },
      ],
      pleatsCount: params.pleatsCount,
      offsetX: 0,
      offsetY: 0,
    };

    // =========================================================================
    // BACK SKIRT (የኋላ ጉርድ): Side (ሀ-ቸ-ለ) on Left, CB (ሐ-ሠ-ሰ) on Right
    // Includes 15cm Zipper + 5cm Seam + 17cm Back Slit/Vent tab along CB
    // =========================================================================
    const backWaistSide: Point2D = {
      x: Number((hipW - waistW).toFixed(2)),
      y: 0,
      label: 'ተ+3 Waist Side',
      notch: true,
    };
    const backCbWaist: Point2D = { x: hipW, y: waistRise, label: 'ሐ CB Waist' };
    const backWaistCurve = sampleQuadraticBezier(
      backWaistSide,
      { x: Number((hipW - waistW * 0.55).toFixed(2)), y: waistRise },
      backCbWaist,
      5
    );
    const backHipUp: Point2D = { x: 0, y: hipUpY, label: 'ቸ+5cm UP' };
    const backHipCurve = sampleQuadraticBezier(
      backHipUp,
      { x: Number(((hipW - waistW) * 0.15).toFixed(2)), y: Number((hipUpY * 0.42).toFixed(2)) },
      backWaistSide,
      5
    );

    const hasCbZipSlit = params.closureType === 'zipper_back';
    const tabW = 3;
    const zipEndRel = Math.min(Math.max(10, skirtLen - 22), sk.zipperLenCm);
    const slitStartRel = Math.max(zipEndRel + sk.middleGapCm, skirtLen - sk.slitLenCm);
    const cbPoints: Point2D[] = hasCbZipSlit
      ? [
          { x: hipW + tabW, y: waistRise, label: 'ዚፕ 15cm' },
          { x: hipW + tabW, y: Number((waistRise + zipEndRel).toFixed(2)) },
          { x: hipW, y: Number((waistRise + zipEndRel).toFixed(2)), label: '5cm Gap', notch: true },
          { x: hipW, y: Number((waistRise + slitStartRel).toFixed(2)), notch: true },
          { x: hipW + tabW, y: Number((waistRise + slitStartRel).toFixed(2)), label: 'ስሊት 17cm' },
          { x: hipW + tabW, y: hemY },
        ]
      : [];

    const backDartX = Number((hipW - waistW / 2).toFixed(2));
    const backSkirt: PatternPiece2D = {
      id: 'back-skirt',
      name: 'የኋላ ጉርድ / Back Skirt',
      code: 'SK-B1',
      cutQty: 2,
      onFold: false,
      mirrorPair: true,
      seamAllowanceCm: sa,
      grainline: { start: { x: hipW - 5, y: waistRise + 8 }, end: { x: hipW - 5, y: hemY - 6 } },
      points: [
        backWaistSide,
        ...backWaistCurve,
        backCbWaist,
        ...cbPoints,
        { x: hipW, y: hemY, label: 'ሰ CB Hem' },
        { x: Number((-flare).toFixed(2)), y: hemY, label: 'ለ Side Hem' },
        { x: 0, y: hipSideY, label: 'ቸ Hip Side', notch: true },
        backHipUp,
        ...backHipCurve,
      ],
      darts:
        params.pleatsCount > 0
          ? []
          : [
              {
                id: 'back-skirt-dart',
                label: 'የኋላ ዳርት (11cm · 3cm)',
                apex: { x: backDartX, y: Number((2.2 + sk.backDartLengthCm).toFixed(2)) },
                legLeft: { x: Number((backDartX - 1.5).toFixed(2)), y: 2.05 },
                legRight: { x: Number((backDartX + 1.5).toFixed(2)), y: 2.35 },
              },
            ],
      constructionLines: [
        { x1: 0, y1: waistRise, x2: hipW, y2: waistRise, label: 'ሀ-ሐ (ዳሌ/4+3)', dashed: true },
        {
          x1: hipW - waistW,
          y1: 0,
          x2: hipW - waistW,
          y2: waistRise,
          label: 'ተ 3cm UP',
          dashed: false,
        },
        { x1: 0, y1: hipSideY, x2: hipW, y2: hipSideY, label: 'ቸ-ሠ (ዳሌ)', dashed: true },
        { x1: 0, y1: hipUpY, x2: 0, y2: hipSideY, label: 'ቸ 5cm UP', dashed: false },
        { x1: hipW, y1: waistRise, x2: hipW, y2: hemY, label: 'ሐ-ሰ CB', dashed: true },
      ],
      offsetX: Math.ceil(hipW + flare + 10),
      offsetY: 0,
    };

    const waistband: PatternPiece2D = {
      id: 'skirt-waistband',
      name: 'Skirt Waistband',
      code: 'WB-1',
      cutQty: 1,
      onFold: true,
      mirrorPair: false,
      seamAllowanceCm: sa,
      grainline: { start: { x: 4, y: 4 }, end: { x: sk.waistCm / 2 + 2, y: 4 } },
      points: [
        { x: 0, y: 0, label: 'CB Fold' },
        { x: Number((sk.waistCm / 2 + 4).toFixed(2)), y: 0, label: 'Button Tab' },
        { x: Number((sk.waistCm / 2 + 4).toFixed(2)), y: 8, label: 'Bottom' },
        { x: 0, y: 8, label: 'Fold Bottom' },
      ],
      darts: [],
      offsetX: Math.ceil((hipW + flare) * 2 + 22),
      offsetY: 0,
    };

    const skirtPieces = [frontSkirt, backSkirt, waistband];
    return params.unfoldOnFold ? unfoldPatternPieces(skirtPieces) : skirtPieces;
  }

  // ============================================================================
  // MASTER SHIRT & BODICE PROPORTIONAL DRAFTING SYSTEM (Ethiopic Master Block)
  // Built directly from the 4 core measurements + exact proportional formulas:
  //   ሀ-ለ / ነ-የ : Garment Length
  //   ሀ-ሐ / ነ-ዘ : Chest / 4
  //   ሀ-መ / ነ-ዠ : Neck to Waist
  //   ሀ-ሰ / ነ-ኘ : Chest / 12 (Neck width), ሀ-ረ = Chest / 12 (Front neck drop), ኘ-አ = 3 cm (Back rise)
  //   ሀ-ሠ / ሐ-ሸ & ነ-ወ / ዘ-ደ : Chest / 5 (Armhole frame)
  //   ሰ-ቸ / አ-ከ : Shoulder length (Front drops 2 cm, Back passes 0.5 cm above ወ)
  //   3 cm @ 45° corner bisector at ሸ and ደ
  //   ሐ-ቀ / ለ-ተ : Chest / 4 + 2 (dart) + 1 (bust)
  //   ዘ-ጀ / የ-ጨ : Chest / 4 + 2 (dart)
  //   መ-በ / ዠ-ጠ : Waist / 4 + 2 (dart)
  //   Dart placement: Chest / 10 (half of Chest / 5), Back dart 7 cm UP, 1 cm half-width
  // ============================================================================
  const sloper = computeMasterSloperBreakdown(m, params);
  const {
    shirtLengthCm: totalLen,
    chestLineDropCm: chestY,
    neckWidthCm: neckW,
    frontNeckDepthCm: frontNeckD,
    backNeckRiseCm: backRise,
    acrossFrameCm: frameX,
    shoulderLengthCm: shoulderLen,
    frontChestWidthCm: frontW,
    backChestWidthCm: backW,
    waistWidthCm: waistW,
    dartCenterOffsetCm: dartOffset,
    neckToWaistCm: waistY,
  } = sloper;

  const isFullLength =
    cat === 'dress' ||
    cat === 'abaya' ||
    cat === 'wedding_dress' ||
    cat === 'coat' ||
    cat === 'traditional';

  const isButtonShirt = cat === 'shirt' || params.closureType === 'buttons';
  const placketW = isButtonShirt && (cat === 'shirt' || cat === 'jacket' || cat === 'coat' || cat === 'uniform') ? 3.0 : 0;

  const halfAcrossX = Math.max(neckW + 2, m.shoulderWidth / 2);
  const frontShoulderTip: Point2D = {
    x: Number((placketW + halfAcrossX).toFixed(2)),
    y: 2.0,
    label: 'ቸ Shoulder Tip',
  };

  // Smooth Front Neckline curve from ረ (CF Neck) to ሰ (HPS) without widening neckW
  const frontCfNeck: Point2D = { x: placketW, y: frontNeckD, label: 'ረ CF Neck' };
  const frontHps: Point2D = { x: placketW + neckW, y: 0, label: 'ሰ HPS' };
  const frontNeckCurve: Point2D[] =
    params.necklineStyle === 'v_neck'
      ? sampleCubicBezier(
          frontCfNeck,
          { x: Number((placketW + neckW * 0.28).toFixed(2)), y: Number((frontNeckD * 0.78).toFixed(2)) },
          { x: Number((placketW + neckW * 0.74).toFixed(2)), y: Number((frontNeckD * 0.36).toFixed(2)) },
          frontHps,
          8
        )
      : params.necklineStyle === 'sweetheart'
        ? sampleCubicBezier(
            frontCfNeck,
            { x: Number((placketW + neckW * 0.44).toFixed(2)), y: Number((frontNeckD * 0.42).toFixed(2)) },
            { x: Number((placketW + neckW * 0.88).toFixed(2)), y: Number((frontNeckD * 0.62).toFixed(2)) },
            frontHps,
            8
          )
        : params.necklineStyle === 'boat'
          ? sampleCubicBezier(
              frontCfNeck,
              { x: Number((placketW + neckW * 0.54).toFixed(2)), y: frontNeckD },
              { x: Number((placketW + neckW * 0.92).toFixed(2)), y: Number((frontNeckD * 0.56).toFixed(2)) },
              frontHps,
              8
            )
          : sampleCubicBezier(
              frontCfNeck,
              { x: Number((placketW + neckW * 0.56).toFixed(2)), y: frontNeckD },
              { x: Number((placketW + neckW * 0.95).toFixed(2)), y: Number((frontNeckD * 0.44).toFixed(2)) },
              frontHps,
              8
            );

  // Tailored Front Armhole curve: ቸ -> recessed across-chest pitch -> 45° corner -> horizontal underarm ቀ (no widening)
  const diag45 = 3 * Math.SQRT1_2; // 2.12 cm
  const frontPitchX = Number(Math.min(halfAcrossX - 1.35, frameX - 0.45).toFixed(2));
  const frontArm45: Point2D = {
    x: Number((placketW + Math.min(frontW - 2.3, frameX + diag45 * 0.72)).toFixed(2)),
    y: Number((chestY - diag45 * 0.85).toFixed(2)),
  };
  const frontUnderarm: Point2D = {
    x: Number((placketW + frontW).toFixed(2)),
    y: chestY,
    label: 'ቀ Underarm',
    notch: true,
  };
  const frontArmUpper = sampleCubicBezier(
    frontShoulderTip,
    { x: Number((placketW + frontPitchX + (halfAcrossX - frontPitchX) * 0.25).toFixed(2)), y: Number((chestY * 0.28).toFixed(2)) },
    { x: Number((placketW + frontPitchX).toFixed(2)), y: Number((chestY * 0.62).toFixed(2)) },
    frontArm45,
    6
  );
  const frontArmLower = sampleCubicBezier(
    frontArm45,
    { x: Number((frontArm45.x + (frontUnderarm.x - frontArm45.x) * 0.35).toFixed(2)), y: Number((chestY - 0.35).toFixed(2)) },
    { x: Number((frontArm45.x + (frontUnderarm.x - frontArm45.x) * 0.68).toFixed(2)), y: chestY },
    frontUnderarm,
    5
  );

  // Side seam Waist, Hip & Hem — unified with Lower Skirt Formula (ዳሌ/4 + 3, +5cm UP hip curve)
  const effectiveWaistW =
    cat === 'abaya' ? Math.max(waistW + 4, frontW - 1) : waistW;
  const skirtLowerBase = computeSkirtSloperBreakdown(m, params);
  const lowerHipW =
    cat === 'abaya' || cat === 'coat'
      ? Math.max(frontW, skirtLowerBase.hipPanelWidthCm + 2)
      : Math.max(effectiveWaistW + 1, skirtLowerBase.hipPanelWidthCm);
  const frontHemW = isFullLength
    ? Number((lowerHipW + Math.max(0, params.skirtFlareCm)).toFixed(2))
    : Math.max(frontW, qHip * 0.96);

  const frontWaistPt: Point2D = {
    x: Number((placketW + effectiveWaistW).toFixed(2)),
    y: waistY,
    label: 'በ Waist',
    notch: true,
  };
  const frontSidePoints: Point2D[] = [frontWaistPt];
  const lowerWaistToHip = Number(Math.min(20, Math.max(10, totalLen - waistY - 4)).toFixed(1));
  const lowerHipY = Number((waistY + lowerWaistToHip).toFixed(2));
  const lowerHipUpY = Number(Math.max(waistY + 4, lowerHipY - 5).toFixed(2));

  if (isFullLength) {
    const frontHipUpPt: Point2D = {
      x: Number((placketW + lowerHipW).toFixed(2)),
      y: lowerHipUpY,
      label: 'ቸ+5cm UP',
    };
    const frontLowerHipCurve = sampleQuadraticBezier(
      frontWaistPt,
      {
        x: Number((placketW + effectiveWaistW * 0.15 + lowerHipW * 0.85).toFixed(2)),
        y: Number((waistY + (lowerHipUpY - waistY) * 0.42).toFixed(2)),
      },
      frontHipUpPt,
      5
    );
    frontSidePoints.push(...frontLowerHipCurve, frontHipUpPt, {
      x: Number((placketW + lowerHipW).toFixed(2)),
      y: lowerHipY,
      label: 'ቸ Hip (ዳሌ/4+3)',
      notch: true,
    });
  } else if (totalLen > waistY + 24) {
    const hipY = Math.min(totalLen - 4, waistY + 20);
    const hipWidth = Math.max(frontW, lowerHipW * 0.96);
    frontSidePoints.push({ x: Number((placketW + hipWidth).toFixed(2)), y: hipY, label: 'Hip' });
  }
  frontSidePoints.push({ x: Number((placketW + frontHemW).toFixed(2)), y: totalLen, label: 'ተ Side Hem' });

  const frontPoints: Point2D[] = [
    ...(placketW > 0 ? [{ x: 0, y: frontNeckD, label: 'Placket Top' }] : []),
    frontCfNeck,
    ...frontNeckCurve,
    frontHps,
    frontShoulderTip,
    ...frontArmUpper,
    frontArm45,
    ...frontArmLower,
    frontUnderarm,
    ...frontSidePoints,
    { x: placketW, y: totalLen, label: 'ለ CF Hem' },
    ...(placketW > 0 ? [{ x: 0, y: totalLen, label: 'Placket Hem' }] : []),
  ];

  const useDiamondFrontDart =
    isFullLength && cat !== 'abaya' && cat !== 'coat' && params.fitEase !== 'relaxed';
  const frontDarts: Dart2D[] =
    cat === 'abaya' || params.fitEase === 'relaxed' || useDiamondFrontDart
      ? []
      : [
          {
            id: 'front-waist-dart',
            label: 'Front Dart (ሐ-ሸ / 2)',
            apex: { x: Number((placketW + dartOffset).toFixed(2)), y: Number((chestY + 3).toFixed(2)) },
            legLeft: { x: Number((placketW + dartOffset - 1).toFixed(2)), y: waistY },
            legRight: { x: Number((placketW + dartOffset + 1).toFixed(2)), y: waistY },
          },
        ];
  const frontDiamondDarts: DiamondDart2D[] = useDiamondFrontDart
    ? [
        {
          id: 'front-dress-diamond-dart',
          label: 'Front Dart (9cm Skirt)',
          top: { x: Number((placketW + dartOffset).toFixed(2)), y: Number((chestY + 3).toFixed(2)) },
          left: { x: Number((placketW + dartOffset - 1.25).toFixed(2)), y: waistY },
          bottom: {
            x: Number((placketW + dartOffset).toFixed(2)),
            y: Number(Math.min(totalLen - 2, waistY + 9).toFixed(2)),
          },
          right: { x: Number((placketW + dartOffset + 1.25).toFixed(2)), y: waistY },
        },
      ]
    : [];

  const frontConstructionLines: ConstructionLine2D[] = [
    ...(placketW > 0
      ? [{ x1: placketW, y1: 0, x2: placketW, y2: totalLen, label: 'ሀ-ለ CF (3cm Placket)', dashed: true }]
      : []),
    { x1: placketW, y1: 0, x2: placketW + frontW, y2: 0, label: 'ሀ-ሰ-ሠ Top', dashed: true },
    { x1: placketW + frameX, y1: 0, x2: placketW + frameX, y2: chestY, label: 'ሠ-ሸ (ደረት/5)', dashed: true },
    { x1: placketW, y1: chestY, x2: placketW + frontW, y2: chestY, label: 'ሐ-ቀ (ደረት/4+3)', dashed: true },
    { x1: placketW, y1: waistY, x2: placketW + effectiveWaistW, y2: waistY, label: 'መ-በ (ወገብ/4+2)', dashed: true },
    ...(isFullLength
      ? [
          {
            x1: placketW,
            y1: lowerHipY,
            x2: placketW + lowerHipW,
            y2: lowerHipY,
            label: 'ዳሌ (ዳሌ/4+3)',
            dashed: true,
          },
        ]
      : []),
    { x1: placketW + frameX, y1: chestY, x2: frontArm45.x, y2: frontArm45.y, label: '3cm 45°', dashed: false },
    {
      x1: placketW + dartOffset,
      y1: chestY,
      x2: placketW + dartOffset,
      y2: totalLen,
      label: 'ሐ-ሸ/2 Dart Line',
      dashed: true,
    },
  ];

  const frontBodice: PatternPiece2D = {
    id: 'front-bodice',
    name: cat === 'shirt' ? 'የፊት / Front Shirt' : isFullLength ? 'የፊት ቀሚስ / Front Dress' : 'የፊት / Front Panel',
    code: 'BD-F1',
    cutQty: isButtonShirt ? 2 : 1,
    onFold: !isButtonShirt,
    mirrorPair: isButtonShirt,
    seamAllowanceCm: sa,
    grainline: { start: { x: placketW + 4, y: 12 }, end: { x: placketW + 4, y: totalLen - 6 } },
    points: frontPoints,
    darts: frontDarts,
    diamondDarts: frontDiamondDarts,
    constructionLines: frontConstructionLines,
    pleatsCount: params.pleatsCount,
    offsetX: 0,
    offsetY: backRise, // Aligns top construction line ሀ-ሰ horizontally with Back ነ-ኘ!
  };

  // ============================================================================
  // BACK PANEL (የኋላ): Side seam on Left, CB (ነ-ዘ-ዠ-የ) on Right — matching diagram!
  // Local y = 0 is አ (Back HPS, 3 cm UP above ነ-ኘ line at y = backRise = 3 cm).
  // ============================================================================
  const backLowerHipW =
    cat === 'abaya' || cat === 'coat'
      ? Math.max(backW, skirtLowerBase.hipPanelWidthCm + 2)
      : Math.max(effectiveWaistW + 1, skirtLowerBase.hipPanelWidthCm);
  const backHemW = isFullLength
    ? Number((backLowerHipW + Math.max(0, params.skirtFlareCm)).toFixed(2))
    : Math.max(backW, qHip * 0.96);
  const backMaxW = Number(Math.max(backW, backHemW).toFixed(2));
  const cbX = backMaxW;

  // Back Shoulder Slope: አ(cbX - neckW, 0) passing 0.5 cm UP above ወ(cbX - frameX, backRise)
  const backHps: Point2D = {
    x: Number((cbX - neckW).toFixed(2)),
    y: 0,
    label: 'አ Back HPS (+3cm)',
  };
  const backSlopePass: Point2D = {
    x: Number((cbX - frameX).toFixed(2)),
    y: backRise - 0.5, // 0.5 cm UP above ወ
  };
  const sdx = backSlopePass.x - backHps.x; // negative (going left)
  const sdy = backSlopePass.y - backHps.y; // +2.5
  const sDist = Math.hypot(sdx, sdy) || 1;
  const backShoulderTip: Point2D = {
    x: Number((backHps.x + (sdx / sDist) * shoulderLen).toFixed(2)),
    y: Number(Math.max(0, backHps.y + (sdy / sDist) * shoulderLen).toFixed(2)),
    label: 'ከ Shoulder Tip',
  };

  const backCbNeck: Point2D = { x: cbX, y: backRise, label: 'ነ CB Neck' };
  const backNeckCurve = sampleCubicBezier(
    backCbNeck,
    { x: Number((cbX - neckW * 0.54).toFixed(2)), y: backRise },
    { x: Number((cbX - neckW * 0.94).toFixed(2)), y: Number((backRise * 0.45).toFixed(2)) },
    backHps,
    7
  );

  // Tailored Back Armhole curve: ከ -> recessed blade pitch -> 45° corner -> horizontal underarm ጀ
  const backShoulderSpan = Math.max(frameX + 0.5, cbX - backShoulderTip.x);
  const backPitchDist = Math.min(backShoulderSpan - 0.85, frameX - 0.2);
  const backArm45: Point2D = {
    x: Number((cbX - Math.min(backW - 2.3, frameX + diag45 * 0.72)).toFixed(2)),
    y: Number((backRise + chestY - diag45 * 0.85).toFixed(2)),
  };
  const backUnderarm: Point2D = {
    x: Number((cbX - backW).toFixed(2)),
    y: backRise + chestY,
    label: 'ጀ Underarm',
    notch: true,
  };
  const backArmUpper = sampleCubicBezier(
    backShoulderTip,
    { x: Number((cbX - (backPitchDist + (backShoulderSpan - backPitchDist) * 0.25)).toFixed(2)), y: Number((backRise + chestY * 0.28).toFixed(2)) },
    { x: Number((cbX - backPitchDist).toFixed(2)), y: Number((backRise + chestY * 0.62).toFixed(2)) },
    backArm45,
    6
  );
  const backArmLower = sampleCubicBezier(
    backArm45,
    { x: Number((backArm45.x - (backArm45.x - backUnderarm.x) * 0.35).toFixed(2)), y: Number((backRise + chestY - 0.35).toFixed(2)) },
    { x: Number((backArm45.x - (backArm45.x - backUnderarm.x) * 0.68).toFixed(2)), y: backRise + chestY },
    backUnderarm,
    5
  );

  // Clockwise / clean perimeter starting at CB Neck -> Back HPS -> Shoulder -> Armhole -> Underarm -> Waist -> Hip(+5cm curve) -> Hem -> CB Hem
  const backWaistPt: Point2D = {
    x: Number((cbX - effectiveWaistW).toFixed(2)),
    y: backRise + waistY,
    label: 'ጠ Waist',
    notch: true,
  };
  const backSidePoints: Point2D[] = [backWaistPt];
  if (isFullLength) {
    const backHipUpPt: Point2D = {
      x: Number((cbX - backLowerHipW).toFixed(2)),
      y: backRise + lowerHipUpY,
      label: 'ቸ+5cm UP',
    };
    const backLowerHipCurve = sampleQuadraticBezier(
      backWaistPt,
      {
        x: Number((cbX - (effectiveWaistW * 0.15 + backLowerHipW * 0.85)).toFixed(2)),
        y: Number((backRise + waistY + (lowerHipUpY - waistY) * 0.42).toFixed(2)),
      },
      backHipUpPt,
      5
    );
    backSidePoints.push(...backLowerHipCurve, backHipUpPt, {
      x: Number((cbX - backLowerHipW).toFixed(2)),
      y: backRise + lowerHipY,
      label: 'ቸ Hip (ዳሌ/4+3)',
      notch: true,
    });
  } else if (totalLen > waistY + 24) {
    const hipY = Math.min(totalLen - 4, waistY + 20);
    const hipWidth = Math.max(backW, backLowerHipW * 0.96);
    backSidePoints.push({ x: Number((cbX - hipWidth).toFixed(2)), y: backRise + hipY, label: 'Hip' });
  }
  backSidePoints.push({ x: Number((cbX - backHemW).toFixed(2)), y: backRise + totalLen, label: 'ጨ Side Hem' });

  const backPoints: Point2D[] = [
    backCbNeck,
    ...backNeckCurve,
    backHps,
    backShoulderTip,
    ...backArmUpper,
    backArm45,
    ...backArmLower,
    backUnderarm,
    ...backSidePoints,
    { x: cbX, y: backRise + totalLen, label: 'የ CB Hem' },
  ];

  // Back Diamond Dart (ዳርት ማረፊያ ዘ-ደ/2 = ደረት/10 from CB, 7cm UP, and 11cm DOWN on dresses)
  const backDartCenterX = Number((cbX - dartOffset).toFixed(2));
  const backDartTopY = Number((backRise + Math.max(chestY + 1, waistY - 7)).toFixed(2));
  const backDartBottomY = isFullLength
    ? Number((backRise + Math.min(totalLen - 2, waistY + 11)).toFixed(2))
    : Number((backRise + totalLen - 1.5).toFixed(2));
  const backDiamondDarts: DiamondDart2D[] =
    cat === 'abaya' || params.fitEase === 'relaxed'
      ? []
      : [
          {
            id: 'back-diamond-dart',
            label: isFullLength ? 'Back Dart (7cm UP · 11cm DN)' : 'Back Dart (7cm UP · 1cm)',
            top: { x: backDartCenterX, y: backDartTopY },
            left: { x: Number((backDartCenterX - (isFullLength ? 1.25 : 1)).toFixed(2)), y: backRise + waistY },
            bottom: { x: backDartCenterX, y: backDartBottomY },
            right: { x: Number((backDartCenterX + (isFullLength ? 1.25 : 1)).toFixed(2)), y: backRise + waistY },
          },
        ];

  const backConstructionLines: ConstructionLine2D[] = [
    { x1: cbX - backW, y1: backRise, x2: cbX, y2: backRise, label: 'ነ-ኘ-ወ Base', dashed: true },
    { x1: cbX - frameX, y1: backRise, x2: cbX - frameX, y2: backRise + chestY, label: 'ወ-ደ (ደረት/5)', dashed: true },
    { x1: cbX - backW, y1: backRise + chestY, x2: cbX, y2: backRise + chestY, label: 'ዘ-ጀ (ደረት/4+2)', dashed: true },
    { x1: cbX - effectiveWaistW, y1: backRise + waistY, x2: cbX, y2: backRise + waistY, label: 'ዠ-ጠ (ወገብ/4+2)', dashed: true },
    ...(isFullLength
      ? [
          {
            x1: cbX - backLowerHipW,
            y1: backRise + lowerHipY,
            x2: cbX,
            y2: backRise + lowerHipY,
            label: 'ዳሌ (ዳሌ/4+3)',
            dashed: true,
          },
        ]
      : []),
    { x1: cbX - frameX, y1: backRise + chestY, x2: backArm45.x, y2: backArm45.y, label: '3cm 45°', dashed: false },
    {
      x1: backDartCenterX,
      y1: backRise + chestY,
      x2: backDartCenterX,
      y2: backRise + totalLen,
      label: 'ዘ-ደ/2 Dart Line',
      dashed: true,
    },
  ];

  const backBodice: PatternPiece2D = {
    id: 'back-bodice',
    name: cat === 'shirt' ? 'የኋላ / Back Shirt' : isFullLength ? 'የኋላ ቀሚስ / Back Dress' : 'የኋላ / Back Panel',
    code: 'BD-B1',
    cutQty: params.closureType === 'zipper_back' ? 2 : 1,
    onFold: params.closureType !== 'zipper_back',
    mirrorPair: params.closureType === 'zipper_back',
    seamAllowanceCm: sa,
    grainline: { start: { x: cbX - 4, y: backRise + 12 }, end: { x: cbX - 4, y: backRise + totalLen - 6 } },
    points: backPoints,
    darts: [],
    diamondDarts: backDiamondDarts,
    constructionLines: backConstructionLines,
    offsetX: Math.ceil(placketW + Math.max(frontW, frontHemW) + 10),
    offsetY: 0,
  };

  const pieces: PatternPiece2D[] = [frontBodice, backBodice];

  // Calculate actual drafted Front + Back armhole length for sleeve cap synchronization
  const frontArmPts = extractSubpath(frontPoints, 'ቸ Shoulder Tip', 'ቀ Underarm');
  const backArmPts = extractSubpath(backPoints, 'ከ Shoulder Tip', 'ጀ Underarm');
  const draftedArmholeTotal = Math.max(36, polylineLength(frontArmPts) + polylineLength(backArmPts));

  if (params.sleeveType !== 'none') {
    const slLen =
      params.sleeveType === 'short'
        ? Math.min(26, params.sleeveLengthCm)
        : params.sleeveType === 'three_quarter'
          ? Math.min(46, Math.max(36, params.sleeveLengthCm))
          : Math.max(54, params.sleeveLengthCm);

    const capH = Number(Math.max(12.5, Math.min(19.5, Math.max(chestY * 0.68, draftedArmholeTotal * 0.34))).toFixed(2));
    const targetCapTotal = draftedArmholeTotal + 2.2;

    const buildBellCap = (w: number) => {
      const cr: Point2D = { x: Number((w / 2).toFixed(2)), y: 0, label: 'Cap Crown', notch: true };
      const fUA: Point2D = { x: Number(w.toFixed(2)), y: capH, label: 'Front Underarm', notch: true };
      const bUA: Point2D = { x: 0, y: capH, label: 'Back Underarm', notch: true };
      const fMid: Point2D = { x: Number((w * 0.77).toFixed(2)), y: Number((capH * 0.53).toFixed(2)) };
      const bMid: Point2D = { x: Number((w * 0.22).toFixed(2)), y: Number((capH * 0.49).toFixed(2)) };

      const rCap = [
        ...sampleCubicBezier(
          cr,
          { x: Number((w * 0.63).toFixed(2)), y: 0 },
          { x: Number((w * 0.71).toFixed(2)), y: Number((capH * 0.25).toFixed(2)) },
          fMid,
          6
        ),
        fMid,
        ...sampleCubicBezier(
          fMid,
          { x: Number((w * 0.83).toFixed(2)), y: Number((capH * 0.8).toFixed(2)) },
          { x: Number((w * 0.89).toFixed(2)), y: capH },
          fUA,
          6
        ),
      ];
      const lCap = [
        ...sampleCubicBezier(
          bUA,
          { x: Number((w * 0.11).toFixed(2)), y: capH },
          { x: Number((w * 0.16).toFixed(2)), y: Number((capH * 0.74).toFixed(2)) },
          bMid,
          6
        ),
        bMid,
        ...sampleCubicBezier(
          bMid,
          { x: Number((w * 0.28).toFixed(2)), y: Number((capH * 0.22).toFixed(2)) },
          { x: Number((w * 0.37).toFixed(2)), y: 0 },
          cr,
          6
        ),
      ];
      const arcLen = polylineLength([cr, ...rCap, fUA]) + polylineLength([bUA, ...lCap, cr]);
      return { cr, fUA, bUA, rCap, lCap, arcLen };
    };

    // Match true curved S-bell arc length to drafted armhole + 2.2cm ease without excessive width
    let loW = Math.max(m.upperArm + 3.5, (m.bustChest / 3.1) + 2.0);
    let hiW = Math.max(loW + 12, targetCapTotal * 0.92);
    if (buildBellCap(loW).arcLen < targetCapTotal) {
      for (let iter = 0; iter < 8; iter++) {
        const midW = (loW + hiW) / 2;
        if (buildBellCap(midW).arcLen < targetCapTotal) loW = midW;
        else hiW = midW;
      }
    } else {
      hiW = loW;
    }
    const bicepW = Number(((loW + hiW) / 2).toFixed(2));
    const cuffW =
      params.sleeveType === 'bell'
        ? Number((bicepW * 1.12).toFixed(2))
        : Number(Math.max(m.wrist + 3, Math.min(bicepW * 0.68, m.wrist + 8)).toFixed(2));

    const { cr: crown, fUA: frontUA, bUA: backUA, rCap: sleeveRightCap, lCap: sleeveLeftCap } =
      buildBellCap(bicepW);

    const frontWrist: Point2D = {
      x: Number((bicepW / 2 + cuffW / 2).toFixed(2)),
      y: slLen,
      label: 'Front Wrist',
    };
    const backWrist: Point2D = {
      x: Number((bicepW / 2 - cuffW / 2).toFixed(2)),
      y: slLen,
      label: 'Back Wrist',
    };
    const frontSideCurve = sampleQuadraticBezier(
      frontUA,
      {
        x: Number((frontUA.x * 0.45 + frontWrist.x * 0.55 - 0.6).toFixed(2)),
        y: Number(((capH + slLen) / 2).toFixed(2)),
      },
      frontWrist,
      4
    );
    const backSideCurve = sampleQuadraticBezier(
      backWrist,
      {
        x: Number((backUA.x * 0.45 + backWrist.x * 0.55 + 0.6).toFixed(2)),
        y: Number(((capH + slLen) / 2).toFixed(2)),
      },
      backUA,
      4
    );

    const sleeve: PatternPiece2D = {
      id: 'sleeve-1',
      name: 'Set-In Sleeve',
      code: 'SL-1',
      cutQty: 2,
      onFold: false,
      mirrorPair: true,
      seamAllowanceCm: sa,
      grainline: { start: { x: bicepW / 2, y: 4 }, end: { x: bicepW / 2, y: slLen - 4 } },
      points: [
        crown,
        ...sleeveRightCap,
        frontUA,
        ...frontSideCurve,
        frontWrist,
        backWrist,
        ...backSideCurve,
        backUA,
        ...sleeveLeftCap,
      ],
      darts: [],
      offsetX: Math.ceil(placketW + Math.max(frontW, frontHemW) + backMaxW + 20),
      offsetY: 0,
    };
    pieces.push(sleeve);
  }

  if (
    params.necklineStyle === 'collar' ||
    params.necklineStyle === 'mandarin' ||
    cat === 'shirt' ||
    cat === 'jacket' ||
    cat === 'suit'
  ) {
    // Collar length matched directly to drafted Front + Back neckline curves
    const frontNeckArc = polylineLength(extractSubpath(frontPoints, 'ረ CF Neck', 'ሰ HPS'));
    const backNeckArc = polylineLength(extractSubpath(backPoints, 'ነ CB Neck', 'አ Back HPS (+3cm)'));
    const halfCollarLen = Number(Math.max(16, frontNeckArc + backNeckArc).toFixed(2));
    const collarH = params.necklineStyle === 'mandarin' ? 3.8 : 7.0;
    const cbTop: Point2D = { x: 0, y: 0.4, label: 'CB Fold' };
    const collarPt: Point2D = {
      x: Number((halfCollarLen + 1.4).toFixed(2)),
      y: params.necklineStyle === 'mandarin' ? 0 : -0.6,
      label: 'Collar Point',
    };
    const cfNeck: Point2D = {
      x: halfCollarLen,
      y: Number((collarH - 0.8).toFixed(2)),
      label: 'CF Neckline',
    };
    const cbNeck: Point2D = { x: 0, y: collarH, label: 'CB Neckline' };

    const collarOuterCurve = sampleQuadraticBezier(
      cbTop,
      { x: Number((halfCollarLen * 0.55).toFixed(2)), y: 0.1 },
      collarPt,
      6
    );
    const collarNeckCurve = sampleQuadraticBezier(
      cfNeck,
      { x: Number((halfCollarLen * 0.52).toFixed(2)), y: collarH + 0.15 },
      cbNeck,
      6
    );

    pieces.push({
      id: 'collar-1',
      name: params.necklineStyle === 'mandarin' ? 'Mandarin Collar Stand' : 'Two-Piece Shirt Collar',
      code: 'CL-1',
      cutQty: 2,
      onFold: true,
      mirrorPair: false,
      seamAllowanceCm: Math.min(1, sa),
      grainline: { start: { x: 3, y: collarH / 2 }, end: { x: halfCollarLen - 2, y: collarH / 2 } },
      points: [cbTop, ...collarOuterCurve, collarPt, cfNeck, ...collarNeckCurve, cbNeck],
      darts: [],
      offsetX: Math.ceil(placketW + Math.max(frontW, frontHemW) + backMaxW + 20),
      offsetY: 68,
    });
  }

  if (params.pocketStyle !== 'none') {
    pieces.push({
      id: 'pocket-1',
      name: params.pocketStyle === 'welt' ? 'Welt Pocket Bag' : 'Chest / Patch Pocket',
      code: 'PK-1',
      cutQty: cat === 'shirt' ? 1 : 2,
      onFold: false,
      mirrorPair: cat !== 'shirt',
      seamAllowanceCm: sa,
      grainline: { start: { x: 6.5, y: 2 }, end: { x: 6.5, y: 13 } },
      points: [
        { x: 0, y: 0 },
        { x: 13, y: 0 },
        { x: 13, y: 14 },
        { x: 6.5, y: 16 },
        { x: 0, y: 14 },
      ],
      darts: [],
      offsetX: Math.ceil(placketW + Math.max(frontW, frontHemW) + backMaxW + 20),
      offsetY: 82,
    });
  }

  return params.unfoldOnFold ? unfoldPatternPieces(pieces) : pieces;
}

export function layoutPatternPiecesCleanly(pieces: PatternPiece2D[]): PatternPiece2D[] {
  let cursorX = 0;
  let mainMaxBottom = 0;
  let auxColX = 0;
  let auxCursorY = 0;
  const mainIds: string[] = [];

  const getBounds = (p: PatternPiece2D) => {
    const xs = p.points.map((pt) => pt.x);
    const ys = p.points.map((pt) => pt.y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    return { minX, maxX, minY, maxY, w: maxX - minX, h: maxY - minY };
  };

  const laidOut: PatternPiece2D[] = [];
  const mainPieces = pieces.filter(
    (p) =>
      !p.id.includes('collar') &&
      !p.id.includes('pocket') &&
      !p.id.includes('waistband')
  );
  const auxPieces = pieces.filter(
    (p) =>
      p.id.includes('collar') ||
      p.id.includes('pocket') ||
      p.id.includes('waistband')
  );

  for (const p of mainPieces) {
    const b = getBounds(p);
    const ox = Number((cursorX - b.minX).toFixed(1));
    const oy = Number((-b.minY).toFixed(1));
    laidOut.push({ ...p, offsetX: ox, offsetY: oy });
    mainIds.push(p.id);
    if (p.id.includes('sleeve')) {
      auxColX = ox;
      auxCursorY = Math.ceil(oy + b.maxY + 10);
    }
    cursorX += Math.ceil(b.w + 12);
    mainMaxBottom = Math.max(mainMaxBottom, Math.ceil(oy + b.maxY));
  }

  if (auxColX === 0 && auxPieces.length > 0) {
    auxColX = cursorX;
    auxCursorY = 0;
  }

  for (const p of auxPieces) {
    const b = getBounds(p);
    const ox = Number((auxColX - b.minX).toFixed(1));
    const oy = Number((auxCursorY - b.minY).toFixed(1));
    laidOut.push({ ...p, offsetX: ox, offsetY: oy });
    auxCursorY += Math.ceil(b.h + 10);
  }

  // Preserve original piece ordering
  return pieces.map((orig) => laidOut.find((l) => l.id === orig.id) || orig);
}

export function unfoldPatternPiece(piece: PatternPiece2D): PatternPiece2D {
  if (!piece.onFold || piece.points.length < 3) return piece;
  const pts = piece.points;
  const n = pts.length;
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);

  const tol = 0.35;
  const leftHits = pts.filter((p) => Math.abs(p.x - minX) <= tol);
  const rightHits = pts.filter((p) => Math.abs(p.x - maxX) <= tol);
  const hasCbOnRight = rightHits.some((p) => p.label?.includes('CB'));
  const hasFoldOrCfOnLeft = leftHits.some(
    (p) => p.label?.includes('Fold') || p.label?.includes('CF')
  );

  const foldSide: 'left' | 'right' = hasCbOnRight
    ? 'right'
    : hasFoldOrCfOnLeft
      ? 'left'
      : leftHits.length >= rightHits.length
        ? 'left'
        : 'right';
  const foldX = foldSide === 'left' ? minX : maxX;

  // Locate the straight fold edge (consecutive pair i -> next both sitting on foldX)
  let bestFoldIdx = -1;
  let bestFoldSpan = -1;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    if (Math.abs(pts[i].x - foldX) <= tol && Math.abs(pts[j].x - foldX) <= tol) {
      const span = Math.abs(pts[i].y - pts[j].y);
      if (span > bestFoldSpan) {
        bestFoldSpan = span;
        bestFoldIdx = i;
      }
    }
  }
  if (bestFoldIdx === -1) return piece;

  // Walk open chain from foldStart = pts[(bestFoldIdx + 1) % n] around outer boundary to foldEnd = pts[bestFoldIdx]
  const openChain: Point2D[] = [];
  for (let k = 1; k <= n; k++) {
    openChain.push({ ...pts[(bestFoldIdx + k) % n] });
  }

  const mirrored: Point2D[] = [];
  for (let k = openChain.length - 2; k >= 1; k--) {
    const src = openChain[k];
    mirrored.push({
      ...src,
      x: Number((2 * foldX - src.x).toFixed(2)),
      label: src.label ? `${src.label} (M)` : undefined,
    });
  }

  const combined = [...openChain, ...mirrored];
  const combinedMinX = Math.min(...combined.map((p) => p.x));
  const shiftX = Number((-combinedMinX).toFixed(2));
  const centerX = Number((foldX + shiftX).toFixed(2));

  const shiftedPoints = combined.map((p) => ({
    ...p,
    x: Number((p.x + shiftX).toFixed(2)),
  }));

  const shiftPt = (p: Point2D): Point2D => ({
    ...p,
    x: Number((p.x + shiftX).toFixed(2)),
  });
  const mirrorPt = (p: Point2D): Point2D => ({
    ...p,
    x: Number((2 * centerX - (p.x + shiftX)).toFixed(2)),
  });

  const unfoldedDarts: Dart2D[] = [];
  for (const d of piece.darts) {
    unfoldedDarts.push({
      ...d,
      apex: shiftPt(d.apex),
      legLeft: shiftPt(d.legLeft),
      legRight: shiftPt(d.legRight),
    });
    if (Math.abs(d.apex.x + shiftX - centerX) > 0.6) {
      unfoldedDarts.push({
        ...d,
        id: `${d.id}-mirror`,
        apex: mirrorPt(d.apex),
        legLeft: mirrorPt(d.legRight),
        legRight: mirrorPt(d.legLeft),
      });
    }
  }

  const unfoldedDiamondDarts: DiamondDart2D[] = [];
  for (const dd of piece.diamondDarts || []) {
    unfoldedDiamondDarts.push({
      ...dd,
      top: shiftPt(dd.top),
      left: shiftPt(dd.left),
      bottom: shiftPt(dd.bottom),
      right: shiftPt(dd.right),
    });
    if (Math.abs(dd.top.x + shiftX - centerX) > 0.6) {
      unfoldedDiamondDarts.push({
        ...dd,
        id: `${dd.id}-mirror`,
        top: mirrorPt(dd.top),
        left: mirrorPt(dd.right),
        bottom: mirrorPt(dd.bottom),
        right: mirrorPt(dd.left),
      });
    }
  }

  const unfoldedConstruction: ConstructionLine2D[] = [];
  for (const cl of piece.constructionLines || []) {
    unfoldedConstruction.push({
      ...cl,
      x1: Number((cl.x1 + shiftX).toFixed(2)),
      x2: Number((cl.x2 + shiftX).toFixed(2)),
    });
    unfoldedConstruction.push({
      ...cl,
      label: undefined,
      x1: Number((2 * centerX - (cl.x1 + shiftX)).toFixed(2)),
      x2: Number((2 * centerX - (cl.x2 + shiftX)).toFixed(2)),
    });
  }
  unfoldedConstruction.push({
    x1: centerX,
    y1: minY,
    x2: centerX,
    y2: maxY,
    label: 'Fold Center (ዘርጋ መስመር)',
    dashed: true,
  });

  const maxUnfoldedX = shiftedPoints.reduce((a, b) => Math.max(a, b.x), 0);
  const gDx = Math.abs(piece.grainline.end.x - piece.grainline.start.x);
  const gDy = Math.abs(piece.grainline.end.y - piece.grainline.start.y);
  const halfGrain = Math.max(4, gDx * 0.75);
  const grainline =
    gDy >= gDx
      ? {
          start: { x: centerX, y: piece.grainline.start.y },
          end: { x: centerX, y: piece.grainline.end.y },
        }
      : {
          start: {
            x: Number(Math.max(2, centerX - halfGrain).toFixed(2)),
            y: piece.grainline.start.y,
          },
          end: {
            x: Number(Math.min(maxUnfoldedX - 2, centerX + halfGrain).toFixed(2)),
            y: piece.grainline.end.y,
          },
        };

  return {
    ...piece,
    onFold: false,
    unfolded: true,
    mirrorPair: false,
    points: shiftedPoints,
    darts: unfoldedDarts,
    diamondDarts: unfoldedDiamondDarts,
    constructionLines: unfoldedConstruction,
    grainline,
    notes: 'Unfolded full flat pattern piece',
  };
}

export function unfoldPatternPieces(pieces: PatternPiece2D[]): PatternPiece2D[] {
  const unfolded = pieces.map((p) => unfoldPatternPiece(p));
  return layoutPatternPiecesCleanly(unfolded);
}

function extractSubpath(points: Point2D[], startLabel: string, endLabel: string): Point2D[] {
  const findPrimary = (lbl: string) => {
    const exact = points.findIndex((p) => p.label?.includes(lbl) && !p.label.includes('(M)'));
    return exact !== -1 ? exact : points.findIndex((p) => p.label?.includes(lbl));
  };
  const sIdx = findPrimary(startLabel);
  const eIdx = findPrimary(endLabel);
  if (sIdx === -1 || eIdx === -1) return [];
  if (sIdx <= eIdx) {
    return points.slice(sIdx, eIdx + 1);
  }
  return [...points.slice(sIdx), ...points.slice(0, eIdx + 1)];
}

export function validatePatternGeometry(
  pieces: PatternPiece2D[],
  m: BodyMeasurements,
  params: PatternParameters
): PatternValidationReport {
  const warnings: string[] = [];
  let totalArea = 0;

  for (const p of pieces) {
    const cutPoly = offsetPolygonOutward(p.points, p.seamAllowanceCm);
    const area = polygonAreaCm2(cutPoly) * p.cutQty;
    totalArea += area;
    if (p.points.length < 3) {
      warnings.push(`Piece ${p.name} has insufficient geometry vertices.`);
    }
  }

  const front = pieces.find((p) => p.id.includes('front'));
  const back = pieces.find((p) => p.id.includes('back'));
  const sleeve = pieces.find((p) => p.id.includes('sleeve'));

  let frontSideSeamCm = 0;
  let backSideSeamCm = 0;
  let armholeTotalCm = 0;
  let sleeveCapCm = 0;

  if (front) {
    if (params.garmentCategory === 'skirt') {
      const sidePts = extractSubpath(front.points, 'Waist Side', 'Side Hem');
      frontSideSeamCm = sidePts.length >= 2 ? polylineLength(sidePts) : 0;
    } else if (params.garmentCategory === 'trousers') {
      const sidePts = extractSubpath(front.points, 'Side Waist', 'Side Hem');
      frontSideSeamCm = sidePts.length >= 2 ? polylineLength(sidePts) : 0;
    } else {
      const sidePts = extractSubpath(front.points, 'Underarm', 'Side Hem');
      const armPts = extractSubpath(front.points, 'Shoulder Tip', 'Underarm');
      frontSideSeamCm = sidePts.length >= 2 ? polylineLength(sidePts) : polylineLength(front.points.slice(3, 7));
      armholeTotalCm += armPts.length >= 2 ? polylineLength(armPts) : polylineLength(front.points.slice(2, 4));
    }
  }
  if (back) {
    if (params.garmentCategory === 'skirt') {
      const sidePts = extractSubpath(back.points, 'Side Hem', 'Waist Side');
      backSideSeamCm = sidePts.length >= 2 ? polylineLength(sidePts) : 0;
    } else if (params.garmentCategory === 'trousers') {
      const sidePts = extractSubpath(back.points, 'Side Hem', 'Side Waist');
      backSideSeamCm = sidePts.length >= 2 ? polylineLength(sidePts) : 0;
    } else {
      const sidePts = extractSubpath(back.points, 'Underarm', 'Side Hem');
      const armPts = extractSubpath(back.points, 'Shoulder Tip', 'Underarm');
      backSideSeamCm = sidePts.length >= 2 ? polylineLength(sidePts) : polylineLength(back.points.slice(3, 7));
      armholeTotalCm += armPts.length >= 2 ? polylineLength(armPts) : polylineLength(back.points.slice(2, 4));
    }
  }
  if (sleeve) {
    const backCap = extractSubpath(sleeve.points, 'Back Underarm', 'Cap Crown');
    const frontCap = extractSubpath(sleeve.points, 'Cap Crown', 'Front Underarm');
    if (backCap.length >= 2 && frontCap.length >= 2) {
      sleeveCapCm = polylineLength(backCap) + polylineLength(frontCap);
    } else if (sleeve.points.length >= 5) {
      sleeveCapCm = polylineLength([sleeve.points[4], sleeve.points[0], sleeve.points[1]]);
    }
  }

  const sideSeamDeltaCm = Math.abs(frontSideSeamCm - backSideSeamCm);
  if (sideSeamDeltaCm > 2.5) {
    warnings.push(
      `Side seam mismatch of ${sideSeamDeltaCm.toFixed(1)} cm between Front and Back panels.`
    );
  }

  const easeCapDeltaCm = sleeve ? sleeveCapCm - armholeTotalCm : 0;
  if (sleeve && (easeCapDeltaCm < -1.5 || easeCapDeltaCm > 6.5)) {
    warnings.push(
      `Sleeve cap ease (${easeCapDeltaCm.toFixed(1)} cm) is outside standard set-in sleeve range (0–4.5 cm).`
    );
  }

  const sloper = computeMasterSloperBreakdown(m, params);
  const skirtSloper = computeSkirtSloperBreakdown(m, params);
  const trouserSloper = computeTrouserSloperBreakdown(m, params);
  const finishedBust =
    params.garmentCategory === 'skirt' || params.garmentCategory === 'trousers'
      ? m.bustChest + params.bustEaseCm
      : Number(((sloper.frontChestWidthCm + sloper.backChestWidthCm - 4) * 2).toFixed(1));
  const finishedWaist =
    params.garmentCategory === 'skirt'
      ? Number(((skirtSloper.waistPanelWidthCm - 3) * 4).toFixed(1))
      : params.garmentCategory === 'trousers'
        ? Number((trouserSloper.waistQuarterCm * 4).toFixed(1))
        : Number(((sloper.waistWidthCm - 2) * 4).toFixed(1));
  const isLowerWomanStyle =
    params.garmentCategory === 'skirt' ||
    params.garmentCategory === 'dress' ||
    params.garmentCategory === 'abaya' ||
    params.garmentCategory === 'wedding_dress' ||
    params.garmentCategory === 'traditional' ||
    params.garmentCategory === 'coat';
  const finishedHip = isLowerWomanStyle
    ? Number(((skirtSloper.hipPanelWidthCm - 3) * 4 + 12).toFixed(1))
    : params.garmentCategory === 'trousers'
      ? Number((trouserSloper.frameWidthCm * 4).toFixed(1))
      : Number((m.hip + params.hipEaseCm).toFixed(1));

  return {
    isValid: warnings.length === 0,
    warnings,
    finishedMeasurementsCm: {
      bust: Number(finishedBust.toFixed(1)),
      waist: Number(finishedWaist.toFixed(1)),
      hip: finishedHip,
      length:
        params.garmentCategory === 'skirt'
          ? Number(skirtSloper.skirtLengthCm.toFixed(1))
          : params.garmentCategory === 'trousers'
            ? Number(trouserSloper.trouserLengthCm.toFixed(1))
            : Number(sloper.shirtLengthCm.toFixed(1)),
    },
    seamCheck: {
      frontSideSeamCm: Number(frontSideSeamCm.toFixed(1)),
      backSideSeamCm: Number(backSideSeamCm.toFixed(1)),
      sideSeamDeltaCm: Number(sideSeamDeltaCm.toFixed(1)),
      armholeTotalCm: Number(armholeTotalCm.toFixed(1)),
      sleeveCapCm: Number(sleeveCapCm.toFixed(1)),
      easeCapDeltaCm: Number(easeCapDeltaCm.toFixed(1)),
    },
    totalPatternAreaCm2: Math.round(totalArea),
  };
}

