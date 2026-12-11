import React, { useEffect, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Html, OrbitControls, Sky } from '@react-three/drei';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { Terrain } from './Terrain';
import { SEASON_FOG_COLORS, WorldSurroundings } from './WorldSurroundings';
import { NatureLayer } from './NatureLayer';
import { BuildingLayer } from './BuildingLayer';
import { UnitLayer } from './UnitLayer';
import { WeatherFX } from './WeatherFX';
import { useUIStore } from '../../store/useUIStore';
import { useGameStore } from '../../store/useGameStore';
import { seasonManager } from '../../engine/SeasonManager';
import { debugClock } from '../../engine/debugClock';
import { MAPS } from '../../data/maps';
import { gridManager } from '../../engine/GridManager';
import {
  clearCameraFocusGoal,
  FloatingPop,
  FloatingPopTone,
  focusCameraAt,
  getActiveFloatingPops,
  peekCameraFocusGoal,
  setLiveCameraTarget,
  subscribeFloatingPops,
  tickCameraShake,
} from '../../engine/gameFeel';
import { useMobileLayout } from '../../hooks/useMobile';

const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _move = new THREE.Vector3();
const _dayFogColor = new THREE.Color();
const _nightFogColor = new THREE.Color('#0f172a');
const _bloodMoonFogColor = new THREE.Color('#3b0a14');
const _duskFogColor = new THREE.Color('#9a5b4a');
const _stormFogColor = new THREE.Color('#475569');
const _targetFogColor = new THREE.Color();
const _skyDayColor = new THREE.Color('#bae6fd');
const _skyNightColor = new THREE.Color('#1e3a5f');
const _skyBloodColor = new THREE.Color('#7f1d1d');
const _skyDuskColor = new THREE.Color('#fdba74');
const _groundDayColor = new THREE.Color('#5c4632');
const _groundWinterColor = new THREE.Color('#8ea5bd');
const _groundNightColor = new THREE.Color('#0b1220');
const _tmpSky = new THREE.Color();
const _tmpGround = new THREE.Color();

/** Lightweight procedural RoomEnvironment IBL so gold, iron & steel gleam without downloading an HDR file. */
const SceneEnvironmentIBL: React.FC<{ enabled: boolean }> = ({ enabled }) => {
  const { gl, scene } = useThree();

  useEffect(() => {
    if (!enabled) {
      scene.environment = null;
      return;
    }
    const pmrem = new THREE.PMREMGenerator(gl);
    const envScene = new RoomEnvironment();
    const rt = pmrem.fromScene(envScene, 0.04);
    scene.environment = rt.texture;
    scene.environmentIntensity = 0.28;
    envScene.dispose();
    pmrem.dispose();

    return () => {
      if (scene.environment === rt.texture) {
        scene.environment = null;
      }
      rt.dispose();
    };
  }, [gl, scene, enabled]);

  return null;
};

/** Handles browser/mobile GPU context loss cleanly so the canvas recovers after sleep/tab switch. */
const WebGLContextGuard: React.FC = () => {
  const { gl } = useThree();

  useEffect(() => {
    const canvas = gl.domElement;
    const onLost = (e: Event) => {
      e.preventDefault();
    };
    const onRestored = () => {
      gl.resetState();
    };
    canvas.addEventListener('webglcontextlost', onLost, false);
    canvas.addEventListener('webglcontextrestored', onRestored, false);
    return () => {
      canvas.removeEventListener('webglcontextlost', onLost, false);
      canvas.removeEventListener('webglcontextrestored', onRestored, false);
    };
  }, [gl]);

  return null;
};

const SHADOW_FRUSTUM_HALF = 34;

