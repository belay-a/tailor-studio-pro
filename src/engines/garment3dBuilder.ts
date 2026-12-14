import * as THREE from 'three';
import type {
  BodyMeasurements,
  FabricItem,
  PatternParameters,
  PatternPiece2D,
} from '../types/tailor';

export type AvatarGender = 'female' | 'male';
export type StudioPoseMode = 'lookbook' | 'fitting' | 'runway';
export type StudioOutfitMode = 'lookbook' | 'pattern';

export interface HumanAvatarOptions {
  gender: AvatarGender;
  skinToneHex: string;
  outfitMode?: StudioOutfitMode;
  tactileRelief?: boolean;
}

export interface BodyFrame {
  gender: AvatarGender;
  statureScale: number;
  headScale: number;
  totalHeightM: number;
  crotchY: number;
  hipY: number;
  waistY: number;
  chestY: number;
  shoulderY: number;
  neckBaseY: number;
  neckTopY: number;
  headCenterY: number;
  footH: number;
  hipRx: number;
  hipRz: number;
  waistRx: number;
  waistRz: number;
  chestRx: number;
  chestRz: number;
  neckR: number;
  shoulderHalf: number;
  legTopX: number;
  ankleX: number;
  thighR: number;
  kneeR: number;
  calfR: number;
  ankleR: number;
  upperArmR: number;
  elbowR: number;
  wristR: number;
  armLen: number;
}

export interface RiggedSceneHandle {
  group: THREE.Group;
  skeleton: THREE.Skeleton;
  bones: Record<string, THREE.Bone>;
  bodyFrame: BodyFrame;
  applyPose: (mode: StudioPoseMode, elapsedSec: number) => void;
  updateClothPhysics: (
    deltaSec: number,
    mode: StudioPoseMode,
    elapsedSec: number,
    breezeEnabled: boolean
  ) => void;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const span = edge1 - edge0;
  if (Math.abs(span) < 1e-6) return x >= edge0 ? 1 : 0;
  const t = clamp((x - edge0) / span, 0, 1);
  return t * t * (3 - 2 * t);
}

function catmullInterp(vals: number[], ys: number[], y: number): number {
  if (y <= ys[0]) return vals[0];
  const n = ys.length;
  if (y >= ys[n - 1]) return vals[n - 1];
  let idx = 0;
  for (let i = 0; i < n - 1; i++) {
    if (y >= ys[i] && y <= ys[i + 1]) {
      idx = i;
      break;
    }
  }
  const t = (y - ys[idx]) / Math.max(1e-6, ys[idx + 1] - ys[idx]);
  const p0 = vals[Math.max(0, idx - 1)];
  const p1 = vals[idx];
  const p2 = vals[idx + 1];
  const p3 = vals[Math.min(n - 1, idx + 2)];
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

/**
 * Monotone piecewise cubic Hermite interpolation (Fritsch-Carlson PCHIP).
 * Guarantees C1 smoothness without overshoot bulges or horizontal shelf plateaus.
 */
export function pchipInterp(vals: number[], ys: number[], y: number): number {
  const n = ys.length;
  if (n === 0) return 0;
  if (n === 1) return vals[0];

  const asc = ys[n - 1] >= ys[0];
  const xs = asc ? ys : [...ys].reverse();
  const vs = asc ? vals : [...vals].reverse();

  if (y <= xs[0]) return vs[0];
  if (y >= xs[n - 1]) return vs[n - 1];
  if (n === 2) {
    const t = (y - xs[0]) / Math.max(1e-6, xs[1] - xs[0]);
    return THREE.MathUtils.lerp(vs[0], vs[1], t);
  }

  const h: number[] = new Array(n - 1);
  const d: number[] = new Array(n - 1);
  for (let i = 0; i < n - 1; i++) {
    h[i] = Math.max(1e-6, xs[i + 1] - xs[i]);
    d[i] = (vs[i + 1] - vs[i]) / h[i];
  }

  const m: number[] = new Array(n);
  for (let i = 1; i < n - 1; i++) {
    if (d[i - 1] === 0 || d[i] === 0 || d[i - 1] * d[i] < 0) {
      m[i] = 0;
    } else {
      const w1 = 2 * h[i] + h[i - 1];
      const w2 = h[i] + 2 * h[i - 1];
      m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]);
    }
  }

  let m0 = ((2 * h[0] + h[1]) * d[0] - h[0] * d[1]) / Math.max(1e-6, h[0] + h[1]);
  if (m0 * d[0] <= 0) m0 = 0;
  else if (d[0] * d[1] <= 0 && Math.abs(m0) > 3 * Math.abs(d[0])) m0 = 3 * d[0];
  m[0] = m0;

  let mn = ((2 * h[n - 2] + h[n - 3]) * d[n - 2] - h[n - 2] * d[n - 3]) / Math.max(1e-6, h[n - 2] + h[n - 3]);
  if (mn * d[n - 2] <= 0) mn = 0;
  else if (d[n - 2] * d[n - 3] <= 0 && Math.abs(mn) > 3 * Math.abs(d[n - 2])) mn = 3 * d[n - 2];
  m[n - 1] = mn;

  let idx = 0;
  for (let i = 0; i < n - 1; i++) {
    if (y >= xs[i] && y <= xs[i + 1]) {
      idx = i;
      break;
    }
  }

  const segH = h[idx];
  const t = (y - xs[idx]) / segH;
  const t2 = t * t;
  const t3 = t2 * t;
  const h00 = 2 * t3 - 3 * t2 + 1;
  const h10 = t3 - 2 * t2 + t;
  const h01 = -2 * t3 + 3 * t2;
  const h11 = t3 - t2;

  return h00 * vs[idx] + h10 * segH * m[idx] + h01 * vs[idx + 1] + h11 * segH * m[idx + 1];
}

function evalProfileClearance(nodes: Array<[number, number]>, y: number): number {
  const sorted = [...nodes].sort((a, b) => a[0] - b[0]);
  const ys: number[] = [];
  const vs: number[] = [];
  for (const [ny, nv] of sorted) {
    if (ys.length === 0 || ny > ys[ys.length - 1] + 0.008) {
      ys.push(ny);
      vs.push(nv);
    }
  }
  return pchipInterp(vs, ys, y);
}

// Average vertex normals across closed cylindrical seam (ix = 0 and ix = rSegs) so zero vertical crease
function smoothCylindricalSeamNormals(geo: THREE.BufferGeometry, rSegs: number, hSegs: number) {
  const norm = geo.attributes.normal;
  if (!norm) return;
  for (let iy = 0; iy <= hSegs; iy++) {
    const a = iy * (rSegs + 1);
    const b = a + rSegs;
    const nx = norm.getX(a) + norm.getX(b);
    const ny = norm.getY(a) + norm.getY(b);
    const nz = norm.getZ(a) + norm.getZ(b);
    const len = Math.hypot(nx, ny, nz) || 1;
    norm.setXYZ(a, nx / len, ny / len, nz / len);
    norm.setXYZ(b, nx / len, ny / len, nz / len);
  }
  norm.needsUpdate = true;
}

export function computeBodyFrame(m: BodyMeasurements, gender: AvatarGender): BodyFrame {
  const isFemale = gender === 'female';
  const legH = clamp((m.inseam || 77) / 100, 0.36, 1.12);
  const torsoH = clamp(((m.backLength || 41) + 21) / 100, 0.32, 0.95);
  const statureScale = clamp((legH + torsoH) / 1.39, 0.56, 1.32);
  const headScale =
    statureScale < 0.88
      ? clamp(statureScale * 1.12, 0.72, 0.96)
      : clamp(0.95 + (statureScale - 0.88) * 0.2, 0.95, 1.08);
  const footH = clamp(0.072 * statureScale, 0.044, 0.09);

  const crotchY = footH + legH - 0.04 * statureScale;
  const hipY = crotchY + 0.085 * statureScale;
  const waistY = crotchY + torsoH * 0.43;
  const chestY = crotchY + torsoH * 0.74;
  const shoulderY = crotchY + torsoH * 0.95;
  const neckBaseY = crotchY + torsoH * 1.02;
  const neckTopY = neckBaseY + 0.088 * headScale;
  const headCenterY = neckTopY + 0.095 * headScale;
  const totalHeightM = headCenterY + (isFemale ? 0.094 : 0.1) * 1.22 * headScale;

  const bustCircM = clamp(m.bustChest || (isFemale ? 88 : 98), 36, 220) / 100;
  const waistCircM = clamp(m.waist || (isFemale ? 68 : 82), 30, 210) / 100;
  const hipCircM = clamp(m.hip || (isFemale ? 94 : 98), 40, 230) / 100;
  const neckCircM = clamp(m.neck || (isFemale ? 34 : 39), 20, 66) / 100;

  const rFromCirc = (c: number) => c / (2 * Math.PI);
  const hipR = rFromCirc(hipCircM);
  const waistR = rFromCirc(waistCircM);
  const chestR = rFromCirc(bustCircM);
  const neckR = clamp(rFromCirc(neckCircM), 0.03, 0.095);

  const hipRx = hipR * (isFemale ? 1.15 : 1.11);
  const hipRz = hipR * (isFemale ? 0.87 : 0.84);
  const waistRx = waistR * (isFemale ? 1.13 : 1.15);
  const waistRz = waistR * (isFemale ? 0.84 : 0.85);
  const chestRx = chestR * (isFemale ? 1.11 : 1.18);
  const chestRz = chestR * (isFemale ? 0.88 : 0.84);

  const baseShoulderHalf = clamp((m.shoulderWidth || (isFemale ? 38 : 44)) / 200, 0.11, 0.38);
  const shoulderHalf = Math.max(
    isFemale ? baseShoulderHalf * 0.96 : baseShoulderHalf,
    chestRx * 1.08
  );

  const thighR = clamp(rFromCirc((m.thigh || hipCircM * 56) / 100), 0.038, 0.175);
  const kneeR = clamp(rFromCirc((m.knee || 36) / 100), 0.028, 0.115);
  const calfR = clamp(rFromCirc((m.calf || 35) / 100), 0.028, 0.115);
  const ankleR = clamp(
    rFromCirc(clamp(m.ankle || 21.5, 13, 34) / 100),
    0.021,
    0.056
  );

  const legTopX = Math.max(thighR * 0.98, hipRx * 0.48);
  const ankleX = Math.max(ankleR * 2.1, (isFemale ? 0.082 : 0.098) * statureScale);

  const upperArmR = clamp(
    rFromCirc((m.upperArm || (isFemale ? 26 : 30)) / 100),
    0.022,
    0.095
  );
  const elbowR = upperArmR * 0.82;
  const wristR = clamp(
    rFromCirc((m.wrist || (isFemale ? 15.5 : 17.5)) / 100),
    0.015,
    0.05
  );
  const armLen = clamp((m.sleeveLength || 58) / 100, 0.28, 0.88);

  return {
    gender,
    statureScale,
    headScale,
    totalHeightM,
    crotchY,
    hipY,
    waistY,
    chestY,
    shoulderY,
    neckBaseY,
    neckTopY,
    headCenterY,
    footH,
    hipRx,
    hipRz,
    waistRx,
    waistRz,
    chestRx,
    chestRz,
    neckR,
    shoulderHalf,
    legTopX,
    ankleX,
    thighR,
    kneeR,
    calfR,
    ankleR,
    upperArmR,
    elbowR,
    wristR,
    armLen,
  };
}

export function getTorsoPoint(
  y: number,
  theta: number,
  bf: BodyFrame,
  radialAddCm = 0,
  forDrapedGarment = false
): THREE.Vector3 {
  const ys = [
    bf.crotchY - 0.02,
    bf.hipY,
    bf.waistY,
    THREE.MathUtils.lerp(bf.waistY, bf.chestY, 0.55),
    bf.chestY,
    bf.shoulderY,
    bf.neckBaseY,
    bf.neckTopY,
  ];

  const isFemale = bf.gender === 'female';
  const rxs = [
    forDrapedGarment ? bf.hipRx : bf.hipRx * 0.56,
    bf.hipRx,
    bf.waistRx,
    THREE.MathUtils.lerp(bf.waistRx, bf.chestRx, 0.58),
    bf.chestRx,
    bf.shoulderHalf * 0.96,
    bf.neckR * 1.15,
    bf.neckR * 0.94,
  ];
  const rzs = [
    forDrapedGarment ? bf.hipRz : bf.hipRz * 0.48,
    bf.hipRz,
    bf.waistRz,
    THREE.MathUtils.lerp(bf.waistRz, bf.chestRz, 0.58),
    bf.chestRz,
    bf.chestRz * 0.78,
    bf.neckR * 1.04,
    bf.neckR * 0.92,
  ];

  const extraM = radialAddCm / 100;
  const rx = Math.max(0.02, pchipInterp(rxs, ys, y) + extraM);
  const rz = Math.max(0.02, pchipInterp(rzs, ys, y) + extraM * 0.92);

  const lumbarCurve = Math.sin(smoothstep(bf.hipY, bf.shoulderY, y) * Math.PI) * 0.012;
  const neckForward = smoothstep(bf.shoulderY, bf.neckTopY, y) * 0.012;

  const cosT = Math.cos(theta);
  const sinT = Math.sin(theta);

  const skinTightness = 1 - clamp(radialAddCm / 6, 0, 0.8);
  let zBump = 0;

  // C-infinity smooth dual-lobe contours (ZERO center-front / center-back vertical crease!)
  if (sinT > 0) {
    const chestBand = Math.exp(-Math.pow((y - bf.chestY) / 0.075, 2));
    const twinPeak =
      Math.exp(-Math.pow((cosT - 0.42) / 0.34, 2)) +
      Math.exp(-Math.pow((cosT + 0.42) / 0.34, 2));
    const singleShelf = Math.pow(sinT, 1.4);
    zBump +=
      (isFemale ? 0.018 * twinPeak + 0.008 * singleShelf : 0.012 * twinPeak) *
      chestBand *
      skinTightness;
  } else {
    const gluteBand = Math.exp(-Math.pow((y - (bf.hipY - 0.02)) / 0.085, 2));
    const twinGlute =
      Math.exp(-Math.pow((cosT - 0.40) / 0.38, 2)) +
      Math.exp(-Math.pow((cosT + 0.40) / 0.38, 2));
    zBump -= (isFemale ? 0.020 : 0.014) * twinGlute * gluteBand * skinTightness;
  }

  return new THREE.Vector3(cosT * rx, y, sinT * rz + zBump + lumbarCurve + neckForward);
}

function getLegCenterX(y: number, side: number, bf: BodyFrame): number {
  const t = smoothstep(bf.footH, bf.crotchY, y);
  return side * THREE.MathUtils.lerp(bf.ankleX, bf.legTopX, Math.pow(t, 0.85));
}

function getLegRadiusAt(y: number, bf: BodyFrame): { rx: number; rz: number } {
  const kneeY = bf.footH + (bf.crotchY - bf.footH) * 0.51;
  const calfY = bf.footH + (bf.crotchY - bf.footH) * 0.31;
  const upperThighY = bf.crotchY - 0.05;
  const ys = [
    bf.footH,
    bf.footH + 0.07,
    calfY,
    kneeY,
    THREE.MathUtils.lerp(kneeY, bf.crotchY, 0.5),
    upperThighY,
    bf.crotchY + 0.04,
  ];
  const rs = [
    bf.ankleR,
    bf.ankleR * 1.05,
    bf.calfR,
    bf.kneeR,
    THREE.MathUtils.lerp(bf.kneeR, bf.thighR, 0.58),
    bf.thighR,
    bf.thighR * 1.03,
  ];
  const r = Math.max(0.028, catmullInterp(rs, ys, y));
  return { rx: r * 0.96, rz: r * 1.05 };
}

function createHumanSkeleton(bf: BodyFrame): {
  rootBone: THREE.Bone;
  skeleton: THREE.Skeleton;
  bones: Record<string, THREE.Bone>;
} {
  const Hips = new THREE.Bone();
  Hips.name = 'Hips';
  Hips.position.set(0, bf.crotchY, 0);

  const Spine = new THREE.Bone();
  Spine.name = 'Spine';
  Spine.position.set(0, bf.waistY - bf.crotchY, 0);
  Hips.add(Spine);

  const Chest = new THREE.Bone();
  Chest.name = 'Chest';
  Chest.position.set(0, bf.chestY - bf.waistY, 0);
  Spine.add(Chest);

  const NeckHead = new THREE.Bone();
  NeckHead.name = 'NeckHead';
  NeckHead.position.set(0, bf.neckBaseY - bf.chestY, 0);
  Chest.add(NeckHead);

  const LUpperArm = new THREE.Bone();
  LUpperArm.name = 'LUpperArm';
  LUpperArm.position.set(bf.shoulderHalf, bf.shoulderY - bf.chestY, -0.008);
  Chest.add(LUpperArm);

  const LForearm = new THREE.Bone();
  LForearm.name = 'LForearm';
  LForearm.position.set(0, -bf.armLen * 0.5, 0);
  LUpperArm.add(LForearm);

  const LHand = new THREE.Bone();
  LHand.name = 'LHand';
  LHand.position.set(0, -bf.armLen * 0.5, 0);
  LForearm.add(LHand);

  const RUpperArm = new THREE.Bone();
  RUpperArm.name = 'RUpperArm';
  RUpperArm.position.set(-bf.shoulderHalf, bf.shoulderY - bf.chestY, -0.008);
  Chest.add(RUpperArm);

  const RForearm = new THREE.Bone();
  RForearm.name = 'RForearm';
  RForearm.position.set(0, -bf.armLen * 0.5, 0);
  RUpperArm.add(RForearm);

  const RHand = new THREE.Bone();
  RHand.name = 'RHand';
  RHand.position.set(0, -bf.armLen * 0.5, 0);
  RForearm.add(RHand);

  const legSpan = bf.crotchY - bf.footH;
  const LThigh = new THREE.Bone();
  LThigh.name = 'LThigh';
  LThigh.position.set(bf.legTopX, 0, 0);
  Hips.add(LThigh);

  const LShin = new THREE.Bone();
  LShin.name = 'LShin';
  LShin.position.set(bf.ankleX - bf.legTopX, -legSpan * 0.49, 0);
  LThigh.add(LShin);

  const LFoot = new THREE.Bone();
  LFoot.name = 'LFoot';
  LFoot.position.set(0, -legSpan * 0.51, 0);
  LShin.add(LFoot);

  const RThigh = new THREE.Bone();
  RThigh.name = 'RThigh';
  RThigh.position.set(-bf.legTopX, 0, 0);
  Hips.add(RThigh);

  const RShin = new THREE.Bone();
  RShin.name = 'RShin';
  RShin.position.set(-(bf.ankleX - bf.legTopX), -legSpan * 0.49, 0);
  RThigh.add(RShin);

  const RFoot = new THREE.Bone();
  RFoot.name = 'RFoot';
  RFoot.position.set(0, -legSpan * 0.51, 0);
  RShin.add(RFoot);

  const boneList = [
    Hips,
    Spine,
    Chest,
    NeckHead,
    LUpperArm,
    LForearm,
    LHand,
    RUpperArm,
    RForearm,
    RHand,
    LThigh,
    LShin,
    LFoot,
    RThigh,
    RShin,
    RFoot,
  ];
  const bones: Record<string, THREE.Bone> = {};
  for (const b of boneList) bones[b.name] = b;

  Hips.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(boneList);
  return { rootBone: Hips, skeleton, bones };
}

function attachRigidSkinWeights(geo: THREE.BufferGeometry, boneIdx: number) {
  const count = geo.attributes.position.count;
  const si = new Uint16Array(count * 4);
  const sw = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    si[i * 4] = boneIdx;
    sw[i * 4] = 1;
  }
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
}

function attachTorsoSkinWeights(geo: THREE.BufferGeometry, bf: BodyFrame) {
  const pos = geo.attributes.position;
  const count = pos.count;
  const si = new Uint16Array(count * 4);
  const sw = new Float32Array(count * 4);

  for (let i = 0; i < count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);

    let b0 = 0;
    let w0 = 1;
    let b1 = 0;
    let w1 = 0;

    if (y >= bf.neckBaseY - 0.02) {
      const t = smoothstep(bf.neckBaseY - 0.02, bf.neckTopY, y);
      b0 = 2;
      b1 = 3;
      w0 = 1 - t;
      w1 = t;
    } else if (y >= bf.chestY) {
      const t = smoothstep(bf.chestY, bf.neckBaseY, y);
      b0 = 2;
      b1 = 3;
      w0 = 1 - t * 0.25;
      w1 = t * 0.25;
    } else if (y >= bf.waistY) {
      const t = smoothstep(bf.waistY, bf.chestY, y);
      b0 = 1;
      b1 = 2;
      w0 = 1 - t;
      w1 = t;
    } else if (y >= bf.crotchY) {
      const t = smoothstep(bf.crotchY, bf.waistY, y);
      b0 = 0;
      b1 = 1;
      w0 = 1 - t;
      w1 = t;
    } else {
      const belowT = smoothstep(bf.crotchY, bf.footH, y);
      const legBlend = clamp(belowT * 0.65, 0, 0.65);
      const thighIdx = x >= 0 ? 10 : 13;
      const sideFactor = clamp(Math.abs(x) / Math.max(0.06, bf.hipRx * 0.7), 0, 1);
      b0 = 0;
      b1 = thighIdx;
      w1 = legBlend * sideFactor;
      w0 = 1 - w1;
    }

    si[i * 4] = b0;
    si[i * 4 + 1] = b1;
    sw[i * 4] = w0;
    sw[i * 4 + 1] = w1;
  }

  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
}

function attachArmSkinWeights(geo: THREE.BufferGeometry, side: number, bf: BodyFrame) {
  const pos = geo.attributes.position;
  const count = pos.count;
  const si = new Uint16Array(count * 4);
  const sw = new Float32Array(count * 4);

  const upperIdx = side > 0 ? 4 : 7;
  const foreIdx = side > 0 ? 5 : 8;
  const handIdx = side > 0 ? 6 : 9;

  const shoulderY = bf.shoulderY;
  const elbowY = shoulderY - bf.armLen * 0.5;
  const wristY = shoulderY - bf.armLen;

  for (let i = 0; i < count; i++) {
    const y = pos.getY(i);
    let b0 = upperIdx;
    let b1 = foreIdx;
    let w0 = 1;
    let w1 = 0;

    if (y > shoulderY - 0.025) {
      const t = smoothstep(shoulderY + 0.02, shoulderY - 0.04, y);
      b0 = 2;
      b1 = upperIdx;
      w0 = 1 - t;
      w1 = t;
    } else if (y > elbowY - 0.05) {
      const t = smoothstep(elbowY + 0.05, elbowY - 0.05, y);
      b0 = upperIdx;
      b1 = foreIdx;
      w0 = 1 - t;
      w1 = t;
    } else {
      const t = smoothstep(wristY + 0.03, wristY - 0.02, y);
      b0 = foreIdx;
      b1 = handIdx;
      w0 = 1 - t;
      w1 = t;
    }

    si[i * 4] = b0;
    si[i * 4 + 1] = b1;
    sw[i * 4] = w0;
    sw[i * 4 + 1] = w1;
  }

  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
}

function attachLegSkinWeights(
  geo: THREE.BufferGeometry,
  side: number,
  bf: BodyFrame,
  includeFoot = true
) {
  const pos = geo.attributes.position;
  const count = pos.count;
  const si = new Uint16Array(count * 4);
  const sw = new Float32Array(count * 4);

  const thighIdx = side > 0 ? 10 : 13;
  const shinIdx = side > 0 ? 11 : 14;
  const footIdx = side > 0 ? 12 : 15;

  const kneeY = bf.footH + (bf.crotchY - bf.footH) * 0.51;

  for (let i = 0; i < count; i++) {
    const y = pos.getY(i);
    let b0 = thighIdx;
    let b1 = shinIdx;
    let w0 = 1;
    let w1 = 0;

    if (y > bf.crotchY - 0.04) {
      const t = smoothstep(bf.hipY, bf.crotchY - 0.04, y);
      b0 = 0;
      b1 = thighIdx;
      w0 = 1 - t;
      w1 = t;
    } else if (!includeFoot || y > bf.footH + 0.045) {
      const t = smoothstep(kneeY + 0.065, kneeY - 0.065, y);
      b0 = thighIdx;
      b1 = shinIdx;
      w0 = 1 - t;
      w1 = t;
    } else {
      const t = smoothstep(bf.footH + 0.045, bf.footH, y);
      b0 = shinIdx;
      b1 = footIdx;
      w0 = 1 - t;
      w1 = t;
    }

    si[i * 4] = b0;
    si[i * 4 + 1] = b1;
    sw[i * 4] = w0;
    sw[i * 4 + 1] = w1;
  }

  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
}

function makeSkinnedMesh(
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  skeleton: THREE.Skeleton,
  castShadow = true
): THREE.SkinnedMesh {
  const sm = new THREE.SkinnedMesh(geo, mat);
  sm.castShadow = castShadow;
  sm.receiveShadow = true;
  sm.frustumCulled = false;
  sm.bind(skeleton);
  return sm;
}

export interface FabricPBRMaps {
  map: THREE.Texture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
  normalScale: THREE.Vector2;
  baseRoughness: number;
  sheen: number;
}

