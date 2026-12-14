import type {
  BodyMeasurements,
  CustomerProfile,
  GarmentProject,
  OrderRecord,
  PatternParameters,
  PatternPiece2D,
  SavedPattern,
} from '../types/tailor';
import { DEFAULT_MEASUREMENTS_CM } from '../lib/units';
import { DEFAULT_PATTERN_PARAMS, generatePatternPieces } from './patternEngine';

const VALID_ORDER_STATUSES: ReadonlySet<OrderRecord['status']> = new Set([
  'pending',
  'cutting',
  'sewing',
  'finishing',
  'delivered',
  'cancelled',
]);

export function resolveSavedPatternExportData(
  pat: SavedPattern,
  fallbackMeasurements: BodyMeasurements = DEFAULT_MEASUREMENTS_CM
): {
  params: PatternParameters;
  measurements: BodyMeasurements;
  pieces: PatternPiece2D[];
} {
  const params: PatternParameters = {
    ...DEFAULT_PATTERN_PARAMS,
    ...(pat.parameters || {}),
    garmentCategory: pat.garmentType,
    baseSize: pat.baseSize || DEFAULT_PATTERN_PARAMS.baseSize,
    seamAllowanceCm:
      typeof pat.seamAllowanceCm === 'number' && Number.isFinite(pat.seamAllowanceCm)
        ? Math.min(10, Math.max(0, pat.seamAllowanceCm))
        : DEFAULT_PATTERN_PARAMS.seamAllowanceCm,
  };

  const measurements: BodyMeasurements = {
    ...DEFAULT_MEASUREMENTS_CM,
    ...(pat.measurements || fallbackMeasurements),
  };

  const pieces: PatternPiece2D[] =
    Array.isArray(pat.patternPieces) && pat.patternPieces.length > 0
      ? pat.patternPieces
      : generatePatternPieces(measurements, params);

  return { params, measurements, pieces };
}

export function buildSavedPatternJsonPayload(
  pat: SavedPattern,
  fallbackMeasurements: BodyMeasurements = DEFAULT_MEASUREMENTS_CM
) {
  const { params, measurements, pieces } = resolveSavedPatternExportData(
    pat,
    fallbackMeasurements
  );

  return {
    format: 'TailorStudioPro.SavedPattern',
    version: 1,
    exportedAt: new Date().toISOString(),
    pattern: {
      id: pat.id,
      name: pat.name,
      garmentType: pat.garmentType,
      category: pat.category || pat.garmentType,
      baseSize: params.baseSize,
      seamAllowanceCm: params.seamAllowanceCm,
      pieceCount: pieces.length,
      parameters: params,
      measurements,
      patternPieces: pieces,
    },
  };
}

export interface SingleGarmentCostInput {
  fabricCost: number;
  trimsCost: number;
  laborHours: number;
  hourlyRate: number;
  marginPct: number;
}

export interface SingleGarmentCostBreakdown {
  unitMaterialCost: number;
  unitLaborCost: number;
  unitSubtotal: number;
  unitMarginAmount: number;
  unitCost: number;
}

export function calculateSingleGarmentUnitCost(
  input: SingleGarmentCostInput
): SingleGarmentCostBreakdown {
  const safeFabric = Math.max(0, Number(input.fabricCost) || 0);
  const safeTrims = Math.max(0, Number(input.trimsCost) || 0);
  const safeHours = Math.max(0, Number(input.laborHours) || 0);
  const safeRate = Math.max(0, Number(input.hourlyRate) || 0);
  const safeMargin = Math.max(0, Number(input.marginPct) || 0);

  const unitMaterialCost = Number((safeFabric + safeTrims).toFixed(2));
  const unitLaborCost = Number((safeHours * safeRate).toFixed(2));
  const unitSubtotal = Number((unitMaterialCost + unitLaborCost).toFixed(2));
  const unitMarginAmount = Number((unitSubtotal * (safeMargin / 100)).toFixed(2));
  const unitCost = Number((unitSubtotal + unitMarginAmount).toFixed(2));

  return {
    unitMaterialCost,
    unitLaborCost,
    unitSubtotal,
    unitMarginAmount,
    unitCost,
  };
}

export function calculateOrderTotalsFromUnitCost(input: {
  quantity: number;
  unitMaterialCost: number;
  unitLaborCost: number;
  unitCost: number;
}): {
  quantity: number;
  unitCost: number;
  materialCost: number;
  laborCost: number;
  totalAmount: number;
} {
  const quantity = Math.max(1, Math.min(100000, Math.round(Number(input.quantity) || 1)));
  const unitMaterialCost = Math.max(0, Number(input.unitMaterialCost) || 0);
  const unitLaborCost = Math.max(0, Number(input.unitLaborCost) || 0);
  const derivedUnit = unitMaterialCost + unitLaborCost;
  const rawUnitCost = Number(input.unitCost);
  const unitCost = Number(
    Math.max(0, Number.isFinite(rawUnitCost) && rawUnitCost > 0 ? rawUnitCost : derivedUnit).toFixed(2)
  );

  return {
    quantity,
    unitCost,
    materialCost: Number((unitMaterialCost * quantity).toFixed(2)),
    laborCost: Number((unitLaborCost * quantity).toFixed(2)),
    totalAmount: Number((unitCost * quantity).toFixed(2)),
  };
}