const DayNightCycleController: React.FC<{ shadowsEnabled: boolean; shadowMapSize: number }> = ({
  shadowsEnabled,
  shadowMapSize,
}) => {
  const dirLightRef = useRef<THREE.DirectionalLight>(null);
  const hemiLightRef = useRef<THREE.HemisphereLight>(null);
  const ambientLightRef = useRef<THREE.AmbientLight>(null);
  const { gl, scene, controls } = useThree();
  const isNightSky = useGameStore((s) => s.timeOfDay < 5.5 / 24 || s.timeOfDay > 19.2 / 24);
  const activeNightEvent = useGameStore((s) => s.activeNightEvent);

  // Sync WebGL shadowMap when Battery Saver is toggled at runtime (R3F Canvas only reads `shadows` on mount)
  useEffect(() => {
    gl.shadowMap.enabled = shadowsEnabled;
    gl.shadowMap.needsUpdate = true;
  }, [gl, shadowsEnabled]);

  useEffect(() => {
    const light = dirLightRef.current;
    if (!light) return;
    scene.add(light.target);
    return () => {
      scene.remove(light.target);
    };
  }, [scene]);

  useFrame((_, delta) => {
    for (let i = 0; i < debugClock.steps; i++) seasonManager.update(delta);

    const { season, activeNightEvent: nightEvent } = useGameStore.getState();
    const timeOfDay = seasonManager.getLiveTimeOfDay();
    // Sun arc angle: rises at 0.25 (06:00), peaks at 0.5 (12:00), sets at 0.75 (18:00)
    const angle = (timeOfDay - 0.25) * Math.PI * 2;
    const sunHeight = Math.sin(angle);
    const sunHorizontal = Math.cos(angle);
    const dayWeight = THREE.MathUtils.clamp((sunHeight + 0.12) / 0.52, 0, 1);
    const duskWeight = THREE.MathUtils.clamp(1 - Math.abs(sunHeight - 0.08) / 0.28, 0, 1);

    // Follow camera's OrbitControls target with texel-snapped shadow frustum for 2x sharper, shimmer-free shadows
    const orbit = controls as OrbitControlsImpl | null;
    const rawTx = orbit?.target ? orbit.target.x : 0;
    const rawTz = orbit?.target ? orbit.target.z : 0;
    const texelWorld = (SHADOW_FRUSTUM_HALF * 2) / shadowMapSize;
    const tx = Math.round(rawTx / texelWorld) * texelWorld;
    const tz = Math.round(rawTz / texelWorld) * texelWorld;

    if (dirLightRef.current) {
      dirLightRef.current.target.position.set(tx, 0, tz);
      dirLightRef.current.target.updateMatrixWorld();
      dirLightRef.current.position.set(
        tx + sunHorizontal * 36,
        Math.max(12, sunHeight * 40),
        tz + 18
      );
      const dayFactor = THREE.MathUtils.clamp((sunHeight + 0.14) / 1.14, 0.1, 1.32);
      const stormDim = nightEvent === 'blizzard' || nightEvent === 'monsoon' ? 0.78 : 1.0;
      dirLightRef.current.intensity = dayFactor * (season === 'winter' ? 1.45 : 2.35) * stormDim;

      if (sunHeight < 0) {
        dirLightRef.current.color.set(nightEvent === 'blood_moon' ? '#ef4444' : '#60a5fa');
      } else if (sunHeight < 0.28) {
        dirLightRef.current.color.set(nightEvent === 'blood_moon' ? '#fb7185' : '#fdba74');
      } else {
        dirLightRef.current.color.set(
          nightEvent === 'monsoon'
            ? '#cbd5e1'
            : season === 'winter' || nightEvent === 'blizzard'
            ? '#e0f2fe'
            : '#fffbeb'
        );
      }
    }

    // Hemisphere fill (deep indigo at night so campfires & torches pop; crisp sky/ground bounce by day)
    if (hemiLightRef.current) {
      _tmpSky.copy(_skyNightColor).lerp(_skyDayColor, dayWeight);
      if (duskWeight > 0.05) _tmpSky.lerp(_skyDuskColor, duskWeight * 0.45);
      if (nightEvent === 'blood_moon' && dayWeight < 0.6) {
        _tmpSky.lerp(_skyBloodColor, (1 - dayWeight) * 0.75);
      }
      _tmpGround
        .copy(_groundNightColor)
        .lerp(season === 'winter' ? _groundWinterColor : _groundDayColor, dayWeight);
      hemiLightRef.current.color.copy(_tmpSky);
      hemiLightRef.current.groundColor.copy(_tmpGround);
      const baseHemi = THREE.MathUtils.lerp(0.22, season === 'winter' ? 0.82 : 1.05, dayWeight);
      hemiLightRef.current.intensity = baseHemi;
    }

    // Subtle ambient readability floor: genuinely dark at night, crisp by day
    if (ambientLightRef.current) {
      ambientLightRef.current.intensity = THREE.MathUtils.lerp(0.12, 0.2, dayWeight);
      ambientLightRef.current.color.set(
        nightEvent === 'blood_moon' && dayWeight < 0.5
          ? '#dc2626'
          : dayWeight < 0.35
          ? '#64748b'
          : '#e2e8f0'
      );
    }

    // Dim procedural RoomEnvironment IBL at night so white studio reflections never brighten midnight
    if (scene.environment) {
      scene.environmentIntensity = THREE.MathUtils.lerp(0.04, 0.28, dayWeight);
    }

    // Dynamic fog & backdrop color synced with season, time of day, and Special Night events
    _dayFogColor.set(SEASON_FOG_COLORS[season]);
    const nightTarget = nightEvent === 'blood_moon' ? _bloodMoonFogColor : _nightFogColor;
    _targetFogColor.copy(nightTarget).lerp(_dayFogColor, dayWeight);
    if (duskWeight > 0.05 && nightEvent !== 'blood_moon') {
      _targetFogColor.lerp(_duskFogColor, duskWeight * 0.32);
    }
    if ((nightEvent === 'monsoon' || nightEvent === 'blizzard') && dayWeight > 0.2) {
      _targetFogColor.lerp(_stormFogColor, 0.35);
    }
    if (scene.fog instanceof THREE.Fog) {
      scene.fog.color.copy(_targetFogColor);
    }
    if (scene.background instanceof THREE.Color) {
      scene.background.copy(_targetFogColor);
    }
  });

  const showDaySky = !isNightSky && activeNightEvent !== 'blood_moon';

  return (
    <>
      {showDaySky && (
        <Sky
          sunPosition={[30, 36, 20]}
          turbidity={activeNightEvent === 'monsoon' ? 8 : 0.45}
          rayleigh={activeNightEvent === 'monsoon' ? 1.8 : 0.55}
        />
      )}
      <hemisphereLight ref={hemiLightRef} args={['#bae6fd', '#5c4632', 0.9]} />
      <ambientLight ref={ambientLightRef} intensity={0.25} />
      <directionalLight
        ref={dirLightRef}
        castShadow={shadowsEnabled}
        position={[25, 35, 20]}
        intensity={1.8}
        shadow-bias={-0.0004}
        shadow-normalBias={0.04}
        shadow-mapSize-width={shadowMapSize}
        shadow-mapSize-height={shadowMapSize}
        shadow-camera-near={5}
        shadow-camera-far={125}
        shadow-camera-left={-SHADOW_FRUSTUM_HALF}
        shadow-camera-right={SHADOW_FRUSTUM_HALF}
        shadow-camera-top={SHADOW_FRUSTUM_HALF}
        shadow-camera-bottom={-SHADOW_FRUSTUM_HALF}
      />
    </>
  );
};

