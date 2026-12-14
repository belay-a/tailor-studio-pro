import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSavedPatternJsonPayload,
  calculateOrderTotalsFromUnitCost,
  calculateSingleGarmentUnitCost,
  deriveLockedOrderUnitRates,
  deriveOrderDraftFromProject,
  isProjectPatternComplete,
  resolveSavedPatternExportData,
  sanitizeOrderPatch,
} from './collectionAndOrderUtils';
import type { CustomerProfile, GarmentProject, SavedPattern } from '../types/tailor';

describe('collectionAndOrderUtils', () => {
  it('reconstructs pattern pieces for saved patterns missing stored geometry', () => {
    const pat: SavedPattern = {
      id: 'pat-1',
      ownerId: 'user-1',
      name: 'Bespoke Jacket Sloper',
      garmentType: 'jacket',
      category: 'jacket',
      baseSize: 'L',
      seamAllowanceCm: 1.8,
      pieceCount: 2,
    };

    const resolved = resolveSavedPatternExportData(pat);
    assert.equal(resolved.params.garmentCategory, 'jacket');
    assert.equal(resolved.params.baseSize, 'L');
    assert.equal(resolved.params.seamAllowanceCm, 1.8);
    assert.ok(resolved.pieces.length >= 2);
  });

  it('builds single-pattern JSON payload with preserved pieces and metadata', () => {
    const pat: SavedPattern = {
      id: 'pat-2',
      ownerId: 'user-1',
      name: 'Habesha Dress',
      garmentType: 'traditional',
      baseSize: 'M',
      seamAllowanceCm: 1.5,
      pieceCount: 3,
    };

    const payload = buildSavedPatternJsonPayload(pat);
    assert.equal(payload.format, 'TailorStudioPro.SavedPattern');
    assert.equal(payload.pattern.garmentType, 'traditional');
    assert.equal(payload.pattern.category, 'traditional');
    assert.ok(payload.pattern.patternPieces.length > 0);
  });

  it('computes single-garment unit cost and multiplies by order quantity accurately', () => {
    const unit = calculateSingleGarmentUnitCost({
      fabricCost: 1200,
      trimsCost: 300,
      laborHours: 5,
      hourlyRate: 200,
      marginPct: 20,
    });
    assert.equal(unit.unitMaterialCost, 1500);
    assert.equal(unit.unitLaborCost, 1000);
    assert.equal(unit.unitSubtotal, 2500);
    assert.equal(unit.unitMarginAmount, 500);
    assert.equal(unit.unitCost, 3000);

    const orderTotals = calculateOrderTotalsFromUnitCost({
      quantity: 4,
      unitMaterialCost: unit.unitMaterialCost,
      unitLaborCost: unit.unitLaborCost,
      unitCost: unit.unitCost,
    });
    assert.equal(orderTotals.quantity, 4);
    assert.equal(orderTotals.unitCost, 3000);
    assert.equal(orderTotals.materialCost, 6000);
    assert.equal(orderTotals.laborCost, 4000);
    assert.equal(orderTotals.totalAmount, 12000);
  });

  it('checks pattern readiness and derives saved unit costs from worked project', () => {
    const customers: CustomerProfile[] = [
      { id: 'c1', ownerId: 'u1', name: 'Selamawit Bekele', consentGiven: true },
    ];
    const incompleteProject: GarmentProject = {
      id: 'p0',
      ownerId: 'u1',
      name: 'Empty Draft',
      garmentType: 'dress',
      status: 'draft',
      version: 1,
    };
    assert.equal(isProjectPatternComplete(incompleteProject), false);

    const resolved = resolveSavedPatternExportData({
      id: 'pat-x',
      ownerId: 'u1',
      name: 'Dress Block',
      garmentType: 'dress',
      baseSize: 'M',
      seamAllowanceCm: 1.5,
      pieceCount: 2,
    });
    const project: GarmentProject = {
      id: 'p1',
      ownerId: 'u1',
      name: 'Emerald Midi Dress',
      customerId: 'c1',
      garmentType: 'dress',
      status: 'pattern_ready',
      patternPieces: resolved.pieces,
      unitMaterialCost: 1800,
      unitLaborCost: 1200,
      unitCost: 3900,
      costCurrency: 'ETB',
      version: 2,
    };
    assert.equal(isProjectPatternComplete(project), true);

    const draft = deriveOrderDraftFromProject(project, customers, 'ETB');
    assert.equal(draft.projectName, 'Emerald Midi Dress');
    assert.equal(draft.customerId, 'c1');
    assert.equal(draft.customerName, 'Selamawit Bekele');
    assert.equal(draft.currency, 'ETB');
    assert.equal(draft.patternReady, true);
    assert.equal(draft.hasSavedUnitCost, true);
    assert.equal(draft.unitMaterialCost, 1800);
    assert.equal(draft.unitLaborCost, 1200);
    assert.equal(draft.unitCost, 3900);
  });

  it('sanitizes order updates including quantity and unitCost clamping', () => {
    const clean = sanitizeOrderPatch(
      {
        customerName: '  Abebe Kebede  ',
        projectName: '  Wool Suit  ',
        quantity: 3.6,
        unitCost: 4200,
        materialCost: -10,
        laborCost: 225.5,
        status: 'sewing',
        currency: 'ETB',
      },
      { materialCost: 85, laborCost: 140, totalAmount: 225 }
    );

    assert.equal(clean.customerName, 'Abebe Kebede');
    assert.equal(clean.projectName, 'Wool Suit');
    assert.equal(clean.quantity, 4);
    assert.equal(clean.unitCost, 4200);
    assert.equal(clean.materialCost, 0);
    assert.equal(clean.laborCost, 225.5);
    assert.equal(clean.totalAmount, 225.5);
    assert.equal(clean.status, 'sewing');
    assert.equal(clean.currency, 'ETB');
  });

  it('derives locked passive unit rates from an existing order and recalculates totals from quantity only', () => {
    const locked = deriveLockedOrderUnitRates({
      quantity: 3,
      unitCost: 2500,
      materialCost: 4500,
      laborCost: 3000,
      totalAmount: 7500,
    });

    assert.equal(locked.quantity, 3);
    assert.equal(locked.unitMaterialCost, 1500);
    assert.equal(locked.unitLaborCost, 1000);
    assert.equal(locked.unitCost, 2500);

    const updatedTotals = calculateOrderTotalsFromUnitCost({
      quantity: 5,
      unitMaterialCost: locked.unitMaterialCost,
      unitLaborCost: locked.unitLaborCost,
      unitCost: locked.unitCost,
    });

    assert.equal(updatedTotals.quantity, 5);
    assert.equal(updatedTotals.materialCost, 7500);
    assert.equal(updatedTotals.laborCost, 5000);
    assert.equal(updatedTotals.totalAmount, 12500);
  });
});