export function deriveLockedOrderUnitRates(
  order: Pick<OrderRecord, 'quantity' | 'unitCost' | 'materialCost' | 'laborCost' | 'totalAmount'>
): {
  quantity: number;
  unitMaterialCost: number;
  unitLaborCost: number;
  unitCost: number;
} {
  const quantity = Math.max(1, Math.min(100000, Math.round(Number(order.quantity) || 1)));
  const unitMaterialCost = Number((Math.max(0, Number(order.materialCost) || 0) / quantity).toFixed(2));
  const unitLaborCost = Number((Math.max(0, Number(order.laborCost) || 0) / quantity).toFixed(2));
  const fallbackUnit = Number((Math.max(0, Number(order.totalAmount) || 0) / quantity).toFixed(2));
  const unitCost =
    typeof order.unitCost === 'number' && Number.isFinite(order.unitCost) && order.unitCost > 0
      ? Number(order.unitCost.toFixed(2))
      : fallbackUnit > 0
        ? fallbackUnit
        : Number((unitMaterialCost + unitLaborCost).toFixed(2));

  return {
    quantity,
    unitMaterialCost,
    unitLaborCost,
    unitCost,
  };
}

export function isProjectPatternComplete(project: GarmentProject | null | undefined): boolean {
  if (!project) return false;
  return Array.isArray(project.patternPieces) && project.patternPieces.length > 0;
}

export function deriveOrderDraftFromProject(
  project: GarmentProject,
  customers: CustomerProfile[],
  userCurrency = 'ETB'
): {
  projectName: string;
  customerId: string;
  customerName: string;
  currency: string;
  patternReady: boolean;
  hasSavedUnitCost: boolean;
  unitMaterialCost: number;
  unitLaborCost: number;
  unitCost: number;
  costCurrency: string;
} {
  let matchedCustomer: CustomerProfile | undefined;
  if (project.customerId) {
    matchedCustomer = customers.find((c) => c.id === project.customerId);
  }
  if (!matchedCustomer && project.customerName) {
    const target = project.customerName.trim().toLowerCase();
    matchedCustomer = customers.find((c) => c.name.trim().toLowerCase() === target);
  }

  const unitMaterialCost =
    typeof project.unitMaterialCost === 'number' && Number.isFinite(project.unitMaterialCost)
      ? Math.max(0, Number(project.unitMaterialCost.toFixed(2)))
      : 0;
  const unitLaborCost =
    typeof project.unitLaborCost === 'number' && Number.isFinite(project.unitLaborCost)
      ? Math.max(0, Number(project.unitLaborCost.toFixed(2)))
      : 0;
  const fallbackTotal = Number((unitMaterialCost + unitLaborCost).toFixed(2));
  const unitCost =
    typeof project.unitCost === 'number' && Number.isFinite(project.unitCost) && project.unitCost > 0
      ? Number(project.unitCost.toFixed(2))
      : fallbackTotal;
  const hasSavedUnitCost = unitCost > 0 || unitMaterialCost > 0 || unitLaborCost > 0;

  return {
    projectName: project.name.trim(),
    customerId: matchedCustomer?.id || project.customerId || '',
    customerName: matchedCustomer?.name || project.customerName?.trim() || '',
    currency: userCurrency,
    patternReady: isProjectPatternComplete(project),
    hasSavedUnitCost,
    unitMaterialCost,
    unitLaborCost,
    unitCost,
    costCurrency: project.costCurrency || userCurrency,
  };
}

export function sanitizeOrderPatch(
  patch: Partial<Omit<OrderRecord, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>>,
  existing?: Pick<OrderRecord, 'materialCost' | 'laborCost' | 'totalAmount' | 'quantity' | 'unitCost'>
): Record<string, unknown> {
  const out: Record<string, unknown> = {};

  if (patch.orderNumber !== undefined) {
    const cleaned = patch.orderNumber.trim().slice(0, 40);
    if (cleaned) out.orderNumber = cleaned;
  }
  if (patch.customerId !== undefined) {
    out.customerId = patch.customerId.trim().slice(0, 128);
  }
  if (patch.customerName !== undefined) {
    out.customerName = patch.customerName.trim().slice(0, 140) || 'Walk-in Client';
  }
  if (patch.projectName !== undefined) {
    out.projectName = patch.projectName.trim().slice(0, 160) || 'Atelier Garment';
  }
  if (patch.status !== undefined && VALID_ORDER_STATUSES.has(patch.status)) {
    out.status = patch.status;
  }

  if (patch.quantity !== undefined) {
    out.quantity = Math.max(1, Math.min(100000, Math.round(Number(patch.quantity) || 1)));
  }
  if (patch.unitCost !== undefined) {
    out.unitCost = Number(Math.max(0, Number(patch.unitCost) || 0).toFixed(2));
  }

  const nextMat =
    patch.materialCost !== undefined
      ? Math.max(0, Number(patch.materialCost) || 0)
      : existing?.materialCost;
  const nextLab =
    patch.laborCost !== undefined
      ? Math.max(0, Number(patch.laborCost) || 0)
      : existing?.laborCost;

  if (patch.materialCost !== undefined) {
    out.materialCost = Number((nextMat ?? 0).toFixed(2));
  }
  if (patch.laborCost !== undefined) {
    out.laborCost = Number((nextLab ?? 0).toFixed(2));
  }

  if (patch.totalAmount !== undefined) {
    out.totalAmount = Number(Math.max(0, Number(patch.totalAmount) || 0).toFixed(2));
  } else if (patch.materialCost !== undefined || patch.laborCost !== undefined) {
    out.totalAmount = Number(Math.max(0, (nextMat ?? 0) + (nextLab ?? 0)).toFixed(2));
  }

  if (patch.currency !== undefined) {
    out.currency = patch.currency.trim().slice(0, 12) || 'ETB';
  }
  if (patch.dueDate !== undefined) {
    out.dueDate = patch.dueDate.trim().slice(0, 32);
  }
  if (patch.notes !== undefined) {
    out.notes = patch.notes.trim().slice(0, 800);
  }

  return out;
}