const POP_TONE_CLASS: Record<FloatingPopTone, string> = {
  damage: 'text-amber-100 text-[13px] font-black',
  crit: 'text-amber-300 text-[15px] font-black tracking-wide',
  enemy_hit: 'text-rose-400 text-[13px] font-black',
  heal: 'text-emerald-300 text-xs font-extrabold',
  level: 'text-yellow-300 text-sm font-black',
};

/** Renders floating 3D combat, crit, heal, and level-up numbers (capped at 12, self-cleaning). */
const FloatingPopLayer: React.FC = () => {
  const [pops, setPops] = useState<FloatingPop[]>(() => getActiveFloatingPops());

  useEffect(() => {
    const sync = () => setPops([...getActiveFloatingPops()]);
    const unsub = subscribeFloatingPops(sync);
    return unsub;
  }, []);

  useEffect(() => {
    if (pops.length === 0) return;
    const timer = window.setInterval(() => {
      const next = getActiveFloatingPops();
      setPops((prev) => (prev.length === next.length ? prev : [...next]));
    }, 250);
    return () => window.clearInterval(timer);
  }, [pops.length]);

  if (pops.length === 0) return null;

  return (
    <group>
      {pops.map((p) => (
        <Html key={p.id} position={[p.x, p.y, p.z]} center distanceFactor={24} zIndexRange={[8, 0]}>
          <div className={`combat-pop ${POP_TONE_CLASS[p.tone]}`}>{p.text}</div>
        </Html>
      ))}
    </group>
  );
};

