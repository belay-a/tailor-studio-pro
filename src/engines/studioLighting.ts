import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export type LightingPreset = 'studio' | 'runway' | 'daylight';

export type CameraAngleId =
  | 'front'
  | 'threeQuarter'
  | 'left'
  | 'right'
  | 'back'
  | 'detail'
  | 'runwayLow';

export interface CameraAnglePreset {
  id: CameraAngleId;
  label: string;
  position: [number, number, number];
  target: [number, number, number];
}

export const CAMERA_ANGLE_PRESETS: CameraAnglePreset[] = [
  { id: 'front', label: 'Front', position: [0, 1.04, 2.58], target: [0, 0.94, 0] },
  { id: 'threeQuarter', label: '3/4 View', position: [1.76, 1.12, 1.9], target: [0, 0.94, 0] },
  { id: 'left', label: 'Left', position: [-2.58, 1.04, 0], target: [0, 0.94, 0] },
  { id: 'right', label: 'Right', position: [2.58, 1.04, 0], target: [0, 0.94, 0] },
  { id: 'back', label: 'Back', position: [0, 1.04, -2.58], target: [0, 0.94, 0] },
  { id: 'detail', label: 'Close-Up', position: [0.42, 1.32, 1.16], target: [0, 1.24, 0] },
  { id: 'runwayLow', label: 'Low Angle', position: [0.92, 0.56, 2.52], target: [0, 0.88, 0] },
];

export const TURNTABLE_SPEEDS = [
  { id: 'slow', label: '0.5×', radPerSec: 0.28 },
  { id: 'normal', label: '1×', radPerSec: 0.56 },
  { id: 'fast', label: '2×', radPerSec: 1.12 },
] as const;

export type TurntableSpeedId = (typeof TURNTABLE_SPEEDS)[number]['id'];

export interface LightingPresetConfig {
  id: LightingPreset;
  label: string;
  shortLabel: string;
  bgHex: number;
  bgCss: string;
  fogDensity: number;
  exposure: number;
  envIntensity: number;
  stageColor: number;
  stageRoughness: number;
  stageMetalness: number;
  showGrid: boolean;
  isDark: boolean;
  hemi: { sky: number; ground: number; intensity: number };
  key: { color: number; intensity: number; pos: [number, number, number] };
  fill: { color: number; intensity: number; pos: [number, number, number] };
  rim: { color: number; intensity: number; pos: [number, number, number] };
  spot: { color: number; intensity: number; pos: [number, number, number]; angle: number; penumbra: number };
}

