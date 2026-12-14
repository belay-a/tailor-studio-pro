import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  computeBodyFrame,
  createFabricPBRMaps,
  getFabricMaterialProfile,
  getTorsoPoint,
  pchipInterp,
} from './garment3dBuilder';
import { DEFAULT_MEASUREMENTS_CM } from '../lib/units';

test('pchipInterp maintains C1 monotonicity across waist and hip without overshoot', () => {
  const ys = [0.70, 0.80, 0.96, 1.15];
  const xs = [0.19, 0.19, 0.14, 0.17];

  // Below hip node: never pinches inward or bulges past 0.19
  for (let y = 0.70; y <= 0.80; y += 0.01) {
    const v = pchipInterp(xs, ys, y);
    assert.ok(Math.abs(v - 0.19) < 1e-6, `Expected flat drape below hip at y=${y}, got ${v}`);
  }

  // Between hip (0.80, 0.19) and waist (0.96, 0.14): monotonically decreases without bulging > 0.19
  let prev = pchipInterp(xs, ys, 0.80);
  for (let y = 0.805; y <= 0.96; y += 0.005) {
    const v = pchipInterp(xs, ys, y);
    assert.ok(v <= prev + 1e-6, `Overshoot bulge detected between hip and waist at y=${y}: ${v} > ${prev}`);
    assert.ok(v >= 0.14 - 1e-6 && v <= 0.19 + 1e-6, `Out of bounds value ${v} at y=${y}`);
    prev = v;
  }

  // Descending ys order produces identical results
  const ysDesc = [...ys].reverse();
  const xsDesc = [...xs].reverse();
  assert.ok(Math.abs(pchipInterp(xsDesc, ysDesc, 0.88) - pchipInterp(xs, ys, 0.88)) < 1e-6);
});

test('getTorsoPoint with forDrapedGarment=true eliminates inward crotch pinch at and below hipY', () => {
  const m = {
    ...DEFAULT_MEASUREMENTS_CM,
    bustChest: 100,
    waist: 78,
    hip: 105,
  };
  const bf = computeBodyFrame(m, 'female');
  const frontTheta = Math.PI / 2;
  const sideTheta = 0;

  const hipFront = getTorsoPoint(bf.hipY, frontTheta, bf, 0, true);
  const aboveHipFront = getTorsoPoint(bf.hipY + 0.01, frontTheta, bf, 0, true);
  const belowHipFront = getTorsoPoint(bf.hipY - 0.03, frontTheta, bf, 0, true);
  const hipSide = getTorsoPoint(bf.hipY, sideTheta, bf, 0, true);
  const belowHipSide = getTorsoPoint(bf.hipY - 0.03, sideTheta, bf, 0, true);

  // Draped garment never pinches inward below hipY
  assert.ok(belowHipFront.z >= hipFront.z - 1e-4, `Front pinched inward below hip: ${belowHipFront.z} < ${hipFront.z}`);
  assert.ok(belowHipSide.x >= hipSide.x - 1e-4, `Side pinched inward below hip: ${belowHipSide.x} < ${hipSide.x}`);
  // And never bulges sharply outward just above hipY
  assert.ok(aboveHipFront.z <= hipFront.z + 1e-4, `Front bulged outward above hip: ${aboveHipFront.z} > ${hipFront.z}`);
});

test('Fabric PBR profiles and roughnessMap prevent plastic specular highlights on Silk and Satin', () => {
  const mockRenderer = { capabilities: { getMaxAnisotropy: () => 1 } } as unknown as THREE.WebGLRenderer;

  for (const cat of ['Silk', 'Satin', 'Cotton', 'Denim', 'Linen', 'Wool', 'Velvet']) {
    const prof = getFabricMaterialProfile(cat);
    assert.ok(prof.baseRoughness >= 0.54, `${cat} baseRoughness too glossy: ${prof.baseRoughness}`);
    assert.ok(prof.minRoughness >= 0.44, `${cat} minRoughness too glossy: ${prof.minRoughness}`);
    assert.ok(prof.envMapIntensity <= 0.22, `${cat} envMapIntensity too reflective: ${prof.envMapIntensity}`);

    const maps = createFabricPBRMaps(cat, '#0f766e', mockRenderer);
    const data = (maps.roughnessMap.image as { data: Uint8Array }).data;
    let minByte = 255;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i] < minByte) minByte = data[i];
    }
    const minSampledRoughness = minByte / 255;
    assert.ok(
      minSampledRoughness >= prof.minRoughness - 0.01,
      `${cat} roughnessMap dropped to plastic value ${minSampledRoughness.toFixed(3)}`
    );
    maps.map.dispose();
    maps.normalMap.dispose();
    maps.roughnessMap.dispose();
  }
});
