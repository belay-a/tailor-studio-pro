import type { BodyMeasurements, MeasurementUnit, SizeCode } from '../types/tailor';

export interface MeasurementFieldSpec {
  key: keyof BodyMeasurements;
  labelKey: string;
  defaultLabel: string;
  zone: 'upper' | 'torso' | 'arm' | 'lower' | 'full';
  minCm: number;
  maxCm: number;
  guidance: string;
}

export const MEASUREMENT_FIELDS: MeasurementFieldSpec[] = [
  { key: 'height', labelKey: 'm_height', defaultLabel: 'Height', zone: 'full', minCm: 60, maxCm: 230, guidance: 'Stand barefoot against a flat wall from crown to floor.' },
  { key: 'neck', labelKey: 'm_neck', defaultLabel: 'Neck', zone: 'upper', minCm: 24, maxCm: 56, guidance: 'Measure around the base of the neck just above the collarbone.' },
  { key: 'shoulderWidth', labelKey: 'm_shoulder_width', defaultLabel: 'Shoulder Width', zone: 'upper', minCm: 24, maxCm: 62, guidance: 'Measure across the back from left acromion bone to right acromion bone.' },
  { key: 'bustChest', labelKey: 'm_bust_chest', defaultLabel: 'Bust / Chest', zone: 'torso', minCm: 50, maxCm: 165, guidance: 'Measure horizontally around the fullest part of the bust or chest.' },
  { key: 'underbust', labelKey: 'm_underbust', defaultLabel: 'Underbust', zone: 'torso', minCm: 45, maxCm: 155, guidance: 'Measure snugly directly beneath the bust line.' },
  { key: 'waist', labelKey: 'm_waist', defaultLabel: 'Waist', zone: 'torso', minCm: 44, maxCm: 155, guidance: 'Measure around the narrowest natural waistline above the navel.' },
  { key: 'hip', labelKey: 'm_hip', defaultLabel: 'Hip', zone: 'torso', minCm: 54, maxCm: 175, guidance: 'Measure horizontally around the fullest seat/hip circumference.' },
  { key: 'backWidth', labelKey: 'm_back_width', defaultLabel: 'Back Width', zone: 'upper', minCm: 22, maxCm: 56, guidance: 'Measure horizontally across shoulder blades between armhole creases.' },
  { key: 'frontLength', labelKey: 'm_front_length', defaultLabel: 'Front Length', zone: 'torso', minCm: 24, maxCm: 62, guidance: 'Measure from shoulder-neck junction over bust apex down to waist.' },
  { key: 'backLength', labelKey: 'm_back_length', defaultLabel: 'Back Length', zone: 'torso', minCm: 24, maxCm: 62, guidance: 'Measure from C7 cervical vertebra down the spine to natural waist.' },
  { key: 'shoulderLength', labelKey: 'm_shoulder_length', defaultLabel: 'Shoulder Length', zone: 'upper', minCm: 8, maxCm: 24, guidance: 'Measure from side neck base to outer shoulder tip.' },
  { key: 'armholeDepth', labelKey: 'm_armhole_depth', defaultLabel: 'Armhole Depth', zone: 'upper', minCm: 12, maxCm: 34, guidance: 'Measure vertically from nape/shoulder line to underarm level.' },
  { key: 'sleeveLength', labelKey: 'm_sleeve_length', defaultLabel: 'Sleeve Length', zone: 'arm', minCm: 28, maxCm: 78, guidance: 'Measure from shoulder tip over slightly bent elbow to wrist bone.' },
  { key: 'upperArm', labelKey: 'm_upper_arm', defaultLabel: 'Upper Arm (Bicep)', zone: 'arm', minCm: 16, maxCm: 56, guidance: 'Measure around the fullest part of the relaxed upper arm.' },
  { key: 'elbow', labelKey: 'm_elbow', defaultLabel: 'Elbow', zone: 'arm', minCm: 15, maxCm: 46, guidance: 'Measure around the slightly bent elbow joint.' },
  { key: 'wrist', labelKey: 'm_wrist', defaultLabel: 'Wrist', zone: 'arm', minCm: 11, maxCm: 28, guidance: 'Measure snugly around the wrist bone.' },
  { key: 'thigh', labelKey: 'm_thigh', defaultLabel: 'Thigh', zone: 'lower', minCm: 30, maxCm: 95, guidance: 'Measure around the fullest upper thigh just below the gluteal fold.' },
  { key: 'knee', labelKey: 'm_knee', defaultLabel: 'Knee', zone: 'lower', minCm: 24, maxCm: 66, guidance: 'Measure around the middle of the kneecap with leg straight.' },
  { key: 'calf', labelKey: 'm_calf', defaultLabel: 'Calf', zone: 'lower', minCm: 22, maxCm: 62, guidance: 'Measure around the widest curve of the calf muscle.' },
  { key: 'ankle', labelKey: 'm_ankle', defaultLabel: 'Ankle / Leg Opening', zone: 'lower', minCm: 14, maxCm: 65, guidance: 'Measure around the ankle or desired trouser leg opening circumference.' },
  { key: 'inseam', labelKey: 'm_inseam', defaultLabel: 'Inseam', zone: 'lower', minCm: 40, maxCm: 105, guidance: 'Measure vertically along the inner leg from crotch to ankle/floor.' },
  { key: 'outseam', labelKey: 'm_outseam', defaultLabel: 'Outseam', zone: 'lower', minCm: 55, maxCm: 130, guidance: 'Measure along the outer leg from natural waist to ankle.' },
];