export const LIGHTING_PRESETS: Record<LightingPreset, LightingPresetConfig> = {
  studio: {
    id: 'studio',
    label: 'Studio',
    shortLabel: 'Studio',
    bgHex: 0xded5ca,
    bgCss: '#ded5ca',
    fogDensity: 0.042,
    exposure: 1.0,
    envIntensity: 0.85,
    stageColor: 0xd2c7ba,
    stageRoughness: 0.88,
    stageMetalness: 0.04,
    showGrid: false,
    isDark: false,
    hemi: { sky: 0xfffaf3, ground: 0xa89b8c, intensity: 0.78 },
    key: { color: 0xfff7ed, intensity: 1.45, pos: [2.2, 3.8, 3.2] },
    fill: { color: 0xeef6ff, intensity: 0.58, pos: [-2.6, 2.3, 2.2] },
    rim: { color: 0xfff1e0, intensity: 0.52, pos: [-1.6, 2.7, -2.8] },
    spot: { color: 0xffffff, intensity: 0, pos: [0, 4.4, 1.2], angle: 0.45, penumbra: 0.6 },
  },
  runway: {
    id: 'runway',
    label: 'Runway',
    shortLabel: 'Runway',
    bgHex: 0x0b0e14,
    bgCss: '#0b0e14',
    fogDensity: 0.068,
    exposure: 1.08,
    envIntensity: 0.72,
    stageColor: 0x171b24,
    stageRoughness: 0.42,
    stageMetalness: 0.14,
    showGrid: true,
    isDark: true,
    hemi: { sky: 0xc7d7f5, ground: 0x1b2029, intensity: 0.36 },
    key: { color: 0xf8fbff, intensity: 1.75, pos: [1.4, 4.4, 2.5] },
    fill: { color: 0x7aa2f7, intensity: 0.36, pos: [-2.8, 1.8, 1.6] },
    rim: { color: 0xffd9a0, intensity: 1.15, pos: [-1.2, 3.1, -3.0] },
    spot: { color: 0xfffcf5, intensity: 18, pos: [0.3, 4.5, 1.2], angle: 0.42, penumbra: 0.65 },
  },
  daylight: {
    id: 'daylight',
    label: 'Natural Daylight',
    shortLabel: 'Daylight',
    bgHex: 0xc9dff0,
    bgCss: '#c9dff0',
    fogDensity: 0.032,
    exposure: 0.98,
    envIntensity: 0.92,
    stageColor: 0xdccfb8,
    stageRoughness: 0.92,
    stageMetalness: 0.0,
    showGrid: false,
    isDark: false,
    hemi: { sky: 0x9bd0ff, ground: 0xb89f7d, intensity: 0.92 },
    key: { color: 0xfff1d6, intensity: 1.75, pos: [3.4, 4.8, 2.8] },
    fill: { color: 0xbfe0ff, intensity: 0.64, pos: [-3.2, 2.6, 1.8] },
    rim: { color: 0xffe8c2, intensity: 0.42, pos: [-2.0, 2.4, -2.6] },
    spot: { color: 0xffffff, intensity: 0, pos: [0, 4.4, 1.2], angle: 0.45, penumbra: 0.6 },
  },
};

function disposeTempScene(tempScene: THREE.Scene) {
  tempScene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.geometry?.dispose();
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach((m) => m.dispose());
      } else {
        mesh.material?.dispose();
      }
    }
  });
}

export function bakeLightingEnvironmentMap(
  renderer: THREE.WebGLRenderer,
  preset: LightingPreset
): THREE.Texture {
  const pmremGenerator = new THREE.PMREMGenerator(renderer);

  if (preset === 'studio') {
    const roomEnv = new RoomEnvironment();
    const tex = pmremGenerator.fromScene(roomEnv, 0.04).texture;
    roomEnv.dispose();
    pmremGenerator.dispose();
    return tex;
  }

  const envScene = new THREE.Scene();

  if (preset === 'runway') {
    envScene.background = new THREE.Color(0x07090e);

    const boxGeo = new THREE.BoxGeometry(16, 10, 16);
    const boxMat = new THREE.MeshBasicMaterial({ color: 0x0b0e15, side: THREE.BackSide });
    envScene.add(new THREE.Mesh(boxGeo, boxMat));

    const stripGeo = new THREE.PlaneGeometry(5.5, 0.9);
    const stripMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
    const overhead1 = new THREE.Mesh(stripGeo, stripMat);
    overhead1.position.set(0, 4.6, 1.2);
    overhead1.rotation.x = Math.PI / 2;
    envScene.add(overhead1);

    const rimPanelGeo = new THREE.PlaneGeometry(4.2, 1.4);
    const rimPanelMat = new THREE.MeshBasicMaterial({ color: 0xffe4b8, side: THREE.DoubleSide });
    const backStrip = new THREE.Mesh(rimPanelGeo, rimPanelMat);
    backStrip.position.set(-1.0, 2.8, -5.8);
    envScene.add(backStrip);

    const coolPanelGeo = new THREE.PlaneGeometry(4.0, 1.1);
    const coolPanelMat = new THREE.MeshBasicMaterial({ color: 0x5c85d6, side: THREE.DoubleSide });
    const leftStrip = new THREE.Mesh(coolPanelGeo, coolPanelMat);
    leftStrip.position.set(-6.2, 1.8, 0.5);
    leftStrip.rotation.y = Math.PI / 2;
    envScene.add(leftStrip);
  } else {
    // Natural Daylight Sky + Sun + Earth Dome
    envScene.background = new THREE.Color(0xc2dcf2);

    const domeGeo = new THREE.SphereGeometry(12, 24, 16);
    const pos = domeGeo.attributes.position;
    const colors: number[] = [];
    const col = new THREE.Color();
    const zenith = new THREE.Color(0x63aef5);
    const horizon = new THREE.Color(0xdbeeff);
    const ground = new THREE.Color(0xbfa98a);

    for (let i = 0; i < pos.count; i++) {
      const yNorm = pos.getY(i) / 12;
      if (yNorm >= 0) {
        col.copy(horizon).lerp(zenith, Math.pow(yNorm, 0.65));
      } else {
        col.copy(horizon).lerp(ground, Math.min(1, Math.abs(yNorm) * 2.2));
      }
      colors.push(col.r, col.g, col.b);
    }
    domeGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    const domeMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      side: THREE.BackSide,
    });
    envScene.add(new THREE.Mesh(domeGeo, domeMat));

    const sunGeo = new THREE.CircleGeometry(1.6, 24);
    const sunMat = new THREE.MeshBasicMaterial({ color: 0xfff6dc, side: THREE.DoubleSide });
    const sunDisc = new THREE.Mesh(sunGeo, sunMat);
    sunDisc.position.set(5.2, 7.2, 4.2);
    sunDisc.lookAt(0, 0, 0);
    envScene.add(sunDisc);
  }

  const tex = pmremGenerator.fromScene(envScene, 0.035).texture;
  disposeTempScene(envScene);
  pmremGenerator.dispose();
  return tex;
}