const CameraController: React.FC = () => {
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const keysPressed = useRef<Record<string, boolean>>({});
  const lastShakeRef = useRef<[number, number, number]>([0, 0, 0]);
  const initializedRef = useRef(false);
  const prevMapIdRef = useRef<string | null>(null);
  const { camera } = useThree();
  const cameraTargetResetCounter = useUIStore((s) => s.cameraTargetResetCounter);
  const mapId = useGameStore((s) => s.mapId);
  const roadBrush = useUIStore((s) => s.roadBrush);
  const rotateBuildPreview = useUIStore((s) => s.rotateBuildPreview);
  const { isTouch } = useMobileLayout();

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }
      const key = e.key.toLowerCase();
      keysPressed.current[key] = true;

      if (key === 'r') {
        rotateBuildPreview();
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      keysPressed.current[e.key.toLowerCase()] = false;
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [rotateBuildPreview]);

  useEffect(() => {
    if (!controlsRef.current) return;
    const [gx, gz] = MAPS[mapId].startGrid;
    const [wx, wz] = gridManager.gridToWorldCenter(gx, gz);
    // Offset slightly toward the center waterfall river so Map 1 & the river/Map 2 are visible on entry
    const viewX = mapId === 'twin_banks' ? wx + 8.0 : wx;
    if (!initializedRef.current || prevMapIdRef.current !== mapId) {
      initializedRef.current = true;
      prevMapIdRef.current = mapId;
      clearCameraFocusGoal();
      lastShakeRef.current = [0, 0, 0];
      controlsRef.current.target.set(viewX, 0, wz);
      camera.position.set(viewX, 28, wz + 28);
      controlsRef.current.update();
    } else {
      // Pressing H or Reset Camera glides smoothly back to village center
      focusCameraAt(viewX, wz);
    }
  }, [cameraTargetResetCounter, mapId, camera]);

  useFrame((_, delta) => {
    const controls = controlsRef.current;
    if (!controls) return;

    const realDt = Math.min(delta, 0.1);

    // Strip previous frame's visual-only shake offset from both camera & target (keeps OrbitControls spherical offset invariant)
    const [prevSx, prevSy, prevSz] = lastShakeRef.current;
    if (prevSx !== 0 || prevSy !== 0 || prevSz !== 0) {
      camera.position.x -= prevSx;
      camera.position.y -= prevSy;
      camera.position.z -= prevSz;
      controls.target.x -= prevSx;
      controls.target.y -= prevSy;
      controls.target.z -= prevSz;
      lastShakeRef.current = [0, 0, 0];
    }

    // Zoom-proportional WASD pan speed: crisp when zoomed in, swift when zoomed out
    const zoomDist = camera.position.distanceTo(controls.target);
    const panSpeed = THREE.MathUtils.clamp(zoomDist * 0.65, 8, 42) * realDt;
    camera.getWorldDirection(_forward);
    _forward.y = 0;
    _forward.normalize();

    _right.crossVectors(_forward, camera.up).normalize();

    _move.set(0, 0, 0);
    if (keysPressed.current['w'] || keysPressed.current['arrowup']) _move.add(_forward);
    if (keysPressed.current['s'] || keysPressed.current['arrowdown']) _move.sub(_forward);
    if (keysPressed.current['d'] || keysPressed.current['arrowright']) _move.add(_right);
    if (keysPressed.current['a'] || keysPressed.current['arrowleft']) _move.sub(_right);

    if (_move.lengthSq() > 0) {
      clearCameraFocusGoal();
      _move.normalize().multiplyScalar(panSpeed);
      controls.target.add(_move);
      camera.position.add(_move);
    } else {
      // Frame-rate-independent exponential glide toward a selected building / villager / H-reset target
      const goal = peekCameraFocusGoal();
      if (goal) {
        const dx = goal[0] - controls.target.x;
        const dz = goal[1] - controls.target.z;
        if (Math.hypot(dx, dz) < 0.08) {
          controls.target.x = goal[0];
          controls.target.z = goal[1];
          camera.position.x += dx;
          camera.position.z += dz;
          clearCameraFocusGoal();
        } else {
          const alpha = 1 - Math.exp(-7.5 * realDt);
          const stepX = dx * alpha;
          const stepZ = dz * alpha;
          controls.target.x += stepX;
          controls.target.z += stepZ;
          camera.position.x += stepX;
          camera.position.z += stepZ;
        }
      }
    }

    // Clamp target within the playable 104x50 valley for keyboard, mouse, AND touch panning
    const limitX = gridManager.width / 2 - 2;
    const limitZ = gridManager.height / 2 - 2;
    const prevX = controls.target.x;
    const prevZ = controls.target.z;
    const clampedX = THREE.MathUtils.clamp(prevX, -limitX, limitX);
    const clampedZ = THREE.MathUtils.clamp(prevZ, -limitZ, limitZ);
    if (clampedX !== prevX || clampedZ !== prevZ) {
      controls.target.x = clampedX;
      controls.target.z = clampedZ;
      camera.position.x += clampedX - prevX;
      camera.position.z += clampedZ - prevZ;
    }

    // Publish camera look-at target for the interactive Minimap viewport indicator
    setLiveCameraTarget(controls.target.x, controls.target.z);

    // Apply Trauma² additive camera shake (visual-only, zero drift)
    const [sx, sy, sz] = tickCameraShake(realDt);
    if (sx !== 0 || sy !== 0 || sz !== 0) {
      camera.position.x += sx;
      camera.position.y += sy;
      camera.position.z += sz;
      controls.target.x += sx;
      controls.target.y += sy;
      controls.target.z += sz;
      lastShakeRef.current = [sx, sy, sz];
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      screenSpacePanning={false}
      onStart={clearCameraFocusGoal}
      panSpeed={isTouch ? 1.15 : 1.0}
      minDistance={8}
      maxDistance={78}
      minPolarAngle={Math.PI / 6}
      maxPolarAngle={Math.PI / 2.35}
      mouseButtons={{
        LEFT: undefined as unknown as THREE.MOUSE,
        MIDDLE: THREE.MOUSE.ROTATE,
        RIGHT: THREE.MOUSE.PAN,
      }}
      touches={{
        ONE: roadBrush ? (undefined as unknown as THREE.TOUCH) : THREE.TOUCH.PAN,
        TWO: THREE.TOUCH.DOLLY_ROTATE,
      }}
    />
  );
};

export const GameScene: React.FC = () => {
  const season = useGameStore((s) => s.season);
  const batterySaver = useUIStore((s) => s.batterySaver);
  const { isCompact, isTouch } = useMobileLayout();
  const isMobileGpu = isCompact || isTouch;
  const shadowsEnabled = !batterySaver;
  const shadowMapSize = isMobileGpu ? 1024 : 2048;
  const dpr: [number, number] = batterySaver ? [1, 1] : isMobileGpu ? [1, 1.25] : [1, 1.5];

  return (
    <div
      // z-0 keeps in-world labels underneath the HUD panels; touch-none lets OrbitControls own touch gestures
      className="w-full h-full relative z-0 touch-none"
      onContextMenu={(e) => e.preventDefault()}
    >
      <Canvas
        shadows={shadowsEnabled}
        dpr={dpr}
        gl={{
          powerPreference: 'high-performance',
          antialias: !batterySaver,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.04,
        }}
        camera={{ position: [0, 22, 22], fov: 45, near: 0.5, far: 380 }}
      >
        <color attach="background" args={['#1e293b']} />
        <fog attach="fog" args={[SEASON_FOG_COLORS[season], 78, 225]} />

        <WebGLContextGuard />
        <SceneEnvironmentIBL enabled={!batterySaver} />
        <DayNightCycleController shadowsEnabled={shadowsEnabled} shadowMapSize={shadowMapSize} />
        <CameraController />

        {/* 3D World Layers */}
        <Terrain />
        <WorldSurroundings />
        <NatureLayer />
        <BuildingLayer />
        <UnitLayer />
        <FloatingPopLayer />
        <WeatherFX />
      </Canvas>
    </div>
  );
};