export const DEFAULT_MEASUREMENTS_CM: BodyMeasurements = {
  height: 170,
  neck: 37,
  shoulderWidth: 41,
  bustChest: 94,
  underbust: 80,
  waist: 74,
  hip: 99,
  backWidth: 36.5,
  frontLength: 43,
  backLength: 41,
  shoulderLength: 13.5,
  armholeDepth: 21.5,
  sleeveLength: 60,
  upperArm: 29,
  elbow: 25,
  wrist: 16.5,
  thigh: 56,
  knee: 37,
  calf: 35,
  ankle: 22.5,
  inseam: 78,
  outseam: 104,
};

export const SIZE_PRESETS_CM: Record<Exclude<SizeCode, 'CUSTOM'>, BodyMeasurements> = {
  XS: { ...DEFAULT_MEASUREMENTS_CM, height: 162, neck: 34, shoulderWidth: 37, bustChest: 82, underbust: 70, waist: 63, hip: 88, backWidth: 33, frontLength: 40, backLength: 38.5, shoulderLength: 12.2, armholeDepth: 19.5, sleeveLength: 57, upperArm: 25.5, elbow: 22.5, wrist: 15, thigh: 50, knee: 34, calf: 32, ankle: 20.5, inseam: 75, outseam: 99 },
  S: { ...DEFAULT_MEASUREMENTS_CM, height: 166, neck: 35.5, shoulderWidth: 39, bustChest: 88, underbust: 75, waist: 68, hip: 93, backWidth: 34.5, frontLength: 41.5, backLength: 39.8, shoulderLength: 12.8, armholeDepth: 20.5, sleeveLength: 58.5, upperArm: 27, elbow: 23.5, wrist: 15.8, thigh: 53, knee: 35.5, calf: 33.5, ankle: 21.5, inseam: 76.5, outseam: 101.5 },
  M: { ...DEFAULT_MEASUREMENTS_CM },
  L: { ...DEFAULT_MEASUREMENTS_CM, height: 174, neck: 38.5, shoulderWidth: 43, bustChest: 100, underbust: 86, waist: 80, hip: 105, backWidth: 38.5, frontLength: 44.5, backLength: 42.5, shoulderLength: 14.2, armholeDepth: 22.5, sleeveLength: 61.5, upperArm: 31, elbow: 26.5, wrist: 17.2, thigh: 59, knee: 38.5, calf: 36.5, ankle: 23.5, inseam: 79.5, outseam: 106.5 },
  XL: { ...DEFAULT_MEASUREMENTS_CM, height: 177, neck: 40.5, shoulderWidth: 45.5, bustChest: 108, underbust: 93, waist: 88, hip: 113, backWidth: 40.5, frontLength: 46, backLength: 44, shoulderLength: 14.8, armholeDepth: 23.8, sleeveLength: 63, upperArm: 33.5, elbow: 28, wrist: 18, thigh: 63, knee: 40.5, calf: 38.5, ankle: 24.5, inseam: 81, outseam: 109 },
  XXL: { ...DEFAULT_MEASUREMENTS_CM, height: 180, neck: 42.5, shoulderWidth: 48, bustChest: 116, underbust: 100, waist: 96, hip: 121, backWidth: 42.5, frontLength: 47.5, backLength: 45.5, shoulderLength: 15.5, armholeDepth: 25, sleeveLength: 64.5, upperArm: 36, elbow: 29.5, wrist: 18.8, thigh: 67, knee: 42.5, calf: 40.5, ankle: 25.5, inseam: 82, outseam: 111 },
};

