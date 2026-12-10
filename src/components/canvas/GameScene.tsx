import React, { useEffect, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, Sky } from '@react-three/drei';
import * as THREE from 'three';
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
import { useMobileLayout } from '../../hooks/useMobile';

const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _move = new THREE.Vector3();

const DayNightCycleController: React.FC<{ shadowsEnabled: boolean; shadowMapSize: number }> = ({
  shadowsEnabled,
  shadowMapSize,
}) => {
  const dirLightRef = useRef<THREE.DirectionalLight>(null);
  const ambientLightRef = useRef<THREE.AmbientLight>(null);

  useFrame((_, delta) => {
    for (let i = 0; i < debugClock.steps; i++) seasonManager.update(delta);

    const { season, activeNightEvent } = useGameStore.getState();
    const timeOfDay = seasonManager.getLiveTimeOfDay();
    // Sun arc angle: rises at 0.2, peaks at 0.5, sets at 0.8
    const angle = (timeOfDay - 0.25) * Math.PI * 2;
    const sunHeight = Math.sin(angle);
    const sunHorizontal = Math.cos(angle);

    if (dirLightRef.current) {
      dirLightRef.current.position.set(sunHorizontal * 35, Math.max(6, sunHeight * 38), 18);
      // Daylight vs Night moonlight intensity
      const dayFactor = THREE.MathUtils.clamp((sunHeight + 0.2) / 1.2, 0.25, 1.35);
      // Snow already bounces plenty of light
      const stormDim =
        activeNightEvent === 'blizzard' || activeNightEvent === 'monsoon' ? 0.78 : 1.0;
      dirLightRef.current.intensity = dayFactor * (season === 'winter' ? 1.3 : 2.2) * stormDim;

      if (sunHeight < 0) {
        dirLightRef.current.color.set(
          activeNightEvent === 'blood_moon' ? '#f87171' : '#93c5fd'
        );
      } else if (sunHeight < 0.28) {
        dirLightRef.current.color.set(
          activeNightEvent === 'blood_moon' ? '#fb7185' : '#fdba74'
        );
      } else {
        dirLightRef.current.color.set(
          activeNightEvent === 'monsoon'
            ? '#94a3b8'
            : season === 'winter' || activeNightEvent === 'blizzard'
            ? '#e0f2fe'
            : '#fffbeb'
        );
      }
    }

    if (ambientLightRef.current) {
      // The floor keeps units and buildings readable at night
      const amb = THREE.MathUtils.clamp((sunHeight + 0.4) * 1.1, 0.75, 1.5);
      ambientLightRef.current.intensity = season === 'winter' ? amb * 0.7 : amb;
      ambientLightRef.current.color.set(
        activeNightEvent === 'blood_moon' && sunHeight < 0.15
          ? '#fecaca'
          : activeNightEvent === 'monsoon'
          ? '#cbd5e1'
          : '#ffffff'
      );
    }
  });

  return (
    <>
      <ambientLight ref={ambientLightRef} intensity={0.6} />
      <directionalLight
        ref={dirLightRef}
        castShadow={shadowsEnabled}
        position={[25, 35, 20]}
        intensity={1.3}
        shadow-mapSize-width={shadowMapSize}
        shadow-mapSize-height={shadowMapSize}
        shadow-camera-left={-58}
        shadow-camera-right={58}
        shadow-camera-top={32}
        shadow-camera-bottom={-32}
      />
    </>
  );
};

const CameraController: React.FC = () => {
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const keysPressed = useRef<Record<string, boolean>>({});
  const { camera } = useThree();
  const cameraTargetResetCounter = useUIStore((s) => s.cameraTargetResetCounter);
  const mapId = useGameStore((s) => s.mapId);
  const roadBrush = useUIStore((s) => s.roadBrush);
  const selectBuildType = useUIStore((s) => s.selectBuildType);
  const rotateBuildPreview = useUIStore((s) => s.rotateBuildPreview);
  const { isTouch } = useMobileLayout();

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      keysPressed.current[key] = true;

      if (key === 'r') {
        rotateBuildPreview();
      } else if (e.key === 'Escape') {
        selectBuildType(null);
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
  }, [rotateBuildPreview, selectBuildType]);

  useEffect(() => {
    if (!controlsRef.current) return;
    const [gx, gz] = MAPS[mapId].startGrid;
    const [wx, wz] = gridManager.gridToWorldCenter(gx, gz);
    // Offset slightly toward the center waterfall river so Map 1 & the river/Map 2 are visible on entry
    const viewX = mapId === 'twin_banks' ? wx + 8.0 : wx;
    controlsRef.current.target.set(viewX, 0, wz);
    camera.position.set(viewX, 28, wz + 28);
    controlsRef.current.update();
  }, [cameraTargetResetCounter, mapId, camera]);

  useFrame((_, delta) => {
    if (!controlsRef.current) return;

    const panSpeed = 18 * delta;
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
      _move.normalize().multiplyScalar(panSpeed);
      controlsRef.current.target.add(_move);
      camera.position.add(_move);
    }

    // Clamp target within the playable 104x50 valley for keyboard, mouse, AND touch panning
    const limitX = gridManager.width / 2 - 2;
    const limitZ = gridManager.height / 2 - 2;
    const prevX = controlsRef.current.target.x;
    const prevZ = controlsRef.current.target.z;
    const clampedX = THREE.MathUtils.clamp(prevX, -limitX, limitX);
    const clampedZ = THREE.MathUtils.clamp(prevZ, -limitZ, limitZ);
    if (clampedX !== prevX || clampedZ !== prevZ) {
      controlsRef.current.target.x = clampedX;
      controlsRef.current.target.z = clampedZ;
      camera.position.x += clampedX - prevX;
      camera.position.z += clampedZ - prevZ;
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      screenSpacePanning={false}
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
  const dpr: [number, number] = batterySaver ? [1, 1] : isMobileGpu ? [1, 1.5] : [1, 2];

  return (
    <div
      // z-0 keeps in-world labels underneath the HUD panels; touch-none lets OrbitControls own touch gestures
      className="w-full h-full relative z-0 touch-none"
      onContextMenu={(e) => e.preventDefault()}
    >
      <Canvas
        shadows={shadowsEnabled}
        dpr={dpr}
        gl={{ powerPreference: 'high-performance', antialias: !batterySaver }}
        camera={{ position: [0, 22, 22], fov: 45, near: 0.5, far: 380 }}
      >
        <color attach="background" args={['#1e293b']} />
        <fog attach="fog" args={[SEASON_FOG_COLORS[season], 78, 225]} />

        <Sky sunPosition={[30, 40, 20]} turbidity={0.4} rayleigh={0.5} />

        <DayNightCycleController shadowsEnabled={shadowsEnabled} shadowMapSize={shadowMapSize} />
        <CameraController />

        {/* 3D World Layers */}
        <Terrain />
        <WorldSurroundings />
        <NatureLayer />
        <BuildingLayer />
        <UnitLayer />
        <WeatherFX />
      </Canvas>
    </div>
  );
};