function hash2d(ix: number, iy: number): number {
  const n = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function tileableValueNoise(x: number, y: number, period: number): number {
  const fx = ((x % period) + period) % period;
  const fy = ((y % period) + period) % period;
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const x1 = (x0 + 1) % period;
  const y1 = (y0 + 1) % period;
  const tx = fx - x0;
  const ty = fy - y0;
  const ux = tx * tx * (3 - 2 * tx);
  const uy = ty * ty * (3 - 2 * ty);
  const a = hash2d(x0, y0);
  const b = hash2d(x1, y0);
  const c = hash2d(x0, y1);
  const d = hash2d(x1, y1);
  return THREE.MathUtils.lerp(THREE.MathUtils.lerp(a, b, ux), THREE.MathUtils.lerp(c, d, ux), uy);
}

function synthesizeNormalAndRoughnessFromHeight(
  height: Float32Array,
  size: number,
  normalStrength: number,
  baseRoughness: number,
  roughSpan: number,
  wrapModeT: THREE.Wrapping,
  repeatCount: number,
  maxAniso: number,
  extraSmoothMask?: Float32Array,
  minRoughness = 0.42
): { normalMap: THREE.DataTexture; roughnessMap: THREE.DataTexture } {
  const normalBytes = new Uint8Array(size * size * 4);
  const roughBytes = new Uint8Array(size * size * 4);
  const wrapS = (v: number) => (v + size) % size;
  const wrapT = (v: number) =>
    wrapModeT === THREE.RepeatWrapping ? (v + size) % size : Math.max(0, Math.min(size - 1, v));

  for (let y = 0; y < size; y++) {
    const ym1 = wrapT(y - 1);
    const yp1 = wrapT(y + 1);
    for (let x = 0; x < size; x++) {
      const xm1 = wrapS(x - 1);
      const xp1 = wrapS(x + 1);

      const tl = height[ym1 * size + xm1];
      const tc = height[ym1 * size + x];
      const tr = height[ym1 * size + xp1];
      const ml = height[y * size + xm1];
      const hc = height[y * size + x];
      const mr = height[y * size + xp1];
      const bl = height[yp1 * size + xm1];
      const bc = height[yp1 * size + x];
      const br = height[yp1 * size + xp1];

      // Wrapped 3x3 Sobel derivatives in (U, V) space (row y ascends with +V)
      const dhdu = (tr + 2 * mr + br - (tl + 2 * ml + bl)) * 0.25;
      const dhdv = (bl + 2 * bc + br - (tl + 2 * tc + tr)) * 0.25;

      const nx = -dhdu * normalStrength;
      const ny = -dhdv * normalStrength;
      const nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);

      const idx4 = (y * size + x) * 4;
      normalBytes[idx4] = clamp(Math.round((nx * invLen * 0.5 + 0.5) * 255), 0, 255);
      normalBytes[idx4 + 1] = clamp(Math.round((ny * invLen * 0.5 + 0.5) * 255), 0, 255);
      normalBytes[idx4 + 2] = clamp(Math.round((nz * invLen * 0.5 + 0.5) * 255), 0, 255);
      normalBytes[idx4 + 3] = 255;

      const smoothAdj = extraSmoothMask ? extraSmoothMask[y * size + x] : 0;
      const rVal = clamp(baseRoughness - (hc - 0.5) * roughSpan - smoothAdj, minRoughness, 0.98);
      const rByte = Math.round(rVal * 255);
      roughBytes[idx4] = rByte;
      roughBytes[idx4 + 1] = rByte;
      roughBytes[idx4 + 2] = rByte;
      roughBytes[idx4 + 3] = 255;
    }
  }

  const normalMap = new THREE.DataTexture(normalBytes, size, size, THREE.RGBAFormat);
  normalMap.colorSpace = THREE.NoColorSpace;
  normalMap.wrapS = THREE.RepeatWrapping;
  normalMap.wrapT = wrapModeT;
  normalMap.repeat.set(repeatCount, repeatCount);
  normalMap.generateMipmaps = true;
  normalMap.minFilter = THREE.LinearMipmapLinearFilter;
  normalMap.magFilter = THREE.LinearFilter;
  normalMap.anisotropy = maxAniso;
  normalMap.needsUpdate = true;

  const roughnessMap = new THREE.DataTexture(roughBytes, size, size, THREE.RGBAFormat);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = wrapModeT;
  roughnessMap.repeat.set(repeatCount, repeatCount);
  roughnessMap.generateMipmaps = true;
  roughnessMap.minFilter = THREE.LinearMipmapLinearFilter;
  roughnessMap.magFilter = THREE.LinearFilter;
  roughnessMap.anisotropy = maxAniso;
  roughnessMap.needsUpdate = true;

  return { normalMap, roughnessMap };
}

export interface FabricMaterialProfile {
  isDenim: boolean;
  isLinen: boolean;
  isSilk: boolean;
  isSatin: boolean;
  isVelvet: boolean;
  isWool: boolean;
  isKnit: boolean;
  isLace: boolean;
  repeat: number;
  baseRoughness: number;
  roughSpan: number;
  minRoughness: number;
  normalStrength: number;
  normalScaleVal: number;
  sheen: number;
  sheenRoughness: number;
  envMapIntensity: number;
}

export function getFabricMaterialProfile(category: string): FabricMaterialProfile {
  const lower = (category || '').toLowerCase();
  const isDenim = lower.includes('denim') || lower.includes('twill');
  const isLinen = lower.includes('linen');
  const isSatin = lower.includes('satin') || lower.includes('charmeuse');
  const isSilk = lower.includes('silk') && !isSatin;
  const isVelvet = lower.includes('velvet') || lower.includes('velour');
  const isWool = lower.includes('wool') || lower.includes('tweed') || lower.includes('flannel');
  const isKnit = lower.includes('knit') || lower.includes('jersey');
  const isLace = lower.includes('lace');

  const repeat = isSilk ? 14 : isSatin ? 12 : 8;
  const baseRoughness = isSatin
    ? 0.56
    : isSilk
      ? 0.68
      : isVelvet
        ? 0.88
        : isWool
          ? 0.90
          : isDenim
            ? 0.86
            : 0.89;
  const roughSpan = isSatin || isSilk ? 0.12 : 0.14;
  const minRoughness = isSatin ? 0.46 : isSilk ? 0.56 : 0.70;
  const normalStrength = isSatin
    ? 1.05
    : isSilk
      ? 1.35
      : isVelvet
        ? 1.8
        : isLace
          ? 3.2
          : isDenim || isLinen
            ? 2.6
            : 1.5;
  const normalScaleVal = isSatin
    ? 0.28
    : isSilk
      ? 0.34
      : isVelvet
        ? 0.48
        : isLace
          ? 0.88
          : isDenim || isLinen
            ? 0.72
            : 0.36;
  const sheen = isVelvet ? 0.90 : isSatin ? 0.68 : isSilk ? 0.58 : isWool ? 0.18 : 0.10;
  const sheenRoughness = isSatin ? 0.46 : isSilk ? 0.52 : isVelvet ? 0.56 : 0.70;
  const envMapIntensity = isSatin ? 0.20 : isSilk ? 0.16 : isVelvet ? 0.12 : 0.15;

  return {
    isDenim,
    isLinen,
    isSilk,
    isSatin,
    isVelvet,
    isWool,
    isKnit,
    isLace,
    repeat,
    baseRoughness,
    roughSpan,
    minRoughness,
    normalStrength,
    normalScaleVal,
    sheen,
    sheenRoughness,
    envMapIntensity,
  };
}

export function createFabricPBRMaps(
  category: string,
  hexColor: string,
  renderer: THREE.WebGLRenderer
): FabricPBRMaps {
  const size = 512;
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const base = new THREE.Color(hexColor || '#17181d');
  const baseR = Math.round(base.r * 255);
  const baseG = Math.round(base.g * 255);
  const baseB = Math.round(base.b * 255);

  const prof = getFabricMaterialProfile(category);
  const {
    isDenim,
    isLinen,
    isVelvet,
    isWool,
    isKnit,
    isLace,
    repeat,
    baseRoughness,
    roughSpan,
    minRoughness,
    normalStrength,
    normalScaleVal,
    sheen,
  } = prof;
  const isLustrousWeave = prof.isSilk || prof.isSatin;

  const height = new Float32Array(size * size);
  const albedoBytes = new Uint8Array(size * size * 4);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let h = 0.5;
      let shade = 0;
      let weftBlend = 0;

      const microGrain = (tileableValueNoise(x * 0.25, y * 0.25, 128) - 0.5) * 0.045;

      if (isDenim) {
        // 3x1 diagonal twill ridges with power-of-2 period dividing 512 seamlessly
        const diag = ((x + y * 2) % 16 + 16) % 16;
        const ridge = Math.sin((diag / 16) * Math.PI * 2);
        const yarnCross = Math.sin(((x % 8) / 8) * Math.PI);
        const slub = (tileableValueNoise(x * 0.0625, y * 0.125, 64) - 0.5) * 0.08;
        h = clamp(0.5 + ridge * 0.20 + yarnCross * 0.09 + slub + microGrain, 0.08, 0.94);
        weftBlend = diag >= 11 ? 0.16 : 0;
        shade = (h - 0.5) * 24;
      } else if (isLinen) {
        // Organic plain weave with power-of-2 cell size (8 divides 512 evenly)
        const cellX = Math.floor(x / 8);
        const cellY = Math.floor(y / 8);
        const warpSlub = (hash2d(cellX & 63, 17) - 0.5) * 0.10;
        const weftSlub = (hash2d(cellY & 63, 53) - 0.5) * 0.10;
        const uCell = (x % 8) / 8;
        const vCell = (y % 8) / 8;
        const warpArch = Math.sin(uCell * Math.PI);
        const weftArch = Math.sin(vCell * Math.PI);
        const warpOnTop = ((cellX + cellY) & 1) === 0;
        const yarnH = warpOnTop ? warpArch * (0.78 + warpSlub) : weftArch * (0.78 + weftSlub);
        h = clamp(0.28 + yarnH * 0.56 + microGrain, 0.08, 0.94);
        shade = (h - 0.52) * 20 + (warpOnTop ? 2 : -2);
      } else if (isLustrousWeave) {
        // Fine 4x1 habotai/satin weave with subtle natural thread micro-texture
        const cellX = Math.floor(x / 4);
        const cellY = Math.floor(y / 4);
        const satinFloat = ((cellX + cellY * 2) % 4 === 0) ? 0.52 : 0.82;
        const warpRib = Math.sin(((x % 4) / 4) * Math.PI) * 0.14;
        const weftRib = Math.sin(((y % 4) / 4) * Math.PI) * 0.08;
        h = clamp(0.45 + (warpRib + weftRib * 0.5) * satinFloat + microGrain * 0.5, 0.15, 0.92);
        shade = (h - 0.52) * 8;
      } else if (isVelvet) {
        // Dense plush crushed velvet micro-pile
        const crush = tileableValueNoise(x * 0.03125, y * 0.03125, 32);
        const tuft = tileableValueNoise(x * 0.25, y * 0.25, 128);
        h = clamp(0.36 + tuft * 0.32 + crush * 0.18 + microGrain * 0.5, 0.08, 0.94);
        shade = (crush - 0.5) * 22 + (tuft - 0.5) * 12;
      } else if (isWool) {
        // Herringbone twill wool with power-of-2 period dividing 512 evenly
        const block = Math.floor(x / 32) & 1;
        const slope = block === 0 ? x + y : x - y;
        const diag = ((slope % 16) + 16) % 16;
        const twill = Math.sin((diag / 16) * Math.PI * 2) * 0.16;
        const fiber = (tileableValueNoise(x * 0.25, y * 0.25, 128) - 0.5) * 0.14;
        h = clamp(0.5 + twill + fiber + microGrain, 0.08, 0.94);
        shade = (h - 0.5) * 22 + (hash2d((x >> 1) & 255, (y >> 1) & 255) - 0.5) * 6;
      } else if (isKnit) {
        // Interlocking V-shaped wale knit loops (8x8 periodic)
        const col = Math.floor(x / 8) & 63;
        const u = (x % 8) / 8 - 0.5;
        const vOffset = Math.abs(u) * 4;
        const vy = ((y + vOffset) % 8) / 8;
        const loop = Math.sin(vy * Math.PI) * Math.cos(u * Math.PI * 1.4);
        const waleGap = Math.abs(u) > 0.42 ? -0.12 : 0.06;
        h = clamp(0.46 + loop * 0.26 + waleGap + hash2d(col, 9) * 0.03 + microGrain * 0.5, 0.08, 0.94);
        shade = (h - 0.5) * 18;
      } else if (isLace) {
        // Radial eyelet floral mesh with corded rim relief (32x32 periodic)
        const cx = (x % 32) - 16;
        const cy = (y % 32) - 16;
        const r = Math.hypot(cx, cy);
        const ang = Math.atan2(cy, cx);
        const petal = 9.5 + Math.cos(ang * 6) * 2.5;
        const rim = Math.exp(-Math.pow((r - petal) / 2.2, 2));
        const innerHole = r < petal - 2.4 ? 1 : 0;
        h = clamp(0.40 + rim * 0.50 - innerHole * 0.26 + microGrain * 0.4, 0.06, 0.96);
        shade = rim * 22 - innerHole * 36;
      } else {
        // Silky-smooth Cotton / Poplin / Shemma balanced plain weave (4px & isotropic noise -> zero banding)
        const cellX = Math.floor(x / 4);
        const cellY = Math.floor(y / 4);
        const uCell = (x % 4) / 4;
        const vCell = (y % 4) / 4;
        const warpOnTop = ((cellX + cellY) & 1) === 0;
        const warpArch = Math.sin(uCell * Math.PI);
        const weftArch = Math.sin(vCell * Math.PI);
        const softWeave = (tileableValueNoise(x * 0.125, y * 0.125, 64) - 0.5) * 0.035;
        const yarnH = warpOnTop ? warpArch * 0.72 + weftArch * 0.28 : weftArch * 0.72 + warpArch * 0.28;
        h = clamp(0.36 + yarnH * 0.36 + softWeave + microGrain * 0.45, 0.14, 0.88);
        shade = (h - 0.52) * 9;
      }

      const idx = y * size + x;
      height[idx] = h;
      const idx4 = idx * 4;
      const r = clamp(Math.round(THREE.MathUtils.lerp(baseR, 232, weftBlend) + shade), 0, 255);
      const g = clamp(Math.round(THREE.MathUtils.lerp(baseG, 236, weftBlend) + shade), 0, 255);
      const b = clamp(Math.round(THREE.MathUtils.lerp(baseB, 242, weftBlend) + shade), 0, 255);
      albedoBytes[idx4] = r;
      albedoBytes[idx4 + 1] = g;
      albedoBytes[idx4 + 2] = b;
      albedoBytes[idx4 + 3] = 255;
    }
  }

  const map = new THREE.DataTexture(albedoBytes, size, size, THREE.RGBAFormat);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeat, repeat);
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.anisotropy = maxAniso;
  map.needsUpdate = true;

  const { normalMap, roughnessMap } = synthesizeNormalAndRoughnessFromHeight(
    height,
    size,
    normalStrength,
    baseRoughness,
    roughSpan,
    THREE.RepeatWrapping,
    repeat,
    maxAniso,
    undefined,
    minRoughness
  );

  return {
    map,
    normalMap,
    roughnessMap,
    normalScale: new THREE.Vector2(normalScaleVal, normalScaleVal),
    baseRoughness,
    sheen,
  };
}

export function createFabricWeaveTexture(
  category: string,
  hexColor: string,
  renderer: THREE.WebGLRenderer
): THREE.Texture {
  return createFabricPBRMaps(category, hexColor, renderer).map;
}

function drawTibebDiamondStrip(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  vertical: boolean,
  reliefCtx?: CanvasRenderingContext2D | null
) {
  ctx.save();
  ctx.fillStyle = '#07164a';
  ctx.fillRect(x, y, w, h);

  if (reliefCtx) {
    reliefCtx.save();
    reliefCtx.fillStyle = 'rgb(138,138,138)';
    reliefCtx.fillRect(x, y, w, h);
  }

  if (vertical) {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(x, y, 3, h);
    ctx.fillRect(x + w - 3, y, 3, h);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(x + 4.5, y, 2.5, h);
    ctx.fillRect(x + w - 7, y, 2.5, h);

    if (reliefCtx) {
      reliefCtx.fillStyle = 'rgb(225,225,225)';
      reliefCtx.fillRect(x, y, 3, h);
      reliefCtx.fillRect(x + w - 3, y, 3, h);
      reliefCtx.fillStyle = 'rgb(205,205,205)';
      reliefCtx.fillRect(x + 4.5, y, 2.5, h);
      reliefCtx.fillRect(x + w - 7, y, 2.5, h);
    }

    const step = Math.max(20, Math.round(w * 0.9));
    const cx = x + w * 0.5;
    for (let cy = y + step * 0.5; cy < y + h; cy += step) {
      const rx = w * 0.34;
      const ry = step * 0.42;
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.moveTo(cx, cy - ry);
      ctx.lineTo(cx + rx, cy);
      ctx.lineTo(cx, cy + ry);
      ctx.lineTo(cx - rx, cy);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#1d4ed8';
      ctx.beginPath();
      ctx.moveTo(cx, cy - ry * 0.55);
      ctx.lineTo(cx + rx * 0.55, cy);
      ctx.lineTo(cx, cy + ry * 0.55);
      ctx.lineTo(cx - rx * 0.55, cy);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#e0f2fe';
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(2.5, rx * 0.22), 0, Math.PI * 2);
      ctx.fill();

      if (reliefCtx) {
        reliefCtx.fillStyle = 'rgb(235,235,235)';
        reliefCtx.beginPath();
        reliefCtx.moveTo(cx, cy - ry);
        reliefCtx.lineTo(cx + rx, cy);
        reliefCtx.lineTo(cx, cy + ry);
        reliefCtx.lineTo(cx - rx, cy);
        reliefCtx.closePath();
        reliefCtx.fill();

        reliefCtx.fillStyle = 'rgb(190,190,190)';
        reliefCtx.beginPath();
        reliefCtx.moveTo(cx, cy - ry * 0.55);
        reliefCtx.lineTo(cx + rx * 0.55, cy);
        reliefCtx.lineTo(cx, cy + ry * 0.55);
        reliefCtx.lineTo(cx - rx * 0.55, cy);
        reliefCtx.closePath();
        reliefCtx.fill();

        reliefCtx.fillStyle = 'rgb(252,252,252)';
        reliefCtx.beginPath();
        reliefCtx.arc(cx, cy, Math.max(2.5, rx * 0.22), 0, Math.PI * 2);
        reliefCtx.fill();
      }
    }
  } else {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(x, y, w, 4.5);
    ctx.fillRect(x, y + h - 4.5, w, 4.5);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(x, y + 7, w, 2.5);
    ctx.fillRect(x, y + h - 9.5, w, 2.5);

    if (reliefCtx) {
      reliefCtx.fillStyle = 'rgb(225,225,225)';
      reliefCtx.fillRect(x, y, w, 4.5);
      reliefCtx.fillRect(x, y + h - 4.5, w, 4.5);
      reliefCtx.fillStyle = 'rgb(205,205,205)';
      reliefCtx.fillRect(x, y + 7, w, 2.5);
      reliefCtx.fillRect(x, y + h - 9.5, w, 2.5);
    }

    const step = Math.max(24, Math.round(h * 0.92));
    const cy = y + h * 0.5;
    for (let cx = x + step * 0.5; cx < x + w; cx += step) {
      const rx = step * 0.42;
      const ry = h * 0.30;
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.moveTo(cx, cy - ry);
      ctx.lineTo(cx + rx, cy);
      ctx.lineTo(cx, cy + ry);
      ctx.lineTo(cx - rx, cy);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#1d4ed8';
      ctx.beginPath();
      ctx.moveTo(cx, cy - ry * 0.55);
      ctx.lineTo(cx + rx * 0.55, cy);
      ctx.lineTo(cx, cy + ry * 0.55);
      ctx.lineTo(cx - rx * 0.55, cy);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#e0f2fe';
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(2.5, ry * 0.22), 0, Math.PI * 2);
      ctx.fill();

      if (reliefCtx) {
        reliefCtx.fillStyle = 'rgb(235,235,235)';
        reliefCtx.beginPath();
        reliefCtx.moveTo(cx, cy - ry);
        reliefCtx.lineTo(cx + rx, cy);
        reliefCtx.lineTo(cx, cy + ry);
        reliefCtx.lineTo(cx - rx, cy);
        reliefCtx.closePath();
        reliefCtx.fill();

        reliefCtx.fillStyle = 'rgb(190,190,190)';
        reliefCtx.beginPath();
        reliefCtx.moveTo(cx, cy - ry * 0.55);
        reliefCtx.lineTo(cx + rx * 0.55, cy);
        reliefCtx.lineTo(cx, cy + ry * 0.55);
        reliefCtx.lineTo(cx - rx * 0.55, cy);
        reliefCtx.closePath();
        reliefCtx.fill();

        reliefCtx.fillStyle = 'rgb(252,252,252)';
        reliefCtx.beginPath();
        reliefCtx.arc(cx, cy, Math.max(2.5, ry * 0.22), 0, Math.PI * 2);
        reliefCtx.fill();
      }
    }
  }
  if (reliefCtx) reliefCtx.restore();
  ctx.restore();
}

function buildLookbookReliefMaps(
  W: number,
  H: number,
  reliefCtx: CanvasRenderingContext2D | null,
  velvetSplitFrac: number,
  maxAniso: number
): { normalMap: THREE.DataTexture; roughnessMap: THREE.DataTexture } {
  const height = new Float32Array(W * H);
  const smoothMask = new Float32Array(W * H);
  const rawData =
    reliefCtx && typeof reliefCtx.getImageData === 'function'
      ? reliefCtx.getImageData(0, 0, W, H).data
      : null;

  for (let y = 0; y < H; y++) {
    // Flip image-space top-to-bottom row into UV bottom-to-top row
    const srcY = H - 1 - y;
    const isVelvetZone = srcY < H * velvetSplitFrac;
    for (let x = 0; x < W; x++) {
      const dstIdx = y * W + x;
      const srcIdx4 = (srcY * W + x) * 4;
      const macroRelief = rawData ? rawData[srcIdx4] / 255 : isVelvetZone ? 0.56 : 0.44;

      // High-frequency textile weave micro-height layered onto macro embroidery relief
      let micro = 0;
      if (macroRelief > 0.72) {
        // Silk satin-stitch embroidery thread sheen & crisp rib
        micro = Math.sin((x + y) * 0.95) * 0.08;
        smoothMask[dstIdx] = 0.34;
      } else if (isVelvetZone || macroRelief > 0.52) {
        // Dense royal-navy velvet pile
        const pile = tileableValueNoise(x * 0.45, y * 0.45, 256) - 0.5;
        const crush = tileableValueNoise(x * 0.04, y * 0.04, 32) - 0.5;
        micro = pile * 0.14 + crush * 0.08;
        smoothMask[dstIdx] = 0.03;
      } else {
        // Ethiopian handwoven shemma cotton plain weave (smooth subtle balanced grain)
        const cellX = Math.floor(x / 4);
        const cellY = Math.floor(y / 4);
        const warpArch = Math.sin(((x % 4) / 4) * Math.PI);
        const weftArch = Math.sin(((y % 4) / 4) * Math.PI);
        const onTop = ((cellX + cellY) & 1) === 0;
        const slub = (tileableValueNoise(x * 0.125, y * 0.125, 64) - 0.5) * 0.03;
        micro = ((onTop ? warpArch : weftArch) - 0.5) * 0.07 + slub;
      }

      height[dstIdx] = clamp(macroRelief + micro, 0.02, 0.99);
    }
  }

  return synthesizeNormalAndRoughnessFromHeight(
    height,
    W,
    2.4,
    0.85,
    0.16,
    THREE.ClampToEdgeWrapping,
    1,
    maxAniso,
    smoothMask
  );
}