export function fromCm(cmValue: number, unit: MeasurementUnit): number {
  if (!Number.isFinite(cmValue)) return 0;
  if (unit === 'mm') return Number((cmValue * 10).toFixed(1));
  if (unit === 'in') return Number((cmValue / 2.54).toFixed(2));
  return Number(cmValue.toFixed(1));
}

export function toCm(value: number, unit: MeasurementUnit): number {
  if (!Number.isFinite(value)) return 0;
  if (unit === 'mm') return Number((value / 10).toFixed(2));
  if (unit === 'in') return Number((value * 2.54).toFixed(2));
  return Number(value.toFixed(2));
}

export function validateMeasurements(m: BodyMeasurements): string[] {
  const warnings: string[] = [];
  for (const spec of MEASUREMENT_FIELDS) {
    const val = m[spec.key];
    if (typeof val !== 'number' || Number.isNaN(val)) {
      warnings.push(`${spec.defaultLabel} is missing.`);
    } else if (val < spec.minCm || val > spec.maxCm) {
      warnings.push(`${spec.defaultLabel} (${val} cm) is outside typical range (${spec.minCm}–${spec.maxCm} cm).`);
    }
  }
  if (m.underbust > m.bustChest + 2) {
    warnings.push('Underbust exceeds Bust / Chest measurement — please verify.');
  }
  if (m.outseam <= m.inseam + 12) {
    warnings.push('Outseam minus Inseam (rise) is unusually small (< 12 cm).');
  }
  if (m.wrist > m.upperArm) {
    warnings.push('Wrist circumference exceeds Upper Arm circumference.');
  }
  return warnings;
}

/**
 * Derives a complete BodyMeasurements block from ONLY the 4 core measurements:
 * 1. Shirt / Garment Length (የሸሚዝ ቁመት)
 * 2. Bust / Chest Circumference (ደረት / ጡት ዙሪያ)
 * 3. Waist Circumference (ወገብ ዙሪያ)
 * 4. Across Shoulder (አክሮስ ሾልደር)
 * using the master proportional formula (Chest/4, Chest/12, Chest/5, Waist/4+2, Chest/10 darts).
 */
export function deriveMeasurementsFromFourCore(
  shirtLengthCm: number,
  bustChestCm: number,
  waistCm: number,
  acrossShoulderCm: number,
  base: BodyMeasurements = DEFAULT_MEASUREMENTS_CM,
  hipCm?: number
): BodyMeasurements {
  const safeL = Math.max(5, Math.min(400, Number(shirtLengthCm) || 70));
  const safeC = Math.max(5, Math.min(350, Number(bustChestCm) || 94));
  const safeW = Math.max(5, Math.min(350, Number(waistCm) || 74));
  const safeS = Math.max(5, Math.min(180, Number(acrossShoulderCm) || 41));

  const neckW = safeC / 12;
  const halfShoulder = safeS / 2;
  const shoulderLen = Number(Math.hypot(Math.max(2, halfShoulder - neckW), 2).toFixed(2));
  const armholeDepth = Number((safeC / 4).toFixed(2));
  const backLength = Number(Math.max(14, Math.min(80, safeL <= 85 ? safeL * 0.58 : safeL * 0.4)).toFixed(1));
  const frontLength = Number((backLength + 2).toFixed(1));
  const hip = Number(
    (typeof hipCm === 'number' && Number.isFinite(hipCm) && hipCm > 0
      ? hipCm
      : base.hip > 0 && Math.abs(safeC - base.bustChest) < 12
        ? base.hip
        : Math.max(safeC + 4, safeW + 18)
    ).toFixed(1)
  );
  const upperArm = Number(Math.max(8, safeC * 0.31).toFixed(1));
  const elbow = Number((upperArm * 0.85).toFixed(1));
  const wrist = Number(Math.max(6, upperArm * 0.56).toFixed(1));
  const sleeveLength = Number(
    Math.max(14, Math.min(110, safeL <= 85 ? safeL * 0.85 : Math.min(74, safeC * 0.64))).toFixed(1)
  );

  return {
    ...base,
    bustChest: safeC,
    underbust: Number((safeC * 0.86).toFixed(1)),
    waist: safeW,
    hip,
    neck: Number((neckW * 4.8).toFixed(1)),
    shoulderWidth: safeS,
    backWidth: Number(((safeC / 5) * 2).toFixed(2)),
    shoulderLength: shoulderLen,
    armholeDepth,
    backLength,
    frontLength,
    upperArm,
    elbow,
    wrist,
    sleeveLength,
  };
}