export interface StudioLightRigRefs {
  hemi: THREE.HemisphereLight;
  keyLight: THREE.DirectionalLight;
  fillLight: THREE.DirectionalLight;
  rimLight: THREE.DirectionalLight;
  spotLight: THREE.SpotLight;
  stage: THREE.Mesh;
  grid: THREE.GridHelper;
}

export function applyLightingPresetToScene(
  preset: LightingPreset,
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  rig: StudioLightRigRefs,
  prevEnvMap: THREE.Texture | null
): THREE.Texture {
  const cfg = LIGHTING_PRESETS[preset];

  scene.background = new THREE.Color(cfg.bgHex);
  scene.fog = new THREE.FogExp2(cfg.bgHex, cfg.fogDensity);
  renderer.toneMappingExposure = cfg.exposure;

  const nextEnv = bakeLightingEnvironmentMap(renderer, preset);
  scene.environment = nextEnv;
  if ('environmentIntensity' in scene) {
    (scene as THREE.Scene & { environmentIntensity: number }).environmentIntensity = cfg.envIntensity;
  }
  if (prevEnvMap && prevEnvMap !== nextEnv) {
    prevEnvMap.dispose();
  }

  rig.hemi.color.setHex(cfg.hemi.sky);
  rig.hemi.groundColor.setHex(cfg.hemi.ground);
  rig.hemi.intensity = cfg.hemi.intensity;

  rig.keyLight.color.setHex(cfg.key.color);
  rig.keyLight.intensity = cfg.key.intensity;
  rig.keyLight.position.set(...cfg.key.pos);

  rig.fillLight.color.setHex(cfg.fill.color);
  rig.fillLight.intensity = cfg.fill.intensity;
  rig.fillLight.position.set(...cfg.fill.pos);

  rig.rimLight.color.setHex(cfg.rim.color);
  rig.rimLight.intensity = cfg.rim.intensity;
  rig.rimLight.position.set(...cfg.rim.pos);

  rig.spotLight.color.setHex(cfg.spot.color);
  rig.spotLight.intensity = cfg.spot.intensity;
  rig.spotLight.position.set(...cfg.spot.pos);
  rig.spotLight.angle = cfg.spot.angle;
  rig.spotLight.penumbra = cfg.spot.penumbra;

  const stageMat = rig.stage.material as THREE.MeshStandardMaterial;
  stageMat.color.setHex(cfg.stageColor);
  stageMat.roughness = cfg.stageRoughness;
  stageMat.metalness = cfg.stageMetalness;
  stageMat.needsUpdate = true;

  rig.grid.visible = cfg.showGrid;

  return nextEnv;
}