function createHabeshaManShirtMaps(renderer: THREE.WebGLRenderer): {
  map: THREE.CanvasTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
} {
  const W = 1024;
  const H = 1024;
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  const reliefCanvas = document.createElement('canvas');
  reliefCanvas.width = W;
  reliefCanvas.height = H;
  const reliefCtx = reliefCanvas.getContext('2d');

  if (ctx) {
    // Base crisp white handwoven shemma cotton (balanced subtle weave)
    ctx.fillStyle = '#f6f7fa';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(203,213,225,0.10)';
    for (let x = 0; x < W; x += 4) ctx.fillRect(x, 0, 1, H);
    for (let y = 0; y < H; y += 4) ctx.fillRect(0, y, W, 1);

    if (reliefCtx) {
      reliefCtx.fillStyle = 'rgb(112,112,112)';
      reliefCtx.fillRect(0, 0, W, H);
    }

    // Royal blue velvet V-shaped chest yoke (center front is u=0.25 -> x=256)
    const cx = W * 0.25;
    const shoulderY = H * 0.27;
    const vBottomY = H * 0.46;

    const traceYokePath = (c: CanvasRenderingContext2D) => {
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(W, 0);
      c.lineTo(W, shoulderY);
      c.lineTo(cx + 184, shoulderY);
      c.lineTo(cx, vBottomY);
      c.lineTo(cx - 184, shoulderY);
      c.lineTo(0, shoulderY);
      c.closePath();
    };

    ctx.save();
    traceYokePath(ctx);
    ctx.fillStyle = '#091e5e';
    ctx.fill();
    ctx.clip();

    if (reliefCtx) {
      reliefCtx.save();
      traceYokePath(reliefCtx);
      reliefCtx.fillStyle = 'rgb(142,142,142)';
      reliefCtx.fill();
      reliefCtx.clip();
    }

    ctx.fillStyle = 'rgba(15, 45, 130, 0.28)';
    for (let x = 0; x < W; x += 5) ctx.fillRect(x, 0, 2, H * 0.5);

    // Vertical geometric tibeb embroidery strips across front chest panel
    const stripW = 32;
    for (const offset of [-116, -76, -38, 38, 76, 116]) {
      drawTibebDiamondStrip(ctx, cx + offset - stripW * 0.5, 8, stripW, vBottomY, true, reliefCtx);
    }

    // Center placket strip in deep navy
    ctx.fillStyle = '#061547';
    ctx.fillRect(cx - 14, 0, 28, vBottomY);
    ctx.fillStyle = '#60a5fa';
    ctx.fillRect(cx - 16, 0, 3, vBottomY);
    ctx.fillRect(cx + 13, 0, 3, vBottomY);

    if (reliefCtx) {
      reliefCtx.fillStyle = 'rgb(168,168,168)';
      reliefCtx.fillRect(cx - 14, 0, 28, vBottomY);
      reliefCtx.fillStyle = 'rgb(218,218,218)';
      reliefCtx.fillRect(cx - 16, 0, 3, vBottomY);
      reliefCtx.fillRect(cx + 13, 0, 3, vBottomY);
      reliefCtx.restore();
    }
    ctx.restore();

    // Crisp raised white piping edge along the V-yoke outline
    const strokeYokeEdge = (c: CanvasRenderingContext2D, color: string, width: number) => {
      c.strokeStyle = color;
      c.lineWidth = width;
      c.beginPath();
      c.moveTo(0, shoulderY);
      c.lineTo(cx - 184, shoulderY);
      c.lineTo(cx, vBottomY);
      c.lineTo(cx + 184, shoulderY);
      c.lineTo(W, shoulderY);
      c.stroke();
    };
    strokeYokeEdge(ctx, '#e2e8f0', 4.5);
    if (reliefCtx) strokeYokeEdge(reliefCtx, 'rgb(235,235,235)', 5.5);
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.anisotropy = maxAniso;

  const { normalMap, roughnessMap } = buildLookbookReliefMaps(W, H, reliefCtx, 0.34, maxAniso);
  return { map, normalMap, roughnessMap };
}

function createHabeshaWomanDressMaps(
  waistFrac: number,
  renderer: THREE.WebGLRenderer
): {
  map: THREE.CanvasTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
} {
  const W = 1024;
  const H = 1024;
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  const reliefCanvas = document.createElement('canvas');
  reliefCanvas.width = W;
  reliefCanvas.height = H;
  const reliefCtx = reliefCanvas.getContext('2d');

  if (ctx) {
    const waistY = Math.round(H * waistFrac);

    // 1. Crisp white Ethiopian cotton shemma skirt base (smooth subtle balanced weave)
    ctx.fillStyle = '#f7f8fb';
    ctx.fillRect(0, waistY, W, H - waistY);
    ctx.fillStyle = 'rgba(203,213,225,0.10)';
    for (let x = 0; x < W; x += 4) ctx.fillRect(x, waistY, 1, H - waistY);
    for (let y = waistY; y < H; y += 4) ctx.fillRect(0, y, W, 1);

    if (reliefCtx) {
      reliefCtx.fillStyle = 'rgb(112,112,112)';
      reliefCtx.fillRect(0, waistY, W, H - waistY);
    }

    // Two horizontal royal-blue velvet skirt bands with geometric tibeb diamond borders
    const skirtH = H - waistY;
    const band1Y = Math.round(waistY + skirtH * 0.50);
    const band1H = Math.round(skirtH * 0.14);
    ctx.fillStyle = '#091e5e';
    ctx.fillRect(0, band1Y, W, band1H);
    if (reliefCtx) {
      reliefCtx.fillStyle = 'rgb(148,148,148)';
      reliefCtx.fillRect(0, band1Y, W, band1H);
    }
    drawTibebDiamondStrip(ctx, 0, band1Y, W, Math.max(34, Math.round(band1H * 0.44)), false, reliefCtx);

    const band2Y = Math.round(waistY + skirtH * 0.78);
    const band2H = H - band2Y;
    ctx.fillStyle = '#091e5e';
    ctx.fillRect(0, band2Y, W, band2H);
    if (reliefCtx) {
      reliefCtx.fillStyle = 'rgb(148,148,148)';
      reliefCtx.fillRect(0, band2Y, W, band2H);
    }
    drawTibebDiamondStrip(ctx, 0, band2Y, W, Math.max(34, Math.round(band2H * 0.34)), false, reliefCtx);

    // 2. Royal-navy velvet upper bodice (0 .. waistY)
    ctx.fillStyle = '#091e5e';
    ctx.fillRect(0, 0, W, waistY);
    ctx.fillStyle = 'rgba(25, 62, 165, 0.24)';
    for (let x = 0; x < W; x += 6) ctx.fillRect(x, 0, 2, waistY);

    if (reliefCtx) {
      reliefCtx.fillStyle = 'rgb(144,144,144)';
      reliefCtx.fillRect(0, 0, W, waistY);
      reliefCtx.fillStyle = 'rgb(200,200,200)';
      reliefCtx.fillRect(0, waistY - 3, W, 6);
    }

    // Front V/shield Habesha tibeb chest panel (centered at u=0.25 -> cx=256)
    const cx = W * 0.25;
    const panelTop = Math.round(waistY * 0.24);
    const panelBot = Math.round(waistY * 0.94);

    const traceShield = (c: CanvasRenderingContext2D) => {
      c.beginPath();
      c.moveTo(cx - 112, panelTop + 16);
      c.quadraticCurveTo(cx, panelTop - 12, cx + 112, panelTop + 16);
      c.lineTo(cx + 84, Math.round((panelTop + panelBot) * 0.55));
      c.lineTo(cx, panelBot);
      c.lineTo(cx - 84, Math.round((panelTop + panelBot) * 0.55));
      c.closePath();
    };

    ctx.save();
    traceShield(ctx);
    ctx.clip();
    if (reliefCtx) {
      reliefCtx.save();
      traceShield(reliefCtx);
      reliefCtx.clip();
    }

    const colW = 32;
    for (const offset of [-80, -40, 0, 40, 80]) {
      drawTibebDiamondStrip(
        ctx,
        cx + offset - colW * 0.5,
        panelTop,
        colW,
        panelBot - panelTop,
        true,
        reliefCtx
      );
    }
    if (reliefCtx) reliefCtx.restore();
    ctx.restore();

    // Raised white piping border around tibeb chest panel
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 4;
    traceShield(ctx);
    ctx.stroke();

    if (reliefCtx) {
      reliefCtx.strokeStyle = 'rgb(238,238,238)';
      reliefCtx.lineWidth = 5;
      traceShield(reliefCtx);
      reliefCtx.stroke();
    }
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.anisotropy = maxAniso;

  const { normalMap, roughnessMap } = buildLookbookReliefMaps(W, H, reliefCtx, waistFrac, maxAniso);
  return { map, normalMap, roughnessMap };
}

function createHabeshaSleeveMaps(
  gender: AvatarGender,
  renderer: THREE.WebGLRenderer
): {
  map: THREE.CanvasTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
} {
  const W = 512;
  const H = 512;
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  const reliefCanvas = document.createElement('canvas');
  reliefCanvas.width = W;
  reliefCanvas.height = H;
  const reliefCtx = reliefCanvas.getContext('2d');

  if (ctx) {
    ctx.fillStyle = '#091e5e';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(25, 62, 165, 0.24)';
    for (let x = 0; x < W; x += 5) ctx.fillRect(x, 0, 2, H);

    if (reliefCtx) {
      reliefCtx.fillStyle = 'rgb(144,144,144)';
      reliefCtx.fillRect(0, 0, W, H);
    }

    const cuffY = gender === 'female' ? Math.round(H * 0.80) : Math.round(H * 0.68);
    const cuffH = gender === 'female' ? 64 : 92;
    drawTibebDiamondStrip(ctx, 0, cuffY, W, cuffH, false, reliefCtx);
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.anisotropy = maxAniso;

  const { normalMap, roughnessMap } = buildLookbookReliefMaps(W, H, reliefCtx, 1.0, maxAniso);
  return { map, normalMap, roughnessMap };
}

function createFaceTexture(
  gender: AvatarGender,
  skinToneHex: string,
  renderer: THREE.WebGLRenderer
): THREE.CanvasTexture {
  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const isFemale = gender === 'female';
    const skin = new THREE.Color(skinToneHex);
    const sr = Math.round(skin.r * 255);
    const sg = Math.round(skin.g * 255);
    const sb = Math.round(skin.b * 255);

    ctx.fillStyle = `rgb(${sr},${sg},${sb})`;
    ctx.fillRect(0, 0, w, h);

    const drawSoftShade = (cx: number, cy: number, r: number, colorRgba: string) => {
      const grad = ctx.createRadialGradient(cx, cy, 1, cx, cy, r);
      grad.addColorStop(0, colorRgba);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    };

    drawSoftShade(w * 0.43, h * 0.56, 36, isFemale ? 'rgba(215,98,104,0.24)' : 'rgba(170,96,76,0.14)');
    drawSoftShade(w * 0.57, h * 0.56, 36, isFemale ? 'rgba(215,98,104,0.24)' : 'rgba(170,96,76,0.14)');
    drawSoftShade(w * 0.452, h * 0.485, 22, 'rgba(90,56,44,0.18)');
    drawSoftShade(w * 0.548, h * 0.485, 22, 'rgba(90,56,44,0.18)');
    drawSoftShade(w * 0.50, h * 0.555, 16, 'rgba(105,68,52,0.16)');

    const hairHex = isFemale ? '#151418' : '#4b382a';
    ctx.fillStyle = hairHex;
    ctx.fillRect(0, 0, w, h * 0.25);

    // Eyebrows
    ctx.strokeStyle = isFemale ? '#1b1617' : '#3a291f';
    ctx.lineWidth = isFemale ? 3.8 : 5.4;
    ctx.lineCap = 'round';
    for (const dir of [-1, 1]) {
      const ex = w * (0.5 + dir * 0.048);
      ctx.beginPath();
      ctx.moveTo(ex - dir * 13, h * 0.448);
      ctx.quadraticCurveTo(ex, h * 0.435, ex + dir * 14, h * 0.446);
      ctx.stroke();
    }

    // Realistic Eyes
    for (const dir of [-1, 1]) {
      const ex = w * (0.5 + dir * 0.048);
      const ey = h * 0.486;

      ctx.fillStyle = '#f6f3ee';
      ctx.beginPath();
      ctx.ellipse(ex, ey, 11.8, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = isFemale ? '#2b1e18' : '#38291d';
      ctx.beginPath();
      ctx.arc(ex, ey, 5.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#0d0b0a';
      ctx.beginPath();
      ctx.arc(ex, ey, 2.6, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.beginPath();
      ctx.arc(ex + 1.6, ey - 1.5, 1.35, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#141111';
      ctx.lineWidth = isFemale ? 2.8 : 1.9;
      ctx.beginPath();
      ctx.moveTo(ex - 12.2, ey + 0.5);
      ctx.quadraticCurveTo(ex, ey - 7.0, ex + 12.2, ey + 0.5);
      ctx.stroke();
    }

    // Contoured Lips
    const mouthY = h * 0.628;
    ctx.fillStyle = isFemale ? '#c8242b' : '#965c53';
    ctx.beginPath();
    ctx.moveTo(w * 0.468, mouthY);
    ctx.quadraticCurveTo(w * 0.486, mouthY - 5.5, w * 0.50, mouthY - 3.5);
    ctx.quadraticCurveTo(w * 0.514, mouthY - 5.5, w * 0.532, mouthY);
    ctx.quadraticCurveTo(w * 0.50, mouthY + 8.5, w * 0.468, mouthY);
    ctx.fill();

    ctx.strokeStyle = isFemale ? 'rgba(90,14,18,0.55)' : 'rgba(70,38,34,0.45)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(w * 0.470, mouthY);
    ctx.quadraticCurveTo(w * 0.50, mouthY + 1.5, w * 0.530, mouthY);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return tex;
}

function buildSkinnedHeadAndHair(
  bf: BodyFrame,
  skinToneHex: string,
  skeleton: THREE.Skeleton,
  gender: AvatarGender,
  renderer: THREE.WebGLRenderer
): THREE.Group {
  const headGroup = new THREE.Group();
  headGroup.name = 'HeadGroup';
  const isFemale = gender === 'female';
  const headBoneIdx = 3;

  const faceTex = createFaceTexture(gender, skinToneHex, renderer);
  const faceMat = new THREE.MeshStandardMaterial({
    map: faceTex,
    roughness: 0.78,
    metalness: 0.0,
    envMapIntensity: 0.22,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(skinToneHex),
    roughness: 0.78,
    metalness: 0.0,
    envMapIntensity: 0.22,
  });

  const hs = bf.headScale;
  const baseRadius = (isFemale ? 0.094 : 0.100) * hs;
  const headGeo = new THREE.SphereGeometry(baseRadius, 48, 36);
  const pos = headGeo.attributes.position;
  const uv = headGeo.attributes.uv;

  for (let i = 0; i < pos.count; i++) {
    const ux = pos.getX(i);
    const uy = pos.getY(i);
    const uz = pos.getZ(i);

    const theta = Math.atan2(ux, uz);
    const phi = Math.asin(clamp(uy / baseRadius, -1, 1));
    uv.setXY(i, 0.5 + theta / (2 * Math.PI), 0.5 + phi / Math.PI);

    let x = ux;
    const y = uy * 1.22;
    let z = uz * 1.06;
    if (uy < 0) {
      const chinT = clamp(-uy / baseRadius, 0, 1);
      const jawNarrow = isFemale ? 1 - chinT * 0.42 : 1 - chinT * 0.24;
      x *= jawNarrow;
      if (z > 0) z *= 1 - chinT * 0.22;
      else z *= 1 - chinT * 0.44;
    }
    pos.setXYZ(i, x, y, z);
  }
  uv.needsUpdate = true;
  headGeo.translate(0, bf.headCenterY, 0.012 * hs);
  headGeo.computeVertexNormals();
  attachRigidSkinWeights(headGeo, headBoneIdx);
  headGroup.add(makeSkinnedMesh(headGeo, faceMat, skeleton));

  // Soft sculpted nasal bridge
  const noseFrontZ = 0.012 * hs + baseRadius * 1.06;
  const noseGeo = new THREE.CylinderGeometry(0.0035 * hs, 0.0085 * hs, 0.028 * hs, 14);
  noseGeo.rotateX(Math.PI * 0.34);
  noseGeo.translate(0, bf.headCenterY - 0.006 * hs, noseFrontZ + 0.001 * hs);
  attachRigidSkinWeights(noseGeo, headBoneIdx);
  headGroup.add(makeSkinnedMesh(noseGeo, skinMat, skeleton, false));

  for (const side of [-1, 1]) {
    const earGeo = new THREE.SphereGeometry(0.014 * hs, 12, 12);
    earGeo.scale(0.42, 1.35, 0.78);
    earGeo.translate(side * (baseRadius + 0.001 * hs), bf.headCenterY - 0.008 * hs, 0.004 * hs);
    attachRigidSkinWeights(earGeo, headBoneIdx);
    headGroup.add(makeSkinnedMesh(earGeo, skinMat, skeleton, false));
  }

  const hairColor = isFemale ? 0x151418 : 0x4b382a;
  const hairMat = new THREE.MeshStandardMaterial({
    color: hairColor,
    roughness: isFemale ? 0.50 : 0.74,
    metalness: 0.04,
    envMapIntensity: 0.32,
  });

  if (isFemale) {
    // Woman (image_1604a4e1.png): Sleek glossy black short bob sitting cleanly above eyebrows
    const crownGeo = new THREE.SphereGeometry(0.103 * hs, 40, 28, 0, Math.PI * 2, 0, Math.PI * 0.47);
    crownGeo.scale(1.04, 1.18, 1.08);
    crownGeo.rotateX(-0.26);
    crownGeo.translate(0, bf.headCenterY + 0.024 * hs, 0.004 * hs);
    attachRigidSkinWeights(crownGeo, headBoneIdx);
    headGroup.add(makeSkinnedMesh(crownGeo, hairMat, skeleton));

    const fringeGeo = new THREE.SphereGeometry(0.096 * hs, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.28);
    fringeGeo.scale(1.02, 0.88, 1.10);
    fringeGeo.rotateX(0.20);
    fringeGeo.translate(0, bf.headCenterY + 0.056 * hs, 0.015 * hs);
    attachRigidSkinWeights(fringeGeo, headBoneIdx);
    headGroup.add(makeSkinnedMesh(fringeGeo, hairMat, skeleton));

    const backBobGeo = new THREE.SphereGeometry(0.092 * hs, 24, 18);
    backBobGeo.scale(1.04, 1.05, 0.92);
    backBobGeo.translate(0, bf.headCenterY + 0.004 * hs, -0.030 * hs);
    attachRigidSkinWeights(backBobGeo, headBoneIdx);
    headGroup.add(makeSkinnedMesh(backBobGeo, hairMat, skeleton));
  } else {
    // Man (image_f2d203d5.png): Natural textured chestnut hair
    const capGeo = new THREE.SphereGeometry(0.106 * hs, 36, 24, 0, Math.PI * 2, 0, Math.PI * 0.50);
    capGeo.scale(1.02, 1.18, 1.08);
    capGeo.rotateX(-0.26);
    capGeo.translate(0, bf.headCenterY + 0.020 * hs, 0.006 * hs);
    attachRigidSkinWeights(capGeo, headBoneIdx);
    headGroup.add(makeSkinnedMesh(capGeo, hairMat, skeleton));

    const topWaveGeo = new THREE.SphereGeometry(0.062 * hs, 24, 16);
    topWaveGeo.scale(1.38, 0.55, 0.95);
    topWaveGeo.rotateX(0.26);
    topWaveGeo.translate(0, bf.headCenterY + 0.090 * hs, 0.036 * hs);
    attachRigidSkinWeights(topWaveGeo, headBoneIdx);
    headGroup.add(makeSkinnedMesh(topWaveGeo, hairMat, skeleton));
  }

  return headGroup;
}

function buildSkinnedHand(
  side: number,
  bf: BodyFrame,
  skinMat: THREE.Material,
  skeleton: THREE.Skeleton
): THREE.Group {
  const hand = new THREE.Group();
  const handBoneIdx = side > 0 ? 6 : 9;
  const wristX = side * bf.shoulderHalf;
  const wristY = bf.shoulderY - bf.armLen;
  const wristZ = -0.008;
  const scale = (bf.gender === 'female' ? 0.90 : 1.02) * bf.headScale;

  const palmGeo = new THREE.CapsuleGeometry(0.015 * scale, 0.048 * scale, 6, 12);
  palmGeo.scale(0.85, 1.0, 1.65);
  palmGeo.translate(wristX, wristY - 0.034 * scale, wristZ + 0.002);
  attachRigidSkinWeights(palmGeo, handBoneIdx);
  hand.add(makeSkinnedMesh(palmGeo, skinMat, skeleton));

  const fingersGeo = new THREE.CapsuleGeometry(0.012 * scale, 0.052 * scale, 6, 12);
  fingersGeo.scale(0.84, 1.0, 1.55);
  fingersGeo.translate(wristX + side * -0.002, wristY - 0.080 * scale, wristZ + 0.004);
  attachRigidSkinWeights(fingersGeo, handBoneIdx);
  hand.add(makeSkinnedMesh(fingersGeo, skinMat, skeleton));

  const thumbGeo = new THREE.CapsuleGeometry(0.007 * scale, 0.030 * scale, 6, 10);
  thumbGeo.rotateX(0.45);
  thumbGeo.translate(wristX + side * -0.011 * scale, wristY - 0.038 * scale, wristZ + 0.030 * scale);
  attachRigidSkinWeights(thumbGeo, handBoneIdx);
  hand.add(makeSkinnedMesh(thumbGeo, skinMat, skeleton, false));

  return hand;
}

function buildSkinnedShoe(
  side: number,
  bf: BodyFrame,
  skinMat: THREE.Material,
  skeleton: THREE.Skeleton
): THREE.Group {
  const shoeGroup = new THREE.Group();
  const footBoneIdx = side > 0 ? 12 : 15;
  const isFemale = bf.gender === 'female';
  const ankleX = side * bf.ankleX;
  const fs = clamp(bf.footH / 0.072, 0.62, 1.24);
  const fLen = clamp(bf.statureScale, 0.65, 1.22);

  if (isFemale) {
    const dressShoeMat = new THREE.MeshStandardMaterial({
      color: 0x101c42,
      roughness: 0.42,
      metalness: 0.08,
    });
    const soleMat = new THREE.MeshStandardMaterial({ color: 0x262936, roughness: 0.75 });

    const soleLen = 0.225 * fLen;
    const soleWidth = Math.max(bf.ankleR * 2.1, 0.076 * fLen);
    const soleGeo = new THREE.CapsuleGeometry(soleWidth * 0.48, soleLen * 0.6, 8, 16);
    soleGeo.rotateX(Math.PI / 2);
    soleGeo.scale(1.0, 0.34, 1.0);
    soleGeo.translate(ankleX + side * 0.004 * fLen, 0.014 * fs, 0.056 * fLen);
    attachRigidSkinWeights(soleGeo, footBoneIdx);
    shoeGroup.add(makeSkinnedMesh(soleGeo, soleMat, skeleton));

    const footSkinGeo = new THREE.CapsuleGeometry(soleWidth * 0.4, soleLen * 0.52, 8, 14);
    footSkinGeo.rotateX(Math.PI / 2);
    footSkinGeo.scale(1.0, 0.52, 1.0);
    footSkinGeo.translate(ankleX + side * 0.004 * fLen, 0.034 * fs, 0.048 * fLen);
    attachRigidSkinWeights(footSkinGeo, footBoneIdx);
    shoeGroup.add(makeSkinnedMesh(footSkinGeo, skinMat, skeleton));

    const strapGeo = new THREE.CylinderGeometry(
      soleWidth * 0.5,
      soleWidth * 0.52,
      0.052 * fLen,
      18,
      1,
      true,
      -Math.PI * 0.42,
      Math.PI * 0.84
    );
    strapGeo.rotateX(Math.PI * 0.38);
    strapGeo.translate(ankleX + side * 0.004 * fLen, 0.040 * fs, 0.076 * fLen);
    attachRigidSkinWeights(strapGeo, footBoneIdx);
    shoeGroup.add(makeSkinnedMesh(strapGeo, dressShoeMat, skeleton));

    const heelGeo = new THREE.CylinderGeometry(bf.ankleR * 1.04, bf.ankleR * 0.92, 0.052 * fs, 18);
    heelGeo.translate(ankleX, 0.032 * fs, -0.018 * fLen);
    attachRigidSkinWeights(heelGeo, footBoneIdx);
    shoeGroup.add(makeSkinnedMesh(heelGeo, dressShoeMat, skeleton));
  } else {
    const leatherMat = new THREE.MeshStandardMaterial({
      color: 0x16161a,
      roughness: 0.48,
      metalness: 0.06,
    });
    const soleMat = new THREE.MeshStandardMaterial({ color: 0x0d0e11, roughness: 0.88 });

    const soleLen = 0.255 * fLen;
    const soleWidth = Math.max(bf.ankleR * 2.15, 0.092 * fLen);
    const soleGeo = new THREE.CapsuleGeometry(soleWidth * 0.48, soleLen * 0.62, 8, 16);
    soleGeo.rotateX(Math.PI / 2);
    soleGeo.scale(1.0, 0.26, 1.0);
    soleGeo.translate(ankleX + side * 0.004 * fLen, 0.012 * fs, 0.058 * fLen);
    attachRigidSkinWeights(soleGeo, footBoneIdx);
    shoeGroup.add(makeSkinnedMesh(soleGeo, soleMat, skeleton));

    const footGeo = new THREE.CapsuleGeometry(soleWidth * 0.41, soleLen * 0.56, 8, 16);
    footGeo.rotateX(Math.PI / 2);
    footGeo.scale(1.0, 0.50, 1.0);
    footGeo.translate(ankleX + side * 0.004 * fLen, 0.032 * fs, 0.052 * fLen);
    attachRigidSkinWeights(footGeo, footBoneIdx);
    shoeGroup.add(makeSkinnedMesh(footGeo, skinMat, skeleton));

    for (const zStrap of [0.035, 0.095]) {
      const strapGeo = new THREE.TorusGeometry(soleWidth * 0.43, 0.011 * fs, 8, 22, Math.PI);
      strapGeo.rotateY(Math.PI / 2);
      strapGeo.rotateZ(0.15);
      strapGeo.scale(0.95, 0.82, 1.15);
      strapGeo.translate(ankleX + side * 0.004 * fLen, 0.026 * fs, zStrap * fLen);
      attachRigidSkinWeights(strapGeo, footBoneIdx);
      shoeGroup.add(makeSkinnedMesh(strapGeo, leatherMat, skeleton));
    }
  }

  return shoeGroup;
}

export interface PatternPieceMetrics {
  bodyLengthCm: number;
  sleeveLengthCm: number;
  widthDeltaCm: number;
  widthScaleRatio: number;
  lengthScaleRatio: number;
  avgPieceScale: number;
  effectiveMeasurements: BodyMeasurements;
}

function measurePolygonWidthAtY(
  points: { x: number; y: number }[],
  sc: number,
  yTarget: number
): number | null {
  if (points.length < 3) return null;
  const xs: number[] = [];
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    const ay = a.y * sc;
    const by = b.y * sc;
    if ((ay <= yTarget && by > yTarget) || (by <= yTarget && ay > yTarget)) {
      const t = (yTarget - ay) / (by - ay);
      xs.push((a.x + t * (b.x - a.x)) * sc);
    }
  }
  if (xs.length < 2) return null;
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  return maxX > minX ? maxX - minX : null;
}

export function extractPatternPieceMetrics(
  pieces: PatternPiece2D[],
  params: PatternParameters,
  m: BodyMeasurements
): PatternPieceMetrics {
  const cat = params.garmentCategory;
  const fallbackLen = params.hemLengthCm > 0 ? params.hemLengthCm : cat === 'skirt' ? 62 : 102;

  let maxMainSpanY = 0;
  let maxSleeveSpanY = 0;
  let upperBandWidthSum = 0;
  let upperBandCount = 0;
  let scaleSum = 0;
  let scaleCount = 0;

  for (const p of pieces || []) {
    if (!p.points || p.points.length < 3) continue;
    const sc = p.scale && Number.isFinite(p.scale) && p.scale > 0 ? p.scale : 1;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const pt of p.points) {
      minY = Math.min(minY, pt.y * sc);
      maxY = Math.max(maxY, pt.y * sc);
    }
    const spanY = maxY - minY;
    const key = `${p.code} ${p.name}`.toUpperCase();

    if (key.includes('SLV') || key.includes('SL-1') || key.includes('SLEEVE')) {
      maxSleeveSpanY = Math.max(maxSleeveSpanY, spanY);
    } else if (
      !key.includes('WB') &&
      !key.includes('WAISTBAND') &&
      !key.includes('CL-1') &&
      !key.includes('CLR') &&
      !key.includes('COLLAR') &&
      !key.includes('PK') &&
      !key.includes('POCKET')
    ) {
      maxMainSpanY = Math.max(maxMainSpanY, spanY);
      scaleSum += sc;
      scaleCount += 1;

      // Measure true torso/hip horizontal cross-section width via scanline intersection
      const sampleY =
        cat === 'trousers'
          ? minY + clamp(((m.hip || 98) / 4 - 4.5) * sc, spanY * 0.12, spanY * 0.28)
          : cat === 'skirt'
            ? minY + Math.min(spanY * 0.45, Math.max(spanY * 0.28, 17 * sc))
            : minY + clamp(((m.bustChest || 94) / 4 + 3.5) * sc, spanY * 0.2, spanY * 0.46);

      const rawWidth = measurePolygonWidthAtY(p.points, sc, sampleY);
      if (rawWidth !== null && rawWidth > 4) {
        const isFrontPlacket =
          p.id.includes('front') &&
          (cat === 'shirt' || cat === 'jacket' || cat === 'coat' || cat === 'uniform' || params.closureType === 'buttons') &&
          cat !== 'dress' &&
          cat !== 'traditional' &&
          cat !== 'abaya' &&
          cat !== 'wedding_dress';
        let skirtTabCm = 0;
        if (p.id === 'back-skirt' && params.closureType === 'zipper_back') {
          const yFromTopUnscaled = (sampleY - minY) / sc;
          const skirtLenApprox = Math.max(10, spanY / sc - 3);
          const zipEnd = 3 + Math.min(Math.max(10, skirtLenApprox - 22), 15);
          const slitStart = 3 + Math.max(zipEnd - 3 + 5, skirtLenApprox - 17);
          if ((yFromTopUnscaled >= 3 && yFromTopUnscaled <= zipEnd) || yFromTopUnscaled >= slitStart) {
            skirtTabCm = 3;
          }
        }
        const trimAllowance = ((isFrontPlacket ? 3 : 0) + skirtTabCm) * sc;
        const halfFactor = p.unfolded ? 0.5 : 1;
        upperBandWidthSum += Math.max(6, (rawWidth - trimAllowance * (p.unfolded ? 2 : 1)) * halfFactor);
        upperBandCount += 1;
      }
    }
  }

  const bodyLengthCm =
    maxMainSpanY > 10 ? clamp(maxMainSpanY, 14, 240) : fallbackLen;

  const sleeveLengthCm =
    maxSleeveSpanY > 8
      ? clamp(maxSleeveSpanY, 10, 110)
      : params.sleeveLengthCm || 44;

  const avgPieceScale = scaleCount > 0 ? scaleSum / scaleCount : 1;

  const nominalBandWidthCm =
    cat === 'trousers'
      ? Math.max(6, m.hip / 4)
      : cat === 'skirt'
        ? Math.max(6, m.hip / 4 + 3)
        : Math.max(6, m.bustChest / 4 + 2.5);

  const avgUpperBandCm = upperBandCount > 0 ? upperBandWidthSum / upperBandCount : nominalBandWidthCm;
  const rawWidthRatio = avgUpperBandCm / Math.max(6, nominalBandWidthCm);
  // Ignore minor formula/ease variance unless user edited/scaled 2D geometry meaningfully
  const widthScaleRatio =
    Math.abs(rawWidthRatio - 1) > 0.08 ? clamp(rawWidthRatio, 0.45, 2.4) : 1;

  const nominalLenCm = Math.max(12, fallbackLen + (cat === 'trousers' ? 5 : 3));
  const rawLenRatio = bodyLengthCm / nominalLenCm;
  const lengthScaleRatio =
    Math.abs(avgPieceScale - 1) > 0.04
      ? clamp(avgPieceScale, 0.45, 2.4)
      : maxMainSpanY > 10 && Math.abs(rawLenRatio - 1) > 0.08
        ? clamp(rawLenRatio, 0.45, 2.4)
        : 1;

  const widthDeltaCm =
    upperBandCount > 0 ? clamp(avgUpperBandCm - nominalBandWidthCm, -20, 40) : 0;

  // Build pattern-driven effective body measurements so the 3D mannequin resizes directly with drafted pattern size
  const effectiveBust = Math.max(24, (m.bustChest || 94) * widthScaleRatio);
  const effectiveWaist = Math.max(20, (m.waist || 74) * widthScaleRatio);
  const effectiveHip = Math.max(26, (m.hip || 99) * widthScaleRatio);
  const effectiveShoulder = Math.max(14, (m.shoulderWidth || 41) * widthScaleRatio);
  const hipRatio = effectiveHip / Math.max(20, m.hip || 99);
  const bustRatio = effectiveBust / Math.max(20, m.bustChest || 94);

  const isSmallOrChildPattern =
    cat === 'childrens' || effectiveBust < 76 || effectiveShoulder < 33 || (m.backLength || 41) * lengthScaleRatio < 33;

  let effectiveBackLen = Math.max(16, (m.backLength || 41) * lengthScaleRatio);
  if (
    lengthScaleRatio === 1 &&
    (cat === 'shirt' ||
      cat === 'dress' ||
      cat === 'traditional' ||
      cat === 'abaya' ||
      cat === 'wedding_dress' ||
      cat === 'jacket' ||
      cat === 'coat' ||
      cat === 'uniform' ||
      cat === 'childrens')
  ) {
    // When user edits 4-core length/chest without touching full backLength, derive torso back proportional to length/bust
    const impliedBack =
      bodyLengthCm <= 85
        ? Math.max(16, bodyLengthCm * 0.56)
        : Math.max(24, Math.min(58, (m.backLength || 41) * clamp(effectiveBust / 94, 0.72, 1.18)));
    if (isSmallOrChildPattern || Math.abs(bodyLengthCm - (params.hemLengthCm || 70)) > 8) {
      effectiveBackLen = impliedBack;
    }
  }

  let effectiveInseam = m.inseam || 78;
  if (cat === 'trousers') {
    const crotchDepthCm = Math.max(10, effectiveHip / 4);
    effectiveInseam = Math.max(22, bodyLengthCm - crotchDepthCm);
  } else if (isSmallOrChildPattern && Math.abs((m.inseam || 78) - 78) < 4) {
    const childScale = clamp(
      Math.min(effectiveBust / 86, effectiveShoulder / 37, (effectiveBackLen + 14) / 53),
      0.52,
      0.95
    );
    effectiveInseam = 78 * childScale;
  } else if (Math.abs(avgPieceScale - 1) > 0.05 || Math.abs(lengthScaleRatio - 1) > 0.08) {
    effectiveInseam = (m.inseam || 78) * clamp(avgPieceScale !== 1 ? avgPieceScale : lengthScaleRatio, 0.6, 1.35);
  }

  const statureRatio = clamp((effectiveInseam + effectiveBackLen) / 119, 0.55, 1.32);
  const effectiveSleeveLen = Math.max(
    20,
    (m.sleeveLength || 60) *
      (isSmallOrChildPattern ? statureRatio : clamp(avgPieceScale, 0.65, 1.35))
  );

  const effectiveMeasurements: BodyMeasurements = {
    ...m,
    bustChest: Number(effectiveBust.toFixed(1)),
    underbust: Number((effectiveBust * 0.86).toFixed(1)),
    waist: Number(effectiveWaist.toFixed(1)),
    hip: Number(effectiveHip.toFixed(1)),
    shoulderWidth: Number(effectiveShoulder.toFixed(1)),
    neck: Number(Math.max(18, (m.neck || 37) * bustRatio).toFixed(1)),
    backLength: Number(effectiveBackLen.toFixed(1)),
    frontLength: Number((effectiveBackLen + 2).toFixed(1)),
    inseam: Number(effectiveInseam.toFixed(1)),
    outseam:
      cat === 'trousers'
        ? Number(bodyLengthCm.toFixed(1))
        : Number((effectiveInseam + Math.max(12, effectiveHip / 4)).toFixed(1)),
    sleeveLength: Number(effectiveSleeveLen.toFixed(1)),
    upperArm: Number(Math.max(12, (m.upperArm || 29) * bustRatio).toFixed(1)),
    wrist: Number(Math.max(9, (m.wrist || 16.5) * bustRatio).toFixed(1)),
    thigh: Number(Math.max(22, (m.thigh || 56) * hipRatio).toFixed(1)),
    knee: Number(Math.max(18, (m.knee || 37) * hipRatio).toFixed(1)),
    calf: Number(Math.max(16, (m.calf || 35) * hipRatio).toFixed(1)),
  };

  return {
    bodyLengthCm,
    sleeveLengthCm,
    widthDeltaCm,
    widthScaleRatio,
    lengthScaleRatio,
    avgPieceScale,
    effectiveMeasurements,
  };
}

export function buildHumanGarmentRig(
  pieces: PatternPiece2D[],
  m: BodyMeasurements,
  params: PatternParameters,
  fabric: FabricItem | null,
  fabricColorHex: string,
  fitHeatmap: boolean,
  showSeams: boolean,
  renderer: THREE.WebGLRenderer,
  options: HumanAvatarOptions = { gender: 'female', skinToneHex: '#dfb5a3', outfitMode: 'pattern' }
): RiggedSceneHandle {
  const rootGroup = new THREE.Group();
  rootGroup.name = 'TailorStudioRig';

  const outfitMode: StudioOutfitMode = options.outfitMode || 'pattern';
  const pieceMetrics = extractPatternPieceMetrics(pieces, params, m);
  const activeBodyM =
    outfitMode === 'pattern' && pieces && pieces.length > 0
      ? pieceMetrics.effectiveMeasurements
      : m;
  const bf = computeBodyFrame(activeBodyM, options.gender);
  const { rootBone, skeleton, bones } = createHumanSkeleton(bf);
  rootGroup.add(rootBone);

  const skinHex = options.skinToneHex || (options.gender === 'female' ? '#dfb5a3' : '#c68d6d');
  const skinMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(skinHex),
    roughness: 0.78,
    metalness: 0.0,
    envMapIntensity: 0.22,
  });

  // 1. Continuous Human Torso + Neck (+3.5cm inside jaw so zero neck seam)
  const radSegs = 72;
  const heightSegs = 56;
  const torsoGeo = new THREE.BufferGeometry();
  const tPos: number[] = [];
  const tUv: number[] = [];
  const tIdx: number[] = [];

  for (let iy = 0; iy <= heightSegs; iy++) {
    const v = iy / heightSegs;
    const y = THREE.MathUtils.lerp(bf.neckTopY + 0.035, bf.crotchY, v);
    for (let ix = 0; ix <= radSegs; ix++) {
      const u = ix / radSegs;
      const theta = u * Math.PI * 2;
      const pt = getTorsoPoint(Math.min(bf.neckTopY, y), theta, bf, 0);
      tPos.push(pt.x, y, pt.z);
      tUv.push(u, 1 - v);
    }
  }
  for (let iy = 0; iy < heightSegs; iy++) {
    for (let ix = 0; ix < radSegs; ix++) {
      const a = iy * (radSegs + 1) + ix;
      const b = a + radSegs + 1;
      const c = b + 1;
      const d = a + 1;
      tIdx.push(a, b, d, b, c, d);
    }
  }
  torsoGeo.setAttribute('position', new THREE.Float32BufferAttribute(tPos, 3));
  torsoGeo.setAttribute('uv', new THREE.Float32BufferAttribute(tUv, 2));
  torsoGeo.setIndex(tIdx);
  torsoGeo.computeVertexNormals();
  smoothCylindricalSeamNormals(torsoGeo, radSegs, heightSegs);
  attachTorsoSkinWeights(torsoGeo, bf);
  rootGroup.add(makeSkinnedMesh(torsoGeo, skinMat, skeleton));

  // 2. UV-Mapped Realistic Face + Hair
  rootGroup.add(buildSkinnedHeadAndHair(bf, skinHex, skeleton, options.gender, renderer));

  // 3. Sculpted Legs & Shoes
  const legHeightSegs = 44;
  const legRadSegs = 28;
  for (const side of [-1, 1]) {
    const legGeo = new THREE.BufferGeometry();
    const lPos: number[] = [];
    const lUv: number[] = [];
    const lIdx: number[] = [];

    for (let iy = 0; iy <= legHeightSegs; iy++) {
      const v = iy / legHeightSegs;
      const y = THREE.MathUtils.lerp(bf.crotchY + 0.03, bf.footH, v);
      const cx = getLegCenterX(y, side, bf);
      const { rx, rz } = getLegRadiusAt(y, bf);

      for (let ix = 0; ix <= legRadSegs; ix++) {
        const u = ix / legRadSegs;
        const theta = u * Math.PI * 2;
        lPos.push(cx + Math.cos(theta) * rx, y, Math.sin(theta) * rz);
        lUv.push(u, 1 - v);
      }
    }
    for (let iy = 0; iy < legHeightSegs; iy++) {
      for (let ix = 0; ix < legRadSegs; ix++) {
        const a = iy * (legRadSegs + 1) + ix;
        const b = a + legRadSegs + 1;
        const c = b + 1;
        const d = a + 1;
        lIdx.push(a, b, d, b, c, d);
      }
    }
    legGeo.setAttribute('position', new THREE.Float32BufferAttribute(lPos, 3));
    legGeo.setAttribute('uv', new THREE.Float32BufferAttribute(lUv, 2));
    legGeo.setIndex(lIdx);
    legGeo.computeVertexNormals();
    smoothCylindricalSeamNormals(legGeo, legRadSegs, legHeightSegs);
    attachLegSkinWeights(legGeo, side, bf);
    rootGroup.add(makeSkinnedMesh(legGeo, skinMat, skeleton));

    rootGroup.add(buildSkinnedShoe(side, bf, skinMat, skeleton));
  }

  // 4. Sculpted Vertical Bind-Pose Arms & Hands
  const armHeightSegs = 32;
  const armRadSegs = 22;
  for (const side of [-1, 1]) {
    const armGeo = new THREE.BufferGeometry();
    const aPos: number[] = [];
    const aUv: number[] = [];
    const aIdx: number[] = [];
    const ax = side * bf.shoulderHalf;
    const az = -0.008;

    for (let iy = 0; iy <= armHeightSegs; iy++) {
      const t = iy / armHeightSegs;
      const y = THREE.MathUtils.lerp(bf.shoulderY + 0.01, bf.shoulderY - bf.armLen, t);
      const r =
        t < 0.16
          ? THREE.MathUtils.lerp(bf.upperArmR * 1.12, bf.upperArmR, t / 0.16)
          : t < 0.50
            ? THREE.MathUtils.lerp(bf.upperArmR, bf.elbowR, (t - 0.16) / 0.34)
            : THREE.MathUtils.lerp(bf.elbowR, bf.wristR, (t - 0.50) / 0.50);

      for (let ix = 0; ix <= armRadSegs; ix++) {
        const u = ix / armRadSegs;
        const theta = u * Math.PI * 2;
        aPos.push(ax + Math.cos(theta) * r, y, az + Math.sin(theta) * r);
        aUv.push(u, 1 - t);
      }
    }
    for (let iy = 0; iy < armHeightSegs; iy++) {
      for (let ix = 0; ix < armRadSegs; ix++) {
        const a = iy * (armRadSegs + 1) + ix;
        const b = a + armRadSegs + 1;
        const c = b + 1;
        const d = a + 1;
        aIdx.push(a, b, d, b, c, d);
      }
    }
    armGeo.setAttribute('position', new THREE.Float32BufferAttribute(aPos, 3));
    armGeo.setAttribute('uv', new THREE.Float32BufferAttribute(aUv, 2));
    armGeo.setIndex(aIdx);
    armGeo.computeVertexNormals();
    smoothCylindricalSeamNormals(armGeo, armRadSegs, armHeightSegs);
    attachArmSkinWeights(armGeo, side, bf);
    rootGroup.add(makeSkinnedMesh(armGeo, skinMat, skeleton));

    rootGroup.add(buildSkinnedHand(side, bf, skinMat, skeleton));
  }

  // 5. Realistic Tailored Garment Assembly
  const garmentGroup = new THREE.Group();
  garmentGroup.name = 'SimulatedGarment';
  rootGroup.add(garmentGroup);

  const cat = params.garmentCategory;
  // Since the mannequin (bf) already adapts to pattern width scale, keep clean wearing-ease radial clearance
  const bustEaseRadCm = clamp((params.bustEaseCm || 6) / (2 * Math.PI), 0.4, 4.5);
  const waistEaseRadCm = clamp((params.waistEaseCm || 4) / (2 * Math.PI), 0.35, 4.0);
  const usesSkirtHipFormula =
    cat === 'skirt' ||
    cat === 'dress' ||
    cat === 'wedding_dress' ||
    cat === 'traditional' ||
    cat === 'abaya' ||
    cat === 'coat';
  const hipEaseRadCm = clamp((usesSkirtHipFormula ? 8 : params.hipEaseCm || 6) / (2 * Math.PI), 0.5, 4.8);
  const flareRadCm = hipEaseRadCm + clamp((params.skirtFlareCm || 0) / (2 * Math.PI), 0, 14);

  const drapeFactor = fabric?.drape ?? 0.65;
  const weightGsm = fabric?.weightGsm ?? 180;
  const stretchFactor = clamp((fabric?.stretchPct ?? 5) / 100, 0, 0.35);
  const fluidity = clamp(drapeFactor * (210 / Math.max(95, weightGsm)), 0.28, 1.35);
  const gravitySag = clamp((weightGsm / 220) * (0.5 + drapeFactor * 0.65), 0.25, 1.35);
  const clothStiffness = clamp(22 + weightGsm / 18 - drapeFactor * 10, 12, 40);
  const clothDamping = clamp(3.8 + (1 - drapeFactor) * 3.0, 3.2, 7.2);
  const foldAmp = clamp(
    0.0025 + drapeFactor * 0.0062 * (210 / Math.max(95, weightGsm)),
    0.0025,
    0.0115
  );
  const primaryFoldCount =
    params.pleatsCount > 0
      ? params.pleatsCount + 8
      : weightGsm > 260
        ? 8
        : drapeFactor > 0.72
          ? 12
          : 10;
  const easeRatio = clamp(params.bustEaseCm / 16, 0, 1);

  type ClothKind = 'torso_skirt' | 'sleeve' | 'trouser_leg';
  interface ClothTarget {
    geo: THREE.BufferGeometry;
    restPos: Float32Array;
    mobility: Float32Array;
    thetas: Float32Array;
    isClosed: boolean;
    rSegs: number;
    hSegs: number;
    kind: ClothKind;
    side: number;
    centerX: number;
    centerZ: number;
  }
  const clothTargets: ClothTarget[] = [];

  const tactileRelief = options.tactileRelief ?? true;

  const makeMatteClothMat = (hex: string, category = 'Cotton', heat = false) => {
    const pbr = createFabricPBRMaps(category, hex, renderer);
    const prof = getFabricMaterialProfile(category);
    const lustrous = prof.isSilk || prof.isSatin || prof.isVelvet;
    if (lustrous) {
      const sheenTint = new THREE.Color(hex || '#17181d').lerp(
        new THREE.Color('#ffffff'),
        prof.isVelvet ? 0.22 : 0.28
      );
      return new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: heat ? null : pbr.map,
        normalMap: heat || !tactileRelief ? null : pbr.normalMap,
        normalScale: pbr.normalScale,
        roughnessMap: heat || !tactileRelief ? null : pbr.roughnessMap,
        roughness: heat || !tactileRelief ? pbr.baseRoughness : 1.0,
        metalness: 0.0,
        sheen: pbr.sheen,
        sheenColor: sheenTint,
        sheenRoughness: prof.sheenRoughness,
        envMapIntensity: prof.envMapIntensity,
        side: THREE.DoubleSide,
        vertexColors: heat,
      });
    }
    return new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: heat ? null : pbr.map,
      normalMap: heat || !tactileRelief ? null : pbr.normalMap,
      normalScale: pbr.normalScale,
      roughnessMap: heat || !tactileRelief ? null : pbr.roughnessMap,
      roughness: heat || !tactileRelief ? pbr.baseRoughness : 1.0,
      metalness: 0.0,
      envMapIntensity: prof.envMapIntensity,
      side: THREE.DoubleSide,
      vertexColors: heat,
    });
  };

  const material = makeMatteClothMat(fabricColorHex, fabric?.category || 'Cotton', fitHeatmap);

  const evaluateTorsoGarmentPoint = (
    topY: number,
    bottomY: number,
    v: number,
    theta: number,
    clearanceAtY: (y: number, theta: number, v: number) => number,
    neckDipAtTheta?: (theta: number) => number,
    allowGravityFolds = true
  ): THREE.Vector3 => {
    const dip = neckDipAtTheta ? neckDipAtTheta(theta) * (1 - smoothstep(0, 0.28, v)) : 0;
    let y = THREE.MathUtils.lerp(topY - dip, bottomY, v);

    const clearanceM = clearanceAtY(y, theta, v) / 100;

    if (allowGravityFolds && y < bf.hipY) {
      // Anchor seamlessly at bf.hipY with zero crotch-taper pinch or shelf discontinuity
      const hipBodyPt = getTorsoPoint(bf.hipY, theta, bf, 0, true);
      const relaxT = smoothstep(bf.hipY, Math.max(bottomY, bf.hipY - 0.24), y);
      const ellipX = Math.cos(theta) * bf.hipRx;
      const ellipZ = Math.sin(theta) * bf.hipRz;
      const baseX = THREE.MathUtils.lerp(hipBodyPt.x, ellipX, relaxT * 0.85);
      const baseZ = THREE.MathUtils.lerp(hipBodyPt.z, ellipZ, relaxT * 0.85);
      const rBase = Math.hypot(baseX, baseZ) || 1;

      const belowT = smoothstep(bf.hipY, bottomY, y);
      const flareGain = 1 + params.skirtFlareCm * 0.028;
      const primaryFold = Math.sin(theta * primaryFoldCount + v * 1.2) * foldAmp * belowT * flareGain;
      const secondaryRipple =
        drapeFactor > 0.52
          ? Math.sin(theta * (primaryFoldCount * 2) - v * 2.1) *
            (foldAmp * 0.32 * drapeFactor) *
            belowT *
            belowT
          : 0;
      const fold = primaryFold + secondaryRipple;
      const targetR = Math.max(0.05, rBase + clearanceM + fold);
      const scale = targetR / rBase;
      const x = baseX * scale;
      const z = baseZ * scale;

      // Catenary gravity sag between pleat crests near the bottom hem
      const hemSag =
        belowT * belowT * 0.0045 * gravitySag * Math.max(0, -Math.sin(theta * primaryFoldCount));
      y -= hemSag;
      return new THREE.Vector3(x, y, z);
    }

    const bodyRefY = Math.max(bf.crotchY - 0.02, Math.min(bf.neckTopY, y));
    const bodyPt = getTorsoPoint(bodyRefY, theta, bf, 0, allowGravityFolds);

    let x = bodyPt.x;
    let z = bodyPt.z;
    const rHoriz = Math.hypot(bodyPt.x, bodyPt.z);
    if (rHoriz > 1e-4) {
      const scale = (rHoriz + clearanceM) / rHoriz;
      x = bodyPt.x * scale;
      z = bodyPt.z * scale;
    }

    return new THREE.Vector3(x, y, z);
  };

  // Supports both full closed wraps AND open-front jackets/boleros/shirts (thetaSpan < 2*PI)!
  const buildSkinnedTorsoGarment = (
    topY: number,
    bottomY: number,
    mat: THREE.Material,
    rSegs: number,
    hSegs: number,
    clearanceAtY: (y: number, theta: number, v: number) => number,
    neckDipAtTheta?: (theta: number) => number,
    useHeat = false,
    thetaRange?: (v: number, y: number) => { start: number; span: number },
    enableCloth = true
  ) => {
    const geo = new THREE.BufferGeometry();
    const positions: number[] = [];
    const uvs: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];
    const mobilities: number[] = [];
    const thetas: number[] = [];
    const heatColor = new THREE.Color();
    const isClosed = !thetaRange;

    for (let iy = 0; iy <= hSegs; iy++) {
      const v = iy / hSegs;
      const sampleY = THREE.MathUtils.lerp(topY, bottomY, v);
      const { start, span } = thetaRange ? thetaRange(v, sampleY) : { start: 0, span: Math.PI * 2 };

      for (let ix = 0; ix <= rSegs; ix++) {
        const u = ix / rSegs;
        const theta = start + u * span;
        const pt = evaluateTorsoGarmentPoint(
          topY,
          bottomY,
          v,
          theta,
          clearanceAtY,
          neckDipAtTheta,
          enableCloth
        );

        positions.push(pt.x, pt.y, pt.z);
        uvs.push(u, 1 - v);
        thetas.push(theta);

        let mob = 0;
        if (enableCloth) {
          if (pt.y < bf.waistY && pt.y >= bf.hipY) {
            mob = smoothstep(bf.waistY, bf.hipY, pt.y) * 0.16;
          } else if (pt.y < bf.hipY) {
            const belowT = smoothstep(bf.hipY, bottomY, pt.y);
            mob = 0.16 + Math.pow(belowT, 1.35) * 0.84;
          } else if (pt.y < bf.chestY) {
            mob = smoothstep(bf.chestY, bf.waistY, pt.y) * 0.04;
          }
        }
        mobilities.push(mob);

        if (useHeat) {
          if (easeRatio < 0.25) heatColor.setRGB(0.95, 0.32, 0.24);
          else if (easeRatio < 0.65) heatColor.setRGB(0.12, 0.76, 0.58);
          else heatColor.setRGB(0.18, 0.68, 0.95);
          colors.push(heatColor.r, heatColor.g, heatColor.b);
        }
      }
    }

    for (let iy = 0; iy < hSegs; iy++) {
      for (let ix = 0; ix < rSegs; ix++) {
        const a = iy * (rSegs + 1) + ix;
        const b = a + rSegs + 1;
        const c = b + 1;
        const d = a + 1;
        indices.push(a, b, d, b, c, d);
      }
    }

    const posArr = new Float32Array(positions);
    geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    if (useHeat) geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    if (isClosed) smoothCylindricalSeamNormals(geo, rSegs, hSegs);
    attachTorsoSkinWeights(geo, bf);

    if (enableCloth && bottomY < bf.waistY - 0.03) {
      clothTargets.push({
        geo,
        restPos: new Float32Array(posArr),
        mobility: new Float32Array(mobilities),
        thetas: new Float32Array(thetas),
        isClosed,
        rSegs,
        hSegs,
        kind: 'torso_skirt',
        side: 0,
        centerX: 0,
        centerZ: 0,
      });
    }

    return makeSkinnedMesh(geo, mat, skeleton);
  };

  const addSkinnedSleeve = (
    side: number,
    mat: THREE.Material,
    sleeveFrac: number,
    topR: number,
    endR: number,
    useHeat: boolean
  ) => {
    const sSegY = 42;
    const sSegR = 32;
    const geo = new THREE.BufferGeometry();
    const positions: number[] = [];
    const uvs: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];
    const mobilities: number[] = [];
    const thetas: number[] = [];
    const hc = new THREE.Color();

    const ax = side * (bf.shoulderHalf - 0.008);
    const az = -0.008;
    const startY = bf.shoulderY + 0.012;
    const endY = bf.shoulderY - bf.armLen * sleeveFrac;

    for (let iy = 0; iy <= sSegY; iy++) {
      const t = iy / sSegY;
      const y = THREE.MathUtils.lerp(startY, endY, t);
      const bodyArmR =
        t * sleeveFrac < 0.5
          ? THREE.MathUtils.lerp(bf.upperArmR, bf.elbowR, (t * sleeveFrac) / 0.5)
          : THREE.MathUtils.lerp(bf.elbowR, bf.wristR, (t * sleeveFrac - 0.5) / 0.5);

      const targetR = THREE.MathUtils.lerp(topR, endR, Math.pow(t, 0.9));
      const r = Math.max(bodyArmR + 0.015, targetR);
      const capTaper = t < 0.12 ? 1 - (1 - t / 0.12) * 0.14 : 1.0;

      for (let ix = 0; ix <= sSegR; ix++) {
        const u = ix / sSegR;
        const theta = u * Math.PI * 2;
        const sleeveFold =
          t > 0.45 && endR > topR * 1.05
            ? Math.sin(theta * 8) * 0.0025 * smoothstep(0.45, 1.0, t) * drapeFactor
            : 0;
        const rx = r * capTaper + sleeveFold;
        positions.push(ax + Math.cos(theta) * rx, y, az + Math.sin(theta) * rx);
        uvs.push(u, 1 - t);
        thetas.push(theta);
        const flareMult = endR > topR * 1.05 ? 0.34 : 0.16;
        mobilities.push(smoothstep(0.35, 1.0, t) * flareMult);
        if (useHeat) {
          if (easeRatio < 0.25) hc.setRGB(0.95, 0.32, 0.24);
          else if (easeRatio < 0.65) hc.setRGB(0.12, 0.76, 0.58);
          else hc.setRGB(0.18, 0.68, 0.95);
          colors.push(hc.r, hc.g, hc.b);
        }
      }
    }

    for (let iy = 0; iy < sSegY; iy++) {
      for (let ix = 0; ix < sSegR; ix++) {
        const a = iy * (sSegR + 1) + ix;
        const b = a + sSegR + 1;
        const c = b + 1;
        const d = a + 1;
        indices.push(a, b, d, b, c, d);
      }
    }
    const posArr = new Float32Array(positions);
    geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    if (useHeat) geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    smoothCylindricalSeamNormals(geo, sSegR, sSegY);
    attachArmSkinWeights(geo, side, bf);
    clothTargets.push({
      geo,
      restPos: new Float32Array(posArr),
      mobility: new Float32Array(mobilities),
      thetas: new Float32Array(thetas),
      isClosed: true,
      rSegs: sSegR,
      hSegs: sSegY,
      kind: 'sleeve',
      side,
      centerX: ax,
      centerZ: az,
    });
    garmentGroup.add(makeSkinnedMesh(geo, mat, skeleton));
  };

  // Recorded exact garment specs so seam/topstitch paths match rendered meshes 1-to-1
  interface TorsoSeamSpec {
    topY: number;
    botY: number;
    clearance: (y: number, theta: number, v: number) => number;
    neckDip?: (theta: number) => number;
    allowFolds: boolean;
    hasWaistSeam: boolean;
    hasPlacket: boolean;
    hasDarts: boolean;
    hasBackSeam: boolean;
    hasHemStitch: boolean;
    hasArmhole: boolean;
    hasShoulder: boolean;
    hasNeckline: boolean;
  }
  interface WaistbandSeamSpec {
    wbTopY: number;
    wbBotY: number;
    clearance: (y: number, theta: number, v: number) => number;
    hasFlyJStitch: boolean;
    flyTopY?: number;
    flyBotY?: number;
    flyClearance?: (y: number, theta: number, v: number) => number;
  }
  interface SleeveSeamSpec {
    sleeveFrac: number;
    topR: number;
    endR: number;
  }
  interface TrouserSeamSpec {
    outseamCm: number;
    legOpenCm: number;
    isPalazzo: boolean;
  }

  let activeUpperSpec: TorsoSeamSpec | null = null;
  let activeSkirtSpec: TorsoSeamSpec | null = null;
  let activeWaistbandSpec: WaistbandSeamSpec | null = null;
  let activeSleeveSpec: SleeveSeamSpec | null = null;
  let activeTrouserSpec: TrouserSeamSpec | null = null;

  const addTrousersGeometry = (
    trouserMat: THREE.Material,
    outseamCm: number,
    legOpenCm: number,
    useHeat: boolean,
    isPalazzo = false,
    includeWaistband = true
  ) => {
    const topY = bf.waistY + 0.018;
    const crotchBottomY = bf.crotchY - 0.018;
    const hemY = Math.max(bf.footH + (isPalazzo ? 0.025 : 0.048), topY - outseamCm / 100);
    const thighExtraM = Math.max(isPalazzo ? 0.028 : 0.017, params.hipEaseCm / (2 * Math.PI * 100) + 0.008);
    const ankleR = Math.max(bf.ankleR + 0.016, legOpenCm / (2 * Math.PI * 100));

    const pelvicClearance = (y: number, theta: number) => {
      const t = smoothstep(topY, crotchBottomY, y);
      const pleat =
        params.pleatsCount > 0 && Math.sin(theta) > 0
          ? Math.sin(theta * 10) * 0.35 * t
          : 0;
      return Math.max(0.9, THREE.MathUtils.lerp(waistEaseRadCm + 0.5, hipEaseRadCm + 0.8, t) + pleat);
    };

    // Seamless Pelvic Rise + Crotch Saddle (strictly outside torso skin with zero gaps)
    garmentGroup.add(
      buildSkinnedTorsoGarment(
        topY,
        crotchBottomY,
        trouserMat,
        72,
        28,
        pelvicClearance,
        undefined,
        useHeat,
        undefined,
        false
      )
    );

    // Closed under-crotch saddle bridge skinned cleanly to Hips so zero skin peeks between legs
    const crotchBridgeGeo = new THREE.CapsuleGeometry(bf.hipRz * 0.56, bf.hipRx * 0.78, 8, 18);
    crotchBridgeGeo.rotateZ(Math.PI / 2);
    crotchBridgeGeo.scale(1.0, 0.58, 0.90);
    crotchBridgeGeo.translate(0, bf.crotchY - 0.002, 0.004);
    attachRigidSkinWeights(crotchBridgeGeo, 0);
    garmentGroup.add(makeSkinnedMesh(crotchBridgeGeo, trouserMat, skeleton));

    if (includeWaistband) {
      const wbTopY = topY + 0.002;
      const wbBotY = topY - 0.032;
      const wbClearance = (y: number) => {
        const t = smoothstep(wbTopY, wbBotY, y);
        const edgeSoft = smoothstep(0, 0.16, t) * (1 - smoothstep(0.84, 1, t));
        return Math.max(0.95, waistEaseRadCm + 0.58) + edgeSoft * 0.16;
      };
      garmentGroup.add(
        buildSkinnedTorsoGarment(
          wbTopY,
          wbBotY,
          trouserMat,
          76,
          14,
          wbClearance,
          undefined,
          useHeat,
          undefined,
          false
        )
      );
      activeWaistbandSpec = {
        wbTopY,
        wbBotY,
        clearance: wbClearance,
        hasFlyJStitch: true,
        flyTopY: topY,
        flyBotY: crotchBottomY,
        flyClearance: pelvicClearance,
      };
    }

    activeTrouserSpec = { outseamCm, legOpenCm, isPalazzo };

    // Unified Leg Tubes overlapping up to hipY so hips and thighs join smoothly
    const legStartY = bf.hipY - 0.01;
    const lSegY = 56;
    const lSegR = 40;
    for (const side of [-1, 1]) {
      const legGeo = new THREE.BufferGeometry();
      const lPos: number[] = [];
      const lUv: number[] = [];
      const lCol: number[] = [];
      const lIdx: number[] = [];
      const lMob: number[] = [];
      const lTheta: number[] = [];
      const hc = new THREE.Color();

      for (let iy = 0; iy <= lSegY; iy++) {
        const v = iy / lSegY;
        const y = THREE.MathUtils.lerp(legStartY, hemY, v);
        const legV = smoothstep(bf.crotchY, hemY, y);
        const hipBlend = 1 - smoothstep(legStartY, bf.crotchY - 0.04, y);
        const cx = THREE.MathUtils.lerp(getLegCenterX(y, side, bf), side * bf.legTopX * 0.88, hipBlend);
        const bodyLeg = getLegRadiusAt(Math.min(bf.crotchY, y), bf);
        const targetRx = THREE.MathUtils.lerp(bodyLeg.rx + thighExtraM, ankleR, Math.pow(legV, 0.82));
        const targetRz = THREE.MathUtils.lerp(
          bodyLeg.rz + thighExtraM,
          ankleR * (isPalazzo ? 1.04 : 1.02),
          Math.pow(legV, 0.82)
        );
        const rx = Math.max(bodyLeg.rx + 0.012, targetRx) + hipBlend * 0.012;
        const rz = Math.max(bodyLeg.rz + 0.012, targetRz) + hipBlend * 0.010;
        const legMob = smoothstep(0.58, 1.0, legV) * (isPalazzo ? 0.42 : 0.24);

        for (let ix = 0; ix <= lSegR; ix++) {
          const u = ix / lSegR;
          const theta = u * Math.PI * 2;
          const crease = Math.abs(Math.sin(theta)) > 0.94 ? 0.0025 : 0;
          lPos.push(cx + Math.cos(theta) * rx, y, Math.sin(theta) * (rz + crease));
          lUv.push(u, 1 - v);
          lMob.push(legMob);
          lTheta.push(theta);
          if (useHeat) {
            if (easeRatio < 0.25) hc.setRGB(0.95, 0.32, 0.24);
            else if (easeRatio < 0.65) hc.setRGB(0.12, 0.76, 0.58);
            else hc.setRGB(0.18, 0.68, 0.95);
            lCol.push(hc.r, hc.g, hc.b);
          }
        }
      }
      for (let iy = 0; iy < lSegY; iy++) {
        for (let ix = 0; ix < lSegR; ix++) {
          const a = iy * (lSegR + 1) + ix;
          const b = a + lSegR + 1;
          const c = b + 1;
          const d = a + 1;
          lIdx.push(a, b, d, b, c, d);
        }
      }
      const posArr = new Float32Array(lPos);
      legGeo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
      legGeo.setAttribute('uv', new THREE.Float32BufferAttribute(lUv, 2));
      if (useHeat) legGeo.setAttribute('color', new THREE.Float32BufferAttribute(lCol, 3));
      legGeo.setIndex(lIdx);
      legGeo.computeVertexNormals();
      smoothCylindricalSeamNormals(legGeo, lSegR, lSegY);
      attachLegSkinWeights(legGeo, side, bf, false);
      clothTargets.push({
        geo: legGeo,
        restPos: new Float32Array(posArr),
        mobility: new Float32Array(lMob),
        thetas: new Float32Array(lTheta),
        isClosed: true,
        rSegs: lSegR,
        hSegs: lSegY,
        kind: 'trouser_leg',
        side,
        centerX: bf.ankleX * side,
        centerZ: 0,
      });
      garmentGroup.add(makeSkinnedMesh(legGeo, trouserMat, skeleton));
    }
  };

  const getGarmentAnchor = (y: number, theta: number, easeCm: number) => {
    const bodyRefY = Math.max(bf.crotchY - 0.02, Math.min(bf.neckTopY, y));
    const bodyPt = getTorsoPoint(bodyRefY, theta, bf, 0);
    const clearanceM = easeCm / 100;
    const rHoriz = Math.hypot(bodyPt.x, bodyPt.z);
    if (rHoriz > 1e-4) {
      const scale = (rHoriz + clearanceM) / rHoriz;
      return new THREE.Vector3(bodyPt.x * scale, y, bodyPt.z * scale);
    }
    return new THREE.Vector3(bodyPt.x, y, bodyPt.z);
  };

  const addNotchedLapels = (lapelMat: THREE.Material, neckTopY: number, isCoat = false) => {
    const lapelDepth = isCoat ? 0.19 : 0.165;
    const lapelWidth = isCoat ? 0.042 : 0.032;
    const lapelBaseClear = (isCoat ? bustEaseRadCm + 1.15 : bustEaseRadCm + 0.45) / 100;
    for (const side of [-1, 1]) {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 14; i++) {
        const t = i / 14;
        const y = THREE.MathUtils.lerp(neckTopY - 0.012, bf.chestY - lapelDepth * 0.55, t);
        const angleCenter = Math.PI / 2 - side * THREE.MathUtils.lerp(0.32, 0.07, t);
        const pt = getGarmentAnchor(y, angleCenter, lapelBaseClear * 100 + 0.32);
        pts.push(pt);
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      const geo = new THREE.TubeGeometry(curve, 24, lapelWidth * 0.34, 12, false);
      geo.scale(1.25, 1.0, 0.32);
      attachRigidSkinWeights(geo, 2);
      garmentGroup.add(makeSkinnedMesh(geo, lapelMat, skeleton));
    }
  };

  const addFrontPocketFlaps = (
    pocketMat: THREE.Material,
    yPos: number,
    widthM: number,
    heightM: number,
    xSpread: number,
    easeCm: number
  ) => {
    const boneIdx = yPos >= bf.chestY - 0.04 ? 2 : 1;
    for (const side of [-1, 1]) {
      const th = Math.PI / 2 - side * xSpread;
      const centerPt = getGarmentAnchor(yPos, th, easeCm + 0.24);
      const pGeo = new THREE.BoxGeometry(widthM, heightM, 0.005);
      pGeo.rotateY(-side * xSpread * 0.85);
      pGeo.translate(centerPt.x, yPos, centerPt.z + 0.002);
      attachRigidSkinWeights(pGeo, boneIdx);
      garmentGroup.add(makeSkinnedMesh(pGeo, pocketMat, skeleton));
    }
  };

  if (outfitMode === 'lookbook') {
    const lbCat = cat;
    if (lbCat === 'jacket' || lbCat === 'suit') {
      const suitMat = makeMatteClothMat(fabricColorHex || '#1e293b', 'Wool', fitHeatmap);
      const innerWhiteMat = makeMatteClothMat('#ffffff', 'Cotton', fitHeatmap);
      addTrousersGeometry(suitMat, 101, 38, fitHeatmap, false, false);
      garmentGroup.add(
        buildSkinnedTorsoGarment(
          bf.neckBaseY - 0.005,
          bf.waistY,
          innerWhiteMat,
          60,
          28,
          (y) => THREE.MathUtils.lerp(0.85, 1.25, smoothstep(bf.neckBaseY, bf.waistY, y)),
          (theta) => (Math.sin(theta) > 0 ? Math.pow(Math.sin(theta), 2.2) * 0.02 : 0.004),
          fitHeatmap
        )
      );
      const jacketTopY = bf.neckBaseY - 0.012;
      const jacketBotY = bf.hipY - 0.02;
      const jacketClear = (y: number) => {
        if (y >= bf.chestY) return THREE.MathUtils.lerp(0.95, 1.65, smoothstep(bf.neckBaseY, bf.chestY, y));
        if (y >= bf.waistY) return THREE.MathUtils.lerp(1.65, 1.75, smoothstep(bf.chestY, bf.waistY, y));
        return THREE.MathUtils.lerp(1.75, 1.85, smoothstep(bf.waistY, jacketBotY, y));
      };
      const jacketDip = (theta: number) => (Math.sin(theta) <= 0 ? 0.006 : Math.pow(Math.sin(theta), 2.2) * 0.12);
      garmentGroup.add(
        buildSkinnedTorsoGarment(jacketTopY, jacketBotY, suitMat, 76, 48, jacketClear, jacketDip, fitHeatmap)
      );
      addNotchedLapels(suitMat, jacketTopY, false);
      addFrontPocketFlaps(suitMat, bf.waistY - 0.03, 0.08, 0.025, 0.55, 1.75);
      for (const side of [-1, 1]) {
        addSkinnedSleeve(side, suitMat, 0.88, bf.upperArmR + 0.022, bf.wristR + 0.018, fitHeatmap);
      }
      activeUpperSpec = {
        topY: jacketTopY,
        botY: jacketBotY,
        clearance: jacketClear,
        neckDip: jacketDip,
        allowFolds: true,
        hasWaistSeam: false,
        hasPlacket: true,
        hasDarts: true,
        hasBackSeam: true,
        hasHemStitch: true,
        hasArmhole: true,
        hasShoulder: true,
        hasNeckline: true,
      };
      activeSleeveSpec = { sleeveFrac: 0.88, topR: bf.upperArmR + 0.022, endR: bf.wristR + 0.018 };
    } else if (lbCat === 'coat') {
      const coatMat = makeMatteClothMat(fabricColorHex || '#78350f', 'Wool', fitHeatmap);
      const coatTopY = bf.neckBaseY - 0.012;
      const coatBotY = bf.crotchY - 0.12;
      const coatClear = (y: number, theta: number) => {
        if (y >= bf.chestY) return THREE.MathUtils.lerp(1.0, 1.85, smoothstep(bf.neckBaseY, bf.chestY, y));
        if (y >= bf.waistY) return THREE.MathUtils.lerp(1.85, 1.95, smoothstep(bf.chestY, bf.waistY, y));
        const t = smoothstep(bf.waistY, coatBotY, y);
        return THREE.MathUtils.lerp(1.95, 2.55, t) + Math.sin(theta * 8) * 0.15 * t;
      };
      const coatDip = (theta: number) => (Math.sin(theta) > 0 ? Math.pow(Math.sin(theta), 2.2) * 0.14 : 0.006);
      garmentGroup.add(
        buildSkinnedTorsoGarment(coatTopY, coatBotY, coatMat, 80, 56, coatClear, coatDip, fitHeatmap)
      );
      addNotchedLapels(coatMat, coatTopY, true);
      addFrontPocketFlaps(coatMat, bf.waistY - 0.02, 0.09, 0.03, 0.58, 1.95);
      for (const side of [-1, 1]) {
        addSkinnedSleeve(side, coatMat, 0.92, bf.upperArmR + 0.028, bf.wristR + 0.022, fitHeatmap);
      }
      activeUpperSpec = {
        topY: coatTopY,
        botY: coatBotY,
        clearance: coatClear,
        neckDip: coatDip,
        allowFolds: true,
        hasWaistSeam: true,
        hasPlacket: true,
        hasDarts: true,
        hasBackSeam: true,
        hasHemStitch: true,
        hasArmhole: true,
        hasShoulder: true,
        hasNeckline: true,
      };
      activeSleeveSpec = { sleeveFrac: 0.92, topR: bf.upperArmR + 0.028, endR: bf.wristR + 0.022 };
    } else if (lbCat === 'abaya') {
      const abayaMat = makeMatteClothMat(fabricColorHex || '#0f172a', 'Silk', fitHeatmap);
      const abayaTopY = bf.neckBaseY - 0.008;
      const abayaBotY = bf.footH + 0.06;
      const abayaClear = (y: number, theta: number) => {
        if (y >= bf.chestY) return THREE.MathUtils.lerp(0.95, 1.5, smoothstep(bf.neckBaseY, bf.chestY, y));
        if (y >= bf.hipY) return THREE.MathUtils.lerp(1.5, 2.4, smoothstep(bf.chestY, bf.hipY, y));
        const t = smoothstep(bf.hipY, abayaBotY, y);
        return THREE.MathUtils.lerp(2.4, 5.2, t) + Math.sin(theta * 12) * 0.3 * t;
      };
      const abayaDip = (theta: number) => (Math.sin(theta) > 0 ? Math.pow(Math.sin(theta), 2.5) * 0.025 : 0.005);
      garmentGroup.add(
        buildSkinnedTorsoGarment(abayaTopY, abayaBotY, abayaMat, 84, 64, abayaClear, abayaDip, fitHeatmap)
      );
      for (const side of [-1, 1]) {
        addSkinnedSleeve(side, abayaMat, 0.94, bf.upperArmR + 0.02, bf.wristR + 0.016, fitHeatmap);
      }
      activeUpperSpec = {
        topY: abayaTopY,
        botY: abayaBotY,
        clearance: abayaClear,
        neckDip: abayaDip,
        allowFolds: true,
        hasWaistSeam: false,
        hasPlacket: false,
        hasDarts: false,
        hasBackSeam: true,
        hasHemStitch: true,
        hasArmhole: true,
        hasShoulder: true,
        hasNeckline: true,
      };
      activeSleeveSpec = { sleeveFrac: 0.94, topR: bf.upperArmR + 0.02, endR: bf.wristR + 0.016 };
    } else if (lbCat === 'wedding_dress') {
      const bridalMat = makeMatteClothMat(fabricColorHex || '#f8fafc', 'Satin', fitHeatmap);
      const dressTopY = bf.neckBaseY - 0.014;
      const dressBotY = bf.footH + 0.04;
      const bridalClear = (y: number, theta: number) => {
        const base = evalProfileClearance(
          [
            [dressBotY, 9.5],
            [bf.hipY, 2.2],
            [bf.waistY, 0.72],
            [bf.chestY, 0.95],
            [bf.neckBaseY, 0.7],
          ],
          y
        );
        const t = smoothstep(bf.hipY, dressBotY, y);
        return base + Math.sin(theta * 16) * 0.5 * t;
      };
      const bridalDip = (theta: number) => (Math.sin(theta) > 0 ? Math.pow(Math.sin(theta), 1.8) * 0.08 : 0.01);
      garmentGroup.add(
        buildSkinnedTorsoGarment(dressTopY, dressBotY, bridalMat, 84, 66, bridalClear, bridalDip, fitHeatmap)
      );
      for (const side of [-1, 1]) {
        addSkinnedSleeve(side, bridalMat, 0.92, bf.upperArmR + 0.018, bf.wristR + 0.015, fitHeatmap);
      }
      activeUpperSpec = {
        topY: dressTopY,
        botY: dressBotY,
        clearance: bridalClear,
        neckDip: bridalDip,
        allowFolds: true,
        hasWaistSeam: true,
        hasPlacket: false,
        hasDarts: true,
        hasBackSeam: true,
        hasHemStitch: true,
        hasArmhole: true,
        hasShoulder: true,
        hasNeckline: true,
      };
      activeSleeveSpec = { sleeveFrac: 0.92, topR: bf.upperArmR + 0.018, endR: bf.wristR + 0.015 };
    } else if (lbCat === 'skirt') {
      const skirtMat = makeMatteClothMat(fabricColorHex || '#0f766e', 'Cotton', fitHeatmap);
      const blouseMat = makeMatteClothMat('#ffffff', 'Silk', fitHeatmap);
      const topY = bf.neckBaseY - 0.008;
      const skirtBotY = bf.footH + 0.28;
      const blouseClear = (y: number) => THREE.MathUtils.lerp(0.75, 0.85, smoothstep(topY, bf.waistY, y));
      garmentGroup.add(
        buildSkinnedTorsoGarment(topY, bf.waistY - 0.01, blouseMat, 68, 32, blouseClear, undefined, fitHeatmap, undefined, false)
      );
      for (const side of [-1, 1]) {
        addSkinnedSleeve(side, blouseMat, 0.35, bf.upperArmR + 0.016, bf.upperArmR + 0.012, fitHeatmap);
      }
      const skirtClear = (y: number, theta: number) => {
        const t = smoothstep(bf.waistY, skirtBotY, y);
        return THREE.MathUtils.lerp(1.05, 3.2, t) + Math.sin(theta * 12) * 0.35 * t;
      };
      garmentGroup.add(
        buildSkinnedTorsoGarment(bf.waistY, skirtBotY, skirtMat, 80, 44, skirtClear, undefined, fitHeatmap)
      );
      activeUpperSpec = {
        topY,
        botY: bf.waistY - 0.01,
        clearance: blouseClear,
        allowFolds: false,
        hasWaistSeam: false,
        hasPlacket: false,
        hasDarts: true,
        hasBackSeam: true,
        hasHemStitch: false,
        hasArmhole: true,
        hasShoulder: true,
        hasNeckline: true,
      };
      activeSkirtSpec = {
        topY: bf.waistY,
        botY: skirtBotY,
        clearance: skirtClear,
        allowFolds: true,
        hasWaistSeam: false,
        hasPlacket: false,
        hasDarts: true,
        hasBackSeam: false,
        hasHemStitch: true,
        hasArmhole: false,
        hasShoulder: false,
        hasNeckline: false,
      };
      activeSleeveSpec = { sleeveFrac: 0.35, topR: bf.upperArmR + 0.016, endR: bf.upperArmR + 0.012 };
    } else if (lbCat === 'trousers' || lbCat === 'uniform') {
      const pantMat = makeMatteClothMat(fabricColorHex || '#1e293b', 'Wool', fitHeatmap);
      const shirtMat = makeMatteClothMat('#ffffff', 'Cotton', fitHeatmap);
      addTrousersGeometry(pantMat, 102, 38, fitHeatmap, false, false);
      const shTopY = bf.neckBaseY - 0.008;
      const shBotY = bf.hipY - 0.02;
      const shClear = (y: number) => THREE.MathUtils.lerp(0.9, 1.6, smoothstep(bf.neckBaseY, bf.hipY, y));
      garmentGroup.add(
        buildSkinnedTorsoGarment(shTopY, shBotY, shirtMat, 72, 36, shClear, undefined, fitHeatmap)
      );
      for (const side of [-1, 1]) {
        addSkinnedSleeve(side, shirtMat, 0.88, bf.upperArmR + 0.018, bf.wristR + 0.015, fitHeatmap);
      }
      activeUpperSpec = {
        topY: shTopY,
        botY: shBotY,
        clearance: shClear,
        allowFolds: true,
        hasWaistSeam: false,
        hasPlacket: true,
        hasDarts: false,
        hasBackSeam: true,
        hasHemStitch: true,
        hasArmhole: true,
        hasShoulder: true,
        hasNeckline: true,
      };
      activeSleeveSpec = { sleeveFrac: 0.88, topR: bf.upperArmR + 0.018, endR: bf.wristR + 0.015 };
    } else if (lbCat === 'childrens') {
      const tunicMat = makeMatteClothMat(fabricColorHex || '#f43f5e', 'Cotton', fitHeatmap);
      const tunicTopY = bf.neckBaseY - 0.005;
      const tunicBotY = bf.crotchY + 0.05;
      const tunicClear = (y: number, theta: number) => {
        const t = smoothstep(bf.neckBaseY, tunicBotY, y);
        return THREE.MathUtils.lerp(0.75, 1.8, t) + Math.sin(theta * 10) * 0.2 * t;
      };
      garmentGroup.add(
        buildSkinnedTorsoGarment(tunicTopY, tunicBotY, tunicMat, 72, 36, tunicClear, undefined, fitHeatmap)
      );
      for (const side of [-1, 1]) {
        addSkinnedSleeve(side, tunicMat, 0.45, bf.upperArmR + 0.012, bf.upperArmR + 0.01, fitHeatmap);
      }
      activeUpperSpec = {
        topY: tunicTopY,
        botY: tunicBotY,
        clearance: tunicClear,
        allowFolds: true,
        hasWaistSeam: false,
        hasPlacket: false,
        hasDarts: false,
        hasBackSeam: true,
        hasHemStitch: true,
        hasArmhole: true,
        hasShoulder: true,
        hasNeckline: true,
      };
      activeSleeveSpec = { sleeveFrac: 0.45, topR: bf.upperArmR + 0.012, endR: bf.upperArmR + 0.01 };
    } else {
      if (options.gender === 'female') {
        const dressTopY = bf.neckBaseY - 0.016;
        const dressBotY = Math.max(bf.footH + 0.14, bf.crotchY - 0.36);
        const waistFrac = clamp((dressTopY - bf.waistY) / Math.max(0.1, dressTopY - dressBotY), 0.25, 0.55);

        const dressMaps = createHabeshaWomanDressMaps(waistFrac, renderer);
        const dressMat = new THREE.MeshPhysicalMaterial({
          color: 0xffffff,
          map: fitHeatmap ? null : dressMaps.map,
          normalMap: fitHeatmap || !tactileRelief ? null : dressMaps.normalMap,
          normalScale: new THREE.Vector2(0.58, 0.58),
          roughnessMap: fitHeatmap || !tactileRelief ? null : dressMaps.roughnessMap,
          roughness: fitHeatmap || !tactileRelief ? 0.82 : 1.0,
          metalness: 0.0,
          sheen: 0.48,
          sheenColor: new THREE.Color('#1e3a8a'),
          sheenRoughness: 0.62,
          envMapIntensity: 0.16,
          side: THREE.DoubleSide,
          vertexColors: fitHeatmap,
        });

        const sleeveMaps = createHabeshaSleeveMaps('female', renderer);
        const sleeveMat = new THREE.MeshPhysicalMaterial({
          color: 0xffffff,
          map: fitHeatmap ? null : sleeveMaps.map,
          normalMap: fitHeatmap || !tactileRelief ? null : sleeveMaps.normalMap,
          normalScale: new THREE.Vector2(0.62, 0.62),
          roughnessMap: fitHeatmap || !tactileRelief ? null : sleeveMaps.roughnessMap,
          roughness: fitHeatmap || !tactileRelief ? 0.78 : 1.0,
          metalness: 0.0,
          sheen: 0.58,
          sheenColor: new THREE.Color('#1e40af'),
          sheenRoughness: 0.58,
          envMapIntensity: 0.18,
          side: THREE.DoubleSide,
          vertexColors: fitHeatmap,
        });

        const dressClear = (y: number, theta: number) => {
          const base = evalProfileClearance(
            [
              [dressBotY, 10.5],
              [bf.hipY, 2.2],
              [bf.waistY, 0.75],
              [bf.chestY, 1.0],
              [dressTopY, 0.65],
            ],
            y
          );
          const skirtT = smoothstep(bf.hipY, dressBotY, y);
          return base + Math.sin(theta * 14) * 0.65 * skirtT;
        };
        const dressDip = (theta: number) => {
          const sinT = Math.sin(theta);
          if (sinT <= 0.05) return 0.018;
          return Math.pow(sinT, 1.45) * 0.092 + Math.pow(Math.cos(theta), 2) * 0.016;
        };

        garmentGroup.add(
          buildSkinnedTorsoGarment(dressTopY, dressBotY, dressMat, 84, 62, dressClear, dressDip, fitHeatmap)
        );
        for (const side of [-1, 1]) {
          addSkinnedSleeve(side, sleeveMat, 0.90, bf.upperArmR + 0.015, bf.wristR + 0.017, fitHeatmap);
        }
        activeUpperSpec = {
          topY: dressTopY,
          botY: dressBotY,
          clearance: dressClear,
          neckDip: dressDip,
          allowFolds: true,
          hasWaistSeam: true,
          hasPlacket: false,
          hasDarts: true,
          hasBackSeam: true,
          hasHemStitch: true,
          hasArmhole: true,
          hasShoulder: true,
          hasNeckline: true,
        };
        activeSleeveSpec = { sleeveFrac: 0.90, topR: bf.upperArmR + 0.015, endR: bf.wristR + 0.017 };
      } else {
        const whiteTrouserMat = makeMatteClothMat('#f3f5f8', 'Cotton', fitHeatmap);
        addTrousersGeometry(whiteTrouserMat, Math.max(96, m.outseam - 2 || 98), 36, fitHeatmap, false, false);

        const shirtMaps = createHabeshaManShirtMaps(renderer);
        const shirtMat = new THREE.MeshPhysicalMaterial({
          color: 0xffffff,
          map: fitHeatmap ? null : shirtMaps.map,
          normalMap: fitHeatmap || !tactileRelief ? null : shirtMaps.normalMap,
          normalScale: new THREE.Vector2(0.58, 0.58),
          roughnessMap: fitHeatmap || !tactileRelief ? null : shirtMaps.roughnessMap,
          roughness: fitHeatmap || !tactileRelief ? 0.86 : 1.0,
          metalness: 0.0,
          sheen: 0.22,
          sheenColor: new THREE.Color('#1e3a8a'),
          sheenRoughness: 0.65,
          envMapIntensity: 0.16,
          side: THREE.DoubleSide,
          vertexColors: fitHeatmap,
        });

        const sleeveMaps = createHabeshaSleeveMaps('male', renderer);
        const sleeveMat = new THREE.MeshPhysicalMaterial({
          color: 0xffffff,
          map: fitHeatmap ? null : sleeveMaps.map,
          normalMap: fitHeatmap || !tactileRelief ? null : sleeveMaps.normalMap,
          normalScale: new THREE.Vector2(0.62, 0.62),
          roughnessMap: fitHeatmap || !tactileRelief ? null : sleeveMaps.roughnessMap,
          roughness: fitHeatmap || !tactileRelief ? 0.78 : 1.0,
          metalness: 0.0,
          sheen: 0.52,
          sheenColor: new THREE.Color('#1e40af'),
          sheenRoughness: 0.58,
          envMapIntensity: 0.18,
          side: THREE.DoubleSide,
          vertexColors: fitHeatmap,
        });

        const collarMat = makeMatteClothMat('#091e5e', 'Velvet', fitHeatmap);

        const shirtNeckY = bf.neckBaseY - 0.006;
        const shirtBotY = bf.hipY - 0.025;
        const mShirtClear = (y: number, theta: number) => {
          if (y >= bf.chestY) return THREE.MathUtils.lerp(0.95, 1.85, smoothstep(shirtNeckY, bf.chestY, y));
          if (y >= bf.waistY) return THREE.MathUtils.lerp(1.85, 2.15, smoothstep(bf.chestY, bf.waistY, y));
          const hemDrape = Math.sin(theta * 8) * 0.2;
          return THREE.MathUtils.lerp(2.15, 2.35, smoothstep(bf.waistY, shirtBotY, y)) + hemDrape;
        };
        const mShirtDip = (theta: number) => {
          const sinT = Math.sin(theta);
          if (sinT <= 0) return 0.004;
          return Math.pow(sinT, 2.6) * 0.025;
        };
        garmentGroup.add(
          buildSkinnedTorsoGarment(shirtNeckY, shirtBotY, shirtMat, 76, 48, mShirtClear, mShirtDip, fitHeatmap)
        );

        const collarPts: THREE.Vector3[] = [];
        for (let i = 0; i <= 36; i++) {
          const a = -Math.PI * 0.45 + (i / 36) * Math.PI * 1.90;
          const cx = Math.cos(a) * (bf.neckR + 0.011);
          const cz = Math.sin(a) * (bf.neckR + 0.009) + 0.013;
          const cy = bf.neckBaseY + 0.012;
          collarPts.push(new THREE.Vector3(cx, cy, cz));
        }
        const mandarinGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(collarPts), 48, 0.014, 16, false);
        attachRigidSkinWeights(mandarinGeo, 2);
        garmentGroup.add(makeSkinnedMesh(mandarinGeo, collarMat, skeleton));

        for (const side of [-1, 1]) {
          addSkinnedSleeve(side, sleeveMat, 0.36, bf.upperArmR + 0.019, bf.upperArmR + 0.014, fitHeatmap);
        }

        const btnMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.3, metalness: 0.1 });
        for (let i = 0; i < 4; i++) {
          const y = bf.chestY + 0.03 - i * 0.075;
          const cfPt = getGarmentAnchor(y, Math.PI / 2, mShirtClear(y, Math.PI / 2));
          const btnGeo = new THREE.CylinderGeometry(0.005, 0.005, 0.003, 16);
          btnGeo.rotateX(Math.PI / 2);
          btnGeo.translate(0, y, cfPt.z + 0.0018);
          attachRigidSkinWeights(btnGeo, y >= bf.waistY ? 2 : 1);
          garmentGroup.add(makeSkinnedMesh(btnGeo, btnMat, skeleton, false));
        }

        activeUpperSpec = {
          topY: shirtNeckY,
          botY: shirtBotY,
          clearance: mShirtClear,
          neckDip: mShirtDip,
          allowFolds: true,
          hasWaistSeam: false,
          hasPlacket: true,
          hasDarts: false,
          hasBackSeam: true,
          hasHemStitch: true,
          hasArmhole: true,
          hasShoulder: true,
          hasNeckline: true,
        };
        activeSleeveSpec = { sleeveFrac: 0.36, topR: bf.upperArmR + 0.019, endR: bf.upperArmR + 0.014 };
      }
    }
  } else {
    // Live 2D Pattern Mode: renders distinct 3D silhouettes & construction details per garment category
    const companionTrouserMat = makeMatteClothMat('#16181e', 'Wool', false);
    const companionTopMat = makeMatteClothMat('#17181d', 'Cotton', false);
    const innerShirtMat = makeMatteClothMat('#f8fafc', 'Cotton', false);

    // Ensure Male avatar adapts strictly-womenswear blocks cleanly to menswear shirt+trousers
    const effectiveCat =
      options.gender === 'male' && (cat === 'dress' || cat === 'skirt' || cat === 'wedding_dress' || cat === 'abaya')
        ? 'shirt'
        : cat;

    const addCompanionTop = () => {
      const topY = bf.neckBaseY - 0.01;
      const botY = bf.waistY - 0.022;
      const tuckedEase = Math.min(0.62, waistEaseRadCm + 0.14);
      garmentGroup.add(
        buildSkinnedTorsoGarment(
          topY,
          botY,
          companionTopMat,
          60,
          28,
          (y) => {
            if (y >= bf.chestY) return THREE.MathUtils.lerp(0.75, 1.1, smoothstep(topY, bf.chestY, y));
            return THREE.MathUtils.lerp(1.1, tuckedEase, smoothstep(bf.chestY, botY, y));
          },
          (theta) => (Math.sin(theta) > 0 ? Math.pow(Math.sin(theta), 1.8) * 0.045 : 0.008),
          false,
          undefined,
          false
        )
      );
      for (const side of [-1, 1]) {
        addSkinnedSleeve(side, companionTopMat, 0.32, bf.upperArmR + 0.015, bf.upperArmR + 0.010, false);
      }
    };

    if (effectiveCat === 'trousers') {
      addCompanionTop();
      const outseamCm = Math.max(20, pieceMetrics.bodyLengthCm || activeBodyM.outseam);
      const legOpenCm = Math.max(10, (activeBodyM.ankle > 0 ? activeBodyM.ankle : 36) + Math.max(0, params.skirtFlareCm * 0.6));
      addTrousersGeometry(material, outseamCm, legOpenCm, fitHeatmap, legOpenCm >= 46);
    } else if (effectiveCat === 'skirt') {
      addCompanionTop();
      const topY = bf.waistY + 0.016;
      const skirtLenCm = clamp(pieceMetrics.bodyLengthCm || params.hemLengthCm || 62, 16, 170);
      const bottomY = Math.max(bf.footH + 0.03, topY - skirtLenCm / 100);
      const skClearance = (y: number) =>
        evalProfileClearance(
          [
            [bottomY, flareRadCm + 0.7],
            ...(bottomY < bf.hipY - 0.02 ? ([[bf.hipY, hipEaseRadCm + 0.7]] as Array<[number, number]>) : []),
            [topY, waistEaseRadCm + 0.4],
          ],
          y
        );

      garmentGroup.add(
        buildSkinnedTorsoGarment(topY, bottomY, material, 80, 44, skClearance, undefined, fitHeatmap)
      );
      const wbTopY = topY + 0.002;
      const wbBotY = topY - 0.032;
      const skWbClearance = (y: number) => {
        const t = smoothstep(wbTopY, wbBotY, y);
        const edgeSoft = smoothstep(0, 0.16, t) * (1 - smoothstep(0.84, 1, t));
        return waistEaseRadCm + 0.48 + edgeSoft * 0.16;
      };
      garmentGroup.add(
        buildSkinnedTorsoGarment(wbTopY, wbBotY, material, 76, 14, skWbClearance, undefined, fitHeatmap, undefined, false)
      );
      activeSkirtSpec = {
        topY,
        botY: bottomY,
        clearance: skClearance,
        allowFolds: true,
        hasWaistSeam: false,
        hasPlacket: false,
        hasDarts: true,
        hasBackSeam: false,
        hasHemStitch: true,
        hasArmhole: false,
        hasShoulder: false,
        hasNeckline: false,
      };
      activeWaistbandSpec = {
        wbTopY,
        wbBotY,
        clearance: skWbClearance,
        hasFlyJStitch: false,
      };
    } else if (effectiveCat === 'traditional') {
      // Authentic Ethiopian / Habesha Traditional Garment directly in Pattern Mode
      if (options.gender === 'female') {
        const dressTopY = bf.neckBaseY - 0.016;
        const targetLenCm = clamp(pieceMetrics.bodyLengthCm || 128, 36, 175);
        const dressBotY = Math.max(bf.footH + 0.04, dressTopY - targetLenCm / 100);
        const waistFrac = clamp((dressTopY - bf.waistY) / Math.max(0.1, dressTopY - dressBotY), 0.25, 0.55);

        const dressMaps = createHabeshaWomanDressMaps(waistFrac, renderer);
        const tradDressMat = new THREE.MeshPhysicalMaterial({
          color: 0xffffff,
          map: fitHeatmap ? null : dressMaps.map,
          normalMap: fitHeatmap || !tactileRelief ? null : dressMaps.normalMap,
          normalScale: new THREE.Vector2(0.58, 0.58),
          roughnessMap: fitHeatmap || !tactileRelief ? null : dressMaps.roughnessMap,
          roughness: fitHeatmap || !tactileRelief ? 0.82 : 1.0,
          metalness: 0.0,
          sheen: 0.42,
          sheenColor: new THREE.Color(fabricColorHex || '#1e3a8a'),
          sheenRoughness: 0.62,
          envMapIntensity: 0.16,
          side: THREE.DoubleSide,
          vertexColors: fitHeatmap,
        });
        const sleeveMaps = createHabeshaSleeveMaps('female', renderer);
        const tradSleeveMat = new THREE.MeshPhysicalMaterial({
          color: 0xffffff,
          map: fitHeatmap ? null : sleeveMaps.map,
          normalMap: fitHeatmap || !tactileRelief ? null : sleeveMaps.normalMap,
          normalScale: new THREE.Vector2(0.62, 0.62),
          roughnessMap: fitHeatmap || !tactileRelief ? null : sleeveMaps.roughnessMap,
          roughness: fitHeatmap || !tactileRelief ? 0.78 : 1.0,
          metalness: 0.0,
          sheen: 0.5,
          sheenColor: new THREE.Color('#1e40af'),
          sheenRoughness: 0.58,
          envMapIntensity: 0.18,
          side: THREE.DoubleSide,
          vertexColors: fitHeatmap,
        });

        const tradDressClear = (y: number, theta: number) => {
          const base = evalProfileClearance(
            [
              [dressBotY, Math.max(9.5, flareRadCm + 3.5)],
              ...(dressBotY < bf.hipY - 0.02 ? ([[bf.hipY, 2.2]] as Array<[number, number]>) : []),
              ...(dressBotY < bf.waistY - 0.02 ? ([[bf.waistY, 0.75]] as Array<[number, number]>) : []),
              [bf.chestY, 1.0],
              [dressTopY, 0.65],
            ],
            y
          );
          const skirtT = smoothstep(bf.hipY, dressBotY, y);
          return base + Math.sin(theta * 14) * 0.65 * skirtT;
        };
        const tradDressDip = (theta: number) => {
          const sinT = Math.sin(theta);
          if (sinT <= 0.05) return 0.018;
          return Math.pow(sinT, 1.45) * 0.088 + Math.pow(Math.cos(theta), 2) * 0.014;
        };
        garmentGroup.add(
          buildSkinnedTorsoGarment(dressTopY, dressBotY, tradDressMat, 84, 62, tradDressClear, tradDressDip, fitHeatmap)
        );
        for (const side of [-1, 1]) {
          addSkinnedSleeve(side, tradSleeveMat, 0.90, bf.upperArmR + 0.015, bf.wristR + 0.017, fitHeatmap);
        }
        activeUpperSpec = {
          topY: dressTopY,
          botY: dressBotY,
          clearance: tradDressClear,
          neckDip: tradDressDip,
          allowFolds: true,
          hasWaistSeam: true,
          hasPlacket: false,
          hasDarts: true,
          hasBackSeam: true,
          hasHemStitch: true,
          hasArmhole: true,
          hasShoulder: true,
          hasNeckline: true,
        };
        activeSleeveSpec = { sleeveFrac: 0.90, topR: bf.upperArmR + 0.015, endR: bf.wristR + 0.017 };
      } else {
        const whiteTrouserMat = makeMatteClothMat('#f3f5f8', 'Cotton', fitHeatmap);
        addTrousersGeometry(whiteTrouserMat, Math.max(96, m.outseam - 2 || 98), 36, fitHeatmap, false, false);

        const shirtMaps = createHabeshaManShirtMaps(renderer);
        const tradShirtMat = new THREE.MeshPhysicalMaterial({
          color: 0xffffff,
          map: fitHeatmap ? null : shirtMaps.map,
          normalMap: fitHeatmap || !tactileRelief ? null : shirtMaps.normalMap,
          normalScale: new THREE.Vector2(0.58, 0.58),
          roughnessMap: fitHeatmap || !tactileRelief ? null : shirtMaps.roughnessMap,
          roughness: fitHeatmap || !tactileRelief ? 0.86 : 1.0,
          metalness: 0.0,
          sheen: 0.22,
          sheenColor: new THREE.Color('#1e3a8a'),
          sheenRoughness: 0.65,
          envMapIntensity: 0.16,
          side: THREE.DoubleSide,
          vertexColors: fitHeatmap,
        });
        const sleeveMaps = createHabeshaSleeveMaps('male', renderer);
        const tradSleeveMat = new THREE.MeshPhysicalMaterial({
          color: 0xffffff,
          map: fitHeatmap ? null : sleeveMaps.map,
          normalMap: fitHeatmap || !tactileRelief ? null : sleeveMaps.normalMap,
          normalScale: new THREE.Vector2(0.62, 0.62),
          roughnessMap: fitHeatmap || !tactileRelief ? null : sleeveMaps.roughnessMap,
          roughness: fitHeatmap || !tactileRelief ? 0.78 : 1.0,
          metalness: 0.0,
          sheen: 0.5,
          sheenColor: new THREE.Color('#1e40af'),
          sheenRoughness: 0.58,
          envMapIntensity: 0.18,
          side: THREE.DoubleSide,
          vertexColors: fitHeatmap,
        });
        const collarMat = makeMatteClothMat('#091e5e', 'Velvet', fitHeatmap);
        const shirtNeckY = bf.neckBaseY - 0.006;
        const shirtBotY = bf.hipY - 0.025;
        const mTradClear = (y: number, theta: number) => {
          if (y >= bf.chestY) return THREE.MathUtils.lerp(0.95, 1.85, smoothstep(shirtNeckY, bf.chestY, y));
          if (y >= bf.waistY) return THREE.MathUtils.lerp(1.85, 2.15, smoothstep(bf.chestY, bf.waistY, y));
          return THREE.MathUtils.lerp(2.15, 2.35, smoothstep(bf.waistY, shirtBotY, y)) + Math.sin(theta * 8) * 0.2;
        };
        const mTradDip = (theta: number) => (Math.sin(theta) > 0 ? Math.pow(Math.sin(theta), 2.6) * 0.025 : 0.004);
        garmentGroup.add(
          buildSkinnedTorsoGarment(shirtNeckY, shirtBotY, tradShirtMat, 76, 48, mTradClear, mTradDip, fitHeatmap)
        );
        const collarPts: THREE.Vector3[] = [];
        for (let i = 0; i <= 36; i++) {
          const a = -Math.PI * 0.45 + (i / 36) * Math.PI * 1.90;
          collarPts.push(new THREE.Vector3(Math.cos(a) * (bf.neckR + 0.011), bf.neckBaseY + 0.012, Math.sin(a) * (bf.neckR + 0.009) + 0.013));
        }
        const mandarinGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(collarPts), 48, 0.014, 16, false);
        attachRigidSkinWeights(mandarinGeo, 2);
        garmentGroup.add(makeSkinnedMesh(mandarinGeo, collarMat, skeleton));
        for (const side of [-1, 1]) {
          addSkinnedSleeve(side, tradSleeveMat, 0.36, bf.upperArmR + 0.019, bf.upperArmR + 0.014, fitHeatmap);
        }
        activeUpperSpec = {
          topY: shirtNeckY,
          botY: shirtBotY,
          clearance: mTradClear,
          neckDip: mTradDip,
          allowFolds: true,
          hasWaistSeam: false,
          hasPlacket: true,
          hasDarts: false,
          hasBackSeam: true,
          hasHemStitch: true,
          hasArmhole: true,
          hasShoulder: true,
          hasNeckline: true,
        };
        activeSleeveSpec = { sleeveFrac: 0.36, topR: bf.upperArmR + 0.019, endR: bf.upperArmR + 0.014 };
      }
    } else {
      const isShortUpper =
        effectiveCat === 'shirt' ||
        effectiveCat === 'jacket' ||
        effectiveCat === 'suit' ||
        effectiveCat === 'uniform' ||
        effectiveCat === 'childrens';
      const isTailoredOuter = effectiveCat === 'jacket' || effectiveCat === 'suit' || effectiveCat === 'coat';

      if (effectiveCat === 'suit' || effectiveCat === 'uniform') {
        addTrousersGeometry(material, 101, 36, fitHeatmap, false, false);
      } else if (effectiveCat === 'shirt' || effectiveCat === 'jacket' || effectiveCat === 'coat') {
        addTrousersGeometry(companionTrouserMat, 100, 36, false, false, false);
      }

      const neckY = bf.neckBaseY - 0.008;
      let lenCm = 104;
      if (effectiveCat === 'abaya') {
        lenCm = clamp(pieceMetrics.bodyLengthCm || 138, 45, 178);
      } else if (effectiveCat === 'wedding_dress') {
        lenCm = clamp(pieceMetrics.bodyLengthCm || 142, 45, 182);
      } else if (effectiveCat === 'coat') {
        lenCm = clamp(pieceMetrics.bodyLengthCm || 105, 36, 165);
      } else if (isShortUpper) {
        lenCm = clamp(pieceMetrics.bodyLengthCm || 72, 22, 150);
      } else {
        lenCm = clamp(pieceMetrics.bodyLengthCm || 104, 28, 175);
      }
      const bottomY = Math.max(bf.footH + 0.03, neckY - lenCm / 100);

      const neckDip = (theta: number): number => {
        const sinT = Math.sin(theta);
        if (sinT <= 0) return 0.006;
        const centerFrontFactor = Math.pow(sinT, 2.0);
        if (isTailoredOuter) {
          return centerFrontFactor * 0.14;
        }
        if (effectiveCat === 'abaya') {
          return centerFrontFactor * 0.032;
        }
        if (effectiveCat === 'wedding_dress') {
          return Math.pow(sinT, 1.45) * 0.095 + Math.abs(Math.cos(theta)) * 0.018;
        }
        switch (params.necklineStyle) {
          case 'v_neck':
            return centerFrontFactor * Math.max(0.085, params.necklineDepthCm / 100);
          case 'sweetheart':
            return Math.pow(sinT, 1.5) * 0.08 + Math.abs(Math.cos(theta)) * 0.015;
          case 'boat':
            return sinT * 0.035 + Math.pow(Math.cos(theta), 2) * 0.015;
          case 'mandarin':
          case 'collar':
            return centerFrontFactor * 0.068;
          default:
            return centerFrontFactor * Math.max(0.055, (params.necklineDepthCm || 7) / 100);
        }
      };

      const outerEaseBump = effectiveCat === 'coat' ? 1.15 : effectiveCat === 'jacket' || effectiveCat === 'suit' ? 0.55 : effectiveCat === 'abaya' ? 1.05 : 0;

      const mainUpperClear = (y: number, theta: number) => {
        if (effectiveCat === 'abaya') {
          const base = evalProfileClearance(
            [
              [bottomY, flareRadCm + 4.8],
              ...(bottomY < bf.hipY - 0.02 ? ([[bf.hipY, hipEaseRadCm + 1.8]] as Array<[number, number]>) : []),
              [bf.chestY, bustEaseRadCm + 1.1],
              [neckY, 0.95],
            ],
            y
          );
          const t = smoothstep(bf.hipY, bottomY, y);
          return base + Math.sin(theta * 10) * 0.42 * t;
        }
        if (effectiveCat === 'wedding_dress') {
          const base = evalProfileClearance(
            [
              [bottomY, flareRadCm + 9.0],
              ...(bottomY < bf.hipY - 0.02 ? ([[bf.hipY, hipEaseRadCm + 2.6]] as Array<[number, number]>) : []),
              ...(bottomY < bf.waistY - 0.02
                ? ([[bf.waistY, Math.max(0.65, waistEaseRadCm - 0.25)]] as Array<[number, number]>)
                : []),
              [bf.chestY, Math.max(0.9, bustEaseRadCm - 0.1)],
              [neckY, 0.65],
            ],
            y
          );
          const t = smoothstep(bf.hipY, bottomY, y);
          return base + Math.sin(theta * 16) * 0.72 * t;
        }
        if (effectiveCat === 'childrens') {
          const base = evalProfileClearance(
            [
              [bottomY, flareRadCm + 2.4],
              [bf.chestY, bustEaseRadCm],
              [neckY, 0.8],
            ],
            y
          );
          const t = smoothstep(bf.chestY, bottomY, y);
          return base + Math.sin(theta * 10) * 0.35 * t;
        }

        const endEase = isShortUpper
          ? hipEaseRadCm + outerEaseBump + 0.5
          : effectiveCat === 'coat'
            ? flareRadCm + 1.8
            : flareRadCm;
        const nodes: Array<[number, number]> = [[neckY, 0.85 + outerEaseBump * 0.4]];
        if (bottomY < bf.chestY - 0.015) nodes.push([bf.chestY, bustEaseRadCm + outerEaseBump]);
        if (bottomY < bf.waistY - 0.015) nodes.push([bf.waistY, waistEaseRadCm + outerEaseBump]);
        if (bottomY < bf.hipY - 0.015) nodes.push([bf.hipY, hipEaseRadCm + outerEaseBump]);
        nodes.push([
          bottomY,
          bottomY < bf.hipY - 0.015
            ? endEase
            : bottomY < bf.waistY - 0.015
              ? hipEaseRadCm + outerEaseBump
              : waistEaseRadCm + outerEaseBump,
        ]);
        const frontOpen =
          y < bf.hipY && params.closureType === 'buttons' && Math.sin(theta) > 0.92
            ? 0.3 * smoothstep(bf.hipY, bottomY, y)
            : 0;
        return evalProfileClearance(nodes, y) + frontOpen;
      };

      garmentGroup.add(
        buildSkinnedTorsoGarment(neckY, bottomY, material, 80, 58, mainUpperClear, neckDip, fitHeatmap)
      );

      if (isTailoredOuter) {
        // Layered crisp white dress shirt visible inside the jacket/suit/coat V-opening
        garmentGroup.add(
          buildSkinnedTorsoGarment(
            bf.neckBaseY - 0.004,
            bf.chestY - 0.14,
            innerShirtMat,
            40,
            12,
            (y) => THREE.MathUtils.lerp(0.55, bustEaseRadCm * 0.65, smoothstep(bf.neckBaseY, bf.chestY, y)),
            (theta) => (Math.sin(theta) > 0 ? Math.pow(Math.sin(theta), 2.4) * 0.025 : 0.004),
            false,
            undefined,
            false
          )
        );
        addNotchedLapels(material, neckY, effectiveCat === 'coat');
        addFrontPocketFlaps(material, bf.hipY + 0.035, 0.072, 0.022, 0.52, hipEaseRadCm + outerEaseBump);
      }

      if (effectiveCat === 'coat') {
        // Tailored trench/overcoat waist belt + buckle
        const beltTopY = bf.waistY + 0.020;
        const beltBotY = bf.waistY - 0.020;
        garmentGroup.add(
          buildSkinnedTorsoGarment(
            beltTopY,
            beltBotY,
            material,
            72,
            12,
            (y) => {
              const t = smoothstep(beltTopY, beltBotY, y);
              const edgeSoft = smoothstep(0, 0.16, t) * (1 - smoothstep(0.84, 1, t));
              return waistEaseRadCm + outerEaseBump + 0.25 + edgeSoft * 0.20;
            },
            undefined,
            fitHeatmap,
            undefined,
            false
          )
        );
        const buckleMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.3, metalness: 0.7 });
        const cfPt = getGarmentAnchor(bf.waistY, Math.PI / 2, waistEaseRadCm + outerEaseBump + 0.50);
        const bGeo = new THREE.BoxGeometry(0.036, 0.044, 0.008);
        bGeo.translate(0, bf.waistY, cfPt.z + 0.004);
        attachRigidSkinWeights(bGeo, 1);
        garmentGroup.add(makeSkinnedMesh(bGeo, buckleMat, skeleton, false));
      }

      if (effectiveCat === 'uniform') {
        addFrontPocketFlaps(material, bf.chestY - 0.035, 0.068, 0.074, 0.42, bustEaseRadCm);
      }

      if (
        (params.necklineStyle === 'collar' || params.necklineStyle === 'mandarin' || isShortUpper || effectiveCat === 'abaya' || effectiveCat === 'coat') &&
        effectiveCat !== 'wedding_dress'
      ) {
        const collarPts: THREE.Vector3[] = [];
        for (let i = 0; i <= 36; i++) {
          const a = -Math.PI * 0.40 + (i / 36) * (Math.PI * 1.80);
          const cx = Math.cos(a) * (bf.neckR + 0.010);
          const cz = Math.sin(a) * (bf.neckR + 0.008) + 0.012;
          const cy = bf.neckBaseY + 0.014 - (Math.sin(a) > 0 ? Math.sin(a) * 0.022 : 0);
          collarPts.push(new THREE.Vector3(cx, cy, cz));
        }
        const collarCurve = new THREE.CatmullRomCurve3(collarPts);
        const collarGeo = new THREE.TubeGeometry(
          collarCurve,
          48,
          params.necklineStyle === 'collar' || isTailoredOuter ? 0.015 : 0.011,
          16,
          false
        );
        attachRigidSkinWeights(collarGeo, 2);
        garmentGroup.add(makeSkinnedMesh(collarGeo, material, skeleton));
      }

      if (
        (params.sleeveType !== 'none' || isShortUpper || effectiveCat === 'abaya' || effectiveCat === 'coat') &&
        effectiveCat !== 'wedding_dress'
      ) {
        const effectiveSleeve =
          effectiveCat === 'abaya' || isTailoredOuter
            ? 'long'
            : effectiveCat === 'childrens'
              ? 'short'
              : isShortUpper && params.sleeveType === 'none'
                ? 'short'
                : params.sleeveType;
        const measuredSleeveCm = pieceMetrics.sleeveLengthCm;
        const sleeveFrac =
          effectiveSleeve === 'short'
            ? clamp((measuredSleeveCm <= 32 ? measuredSleeveCm : 22) / (bf.armLen * 100), 0.30, 0.44)
            : effectiveSleeve === 'three_quarter'
              ? clamp((measuredSleeveCm >= 28 ? measuredSleeveCm : 42) / (bf.armLen * 100), 0.58, 0.78)
              : clamp((measuredSleeveCm >= 42 ? measuredSleeveCm : 58) / (bf.armLen * 100), 0.90, 0.96);

        const coatSleeveBump = effectiveCat === 'coat' ? 0.009 : isTailoredOuter ? 0.005 : 0;
        const topSleeveR = bf.upperArmR + Math.max(0.016, params.bustEaseCm / 650) + coatSleeveBump;
        const endSleeveR =
          effectiveCat === 'abaya' || effectiveSleeve === 'bell'
            ? topSleeveR * 1.25
            : bf.wristR + Math.max(0.015, params.bustEaseCm / 750) + coatSleeveBump;

        for (const side of [-1, 1]) {
          addSkinnedSleeve(side, material, sleeveFrac, topSleeveR, endSleeveR, fitHeatmap);
        }
        activeSleeveSpec = { sleeveFrac, topR: topSleeveR, endR: endSleeveR };
      }

      if ((params.closureType === 'buttons' && params.buttonCount > 0) || isTailoredOuter || effectiveCat === 'uniform') {
        const btnMat = new THREE.MeshStandardMaterial({
          color: effectiveCat === 'coat' || effectiveCat === 'suit' || effectiveCat === 'jacket' ? 0x1e293b : 0xd4d4d8,
          roughness: 0.32,
          metalness: 0.25,
        });
        if (effectiveCat === 'coat') {
          // Double-breasted 2-column overcoat buttons
          for (let row = 0; row < 3; row++) {
            const y = bf.chestY - 0.04 - row * 0.095;
            if (y < bottomY + 0.08) break;
            for (const xSide of [-0.032, 0.032]) {
              const cfPt = getGarmentAnchor(y, Math.PI / 2, mainUpperClear(y, Math.PI / 2));
              const btnGeo = new THREE.CylinderGeometry(0.007, 0.007, 0.004, 16);
              btnGeo.rotateX(Math.PI / 2);
              btnGeo.translate(xSide, y, cfPt.z + 0.0022);
              attachRigidSkinWeights(btnGeo, y >= bf.waistY ? 2 : 1);
              garmentGroup.add(makeSkinnedMesh(btnGeo, btnMat, skeleton, false));
            }
          }
        } else {
          const count = Math.min(8, Math.max(effectiveCat === 'suit' ? 2 : effectiveCat === 'jacket' ? 3 : 4, params.buttonCount));
          const startY = isTailoredOuter ? bf.chestY - 0.065 : neckY - 0.09;
          for (let i = 0; i < count; i++) {
            const y = startY - i * 0.068;
            if (y < bottomY + 0.05) break;
            const cfPt = getGarmentAnchor(y, Math.PI / 2, mainUpperClear(y, Math.PI / 2));
            const btnGeo = new THREE.CylinderGeometry(0.006, 0.006, 0.0035, 16);
            btnGeo.rotateX(Math.PI / 2);
            btnGeo.translate(0, y, cfPt.z + 0.002);
            const boneIdx = y >= bf.chestY ? 2 : y >= bf.waistY ? 1 : 0;
            attachRigidSkinWeights(btnGeo, boneIdx);
            garmentGroup.add(makeSkinnedMesh(btnGeo, btnMat, skeleton, false));
          }
        }
      }

      activeUpperSpec = {
        topY: neckY,
        botY: bottomY,
        clearance: mainUpperClear,
        neckDip,
        allowFolds: true,
        hasWaistSeam: !isShortUpper,
        hasPlacket: effectiveCat === 'shirt' || effectiveCat === 'jacket' || effectiveCat === 'coat' || effectiveCat === 'uniform',
        hasDarts: effectiveCat !== 'childrens',
        hasBackSeam: true,
        hasHemStitch: true,
        hasArmhole: true,
        hasShoulder: true,
        hasNeckline: true,
      };
    }
  }

  if (showSeams) {
    interface StitchSample {
      pos: THREE.Vector3;
      normal: THREE.Vector3;
      mob: number;
      theta: number;
    }
    interface StitchMeta {
      pos: number[];
      norm: number[];
      idx: number[];
      mob: number[];
      thetas: number[];
    }
    const makeBucket = (): StitchMeta => ({ pos: [], norm: [], idx: [], mob: [], thetas: [] });
    const buckets = {
      torsoSeam: makeBucket(),
      torsoTopstitch: makeBucket(),
      lArmSeam: makeBucket(),
      lArmTopstitch: makeBucket(),
      rArmSeam: makeBucket(),
      rArmTopstitch: makeBucket(),
      lLegSeam: makeBucket(),
      lLegTopstitch: makeBucket(),
      rLegSeam: makeBucket(),
      rLegTopstitch: makeBucket(),
    };

    const _pA = new THREE.Vector3();
    const _pB = new THREE.Vector3();
    const _nA = new THREE.Vector3();
    const _nB = new THREE.Vector3();
    const _tan = new THREE.Vector3();
    const _upNA = new THREE.Vector3();
    const _upNB = new THREE.Vector3();
    const _biNA = new THREE.Vector3();
    const _biNB = new THREE.Vector3();

    const appendSmoothDashedStitchPath = (
      bucket: StitchMeta,
      samples: StitchSample[],
      dashLen = 0.0068,
      gapLen = 0.0040,
      radius = 0.00072,
      offsetOut = 0.00028
    ) => {
      if (samples.length < 2) return;
      const cumLens: number[] = [0];
      let totalLen = 0;
      for (let i = 1; i < samples.length; i++) {
        totalLen += samples[i].pos.distanceTo(samples[i - 1].pos);
        cumLens.push(totalLen);
      }
      if (totalLen < dashLen * 0.5) return;

      const sampleAtDist = (d: number, outPos: THREE.Vector3, outNorm: THREE.Vector3) => {
        const clamped = clamp(d, 0, totalLen);
        let seg = 0;
        while (seg < cumLens.length - 2 && cumLens[seg + 1] < clamped) seg++;
        const segLen = Math.max(1e-6, cumLens[seg + 1] - cumLens[seg]);
        const alpha = (clamped - cumLens[seg]) / segLen;
        outPos.lerpVectors(samples[seg].pos, samples[seg + 1].pos, alpha);
        outNorm.lerpVectors(samples[seg].normal, samples[seg + 1].normal, alpha).normalize();
        const mob = THREE.MathUtils.lerp(samples[seg].mob, samples[seg + 1].mob, alpha);
        const theta = THREE.MathUtils.lerp(samples[seg].theta, samples[seg + 1].theta, alpha);
        return { mob, theta };
      };

      const nSides = 6;
      const stride = dashLen + gapLen;
      for (let dist = 0; dist < totalLen - 0.0018; dist += stride) {
        const endD = Math.min(totalLen, dist + dashLen);
        if (endD - dist < 0.0022) break;

        const metaA = sampleAtDist(dist, _pA, _nA);
        const metaB = sampleAtDist(endD, _pB, _nB);
        _tan.subVectors(_pB, _pA);
        if (_tan.lengthSq() < 1e-10) continue;
        _tan.normalize();

        // Seat each endpoint flush along its own exact local surface normal
        _pA.addScaledVector(_nA, offsetOut);
        _pB.addScaledVector(_nB, offsetOut);

        _upNA.copy(_nA).addScaledVector(_tan, -_nA.dot(_tan));
        if (_upNA.lengthSq() < 1e-8) _upNA.set(0, 0, 1);
        else _upNA.normalize();
        _biNA.crossVectors(_tan, _upNA).normalize();

        _upNB.copy(_nB).addScaledVector(_tan, -_nB.dot(_tan));
        if (_upNB.lengthSq() < 1e-8) _upNB.copy(_upNA);
        else _upNB.normalize();
        _biNB.crossVectors(_tan, _upNB).normalize();

        const baseIdx = bucket.pos.length / 3;
        for (let end = 0; end < 2; end++) {
          const c = end === 0 ? _pA : _pB;
          const uN = end === 0 ? _upNA : _upNB;
          const bN = end === 0 ? _biNA : _biNB;
          const meta = end === 0 ? metaA : metaB;
          for (let s = 0; s < nSides; s++) {
            const ang = (s / nSides) * Math.PI * 2;
            const ca = Math.cos(ang);
            const sa = Math.sin(ang);
            const nx = uN.x * ca + bN.x * sa;
            const ny = uN.y * ca + bN.y * sa;
            const nz = uN.z * ca + bN.z * sa;
            bucket.pos.push(c.x + nx * radius, c.y + ny * radius, c.z + nz * radius);
            bucket.norm.push(nx, ny, nz);
            bucket.mob.push(meta.mob);
            bucket.thetas.push(meta.theta);
          }
        }
        for (let s = 0; s < nSides; s++) {
          const next = (s + 1) % nSides;
          const a0 = baseIdx + s;
          const a1 = baseIdx + next;
          const b0 = baseIdx + nSides + s;
          const b1 = baseIdx + nSides + next;
          bucket.idx.push(a0, a1, b1, a0, b1, b0);
        }
      }
    };

    const makeTorsoSampler = (spec: TorsoSeamSpec) => {
      const clothMobAtY = (y: number) => {
        if (!spec.allowFolds || spec.botY >= bf.waistY - 0.03) return 0;
        if (y < bf.waistY && y >= bf.hipY) return smoothstep(bf.waistY, bf.hipY, y) * 0.16;
        if (y < bf.hipY) {
          const belowT = smoothstep(bf.hipY, spec.botY, y);
          return 0.16 + Math.pow(belowT, 1.35) * 0.84;
        }
        if (y < bf.chestY) return smoothstep(bf.chestY, bf.waistY, y) * 0.04;
        return 0;
      };

      const sampleV = (v: number, theta: number, forceNoMob = false): StitchSample => {
        const vc = clamp(v, 0, 1);
        const pos = evaluateTorsoGarmentPoint(
          spec.topY,
          spec.botY,
          vc,
          theta,
          spec.clearance,
          spec.neckDip,
          spec.allowFolds
        );
        const dv = 0.005;
        const dth = 0.015;
        const pV0 = evaluateTorsoGarmentPoint(
          spec.topY,
          spec.botY,
          clamp(vc - dv, 0, 1),
          theta,
          spec.clearance,
          spec.neckDip,
          spec.allowFolds
        );
        const pV1 = evaluateTorsoGarmentPoint(
          spec.topY,
          spec.botY,
          clamp(vc + dv, 0, 1),
          theta,
          spec.clearance,
          spec.neckDip,
          spec.allowFolds
        );
        const pT0 = evaluateTorsoGarmentPoint(
          spec.topY,
          spec.botY,
          vc,
          theta - dth,
          spec.clearance,
          spec.neckDip,
          spec.allowFolds
        );
        const pT1 = evaluateTorsoGarmentPoint(
          spec.topY,
          spec.botY,
          vc,
          theta + dth,
          spec.clearance,
          spec.neckDip,
          spec.allowFolds
        );
        const tV = pV1.sub(pV0);
        const tT = pT1.sub(pT0);
        const normal = new THREE.Vector3().crossVectors(tT, tV);
        if (normal.x * pos.x + normal.z * pos.z < 0) normal.negate();
        if (normal.lengthSq() < 1e-10) normal.set(pos.x, 0, pos.z);
        normal.normalize();
        return {
          pos,
          normal,
          mob: forceNoMob ? 0 : clothMobAtY(pos.y),
          theta,
        };
      };

      const sampleY = (yTarget: number, theta: number, forceNoMob = false): StitchSample => {
        const v = clamp((spec.topY - yTarget) / Math.max(0.03, spec.topY - spec.botY), 0, 1);
        return sampleV(v, theta, forceNoMob);
      };

      return { sampleV, sampleY, clothMobAtY };
    };

    const emitTorsoGarmentSeams = (spec: TorsoSeamSpec) => {
      const { sampleV, sampleY } = makeTorsoSampler(spec);
      const spanY = Math.max(0.05, spec.topY - spec.botY);

      // 1. Side seams (armhole -> waist -> hem)
      for (const side of [-1, 1]) {
        const theta = side < 0 ? Math.PI : 0;
        const pts: StitchSample[] = [];
        const startY = Math.min(spec.topY - 0.01, spec.hasArmhole ? bf.chestY - 0.012 : spec.topY - 0.008);
        if (startY > spec.botY + 0.03) {
          for (let i = 0; i <= 48; i++) {
            const y = THREE.MathUtils.lerp(startY, spec.botY + 0.008, i / 48);
            pts.push(sampleY(y, theta));
          }
          appendSmoothDashedStitchPath(buckets.torsoSeam, pts, 0.0068, 0.0040, 0.00072, 0.00028);
        }
      }

      // 2. Shoulder seams (neck rim -> armhole ridge)
      if (spec.hasShoulder) {
        for (const side of [-1, 1]) {
          const theta = side < 0 ? Math.PI : 0;
          const pts: StitchSample[] = [];
          const neckRim = sampleV(0.01, theta, true).pos;
          const startX = side * Math.max(Math.abs(neckRim.x), bf.neckR * 1.15 + spec.clearance(spec.topY, theta, 0) / 100 + 0.003);
          const startY = Math.min(bf.neckBaseY - 0.011, neckRim.y);
          const endX = side * (bf.shoulderHalf * 0.94);
          const shNorm = new THREE.Vector3(0, 1, 0.14).normalize();
          if (Math.abs(endX - startX) > 0.02) {
            for (let i = 0; i <= 18; i++) {
              const t = i / 18;
              const pos = new THREE.Vector3(
                THREE.MathUtils.lerp(startX, endX, t),
                THREE.MathUtils.lerp(startY, bf.shoulderY + 0.008, t),
                THREE.MathUtils.lerp(neckRim.z, -0.008, t)
              );
              pts.push({ pos, normal: shNorm.clone(), mob: 0, theta });
            }
            appendSmoothDashedStitchPath(buckets.torsoSeam, pts, 0.0062, 0.0038, 0.00070, 0.00028);
          }
        }
      }

      // 3. Armhole (Armscye) loop seams
      if (spec.hasArmhole) {
        for (const side of [-1, 1]) {
          const pts: StitchSample[] = [];
          const baseTheta = side < 0 ? Math.PI : 0;
          for (let i = 0; i <= 42; i++) {
            const a = (i / 42) * Math.PI * 2;
            const yCenter = bf.chestY + 0.055;
            const y = clamp(yCenter + Math.sin(a) * 0.072, bf.chestY - 0.02, bf.shoulderY + 0.010);
            const thetaOffset = Math.cos(a) * 0.36;
            const s = sampleY(y, baseTheta + thetaOffset, true);
            s.pos.x = THREE.MathUtils.lerp(s.pos.x, side * (bf.shoulderHalf * 0.96), Math.max(0, Math.sin(a)) * 0.35);
            pts.push(s);
          }
          appendSmoothDashedStitchPath(buckets.torsoSeam, pts, 0.0060, 0.0038, 0.00068, 0.00028);
        }
      }

      // 4. Neckline topstitch
      if (spec.hasNeckline) {
        const neckPts: StitchSample[] = [];
        for (let i = 0; i <= 72; i++) {
          neckPts.push(sampleV(0.016, (i / 72) * Math.PI * 2, true));
        }
        appendSmoothDashedStitchPath(buckets.torsoTopstitch, neckPts, 0.0062, 0.0038, 0.00064, 0.00036);
      }

      // 5. Center-front placket twin topstitch
      if (spec.hasPlacket) {
        for (const offsetAng of [-0.075, 0.075]) {
          const pts: StitchSample[] = [];
          const th = Math.PI / 2 + offsetAng;
          const topP = sampleV(0.02, th, true).pos.y;
          if (topP > spec.botY + 0.04) {
            for (let i = 0; i <= 40; i++) {
              const y = THREE.MathUtils.lerp(topP, spec.botY + 0.012, i / 40);
              pts.push(sampleY(y, th));
            }
            appendSmoothDashedStitchPath(buckets.torsoTopstitch, pts, 0.0066, 0.0040, 0.00064, 0.00038);
          }
        }
      }

      // 6. Center back seam
      if (spec.hasBackSeam) {
        const pts: StitchSample[] = [];
        const th = -Math.PI / 2;
        const startY = Math.min(spec.topY - 0.01, bf.neckBaseY - 0.02);
        if (startY > spec.botY + 0.03) {
          for (let i = 0; i <= 44; i++) {
            const y = THREE.MathUtils.lerp(startY, spec.botY + 0.012, i / 44);
            pts.push(sampleY(y, th));
          }
          appendSmoothDashedStitchPath(buckets.torsoSeam, pts, 0.0068, 0.0040, 0.00072, 0.00028);
        }
      }

      // 7. Front & Back Tapered Waist/Bust Darts
      if (spec.hasDarts) {
        const isSkirtOnly = spec.topY <= bf.waistY + 0.04;
        for (const centerAng of [Math.PI / 2 - 0.34, Math.PI / 2 + 0.34, -Math.PI / 2 - 0.34, -Math.PI / 2 + 0.34]) {
          if (isSkirtOnly) {
            for (const legDir of [-1, 1]) {
              const dPts: StitchSample[] = [];
              for (let i = 0; i <= 18; i++) {
                const t = i / 18;
                const y = THREE.MathUtils.lerp(spec.topY - 0.015, spec.topY - 0.11, t);
                const th = centerAng + legDir * (1 - t) * 0.055;
                dPts.push(sampleY(y, th, true));
              }
              appendSmoothDashedStitchPath(buckets.torsoTopstitch, dPts, 0.0058, 0.0036, 0.00062, 0.00036);
            }
          } else {
            const dartTopY = bf.chestY - 0.032;
            const dartBotY = Math.max(spec.botY + 0.03, bf.waistY - 0.095);
            if (dartBotY < dartTopY - 0.05) {
              for (const legDir of [-1, 1]) {
                const pts: StitchSample[] = [];
                for (let i = 0; i <= 20; i++) {
                  const t = i / 20;
                  const y = THREE.MathUtils.lerp(dartTopY, dartBotY, t);
                  const diamond = Math.sin(t * Math.PI);
                  const th = centerAng + legDir * diamond * 0.056;
                  pts.push(sampleY(y, th));
                }
                appendSmoothDashedStitchPath(buckets.torsoTopstitch, pts, 0.0058, 0.0036, 0.00062, 0.00036);
              }
            }
          }
        }
      }

      // 8. Waist seam topstitch (for dresses & long garments)
      if (spec.hasWaistSeam && bf.waistY > spec.botY + 0.04 && bf.waistY < spec.topY - 0.04) {
        const wPts: StitchSample[] = [];
        for (let i = 0; i <= 84; i++) {
          wPts.push(sampleY(bf.waistY, (i / 84) * Math.PI * 2, true));
        }
        appendSmoothDashedStitchPath(buckets.torsoTopstitch, wPts, 0.0066, 0.0040, 0.00066, 0.00038);
      }

      // 9. Twin-row bottom hem topstitch
      if (spec.hasHemStitch && spanY > 0.06) {
        for (const hemOff of [0.013, 0.022]) {
          const hPts: StitchSample[] = [];
          const vHem = clamp((spec.topY - (spec.botY + hemOff)) / spanY, 0, 1);
          for (let i = 0; i <= 112; i++) {
            hPts.push(sampleV(vHem, (i / 112) * Math.PI * 2));
          }
          appendSmoothDashedStitchPath(buckets.torsoTopstitch, hPts, 0.0066, 0.0040, 0.00066, 0.00038);
        }
      }
    };

    if (activeUpperSpec) emitTorsoGarmentSeams(activeUpperSpec);
    if (activeSkirtSpec) emitTorsoGarmentSeams(activeSkirtSpec);

    // Waistband topstitches + Trouser fly J-stitch (evaluated on the EXACT waistband & pelvic rise meshes!)
    if (activeWaistbandSpec) {
      const wb = activeWaistbandSpec;
      const wbSpan = Math.max(0.01, wb.wbTopY - wb.wbBotY);
      const wbSampler = makeTorsoSampler({
        topY: wb.wbTopY,
        botY: wb.wbBotY,
        clearance: wb.clearance,
        allowFolds: false,
        hasWaistSeam: false,
        hasPlacket: false,
        hasDarts: false,
        hasBackSeam: false,
        hasHemStitch: false,
        hasArmhole: false,
        hasShoulder: false,
        hasNeckline: false,
      });
      for (const vWb of [0.22, 0.78]) {
        const rPts: StitchSample[] = [];
        for (let i = 0; i <= 84; i++) {
          rPts.push(wbSampler.sampleV(vWb, (i / 84) * Math.PI * 2, true));
        }
        appendSmoothDashedStitchPath(buckets.torsoTopstitch, rPts, 0.0062, 0.0038, 0.00062, 0.00035);
      }

      if (wb.hasFlyJStitch && wb.flyTopY !== undefined && wb.flyBotY !== undefined && wb.flyClearance) {
        const flySampler = makeTorsoSampler({
          topY: wb.flyTopY,
          botY: wb.flyBotY,
          clearance: wb.flyClearance,
          allowFolds: false,
          hasWaistSeam: false,
          hasPlacket: false,
          hasDarts: false,
          hasBackSeam: false,
          hasHemStitch: false,
          hasArmhole: false,
          hasShoulder: false,
          hasNeckline: false,
        });
        const flyPts: StitchSample[] = [];
        const flyTop = wb.flyTopY - wbSpan * 0.92;
        const flyBot = bf.crotchY + 0.025;
        if (flyTop > flyBot + 0.03) {
          for (let i = 0; i <= 24; i++) {
            const t = i / 24;
            const y = THREE.MathUtils.lerp(flyTop, flyBot, t);
            const curveX = t > 0.65 ? Math.pow((t - 0.65) / 0.35, 1.5) * 0.026 : 0.026;
            const th = Math.PI / 2 - curveX / Math.max(0.08, bf.hipRx);
            flyPts.push(flySampler.sampleY(y, th, true));
          }
          appendSmoothDashedStitchPath(buckets.torsoTopstitch, flyPts, 0.0060, 0.0036, 0.00064, 0.00038);
        }
      }
    }

    // Sleeve underarm seams + cuff hem topstitches
    if (activeSleeveSpec && activeSleeveSpec.sleeveFrac > 0) {
      const { sleeveFrac, topR, endR } = activeSleeveSpec;
      for (const side of [-1, 1]) {
        const seamBucket = side > 0 ? buckets.lArmSeam : buckets.rArmSeam;
        const topBucket = side > 0 ? buckets.lArmTopstitch : buckets.rArmTopstitch;
        const ax = side * (bf.shoulderHalf - 0.008);
        const az = -0.008;
        const startY = bf.shoulderY + 0.012;
        const endY = bf.shoulderY - bf.armLen * sleeveFrac;
        const flareMult = endR > topR * 1.05 ? 0.34 : 0.16;

        const evalSleeveR = (t: number) => {
          const bodyArmR =
            t * sleeveFrac < 0.5
              ? THREE.MathUtils.lerp(bf.upperArmR, bf.elbowR, (t * sleeveFrac) / 0.5)
              : THREE.MathUtils.lerp(bf.elbowR, bf.wristR, (t * sleeveFrac - 0.5) / 0.5);
          const r = Math.max(bodyArmR + 0.015, THREE.MathUtils.lerp(topR, endR, Math.pow(t, 0.9)));
          return r * (t < 0.12 ? 1 - (1 - t / 0.12) * 0.14 : 1.0);
        };

        const sampleSleevePt = (t: number, theta: number): StitchSample => {
          const tc = clamp(t, 0, 1);
          const y = THREE.MathUtils.lerp(startY, endY, tc);
          const rBase = evalSleeveR(tc);
          const fold =
            tc > 0.45 && endR > topR * 1.05
              ? Math.sin(theta * 8) * 0.0025 * smoothstep(0.45, 1.0, tc) * drapeFactor
              : 0;
          const r = rBase + fold;
          const pos = new THREE.Vector3(ax + Math.cos(theta) * r, y, az + Math.sin(theta) * r);
          const rNext = evalSleeveR(clamp(tc + 0.01, 0, 1));
          const dy = (endY - startY) * 0.01;
          const dr = rNext - rBase;
          const radial = new THREE.Vector3(Math.cos(theta), 0, Math.sin(theta));
          // Approximate surface normal tilted by sleeve taper dr/dy
          const normal = new THREE.Vector3(
            radial.x * Math.abs(dy),
            dr,
            radial.z * Math.abs(dy)
          ).normalize();
          const mob = smoothstep(0.35, 1.0, tc) * flareMult;
          return { pos, normal, mob, theta };
        };

        const uPts: StitchSample[] = [];
        const underTheta = side > 0 ? Math.PI : 0;
        for (let i = 0; i <= 32; i++) {
          uPts.push(sampleSleevePt(i / 32, underTheta));
        }
        appendSmoothDashedStitchPath(seamBucket, uPts, 0.0064, 0.0038, 0.00068, 0.00028);

        for (const tCuff of [0.92, 0.96]) {
          const cPts: StitchSample[] = [];
          for (let i = 0; i <= 44; i++) {
            cPts.push(sampleSleevePt(tCuff, (i / 44) * Math.PI * 2));
          }
          appendSmoothDashedStitchPath(topBucket, cPts, 0.0062, 0.0038, 0.00064, 0.00038);
        }
      }
    }

    // Trouser outseams, inseams, & ankle hems
    if (activeTrouserSpec) {
      const { outseamCm, legOpenCm, isPalazzo: isPal } = activeTrouserSpec;
      const trTopY = bf.waistY + 0.018;
      const trHemY = Math.max(bf.footH + (isPal ? 0.025 : 0.048), trTopY - outseamCm / 100);
      const thighExtraM = Math.max(isPal ? 0.028 : 0.017, params.hipEaseCm / (2 * Math.PI * 100) + 0.008);
      const ankleR = Math.max(bf.ankleR + 0.016, legOpenCm / (2 * Math.PI * 100));
      const legStartY = bf.hipY - 0.01;

      for (const side of [-1, 1]) {
        const lSeamB = side > 0 ? buckets.lLegSeam : buckets.rLegSeam;
        const lTopB = side > 0 ? buckets.lLegTopstitch : buckets.rLegTopstitch;

        const evalLegPos = (y: number, theta: number) => {
          const legV = smoothstep(bf.crotchY, trHemY, y);
          const hipBlend = 1 - smoothstep(legStartY, bf.crotchY - 0.04, y);
          const cx = THREE.MathUtils.lerp(getLegCenterX(y, side, bf), side * bf.legTopX * 0.88, hipBlend);
          const bodyLeg = getLegRadiusAt(Math.min(bf.crotchY, y), bf);
          const targetRx = THREE.MathUtils.lerp(bodyLeg.rx + thighExtraM, ankleR, Math.pow(legV, 0.82));
          const targetRz = THREE.MathUtils.lerp(
            bodyLeg.rz + thighExtraM,
            ankleR * (isPal ? 1.04 : 1.02),
            Math.pow(legV, 0.82)
          );
          const rx = Math.max(bodyLeg.rx + 0.012, targetRx) + hipBlend * 0.012;
          const rz = Math.max(bodyLeg.rz + 0.012, targetRz) + hipBlend * 0.010;
          const crease = Math.abs(Math.sin(theta)) > 0.94 ? 0.0025 : 0;
          return new THREE.Vector3(cx + Math.cos(theta) * rx, y, Math.sin(theta) * (rz + crease));
        };

        const sampleLegPt = (y: number, theta: number): StitchSample => {
          const pos = evalLegPos(y, theta);
          const dy = 0.006;
          const dth = 0.02;
          const pY0 = evalLegPos(Math.min(legStartY, y + dy), theta);
          const pY1 = evalLegPos(Math.max(trHemY, y - dy), theta);
          const pT0 = evalLegPos(y, theta - dth);
          const pT1 = evalLegPos(y, theta + dth);
          const tV = pY1.sub(pY0);
          const tT = pT1.sub(pT0);
          const normal = new THREE.Vector3().crossVectors(tT, tV);
          const cx = getLegCenterX(y, side, bf);
          if (normal.x * (pos.x - cx) + normal.z * pos.z < 0) normal.negate();
          if (normal.lengthSq() < 1e-10) normal.set(pos.x - cx, 0, pos.z);
          normal.normalize();
          const legV = smoothstep(bf.crotchY, trHemY, y);
          const mob = smoothstep(0.58, 1.0, legV) * (isPal ? 0.42 : 0.24);
          return { pos, normal, mob, theta };
        };

        // Outseam
        const outPts: StitchSample[] = [];
        const outTh = side > 0 ? 0 : Math.PI;
        for (let i = 0; i <= 44; i++) {
          outPts.push(sampleLegPt(THREE.MathUtils.lerp(bf.hipY - 0.01, trHemY + 0.008, i / 44), outTh));
        }
        appendSmoothDashedStitchPath(lSeamB, outPts, 0.0068, 0.0040, 0.00072, 0.00028);

        // Inseam
        const inPts: StitchSample[] = [];
        const inTh = side > 0 ? Math.PI : 0;
        for (let i = 0; i <= 40; i++) {
          inPts.push(sampleLegPt(THREE.MathUtils.lerp(bf.crotchY - 0.025, trHemY + 0.008, i / 40), inTh));
        }
        appendSmoothDashedStitchPath(lSeamB, inPts, 0.0068, 0.0040, 0.00072, 0.00028);

        // Ankle hem topstitch
        for (const hY of [trHemY + 0.015, trHemY + 0.023]) {
          const hPts: StitchSample[] = [];
          for (let i = 0; i <= 44; i++) {
            hPts.push(sampleLegPt(hY, (i / 44) * Math.PI * 2));
          }
          appendSmoothDashedStitchPath(lTopB, hPts, 0.0064, 0.0038, 0.00066, 0.00038);
        }
      }
    }

    const seamTealMat = new THREE.MeshStandardMaterial({
      color: 0x2dd4bf,
      emissive: 0x0d9488,
      emissiveIntensity: 0.25,
      roughness: 0.42,
      metalness: 0.1,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const topstitchGoldMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xd97706,
      emissiveIntensity: 0.22,
      roughness: 0.40,
      metalness: 0.16,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });

    const hasTorsoCloth = clothTargets.some((ct) => ct.kind === 'torso_skirt');
    const finalizeStitchBucket = (
      b: StitchMeta,
      mat: THREE.Material,
      bind: 'torso' | 'lArm' | 'rArm' | 'lLeg' | 'rLeg',
      syncCloth = false
    ) => {
      if (b.pos.length === 0) return;
      const geo = new THREE.BufferGeometry();
      const posArr = new Float32Array(b.pos);
      geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.norm, 3));
      geo.setIndex(b.idx);
      if (bind === 'torso') attachTorsoSkinWeights(geo, bf);
      else if (bind === 'lArm') attachArmSkinWeights(geo, 1, bf);
      else if (bind === 'rArm') attachArmSkinWeights(geo, -1, bf);
      else if (bind === 'lLeg') attachLegSkinWeights(geo, 1, bf, false);
      else attachLegSkinWeights(geo, -1, bf, false);

      if (syncCloth && (bind !== 'torso' || hasTorsoCloth)) {
        const kind: ClothKind =
          bind === 'torso' ? 'torso_skirt' : bind === 'lArm' || bind === 'rArm' ? 'sleeve' : 'trouser_leg';
        const side = bind === 'lArm' || bind === 'lLeg' ? 1 : bind === 'rArm' || bind === 'rLeg' ? -1 : 0;
        const centerX =
          kind === 'sleeve'
            ? side * (bf.shoulderHalf - 0.008)
            : kind === 'trouser_leg'
              ? bf.ankleX * side
              : 0;
        const centerZ = kind === 'sleeve' ? -0.008 : 0;
        clothTargets.push({
          geo,
          restPos: new Float32Array(posArr),
          mobility: new Float32Array(b.mob),
          thetas: new Float32Array(b.thetas),
          isClosed: false,
          rSegs: 0,
          hSegs: 0,
          kind,
          side,
          centerX,
          centerZ,
        });
      }
      const mesh = makeSkinnedMesh(geo, mat, skeleton, false);
      mesh.name = `TailorStitch_${bind}`;
      garmentGroup.add(mesh);
    };

    finalizeStitchBucket(buckets.torsoSeam, seamTealMat, 'torso', true);
    finalizeStitchBucket(buckets.torsoTopstitch, topstitchGoldMat, 'torso', true);
    finalizeStitchBucket(buckets.lArmSeam, seamTealMat, 'lArm', true);
    finalizeStitchBucket(buckets.lArmTopstitch, topstitchGoldMat, 'lArm', true);
    finalizeStitchBucket(buckets.rArmSeam, seamTealMat, 'rArm', true);
    finalizeStitchBucket(buckets.rArmTopstitch, topstitchGoldMat, 'rArm', true);
    finalizeStitchBucket(buckets.lLegSeam, seamTealMat, 'lLeg', true);
    finalizeStitchBucket(buckets.lLegTopstitch, topstitchGoldMat, 'lLeg', true);
    finalizeStitchBucket(buckets.rLegSeam, seamTealMat, 'rLeg', true);
    finalizeStitchBucket(buckets.rLegTopstitch, topstitchGoldMat, 'rLeg', true);
  }

  // Real-Time Damped Spring-Pendulum + Leg-Collision + Breeze Fabric Physics State
  let prevLThighX = 0;
  let prevRThighX = 0;
  let prevHipsY = bf.crotchY;
  let prevMode: StudioPoseMode = 'lookbook';
  let swayX = 0;
  let velX = 0;
  let swayZ = 0;
  let velZ = 0;
  let bounceY = 0;
  let velY = 0;
  let twistY = 0;
  let velTwist = 0;
  let clothResetClean = true;

  const applyPose = (mode: StudioPoseMode, elapsedSec: number) => {
    for (const b of Object.values(bones)) {
      b.rotation.set(0, 0, 0);
    }
    bones.Hips.position.set(0, bf.crotchY, 0);

    const isFemale = options.gender === 'female';
    const breath = Math.sin(elapsedSec * 1.9) * 0.010;

    if (mode === 'fitting') {
      bones.Chest.rotation.x = breath;
      bones.LUpperArm.rotation.z = 0.14;
      bones.RUpperArm.rotation.z = -0.14;
      bones.LForearm.rotation.x = -0.06;
      bones.RForearm.rotation.x = -0.06;
      rootGroup.updateMatrixWorld(true);
      return;
    }

    if (mode === 'runway') {
      const stride = Math.sin(elapsedSec * 2.2);
      const counterStride = Math.cos(elapsedSec * 2.2);

      bones.Hips.position.y = bf.crotchY + Math.abs(stride) * 0.011;
      bones.Hips.rotation.y = stride * 0.08;
      bones.Hips.rotation.z = stride * 0.035;
      bones.Spine.rotation.y = -stride * 0.05;
      bones.Spine.rotation.z = -stride * 0.025;
      bones.Chest.rotation.y = -stride * 0.06;
      bones.Chest.rotation.x = breath;
      bones.NeckHead.rotation.y = stride * 0.04;

      bones.LUpperArm.rotation.z = 0.15;
      bones.RUpperArm.rotation.z = -0.15;
      bones.LUpperArm.rotation.x = stride * 0.24;
      bones.RUpperArm.rotation.x = -stride * 0.24;
      bones.LForearm.rotation.x = -0.18 - Math.max(0, -stride) * 0.22;
      bones.RForearm.rotation.x = -0.18 - Math.max(0, stride) * 0.22;

      bones.LThigh.rotation.x = -stride * 0.28;
      bones.RThigh.rotation.x = stride * 0.28;
      bones.LShin.rotation.x = Math.max(0, stride * 0.40) + 0.05 + Math.max(0, counterStride) * 0.06;
      bones.RShin.rotation.x = Math.max(0, -stride * 0.40) + 0.05 + Math.max(0, -counterStride) * 0.06;
      bones.LFoot.rotation.x = -bones.LShin.rotation.x * 0.35;
      bones.RFoot.rotation.x = -bones.RShin.rotation.x * 0.35;

      rootGroup.updateMatrixWorld(true);
      return;
    }

    if (isFemale) {
      bones.Hips.rotation.z = 0.018;
      bones.Hips.rotation.y = -0.04;
      bones.Spine.rotation.z = -0.014;
      bones.Chest.rotation.y = 0.04;
      bones.Chest.rotation.x = breath;
      bones.NeckHead.rotation.y = -0.02;
      bones.NeckHead.rotation.z = 0.02;

      bones.RUpperArm.rotation.z = -0.14;
      bones.RUpperArm.rotation.x = 0.04;
      bones.RForearm.rotation.x = -0.14;
      bones.RForearm.rotation.z = 0.08;

      // Graceful relaxed arm pose keeping full front Habesha tibeb dress chest panel open & clear
      bones.LUpperArm.rotation.z = 0.15;
      bones.LUpperArm.rotation.x = 0.04;
      bones.LForearm.rotation.x = -0.18;
      bones.LForearm.rotation.z = -0.08;
      bones.LHand.rotation.z = -0.04;

      bones.LThigh.rotation.z = -0.016;
      bones.RThigh.rotation.z = 0.014;
    } else {
      bones.Hips.rotation.y = 0.06;
      bones.Hips.rotation.z = -0.015;
      bones.Spine.rotation.z = 0.015;
      bones.Chest.rotation.y = -0.04;
      bones.Chest.rotation.x = breath;
      bones.NeckHead.rotation.y = -0.04;

      bones.LUpperArm.rotation.z = 0.19;
      bones.LUpperArm.rotation.x = 0.06;
      bones.LForearm.rotation.x = -0.34;
      bones.LForearm.rotation.z = -0.24;

      bones.RUpperArm.rotation.z = -0.19;
      bones.RUpperArm.rotation.x = 0.06;
      bones.RForearm.rotation.x = -0.34;
      bones.RForearm.rotation.z = 0.24;

      bones.LThigh.rotation.x = -0.06;
      bones.LShin.rotation.x = 0.08;
      bones.RThigh.rotation.x = 0.04;
      bones.RShin.rotation.x = 0.02;
    }

    rootGroup.updateMatrixWorld(true);
  };

  const updateClothPhysics = (
    deltaSec: number,
    mode: StudioPoseMode,
    elapsedSec: number,
    breezeEnabled: boolean
  ) => {
    if (clothTargets.length === 0) return;

    const dt = clamp(deltaSec || 0.016, 0.001, 0.04);
    const lThighX = bones.LThigh.rotation.x;
    const rThighX = bones.RThigh.rotation.x;
    const hipsY = bones.Hips.position.y;

    if (mode !== prevMode) {
      velZ += (mode === 'runway' ? -0.14 : 0.09) * fluidity;
      velX += 0.06 * fluidity;
      prevMode = mode;
    }

    const lVel = (lThighX - prevLThighX) / dt;
    const rVel = (rThighX - prevRThighX) / dt;
    const hipsVelY = (hipsY - prevHipsY) / dt;
    prevLThighX = lThighX;
    prevRThighX = rThighX;
    prevHipsY = hipsY;

    const targetSwayX = -bones.Hips.rotation.z * 0.45 + (breezeEnabled ? 0.007 + 0.004 * Math.sin(elapsedSec * 1.3) : 0);
    const targetSwayZ =
      (mode === 'runway' ? -0.008 - (lVel + rVel) * 0.005 : 0) +
      (breezeEnabled ? 0.014 + 0.007 * Math.sin(elapsedSec * 1.6 + 0.7) : 0);
    const targetBounceY = clamp(-hipsVelY * 0.06 * gravitySag, -0.018, 0.018);
    const targetTwist = -bones.Hips.rotation.y * 0.48;

    velX += (-clothStiffness * (swayX - targetSwayX) - clothDamping * velX) * dt;
    swayX += velX * dt;

    velZ += (-clothStiffness * (swayZ - targetSwayZ) - clothDamping * velZ) * dt;
    swayZ += velZ * dt;

    velY += (-clothStiffness * 1.2 * (bounceY - targetBounceY) - clothDamping * velY) * dt;
    bounceY += velY * dt;

    velTwist += (-clothStiffness * (twistY - targetTwist) - clothDamping * velTwist) * dt;
    twistY += velTwist * dt;

    const lFwd = Math.max(0, -lThighX);
    const lBack = Math.max(0, lThighX);
    const rFwd = Math.max(0, -rThighX);
    const rBack = Math.max(0, rThighX);

    const isSettled =
      !breezeEnabled &&
      mode !== 'runway' &&
      Math.abs(swayX) < 0.0003 &&
      Math.abs(swayZ) < 0.0003 &&
      Math.abs(bounceY) < 0.0003 &&
      Math.abs(velZ) < 0.001 &&
      lFwd < 0.01 &&
      rFwd < 0.01;

    if (isSettled) {
      if (!clothResetClean) {
        for (const t of clothTargets) {
          const posAttr = t.geo.attributes.position as THREE.BufferAttribute;
          (posAttr.array as Float32Array).set(t.restPos);
          posAttr.needsUpdate = true;
          t.geo.computeVertexNormals();
          if (t.isClosed) smoothCylindricalSeamNormals(t.geo, t.rSegs, t.hSegs);
        }
        clothResetClean = true;
      }
      return;
    }

    clothResetClean = false;
    const rippleBase =
      (breezeEnabled ? 0.0062 : 0) * fluidity +
      (mode === 'runway' ? 0.0042 * fluidity : 0) +
      Math.min(0.006, Math.abs(velZ) * 0.014 * fluidity);
    const stretchGive = 1 + stretchFactor * 0.35;

    for (let tIdx = 0; tIdx < clothTargets.length; tIdx++) {
      const ct = clothTargets[tIdx];
      const posAttr = ct.geo.attributes.position as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const rest = ct.restPos;
      const mobArr = ct.mobility;
      const thetaArr = ct.thetas;
      const count = mobArr.length;

      for (let i = 0; i < count; i++) {
        const mob = mobArr[i];
        const i3 = i * 3;
        if (mob <= 1e-4) {
          arr[i3] = rest[i3];
          arr[i3 + 1] = rest[i3 + 1];
          arr[i3 + 2] = rest[i3 + 2];
          continue;
        }

        const rx = rest[i3];
        const ry = rest[i3 + 1];
        const rz = rest[i3 + 2];
        const th = thetaArr[i];

        if (ct.kind === 'torso_skirt') {
          const legZone = smoothstep(bf.crotchY + 0.03, bf.crotchY - 0.14, ry);
          const lMask = smoothstep(0.008, 0.055, rx);
          const rMask = smoothstep(0.008, 0.055, -rx);
          const sinTh = Math.sin(th);
          const frontMask = sinTh > 0.1 ? smoothstep(0.1, 0.85, sinTh) : 0;
          const backMask = sinTh < -0.1 ? smoothstep(0.1, 0.85, -sinTh) : 0;

          const legPushZ =
            legZone *
            stretchGive *
            (frontMask * (lMask * lFwd * 0.088 + rMask * rFwd * 0.088) -
              backMask * (lMask * lBack * 0.075 + rMask * rBack * 0.075));
          const legPushR = legZone * (lMask * lFwd + rMask * rFwd) * 0.022;

          const twistAng = mob * twistY * fluidity * 0.55;
          const twistDx = -rz * twistAng;
          const twistDz = rx * twistAng;

          const radialRipple =
            (Math.sin(th * 5 - elapsedSec * 2.6 + ry * 9.0) +
              0.38 * Math.cos(th * 9 + elapsedSec * 3.7 - ry * 14.0)) *
            rippleBase *
            mob;

          const rLen = Math.hypot(rx, rz) || 1;
          const ux = rx / rLen;
          const uz = rz / rLen;

          const dx = mob * swayX * fluidity + twistDx + ux * (radialRipple + legPushR);
          const dz = mob * swayZ * fluidity + twistDz + uz * radialRipple + legPushZ;
          const dy = mob * (bounceY * 0.30 - Math.min(0.012, (dx * dx + dz * dz) * 1.6));

          arr[i3] = rx + dx;
          arr[i3 + 1] = ry + dy;
          arr[i3 + 2] = rz + dz;
        } else {
          // Sleeves & trouser ankle hems: crisp subtle air & stride lag
          const dxLocal = rx - ct.centerX;
          const dzLocal = rz - ct.centerZ;
          const rLen = Math.hypot(dxLocal, dzLocal) || 1;
          const ux = dxLocal / rLen;
          const uz = dzLocal / rLen;
          const microWave = Math.sin(th * 4 - elapsedSec * 2.8 + ry * 10.0) * (rippleBase * 0.45) * mob;
          const dx = mob * swayX * 0.55 * fluidity + ux * microWave;
          const dz = mob * swayZ * 0.55 * fluidity + uz * microWave;
          arr[i3] = rx + dx;
          arr[i3 + 1] = ry;
          arr[i3 + 2] = rz + dz;
        }
      }

      posAttr.needsUpdate = true;
      ct.geo.computeVertexNormals();
      if (ct.isClosed) {
        smoothCylindricalSeamNormals(ct.geo, ct.rSegs, ct.hSegs);
      }
    }
  };

  applyPose('lookbook', 0);
  updateClothPhysics(0.016, 'lookbook', 0, true);
  return {
    group: rootGroup,
    skeleton,
    bones,
    bodyFrame: bf,
    applyPose,
    updateClothPhysics,
  };
}