/**
 * Derives complete BodyMeasurements from ONLY the 3 core skirt measurements:
 * 1. Skirt Length (የጉርድ ቁመት)
 * 2. Hip Circumference (ዳሌ ዙሪያ)
 * 3. Waist Circumference (ወገብ ዙሪያ)
 */
export function deriveMeasurementsFromThreeSkirtCore(
  skirtLengthCm: number,
  hipCm: number,
  waistCm: number,
  base: BodyMeasurements = DEFAULT_MEASUREMENTS_CM
): BodyMeasurements {
  const safeLen = Math.max(5, Math.min(350, Number(skirtLengthCm) || 62));
  const safeHip = Math.max(5, Math.min(350, Number(hipCm) || 98));
  const safeWaist = Math.max(5, Math.min(350, Number(waistCm) || 74));

  const thigh = Number((safeHip * 0.56).toFixed(1));
  const knee = Number((thigh * 0.66).toFixed(1));
  const calf = Number((knee * 0.94).toFixed(1));
  const ankle = Number((calf * 0.64).toFixed(1));
  const outseam = Number(Math.max(25, Math.min(240, safeLen + Math.max(18, safeHip * 0.36))).toFixed(1));
  const inseam = Number(Math.max(18, outseam - Math.max(12, safeHip * 0.26)).toFixed(1));

  return {
    ...base,
    waist: safeWaist,
    hip: safeHip,
    thigh,
    knee,
    calf,
    ankle,
    outseam,
    inseam,
  };
}

/**
 * Derives complete BodyMeasurements from ONLY the 4 core trouser measurements:
 * 1. Trouser Length (የሱሪ ቁመት)
 * 2. Waist Circumference (ወገብ ዙሪያ)
 * 3. Hip Circumference (ዳሌ ዙሪያ)
 * 4. Leg Opening (የእግር ማስገብያ / ቁርጭምጭሚት ዙሪያ)
 */
export function deriveMeasurementsFromFourTrouserCore(
  trouserLengthCm: number,
  waistCm: number,
  hipCm: number,
  legOpeningCm: number,
  base: BodyMeasurements = DEFAULT_MEASUREMENTS_CM
): BodyMeasurements {
  const safeLen = Math.max(5, Math.min(350, Number(trouserLengthCm) || 102));
  const safeWaist = Math.max(5, Math.min(350, Number(waistCm) || 74));
  const safeHip = Math.max(5, Math.min(350, Number(hipCm) || 98));
  const safeOpening = Math.max(5, Math.min(250, Number(legOpeningCm) || 36));

  const crotchDepth = Number((safeHip / 4).toFixed(1));
  const inseam = Number(Math.max(10, safeLen - crotchDepth).toFixed(1));
  const thigh = Number((safeHip * 0.58).toFixed(1));
  const knee = Number(Math.max(safeOpening + 2, safeHip * 0.42).toFixed(1));
  const calf = Number(Math.max(safeOpening + 1, knee * 0.9).toFixed(1));

  return {
    ...base,
    waist: safeWaist,
    hip: safeHip,
    thigh,
    knee,
    calf,
    ankle: safeOpening,
    outseam: safeLen,
    inseam,
  };
}


