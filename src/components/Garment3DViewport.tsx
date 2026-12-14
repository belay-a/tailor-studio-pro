import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type {
  BodyMeasurements,
  FabricItem,
  PatternParameters,
  PatternPiece2D,
} from '../types/tailor';
import {
  buildHumanGarmentRig,
  extractPatternPieceMetrics,
  type AvatarGender,
  type RiggedSceneHandle,
  type StudioOutfitMode,
  type StudioPoseMode,
} from '../engines/garment3dBuilder';
import {
  applyLightingPresetToScene,
  CAMERA_ANGLE_PRESETS,
  LIGHTING_PRESETS,
  TURNTABLE_SPEEDS,
  type CameraAngleId,
  type LightingPreset,
  type StudioLightRigRefs,
  type TurntableSpeedId,
} from '../engines/studioLighting';
import { export3DObjectGLB, export3DObjectOBJ } from '../engines/exportEngine';

interface Garment3DViewportProps {
  measurements: BodyMeasurements;
  pieces: PatternPiece2D[];
  params: PatternParameters;
  fabric: FabricItem | null;
  fabricColor: string;
  onColorChange: (color: string) => void;
  projectName: string;
  onBeforeExport?: () => boolean;
}

const SKIN_TONES = [
  { label: 'Deep', hex: '#633c26' },
  { label: 'Medium', hex: '#b47b59' },
  { label: 'Warm', hex: '#c68d6d' },
  { label: 'Fair', hex: '#dfb5a3' },
];

function disposeMaterialWithMaps(mt: THREE.Material) {
  const mat = mt as THREE.MeshStandardMaterial & {
    bumpMap?: THREE.Texture | null;
    aoMap?: THREE.Texture | null;
    emissiveMap?: THREE.Texture | null;
  };
  const texKeys = ['map', 'normalMap', 'roughnessMap', 'bumpMap', 'aoMap', 'emissiveMap'] as const;
  for (const key of texKeys) {
    const tex = mat[key];
    if (tex) tex.dispose();
  }
  mt.dispose();
}

function disposeObjectTree(container: THREE.Object3D) {
  while (container.children.length > 0) {
    const child = container.children[0];
    child.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh || (obj as THREE.Line).isLine) {
        const mObj = obj as THREE.Mesh;
        mObj.geometry?.dispose();
        if (Array.isArray(mObj.material)) {
          mObj.material.forEach((mt) => disposeMaterialWithMaps(mt));
        } else if (mObj.material) {
          disposeMaterialWithMaps(mObj.material);
        }
      }
    });
    container.remove(child);
  }
}