export function buildMannequinGroup(
  m: BodyMeasurements,
  options: HumanAvatarOptions = { gender: 'female', skinToneHex: '#dfb5a3', outfitMode: 'lookbook' }
): THREE.Group {
  const mockRenderer = { capabilities: { getMaxAnisotropy: () => 1 } } as unknown as THREE.WebGLRenderer;
  const dummyParams: PatternParameters = {
    garmentCategory: 'dress',
    baseSize: 'M',
    fitEase: 'regular',
    bustEaseCm: 6,
    waistEaseCm: 4,
    hipEaseCm: 6,
    seamAllowanceCm: 1.5,
    necklineStyle: 'crew',
    necklineDepthCm: 7,
    sleeveType: 'none',
    sleeveLengthCm: 20,
    hemLengthCm: 95,
    skirtFlareCm: 8,
    waistSuppressionCm: 3,
    dartIntakeCm: 2.5,
    pleatsCount: 0,
    pocketStyle: 'none',
    closureType: 'zipper_back',
    buttonCount: 0,
  };
  return buildHumanGarmentRig([], m, dummyParams, null, '#0f766e', false, false, mockRenderer, options).group;
}

export function buildGarmentFromPattern(
  pieces: PatternPiece2D[],
  m: BodyMeasurements,
  params: PatternParameters,
  fabric: FabricItem | null,
  fabricColorHex: string,
  fitHeatmap: boolean,
  showSeams: boolean,
  renderer: THREE.WebGLRenderer,
  options: HumanAvatarOptions = { gender: 'female', skinToneHex: '#dfb5a3', outfitMode: 'lookbook' }
): THREE.Group {
  return buildHumanGarmentRig(
    pieces,
    m,
    params,
    fabric,
    fabricColorHex,
    fitHeatmap,
    showSeams,
    renderer,
    options
  ).group;
}
