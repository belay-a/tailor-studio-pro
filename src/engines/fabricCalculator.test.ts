import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_MEASUREMENTS_CM } from '../lib/units';
import { DEFAULT_PATTERN_PARAMS, generatePatternPieces } from './patternEngine';
import { gradePatternPieces, STANDARD_GRADING_TABLE } from './gradingEngine';
import { calculateMarkerLayout, compareFabricWidths, type MarkerOptions } from './fabricCalculator';

function pointInPolygon(px: number, py: number, poly: Array<{ x: number; y: number }>): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const intersect = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function segmentsIntersect(
  a1: { x: number; y: number },
  a2: { x: number; y: number },
  b1: { x: number; y: number },
  b2: { x: number; y: number }
): boolean {
  const ccw = (p1: { x: number; y: number }, p2: { x: number; y: number }, p3: { x: number; y: number }) =>
    (p3.y - p1.y) * (p2.x - p1.x) > (p2.y - p1.y) * (p3.x - p1.x);
  return (
    ccw(a1, b1, b2) !== ccw(a2, b1, b2) &&
    ccw(a1, a2, b1) !== ccw(a1, a2, b2)
  );
}

function shrinkPolygonSlightly(poly: Array<{ x: number; y: number }>, insetRatio = 0.04) {
  const cx = poly.reduce((s, p) => s + p.x, 0) / poly.length;
  const cy = poly.reduce((s, p) => s + p.y, 0) / poly.length;
  return poly.map((p) => ({
    x: p.x + (cx - p.x) * insetRatio,
    y: p.y + (cy - p.y) * insetRatio,
  }));
}

function polygonsOverlapInterior(
  polyA: Array<{ x: number; y: number }>,
  polyB: Array<{ x: number; y: number }>
): boolean {
  const a = shrinkPolygonSlightly(polyA, 0.04);
  const b = shrinkPolygonSlightly(polyB, 0.04);
  for (const p of a) {
    if (pointInPolygon(p.x, p.y, b)) return true;
  }
  for (const p of b) {
    if (pointInPolygon(p.x, p.y, a)) return true;
  }
  for (let i = 0; i < a.length; i++) {
    const a1 = a[i];
    const a2 = a[(i + 1) % a.length];
    for (let j = 0; j < b.length; j++) {
      const b1 = b[j];
      const b2 = b[(j + 1) % b.length];
      if (segmentsIntersect(a1, a2, b1, b2)) return true;
    }
  }
  return false;
}

function buildSmlOptions(overrides: Partial<MarkerOptions> = {}): MarkerOptions {
  const basePieces = generatePatternPieces(DEFAULT_MEASUREMENTS_CM, DEFAULT_PATTERN_PARAMS);
  const sRow = STANDARD_GRADING_TABLE.find((r) => r.size === 'S')!;
  const mRow = STANDARD_GRADING_TABLE.find((r) => r.size === 'M')!;
  const lRow = STANDARD_GRADING_TABLE.find((r) => r.size === 'L')!;

  return {
    fabricWidthCm: 150,
    pricePerMeter: 28,
    napDirectional: false,
    printRepeatCm: 0,
    shrinkageAllowancePct: 2,
    cuttingGapCm: 1.2,
    selvedgeCm: 1.5,
    sizeMultipliers: [
      {
        sizeLabel: 'S',
        pieces: gradePatternPieces(basePieces, sRow.bustDeltaCm, sRow.lengthDeltaCm, 'S').pieces,
        garmentsCount: 1,
      },
      {
        sizeLabel: 'M',
        pieces: gradePatternPieces(basePieces, mRow.bustDeltaCm, mRow.lengthDeltaCm, 'M').pieces,
        garmentsCount: 2,
      },
      {
        sizeLabel: 'L',
        pieces: gradePatternPieces(basePieces, lRow.bustDeltaCm, lRow.lengthDeltaCm, 'L').pieces,
        garmentsCount: 1,
      },
    ],
    ...overrides,
  };
}

