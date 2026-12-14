import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_MEASUREMENTS_CM } from '../lib/units';
import {
  DEFAULT_PATTERN_PARAMS,
  generatePatternPieces,
  offsetPolygonOutward,
} from './patternEngine';
import {
  buildPatternA4FitPdfDoc,
  computeA4PatternFitLayout,
} from './exportEngine';

describe('A4 scaled-to-fit pattern PDF export', () => {
  it('scales large multi-piece garment patterns proportionally inside the A4 blueprint frame', () => {
    const measurements = {
      ...DEFAULT_MEASUREMENTS_CM,
      bustChest: 102,
      waist: 84,
      hip: 108,
      sleeveLength: 62,
    };
    const params = {
      ...DEFAULT_PATTERN_PARAMS,
      garmentCategory: 'dress' as const,
      baseSize: 'L' as const,
      hemLengthCm: 112,
      seamAllowanceCm: 1.5,
    };
    const pieces = generatePatternPieces(measurements, params);
    assert.ok(pieces.length >= 2);

    const boxX = 10;
    const boxY = 69;
    const boxW = 190;
    const boxH = 158;
    const pad = 10;
    const layout = computeA4PatternFitLayout(pieces, boxX, boxY, boxW, boxH, pad);

    assert.ok(layout.scaleMmPerCm > 0 && layout.scaleMmPerCm < 10);
    assert.ok(layout.scaleRatio > 1);
    assert.equal(layout.pieceSpecs.length, pieces.length);

    // Every outer cut vertex of every piece must sit strictly inside the A4 frame with padding
    for (const p of pieces) {
      const ox = p.offsetX || 0;
      const oy = p.offsetY || 0;
      const cut = offsetPolygonOutward(p.points, p.seamAllowanceCm);
      for (const pt of cut) {
        const px = (pt.x + ox) * layout.scaleMmPerCm + layout.offsetXMm;
        const py = (pt.y + oy) * layout.scaleMmPerCm + layout.offsetYMm;
        assert.ok(px >= boxX + pad - 0.1, `x=${px} clipped left`);
        assert.ok(px <= boxX + boxW - pad + 0.1, `x=${px} clipped right`);
        assert.ok(py >= boxY + pad - 0.1, `y=${py} clipped top`);
        assert.ok(py <= boxY + boxH - pad + 0.1, `y=${py} clipped bottom`);
      }
    }
  });

  it('embeds body measurements, piece dimensions, and full pattern into an A4 PDF document', () => {
    const measurements = {
      ...DEFAULT_MEASUREMENTS_CM,
      bustChest: 98,
      waist: 79,
      hip: 104,
      shoulderWidth: 42,
    };
    const params = {
      ...DEFAULT_PATTERN_PARAMS,
      garmentCategory: 'jacket' as const,
      baseSize: 'M' as const,
      seamAllowanceCm: 1.5,
    };
    const pieces = generatePatternPieces(measurements, params);
    const doc = buildPatternA4FitPdfDoc(
      pieces,
      'Tailored Emerald Blazer',
      params,
      measurements
    );

    assert.equal(doc.getNumberOfPages(), 1);
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    assert.ok(Math.abs(pageW - 210) < 0.5);
    assert.ok(Math.abs(pageH - 297) < 0.5);

    const pdfRaw = doc.output('datauristring');
    assert.ok(pdfRaw.startsWith('data:application/pdf'));

    // Verify internal page stream contains project title, measurements, and piece dimensions
    const pageStream = doc.internal.pages[1] as unknown as string[];
    const rawPageContent = pageStream.join('\n');
    assert.ok(rawPageContent.includes('Tailored Emerald Blazer'));
    assert.ok(rawPageContent.includes('98 cm'));
    assert.ok(rawPageContent.includes('79 cm'));
    assert.ok(rawPageContent.includes('104 cm'));
    assert.ok(rawPageContent.includes('FULL SCALED PATTERN LAYOUT'));
    assert.ok(rawPageContent.includes('PATTERN PIECE DIMENSIONS'));
  });
});