export function Garment3DViewport({
  measurements,
  pieces,
  params,
  fabric,
  fabricColor,
  onColorChange,
  projectName,
  onBeforeExport,
}: Garment3DViewportProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [fitHeatmap, setFitHeatmap] = useState(false);
  const [showSeams, setShowSeams] = useState(true);
  const [breezeEnabled, setBreezeEnabled] = useState(true);
  const [tactileRelief, setTactileRelief] = useState(true);
  const [turntable, setTurntable] = useState(false);
  const [turntableSpeed, setTurntableSpeed] = useState<TurntableSpeedId>('normal');
  const [activeCameraAngle, setActiveCameraAngle] = useState<CameraAngleId | null>('front');
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [webglLost, setWebglLost] = useState(false);
  const [modelHeightCm, setModelHeightCm] = useState(170);

  const initialGender: AvatarGender =
    params.garmentCategory === 'suit' ? 'male' : 'female';
  const [avatarGender, setAvatarGender] = useState<AvatarGender>(initialGender);
  const [skinTone, setSkinTone] = useState(
    initialGender === 'female' ? '#dfb5a3' : '#c68d6d'
  );
  const [outfitMode, setOutfitMode] = useState<StudioOutfitMode>('pattern');
  const [poseMode, setPoseMode] = useState<StudioPoseMode>('lookbook');
  const [lightingPreset, setLightingPreset] = useState<LightingPreset>('studio');

  const pieceMetrics = useMemo(
    () => extractPatternPieceMetrics(pieces, params, measurements),
    [pieces, params, measurements]
  );

  const getScaledPresetCamera = (
    preset: (typeof CAMERA_ANGLE_PRESETS)[number],
    totalHeightM: number
  ) => {
    const hScale = Math.max(0.62, Math.min(1.28, (totalHeightM || 1.7) / 1.7));
    return {
      position: [
        preset.position[0] * hScale,
        preset.position[1] * hScale,
        preset.position[2] * hScale,
      ] as [number, number, number],
      target: [
        preset.target[0],
        preset.target[1] * hScale,
        preset.target[2],
      ] as [number, number, number],
    };
  };

  useEffect(() => {
    setOutfitMode('pattern');
    if (
      params.garmentCategory === 'dress' ||
      params.garmentCategory === 'skirt' ||
      params.garmentCategory === 'wedding_dress' ||
      params.garmentCategory === 'abaya'
    ) {
      setAvatarGender('female');
      setSkinTone('#dfb5a3');
    } else if (params.garmentCategory === 'suit') {
      setAvatarGender('male');
      setSkinTone('#c68d6d');
    }
  }, [params.garmentCategory]);

  const sceneRef = useRef<THREE.Scene | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const garmentRootRef = useRef<THREE.Group | null>(null);
  const rigHandleRef = useRef<RiggedSceneHandle | null>(null);
  const lightRigRef = useRef<StudioLightRigRefs | null>(null);
  const envMapRef = useRef<THREE.Texture | null>(null);

  const targetCamPosRef = useRef<THREE.Vector3 | null>(null);
  const targetLookAtRef = useRef<THREE.Vector3 | null>(null);
  const targetSubjectRotYRef = useRef<number | null>(null);
  const turntableRef = useRef(false);
  const turntableSpeedRef = useRef<number>(TURNTABLE_SPEEDS[1].radPerSec);
  const breezeRef = useRef(true);
  const clothSettleSecRef = useRef(0);
  const poseModeRef = useRef<StudioPoseMode>('lookbook');
  const elapsedAnimRef = useRef(0);
  const activeCameraAngleRef = useRef<CameraAngleId | null>('front');
  const requestRenderRef = useRef<() => void>(() => {});

  const selectMannequinModel = (gender: AvatarGender) => {
    setAvatarGender(gender);
    setSkinTone(gender === 'female' ? '#dfb5a3' : '#c68d6d');
  };

  useEffect(() => {
    turntableRef.current = turntable;
    if (turntable) {
      targetSubjectRotYRef.current = null;
    }
    requestRenderRef.current();
  }, [turntable]);

  useEffect(() => {
    const found = TURNTABLE_SPEEDS.find((s) => s.id === turntableSpeed) || TURNTABLE_SPEEDS[1];
    turntableSpeedRef.current = found.radPerSec;
    requestRenderRef.current();
  }, [turntableSpeed]);

  useEffect(() => {
    breezeRef.current = breezeEnabled;
    clothSettleSecRef.current = 1.4;
    requestRenderRef.current();
  }, [breezeEnabled]);

  useEffect(() => {
    poseModeRef.current = poseMode;
    elapsedAnimRef.current = 0;
    clothSettleSecRef.current = 1.6;
    if (rigHandleRef.current) {
      rigHandleRef.current.applyPose(poseMode, 0);
    }
    requestRenderRef.current();
  }, [poseMode]);

  useEffect(() => {
    const scene = sceneRef.current;
    const renderer = rendererRef.current;
    const lightRig = lightRigRef.current;
    if (!scene || !renderer || !lightRig) return;

    envMapRef.current = applyLightingPresetToScene(
      lightingPreset,
      renderer,
      scene,
      lightRig,
      envMapRef.current
    );
    requestRenderRef.current();
  }, [lightingPreset]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth || 800, container.clientHeight || 600);
    rendererRef.current = renderer;

    const canvas = renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    container.appendChild(canvas);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglLost(true);
    };
    const onContextRestored = () => {
      setWebglLost(false);
      requestRenderRef.current();
    };
    canvas.addEventListener('webglcontextlost', onContextLost);
    canvas.addEventListener('webglcontextrestored', onContextRestored);

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    const frontPreset = CAMERA_ANGLE_PRESETS[0];
    const camera = new THREE.PerspectiveCamera(
      38,
      (container.clientWidth || 800) / Math.max(1, container.clientHeight || 600),
      0.1,
      50
    );
    camera.position.set(...frontPreset.position);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, canvas);
    controls.target.set(...frontPreset.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 0.75;
    controls.maxDistance = 5.5;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.update();
    controlsRef.current = controls;

    // 3-Point Studio / Runway / Daylight Lighting Rig
    const hemi = new THREE.HemisphereLight(0xfffaf3, 0xa89b8c, 0.78);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff7ed, 1.45);
    keyLight.position.set(2.2, 3.8, 3.2);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -1.5;
    keyLight.shadow.camera.right = 1.5;
    keyLight.shadow.camera.top = 2.4;
    keyLight.shadow.camera.bottom = -0.3;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xeef6ff, 0.58);
    fillLight.position.set(-2.6, 2.3, 2.2);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xfff1e0, 0.52);
    rimLight.position.set(-1.6, 2.7, -2.8);
    scene.add(rimLight);

    const spotLight = new THREE.SpotLight(0xfffcf5, 0, 12, 0.42, 0.65, 1.4);
    spotLight.position.set(0.3, 4.5, 1.2);
    spotLight.target.position.set(0, 0.85, 0);
    scene.add(spotLight.target);
    scene.add(spotLight);

    // Seamless Studio Pedestal & Runway Reference Floor
    const stageGeo = new THREE.CylinderGeometry(1.35, 1.4, 0.04, 64);
    const stageMat = new THREE.MeshStandardMaterial({
      color: 0xd2c7ba,
      roughness: 0.88,
      metalness: 0.04,
    });
    const stage = new THREE.Mesh(stageGeo, stageMat);
    stage.position.y = -0.02;
    stage.receiveShadow = true;
    scene.add(stage);

    const grid = new THREE.GridHelper(6, 24, 0x1f2937, 0x151921);
    grid.position.y = -0.04;
    grid.visible = false;
    scene.add(grid);

    const lightRig: StudioLightRigRefs = {
      hemi,
      keyLight,
      fillLight,
      rimLight,
      spotLight,
      stage,
      grid,
    };
    lightRigRef.current = lightRig;
    envMapRef.current = applyLightingPresetToScene(
      lightingPreset,
      renderer,
      scene,
      lightRig,
      null
    );

    const subjectGroup = new THREE.Group();
    scene.add(subjectGroup);
    garmentRootRef.current = subjectGroup;

    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    const clock = new THREE.Clock();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function requestRender() {
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        renderDirty = false;
        const delta = Math.min(0.05, clock.getDelta());

        const dt = delta || 0.016;

        if (targetCamPosRef.current) {
          camera.position.x = THREE.MathUtils.damp(
            camera.position.x,
            targetCamPosRef.current.x,
            7,
            dt
          );
          camera.position.y = THREE.MathUtils.damp(
            camera.position.y,
            targetCamPosRef.current.y,
            7,
            dt
          );
          camera.position.z = THREE.MathUtils.damp(
            camera.position.z,
            targetCamPosRef.current.z,
            7,
            dt
          );
          if (camera.position.distanceTo(targetCamPosRef.current) < 0.008) {
            camera.position.copy(targetCamPosRef.current);
            targetCamPosRef.current = null;
          } else {
            renderDirty = true;
          }
        }

        if (targetLookAtRef.current) {
          controls.target.x = THREE.MathUtils.damp(
            controls.target.x,
            targetLookAtRef.current.x,
            7,
            dt
          );
          controls.target.y = THREE.MathUtils.damp(
            controls.target.y,
            targetLookAtRef.current.y,
            7,
            dt
          );
          controls.target.z = THREE.MathUtils.damp(
            controls.target.z,
            targetLookAtRef.current.z,
            7,
            dt
          );
          if (controls.target.distanceTo(targetLookAtRef.current) < 0.008) {
            controls.target.copy(targetLookAtRef.current);
            targetLookAtRef.current = null;
          } else {
            renderDirty = true;
          }
        }

        if (targetSubjectRotYRef.current !== null) {
          subjectGroup.rotation.y = THREE.MathUtils.damp(
            subjectGroup.rotation.y,
            targetSubjectRotYRef.current,
            7,
            dt
          );
          if (Math.abs(subjectGroup.rotation.y - targetSubjectRotYRef.current) < 0.005) {
            subjectGroup.rotation.y = 0;
            targetSubjectRotYRef.current = null;
          } else {
            renderDirty = true;
          }
        }

        const needsMotion =
          poseModeRef.current === 'runway' ||
          breezeRef.current ||
          clothSettleSecRef.current > 0;

        if (needsMotion) {
          elapsedAnimRef.current += dt;
        }

        if (poseModeRef.current === 'runway' && rigHandleRef.current) {
          rigHandleRef.current.applyPose('runway', elapsedAnimRef.current);
          renderDirty = true;
        }

        if (rigHandleRef.current && needsMotion) {
          rigHandleRef.current.updateClothPhysics(
            dt,
            poseModeRef.current,
            elapsedAnimRef.current,
            breezeRef.current
          );
          if (clothSettleSecRef.current > 0) {
            clothSettleSecRef.current = Math.max(0, clothSettleSecRef.current - dt);
          }
          if (breezeRef.current || clothSettleSecRef.current > 0) {
            renderDirty = true;
          }
        }

        if (turntableRef.current) {
          subjectGroup.rotation.y += dt * turntableSpeedRef.current;
          renderDirty = true;
        }

        controls.update();
        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (renderDirty) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    requestRenderRef.current = requestRender;

    controls.addEventListener('start', () => {
      targetCamPosRef.current = null;
      targetLookAtRef.current = null;
      targetSubjectRotYRef.current = null;
      activeCameraAngleRef.current = null;
      setActiveCameraAngle(null);
      setTurntable(false);
    });
    controls.addEventListener('change', requestRender);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 800;
      const h = Math.max(1, container.clientHeight || 600);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };
    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(container);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }
    requestRender();

    return () => {
      resizeObserver.disconnect();
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      disposeObjectTree(subjectGroup);
      stageGeo.dispose();
      stageMat.dispose();
      grid.geometry.dispose();
      if (Array.isArray(grid.material)) grid.material.forEach((m) => m.dispose());
      else grid.material.dispose();
      envMapRef.current?.dispose();
      envMapRef.current = null;
      controls.dispose();
      renderer.dispose();
      if (canvas.parentElement === container) {
        container.removeChild(canvas);
      }
    };
  }, []);

  // Rebuild shared-skeleton Human Mannequin + Conformal Garment when specs change
  useEffect(() => {
    const root = garmentRootRef.current;
    const renderer = rendererRef.current;
    if (!root || !renderer) return;

    disposeObjectTree(root);

    const avatarOpts = {
      gender: avatarGender,
      skinToneHex: skinTone,
      outfitMode,
      tactileRelief,
    };
    const rig = buildHumanGarmentRig(
      pieces,
      measurements,
      params,
      fabric,
      fabricColor,
      fitHeatmap,
      showSeams,
      renderer,
      avatarOpts
    );
    rig.applyPose(poseModeRef.current, elapsedAnimRef.current);
    rig.updateClothPhysics(0.016, poseModeRef.current, elapsedAnimRef.current, breezeRef.current);
    rigHandleRef.current = rig;
    root.add(rig.group);

    setModelHeightCm(Math.round(rig.bodyFrame.totalHeightM * 100));
    const currentAngle = activeCameraAngleRef.current;
    if (currentAngle) {
      const preset = CAMERA_ANGLE_PRESETS.find((p) => p.id === currentAngle);
      if (preset) {
        const scaled = getScaledPresetCamera(preset, rig.bodyFrame.totalHeightM);
        if (!targetCamPosRef.current) targetCamPosRef.current = new THREE.Vector3();
        targetCamPosRef.current.set(...scaled.position);
        if (!targetLookAtRef.current) targetLookAtRef.current = new THREE.Vector3();
        targetLookAtRef.current.set(...scaled.target);
      }
    }

    requestRenderRef.current();
  }, [measurements, pieces, params, fabric, fabricColor, fitHeatmap, showSeams, tactileRelief, avatarGender, skinTone, outfitMode]);

  const selectCameraAngle = (angleId: CameraAngleId) => {
    const preset = CAMERA_ANGLE_PRESETS.find((p) => p.id === angleId);
    if (!preset) return;
    const isCardinal =
      angleId === 'front' || angleId === 'back' || angleId === 'left' || angleId === 'right';
    activeCameraAngleRef.current = angleId;
    setActiveCameraAngle(angleId);

    const hM = rigHandleRef.current?.bodyFrame.totalHeightM ?? 1.7;
    const scaled = getScaledPresetCamera(preset, hM);

    if (!targetCamPosRef.current) targetCamPosRef.current = new THREE.Vector3();
    targetCamPosRef.current.set(...scaled.position);

    if (!targetLookAtRef.current) targetLookAtRef.current = new THREE.Vector3();
    targetLookAtRef.current.set(...scaled.target);

    if (isCardinal) {
      setTurntable(false);
      if (garmentRootRef.current) {
        const curY = garmentRootRef.current.rotation.y;
        const nearestFullTurn = Math.round(curY / (Math.PI * 2)) * (Math.PI * 2);
        targetSubjectRotYRef.current = nearestFullTurn;
      }
    }
    requestRenderRef.current();
  };

  const activeLightCfg = LIGHTING_PRESETS[lightingPreset];

  return (
    <div
      className="relative w-full h-[660px] rounded-lg overflow-hidden border border-zinc-800"
      style={{ backgroundColor: activeLightCfg.bgCss }}
    >
      <div ref={mountRef} className="w-full h-full" />

      {/* Top-Left Minimal Spec Header */}
      <div
        className={`absolute top-4 left-4 z-10 pointer-events-none flex flex-col gap-0.5 px-3 py-2 rounded-md ${
          activeLightCfg.isDark
            ? 'bg-zinc-900/90 text-zinc-100 border border-zinc-700/80'
            : 'bg-white/90 text-zinc-900 border border-zinc-300/80'
        }`}
      >
        <span className="text-[11px] font-semibold text-teal-600 dark:text-teal-400">
          {outfitMode === 'lookbook'
            ? avatarGender === 'female'
              ? 'LOOKBOOK · WOMAN HABESHA DRESS'
              : 'LOOKBOOK · MAN HABESHA SHIRT & TROUSERS'
            : `${projectName.toUpperCase()} · ${params.garmentCategory.replace('_', ' ').toUpperCase()} · ${params.baseSize}`}
        </span>
        <span className="text-sm font-semibold">
          {outfitMode === 'lookbook'
            ? avatarGender === 'female'
              ? 'Royal Navy Velvet & White Tibeb Dress'
              : 'Tibeb V-Yoke Shirt & White Trousers'
            : `${pieces.length} Pattern Pieces · ${
                params.garmentCategory === 'suit'
                  ? '2-Piece Matched Suit & Lapels'
                  : params.garmentCategory === 'jacket'
                    ? 'Structured Blazer & Notched Lapels'
                    : params.garmentCategory === 'coat'
                      ? 'Double-Breasted Belted Overcoat'
                      : params.garmentCategory === 'abaya'
                        ? 'Ankle-Length Modest Flowing Abaya'
                        : params.garmentCategory === 'wedding_dress'
                          ? 'Sculpted Bodice & Bridal Ballgown'
                          : params.garmentCategory === 'traditional'
                            ? avatarGender === 'female'
                              ? 'Habesha Kemis · Tibeb Weave'
                              : 'Habesha Tibeb Shirt & Trousers'
                            : params.garmentCategory === 'uniform'
                              ? 'Twin-Pocket Collared Uniform Set'
                              : params.garmentCategory === 'childrens'
                                ? 'Youth A-Line Tunic Block'
                                : fabric
                                  ? `${fabric.name} (${fabric.weightGsm} gsm)`
                                  : 'Studio Muslin Prototype'
              }`}
        </span>
        <span className="text-[11px] opacity-75 font-mono tabular-nums">
          {outfitMode === 'pattern' ? (
            <>
              Model ~{modelHeightCm} cm · Chest {(pieceMetrics.effectiveMeasurements.bustChest + params.bustEaseCm).toFixed(1)} cm · Waist{' '}
              {(pieceMetrics.effectiveMeasurements.waist + params.waistEaseCm).toFixed(1)} cm · Hip{' '}
              {(pieceMetrics.effectiveMeasurements.hip + params.hipEaseCm).toFixed(1)} cm · Len{' '}
              {pieceMetrics.bodyLengthCm.toFixed(0)} cm
              {(Math.abs(pieceMetrics.widthScaleRatio - 1) > 0.04 ||
                Math.abs(pieceMetrics.lengthScaleRatio - 1) > 0.05) &&
                ` · Pattern ${pieceMetrics.widthScaleRatio.toFixed(2)}×W/${pieceMetrics.lengthScaleRatio.toFixed(2)}×L`}
            </>
          ) : (
            <>
              Model ~{modelHeightCm} cm · Bust {pieceMetrics.effectiveMeasurements.bustChest.toFixed(1)} cm · Waist{' '}
              {pieceMetrics.effectiveMeasurements.waist.toFixed(1)} cm
            </>
          )}
        </span>
        <span className="text-[10px] opacity-70 font-mono tabular-nums">
          {activeLightCfg.label} · {breezeEnabled ? 'Live Breeze' : poseMode === 'runway' ? 'Walk Inertia' : 'Static Drape'}
          {tactileRelief && !fitHeatmap ? ' · Normal Relief' : ''}
          {turntable ? ` · Turntable ${TURNTABLE_SPEEDS.find((s) => s.id === turntableSpeed)?.label}` : ''}
        </span>
      </div>

      {/* Top-Right Reference Model Portraits + Export Controls */}
      <div className="absolute top-4 right-4 z-10 flex items-center gap-2">
        <div className="flex items-center gap-1 rounded-md bg-zinc-900/90 p-1 border border-zinc-700">
          <button
            type="button"
            onClick={() => selectMannequinModel('female')}
            className={`flex items-center gap-1.5 px-2 py-1 rounded text-xs font-medium cursor-pointer ${
              avatarGender === 'female'
                ? 'bg-teal-600 text-white'
                : 'text-zinc-300 hover:text-white'
            }`}
          >
            <img
              src="/assets/aistudio/image_1604a4e1.png"
              alt="Woman Studio Model"
              className="w-5 h-5 rounded-full object-cover object-top border border-white/30"
            />
            <span>Woman (ሴት)</span>
          </button>
          <button
            type="button"
            onClick={() => selectMannequinModel('male')}
            className={`flex items-center gap-1.5 px-2 py-1 rounded text-xs font-medium cursor-pointer ${
              avatarGender === 'male'
                ? 'bg-teal-600 text-white'
                : 'text-zinc-300 hover:text-white'
            }`}
          >
            <img
              src="/assets/aistudio/image_f2d203d5.png"
              alt="Man Studio Model"
              className="w-5 h-5 rounded-full object-cover object-top border border-white/30"
            />
            <span>Man (ወንድ)</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            if (onBeforeExport && !onBeforeExport()) return;
            if (garmentRootRef.current) export3DObjectOBJ(garmentRootRef.current, projectName);
          }}
          className="px-3 py-1.5 text-xs font-medium rounded-md bg-zinc-900/90 text-zinc-200 border border-zinc-700 hover:border-teal-500 transition-colors cursor-pointer"
        >
          Export OBJ
        </button>
        <button
          type="button"
          onClick={() => {
            if (onBeforeExport && !onBeforeExport()) return;
            if (garmentRootRef.current) void export3DObjectGLB(garmentRootRef.current, projectName);
          }}
          className="px-3 py-1.5 text-xs font-medium rounded-md bg-teal-600 text-white hover:bg-teal-500 transition-colors cursor-pointer"
        >
          Export GLB
        </button>
      </div>

      {webglLost && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-zinc-950/90 text-zinc-200 text-sm">
          3D Viewport context suspended. Restoring graphics context...
        </div>
      )}

      {/* Collapsible Bottom Control Dock (Zero Center Occlusion) */}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10 flex flex-col items-center w-[min(1120px,96%)]">
        <button
          type="button"
          onClick={() => setDockCollapsed((v) => !v)}
          className="px-3 py-1 text-xs font-medium rounded-t-md bg-zinc-900/95 text-zinc-300 border border-b-0 border-zinc-700 hover:text-white cursor-pointer"
        >
          {dockCollapsed ? 'Show 3D Controls' : 'Hide 3D Controls'}
        </button>

        {!dockCollapsed && (
          <div className="w-full rounded-lg bg-zinc-900/95 border border-zinc-700/80 px-3.5 py-2.5 flex flex-col gap-2">
            {/* Row 1: Garment Mode, Pose, Skin Tone & Lighting Environment Presets */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1 rounded bg-zinc-800 p-0.5">
                {(
                  [
                    { id: 'pattern', label: 'Active Pattern Fit' },
                    { id: 'lookbook', label: 'Lookbook Outfit' },
                  ] as const
                ).map((om) => (
                  <button
                    key={om.id}
                    type="button"
                    onClick={() => setOutfitMode(om.id)}
                    className={`px-2 py-1 text-xs font-medium rounded cursor-pointer whitespace-nowrap ${
                      outfitMode === om.id
                        ? 'bg-teal-600 text-white'
                        : 'text-zinc-300 hover:text-white'
                    }`}
                  >
                    {om.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1 rounded bg-zinc-800 p-0.5">
                {(
                  [
                    { id: 'lookbook', label: 'Lookbook Pose' },
                    { id: 'fitting', label: 'A-Pose Fit' },
                    { id: 'runway', label: 'Walk Motion' },
                  ] as const
                ).map((pm) => (
                  <button
                    key={pm.id}
                    type="button"
                    onClick={() => setPoseMode(pm.id)}
                    className={`px-2 py-1 text-xs font-medium rounded cursor-pointer whitespace-nowrap ${
                      poseMode === pm.id
                        ? 'bg-teal-600 text-white'
                        : 'text-zinc-300 hover:text-white'
                    }`}
                  >
                    {pm.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1" title="Skin Tone">
                {SKIN_TONES.map((st) => (
                  <button
                    key={st.hex}
                    type="button"
                    aria-label={`Skin tone ${st.label}`}
                    onClick={() => setSkinTone(st.hex)}
                    style={{ backgroundColor: st.hex }}
                    className={`w-4 h-4 rounded-full border cursor-pointer ${
                      skinTone === st.hex ? 'border-teal-400 scale-110' : 'border-zinc-600'
                    }`}
                  />
                ))}
              </div>

              {/* Lighting Environment Presets (Studio, Runway, Natural Daylight) */}
              <div className="flex items-center gap-1 rounded bg-zinc-800 p-0.5" role="group" aria-label="Lighting environment presets">
                {(['studio', 'runway', 'daylight'] as const).map((lpId) => {
                  const lp = LIGHTING_PRESETS[lpId];
                  return (
                    <button
                      key={lpId}
                      type="button"
                      onClick={() => setLightingPreset(lpId)}
                      className={`px-2.5 py-1 text-xs font-medium rounded cursor-pointer whitespace-nowrap ${
                        lightingPreset === lpId
                          ? 'bg-amber-600 text-white'
                          : 'text-zinc-300 hover:text-white'
                      }`}
                    >
                      {lp.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Row 2: Multi-Angle Camera Presets, Turntable Rotation & Fabric Inspection */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-zinc-800">
              <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Camera angles and turntable">
                {CAMERA_ANGLE_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => selectCameraAngle(preset.id)}
                    className={`px-2 py-1 text-xs font-medium rounded cursor-pointer whitespace-nowrap ${
                      activeCameraAngle === preset.id
                        ? 'bg-teal-600 text-white'
                        : 'bg-zinc-800 text-zinc-200 hover:bg-zinc-700'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}

                <div className="flex items-center gap-0.5 rounded bg-zinc-800 p-0.5 ml-1">
                  <button
                    type="button"
                    onClick={() => setTurntable((prev) => !prev)}
                    className={`px-2 py-1 text-xs font-medium rounded cursor-pointer whitespace-nowrap ${
                      turntable
                        ? 'bg-teal-600 text-white'
                        : 'text-zinc-200 hover:bg-zinc-700'
                    }`}
                  >
                    360° Turntable
                  </button>
                  {TURNTABLE_SPEEDS.map((sp) => (
                    <button
                      key={sp.id}
                      type="button"
                      onClick={() => {
                        setTurntableSpeed(sp.id);
                        if (!turntable) setTurntable(true);
                      }}
                      title={`Turntable speed ${sp.label}`}
                      className={`px-1.5 py-1 text-[11px] font-mono rounded cursor-pointer whitespace-nowrap ${
                        turntableSpeed === sp.id
                          ? 'bg-zinc-700 text-teal-300 font-semibold'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {sp.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <label className="flex items-center gap-1.5 text-xs text-zinc-300 cursor-pointer">
                  <span>Fabric</span>
                  <input
                    type="color"
                    value={fabricColor}
                    onChange={(e) => onColorChange(e.target.value)}
                    className="w-6 h-6 rounded border border-zinc-700 bg-transparent cursor-pointer"
                  />
                </label>

                <button
                  type="button"
                  onClick={() => setFitHeatmap((v) => !v)}
                  className={`px-2 py-1 text-xs font-medium rounded cursor-pointer whitespace-nowrap ${
                    fitHeatmap
                      ? 'bg-amber-600 text-white'
                      : 'bg-zinc-800 text-zinc-200 hover:bg-zinc-700'
                  }`}
                >
                  Fit Map
                </button>

                <button
                  type="button"
                  onClick={() => setBreezeEnabled((v) => !v)}
                  className={`px-2 py-1 text-xs font-medium rounded cursor-pointer whitespace-nowrap ${
                    breezeEnabled
                      ? 'bg-sky-600 text-white'
                      : 'bg-zinc-800 text-zinc-200 hover:bg-zinc-700'
                  }`}
                >
                  Cloth Breeze
                </button>

                <button
                  type="button"
                  onClick={() => setShowSeams((v) => !v)}
                  className={`px-2 py-1 text-xs font-medium rounded cursor-pointer whitespace-nowrap ${
                    showSeams
                      ? 'bg-teal-700 text-white'
                      : 'bg-zinc-800 text-zinc-200 hover:bg-zinc-700'
                  }`}
                >
                  Seam Stitches
                </button>

                <button
                  type="button"
                  onClick={() => setTactileRelief((v) => !v)}
                  className={`px-2 py-1 text-xs font-medium rounded cursor-pointer whitespace-nowrap ${
                    tactileRelief
                      ? 'bg-indigo-600 text-white'
                      : 'bg-zinc-800 text-zinc-200 hover:bg-zinc-700'
                  }`}
                >
                  Tactile Relief
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