test('auto contoured nesting achieves >= shelf baseline efficiency with non-overlapping polygons within selvedges', () => {
  const opts = buildSmlOptions({ strategy: 'auto' });
  const result = calculateMarkerLayout(opts);
  const shelf = calculateMarkerLayout({ ...opts, strategy: 'shelf' });

  assert.ok(result.placements.length > 0, 'Expected placed pieces');
  assert.ok(
    result.requiredLengthCm <= shelf.requiredLengthCm,
    `Auto length (${result.requiredLengthCm} cm) should not exceed shelf baseline (${shelf.requiredLengthCm} cm)`
  );
  assert.ok(
    result.efficiencyPct >= shelf.efficiencyPct,
    `Auto efficiency (${result.efficiencyPct}%) should be >= shelf (${shelf.efficiencyPct}%)`
  );

  // Check selvedge bounds and polygon geometry integrity
  for (const pl of result.placements) {
    assert.ok(pl.cutPolygonCm.length >= 3, `${pl.id} should have a valid cutPolygonCm`);
    assert.ok(pl.seamPolygonCm.length >= 3, `${pl.id} should have a valid seamPolygonCm`);
    assert.ok(pl.yCm >= result.selvedgeCm - 0.1, `${pl.id} yCm (${pl.yCm}) must respect top selvedge`);
    assert.ok(
      pl.yCm + pl.heightCm <= result.fabricWidthCm - result.selvedgeCm + 0.4,
      `${pl.id} bottom (${pl.yCm + pl.heightCm}) must respect bottom selvedge`
    );
  }

  // Check zero interior polygon overlap across all placed piece pairs
  for (let i = 0; i < result.placements.length; i++) {
    for (let j = i + 1; j < result.placements.length; j++) {
      const a = result.placements[i];
      const b = result.placements[j];
      const overlap = polygonsOverlapInterior(a.cutPolygonCm, b.cutPolygonCm);
      assert.equal(overlap, false, `Pieces ${a.id} and ${b.id} must not overlap`);
    }
  }
});

test('napDirectional enforces 0° rotation on every piece even when cross-grain or interlock is enabled', () => {
  const opts = buildSmlOptions({
    napDirectional: true,
    allowCrossGrain: true,
    strategy: 'interlock',
  });
  const result = calculateMarkerLayout(opts);
  for (const pl of result.placements) {
    assert.equal(pl.rotationDeg, 0, `${pl.id} must stay at 0° when napDirectional is true`);
  }
});

test('yieldBreakdown components sum to ~100% and compareFabricWidths marks one optimal width', () => {
  const opts = buildSmlOptions({ strategy: 'auto' });
  const result = calculateMarkerLayout(opts);
  const sumPct =
    result.yieldBreakdown.patternNetPct +
    result.yieldBreakdown.interPieceGapPct +
    result.yieldBreakdown.selvedgeAndEndWastePct;

  assert.ok(
    Math.abs(sumPct - 100) <= 0.3,
    `Yield breakdown components should sum to ~100%, got ${sumPct.toFixed(2)}%`
  );

  const widths = compareFabricWidths(opts, [115, 135, 145, 150, 160]);
  assert.equal(widths.length, 5);
  const optimalRows = widths.filter((w) => w.isOptimal);
  assert.equal(optimalRows.length, 1, 'Exactly one bolt width should be flagged optimal');
  const maxEff = Math.max(...widths.map((w) => w.efficiencyPct));
  assert.equal(optimalRows[0].efficiencyPct, maxEff);
});

test('manual pieceRotations override updates the target piece orientation on non-directional fabrics', () => {
  const opts = buildSmlOptions({ strategy: 'auto' });
  const baseline = calculateMarkerLayout(opts);
  const target = baseline.placements[0];
  assert.ok(target);

  const rotated = calculateMarkerLayout({
    ...opts,
    pieceRotations: { [target.id]: 90 },
  });
  const updated = rotated.placements.find((p) => p.id === target.id);
  assert.ok(updated);
  assert.equal(updated.rotationDeg, 90);
});
