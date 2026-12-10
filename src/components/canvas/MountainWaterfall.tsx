import React, { Suspense, useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { GRID_HEIGHT } from '../../engine/GridManager';
import { seasonManager } from '../../engine/SeasonManager';
import { useGameStore } from '../../store/useGameStore';
import { innerRiverCenterWorldX, WATER_LEVEL } from '../../data/maps';
import { Season } from '../../types/game.types';
import { GltfModel, MaterialTints, modelUrl } from './GltfModel';

const TIME_WRAP = 628.3185307;
const _dayTint = new THREE.Color('#ffffff');
const _duskTint = new THREE.Color('#ffd3a8');
const _nightTint = new THREE.Color('#47628a');
const _bloodTint = new THREE.Color('#8f303c');
const _tmpWaterLight = new THREE.Color();

const GORGE_URL = modelUrl('environment/waterfall_cliff_gorge.glb');
useGLTF.preload(GORGE_URL);

const WATERFALL_VERTEX = /* glsl */ `
  uniform float uTime;
  uniform float uFrozen;
  varying vec2 vUv;
  varying float vFogDepth;

  void main() {
    vUv = uv;
    vec3 pos = position;
    // Gentle billowing curtain ripple along the falling sheet
    float wave = sin(pos.y * 1.6 + uTime * 5.8 + pos.x * 2.1) * 0.065 * (1.0 - uFrozen);
    pos.z += wave * sin(uv.y * 3.14159);
    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    vFogDepth = -mvPos.z;
    gl_Position = projectionMatrix * mvPos;
  }
`;

const WATERFALL_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uFrozen;
  uniform vec3 uDeepColor;
  uniform vec3 uMidColor;
  uniform vec3 uShallowColor;
  uniform vec3 uFoamColor;
  uniform vec3 uLightTint;
  uniform vec3 uFogColor;
  uniform float uFogNear;
  uniform float uFogFar;
  varying vec2 vUv;
  varying float vFogDepth;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  void main() {
    float flowT = uTime * (1.0 - uFrozen * 0.95);

    // Subtle lateral flow warp so vertical streams shimmer organically
    float warp = (noise(vec2(vUv.x * 5.0, vUv.y * 2.5 + flowT * 1.6)) - 0.5) * 0.14;
    float x = vUv.x + warp;

    // Crisp elongated vertical water ribbons (high X freq, low Y freq -> silky streaks, never polka-dots!)
    float s1 = noise(vec2(x * 16.0, vUv.y * 2.2 + flowT * 2.6));
    float s2 = noise(vec2(x * 30.0 + 4.3, vUv.y * 3.8 + flowT * 4.1));
    float s3 = noise(vec2(x * 9.0 - 2.1, vUv.y * 1.4 + flowT * 1.8));
    float ribbon = s1 * 0.45 + s2 * 0.35 + s3 * 0.20;

    // Matched directly to StylizedRiverWater palette (#1a6f8f -> #2b96ad -> #5ad3c9)
    vec3 col = mix(uDeepColor, uMidColor, smoothstep(0.28, 0.56, ribbon));
    col = mix(col, uShallowColor, smoothstep(0.54, 0.78, ribbon));

    // Delicate silky whitewater streaks running vertically down the curtain
    float streakFoam = smoothstep(0.64, 0.80, s1 * 0.55 + s2 * 0.45) * 0.78;
    // Frothy crest lip curling over the top edge
    float lipWave = (s1 - 0.5) * 0.08;
    float topLipFoam = smoothstep(0.84 + lipWave, 0.97 + lipWave, vUv.y) * 0.94;
    // Billowing splash foam at the plunge base (safe ascending smoothstep edges for mobile GPUs)
    float baseWave = (s2 - 0.5) * 0.12;
    float baseFoam = (1.0 - smoothstep(0.02, 0.24 + baseWave, vUv.y)) * (0.76 + 0.24 * s1);
    // Frothy spray along outer left/right edges
    float edgeDist = abs(vUv.x - 0.5) * 2.0;
    float edgeFoam = smoothstep(0.66, 0.96, edgeDist) * (0.55 + 0.35 * s2);

    float foam = clamp(max(max(streakFoam, topLipFoam), max(baseFoam, edgeFoam)), 0.0, 1.0);
    col = mix(col, uFoamColor, foam);

    // Winter frozen icicle sheen
    if (uFrozen > 0.5) {
      float iceGlint = smoothstep(0.60, 0.85, s2);
      col = mix(col, vec3(0.95, 0.99, 1.0), iceGlint * 0.45);
    }

    // Apply day/dusk/night/Blood Moon light tint + distance fog
    col *= uLightTint;
    float fogFactor = smoothstep(uFogNear, uFogFar, vFogDepth);
    col = mix(col, uFogColor, fogFactor);

    // Soft feathered edges on sides & very bottom so the curtain melts cleanly into the pool
    float sideFade = 1.0 - smoothstep(0.82, 1.0, edgeDist);
    float alpha = clamp((0.88 + foam * 0.12) * sideFade, 0.0, 0.96);
    gl_FragColor = vec4(col, alpha);
  }
`;

const SIMPLE_FOG_VERTEX = /* glsl */ `
  varying vec2 vUv;
  varying float vFogDepth;
  void main() {
    vUv = uv;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vFogDepth = -mvPos.z;
    gl_Position = projectionMatrix * mvPos;
  }
`;

const BASIN_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uFrozen;
  uniform vec3 uDeepColor;
  uniform vec3 uShallowColor;
  uniform vec3 uFoamColor;
  uniform vec3 uLightTint;
  uniform vec3 uFogColor;
  uniform float uFogNear;
  uniform float uFogFar;
  varying vec2 vUv;
  varying float vFogDepth;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  void main() {
    float t = uTime * (1.0 - uFrozen * 0.94);
    float n = noise(vec2(vUv.x * 7.0, vUv.y * 5.0 - t * 1.4));

    // Concentric churning ripples radiating outward from upper twin cascade impacts
    float rL = length((vUv - vec2(0.32, 0.32)) * vec2(1.4, 1.0));
    float rR = length((vUv - vec2(0.76, 0.34)) * vec2(1.6, 1.0));
    float ripL = (sin(rL * 22.0 - t * 5.2) * 0.5 + 0.5) * (1.0 - smoothstep(0.05, 0.65, rL));
    float ripR = (sin(rR * 22.0 - t * 4.8 + 1.2) * 0.5 + 0.5) * (1.0 - smoothstep(0.05, 0.55, rR));

    // Bright spill foam along the front lip (vUv.y near 1.0)
    float spillFoam = smoothstep(0.72, 0.96, vUv.y + (n - 0.5) * 0.12) * 0.78;
    float impactFoam = clamp(
      (ripL + ripR) * 0.75 +
      (1.0 - smoothstep(0.04, 0.28, rL)) * 0.8 +
      (1.0 - smoothstep(0.04, 0.22, rR)) * 0.8,
      0.0,
      1.0
    );

    vec3 col = mix(uDeepColor, uShallowColor, 0.38 + n * 0.35 + spillFoam * 0.25);
    col = mix(col, uFoamColor, clamp(max(impactFoam, spillFoam), 0.0, 0.92));
    col *= uLightTint;
    col = mix(col, uFogColor, smoothstep(uFogNear, uFogFar, vFogDepth));

    // Softly round off left/right/back edges so the basin never looks like a hard rectangle!
    float edgeX = 1.0 - smoothstep(0.42, 0.50, abs(vUv.x - 0.5));
    float edgeBack = smoothstep(0.0, 0.14, vUv.y);
    gl_FragColor = vec4(col, 0.94 * edgeX * edgeBack);
  }
`;

const POOL_FOAM_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uFrozen;
  uniform vec3 uLightTint;
  uniform vec3 uFogColor;
  uniform float uFogNear;
  uniform float uFogFar;
  varying vec2 vUv;
  varying float vFogDepth;

  void main() {
    vec2 centered = vUv - 0.5;
    float r = length(centered) * 2.0;
    float t = uTime * (1.0 - uFrozen * 0.92);
    float ring1 = sin(r * 18.0 - t * 5.2) * 0.5 + 0.5;
    float ring2 = sin(r * 10.0 - t * 3.4 + 1.5) * 0.5 + 0.5;
    float core = 1.0 - smoothstep(0.06, 0.58, r);
    float ripples = smoothstep(0.56, 0.84, ring1 * 0.6 + ring2 * 0.4) * (1.0 - smoothstep(0.25, 1.0, r));
    float alpha = clamp((core * 0.82 + ripples * 0.58) * (1.0 - smoothstep(0.70, 1.0, r)), 0.0, 0.92);
    vec3 col = mix(vec3(0.70, 0.95, 0.98), vec3(0.96, 0.99, 1.0), core * 0.75 + ripples * 0.25);
    col *= uLightTint;
    col = mix(col, uFogColor, smoothstep(uFogNear, uFogFar, vFogDepth));
    gl_FragColor = vec4(col, alpha);
  }
`;

/** Builds a curved waterfall sheet geometry that arches smoothly over the cliff lip into the pool. */
function buildCurvedWaterfallGeometry(width: number, height: number, forwardCurve: number): THREE.BufferGeometry {
  const segX = 20;
  const segY = 32;
  const geo = new THREE.PlaneGeometry(width, height, segX, segY);
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const t = Math.max(0, Math.min(1, (y + height / 2) / height)); // 0 = base, 1 = top lip (clamped to prevent NaN in Math.pow)
    const zCurve = (1 - Math.pow(t, 1.55)) * forwardCurve;
    const bulge = Math.cos((x / (width * 0.5)) * (Math.PI * 0.5)) * 0.32 * Math.sin(t * Math.PI);
    pos.setXYZ(i, x, y + height / 2, zCurve + bulge);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Soft circular mist sprite texture for rising waterfall spray particles. */
function makeMistSpriteTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(240, 252, 255, 0.40)');
    g.addColorStop(0.38, 'rgba(220, 248, 255, 0.20)');
    g.addColorStop(0.72, 'rgba(210, 245, 255, 0.05)');
    g.addColorStop(1, 'rgba(210, 245, 255, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  return new THREE.CanvasTexture(canvas);
}

interface FoamPuffSpec {
  x: number;
  y: number;
  z: number;
  r: number;
  phase: number;
}

/** Animated stylized 3D low-poly foam cloud puffs billowing at waterfall splash impact zones. */
const SplashFoamPuffs: React.FC<{ puffs: FoamPuffSpec[]; frozen: boolean }> = ({ puffs, frozen }) => {
  const groupRef = useRef<THREE.Group>(null);
  const geo = useMemo(() => new THREE.IcosahedronGeometry(1, 1), []);
  useEffect(() => () => geo.dispose(), [geo]);

  useFrame(({ clock }) => {
    if (!groupRef.current) return;
    const t = frozen ? 0 : clock.getElapsedTime();
    groupRef.current.children.forEach((child, idx) => {
      const p = puffs[idx];
      if (!p) return;
      const pulse = 1.0 + Math.sin(t * 4.2 + p.phase) * 0.16;
      const bob = Math.cos(t * 3.5 + p.phase * 1.3) * 0.08;
      child.position.set(p.x, p.y + bob, p.z);
      child.scale.set(p.r * pulse, p.r * 0.72 * pulse, p.r * pulse);
      child.rotation.y = t * 0.6 + p.phase;
    });
  });

  return (
    <group ref={groupRef} raycast={() => null}>
      {puffs.map((p, idx) => (
        <mesh key={idx} geometry={geo} position={[p.x, p.y, p.z]}>
          <meshStandardMaterial
            color={idx % 3 === 0 ? '#dff8fb' : '#f4fcff'}
            emissive="#cceff5"
            emissiveIntensity={0.22}
            roughness={0.85}
            transparent
            opacity={frozen ? 0.55 : 0.86}
            flatShading
          />
        </mesh>
      ))}
    </group>
  );
};

/**
 * Stylized 3D 2-Tier Split Mountain Waterfall at the Northern headwaters of the dividing river.
 * Features sculpted Blender basalt gorge + hanging vines + lip rocks, crisp vertical ribbon GLSL shader,
 * animated swirling mid-basin, billowing 3D stylized splash foam clouds, and soft rising mist.
 */
export const MountainWaterfall: React.FC<{ season: Season }> = ({ season }) => {
  const { scene } = useThree();
  const halfH = GRID_HEIGHT / 2;
  const originX = useMemo(() => innerRiverCenterWorldX(-halfH), [halfH]);
  const originZ = -halfH - 4.8;
  const isWinter = season === 'winter';

  const upperMainGeo = useMemo(() => buildCurvedWaterfallGeometry(3.45, 7.15, 1.95), []);
  const upperSideGeo = useMemo(() => buildCurvedWaterfallGeometry(2.20, 6.85, 1.85), []);
  const lowerStepGeo = useMemo(() => buildCurvedWaterfallGeometry(6.7, 3.16 - WATER_LEVEL, 1.60), []);
  const mistTex = useMemo(() => makeMistSpriteTexture(), []);

  const waterfallMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: WATERFALL_VERTEX,
        fragmentShader: WATERFALL_FRAGMENT,
        uniforms: {
          uTime: { value: 0 },
          uFrozen: { value: 0 },
          uDeepColor: { value: new THREE.Color('#1a6f8f') },
          uMidColor: { value: new THREE.Color('#2b96ad') },
          uShallowColor: { value: new THREE.Color('#5ad3c9') },
          uFoamColor: { value: new THREE.Color('#f0fbff') },
          uLightTint: { value: new THREE.Color('#ffffff') },
          uFogColor: { value: new THREE.Color('#cbd5e1') },
          uFogNear: { value: 78 },
          uFogFar: { value: 225 },
        },
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    []
  );

  const basinMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: SIMPLE_FOG_VERTEX,
        fragmentShader: BASIN_FRAGMENT,
        uniforms: {
          uTime: { value: 0 },
          uFrozen: { value: 0 },
          uDeepColor: { value: new THREE.Color('#1a6f8f') },
          uShallowColor: { value: new THREE.Color('#5ad3c9') },
          uFoamColor: { value: new THREE.Color('#f0fbff') },
          uLightTint: { value: new THREE.Color('#ffffff') },
          uFogColor: { value: new THREE.Color('#cbd5e1') },
          uFogNear: { value: 78 },
          uFogFar: { value: 225 },
        },
        transparent: true,
        depthWrite: false,
      }),
    []
  );

  const poolMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: SIMPLE_FOG_VERTEX,
        fragmentShader: POOL_FOAM_FRAGMENT,
        uniforms: {
          uTime: { value: 0 },
          uFrozen: { value: 0 },
          uLightTint: { value: new THREE.Color('#ffffff') },
          uFogColor: { value: new THREE.Color('#cbd5e1') },
          uFogNear: { value: 78 },
          uFogFar: { value: 225 },
        },
        transparent: true,
        depthWrite: false,
      }),
    []
  );

  // Stylized 3D billowing foam puffs at BOTH mid-basin & lower river plunge splash lines
  const foamPuffs = useMemo<FoamPuffSpec[]>(
    () => [
      // Mid-basin splash clouds (under left & right upper cascades)
      { x: -2.4, y: 3.24, z: -1.15, r: 0.56, phase: 0.2 },
      { x: -1.4, y: 3.30, z: -1.05, r: 0.72, phase: 1.4 },
      { x: -0.45, y: 3.22, z: -1.15, r: 0.52, phase: 2.6 },
      { x: 2.05, y: 3.24, z: -1.10, r: 0.54, phase: 0.9 },
      { x: 2.95, y: 3.26, z: -1.08, r: 0.62, phase: 3.1 },
      // Lower river plunge pool billowing splash clouds (at WATER_LEVEL)
      { x: -2.6, y: WATER_LEVEL + 0.22, z: 2.45, r: 0.72, phase: 0.5 },
      { x: -1.45, y: WATER_LEVEL + 0.34, z: 2.58, r: 0.96, phase: 1.8 },
      { x: -0.15, y: WATER_LEVEL + 0.38, z: 2.62, r: 1.05, phase: 2.9 },
      { x: 1.25, y: WATER_LEVEL + 0.32, z: 2.55, r: 0.92, phase: 4.1 },
      { x: 2.50, y: WATER_LEVEL + 0.24, z: 2.42, r: 0.74, phase: 5.2 },
    ],
    []
  );

  // 160 soft mist particles rising from the lower plunge pool
  const PARTICLE_COUNT = 160;
  const particleRef = useRef<THREE.Points>(null);
  const { particleGeo, particleSeeds } = useMemo(() => {
    const positions = new Float32Array(PARTICLE_COUNT * 3);
    const seeds = new Float32Array(PARTICLE_COUNT * 3);
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 6.2;
      positions[i * 3 + 1] = Math.random() * 3.8;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 2.8;
      seeds[i * 3] = 0.7 + Math.random() * 1.1;
      seeds[i * 3 + 1] = (Math.random() - 0.5) * 0.6;
      seeds[i * 3 + 2] = 0.25 + Math.random() * 0.55;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return { particleGeo: geo, particleSeeds: seeds };
  }, []);

  useEffect(() => {
    waterfallMat.uniforms.uFrozen.value = isWinter ? 1 : 0;
    waterfallMat.uniforms.uDeepColor.value.set(isWinter ? '#7dd3fc' : '#1a6f8f');
    waterfallMat.uniforms.uMidColor.value.set(isWinter ? '#bae6fd' : '#2b96ad');
    waterfallMat.uniforms.uShallowColor.value.set(isWinter ? '#e0f2fe' : '#5ad3c9');
    waterfallMat.uniforms.uFoamColor.value.set(isWinter ? '#ffffff' : '#f0fbff');

    basinMat.uniforms.uFrozen.value = isWinter ? 1 : 0;
    basinMat.uniforms.uDeepColor.value.set(isWinter ? '#93c5fd' : '#1a6f8f');
    basinMat.uniforms.uShallowColor.value.set(isWinter ? '#dbeafe' : '#5ad3c9');

    poolMat.uniforms.uFrozen.value = isWinter ? 1 : 0;
  }, [isWinter, waterfallMat, basinMat, poolMat]);

  useEffect(
    () => () => {
      upperMainGeo.dispose();
      upperSideGeo.dispose();
      lowerStepGeo.dispose();
      waterfallMat.dispose();
      basinMat.dispose();
      poolMat.dispose();
      particleGeo.dispose();
      mistTex.dispose();
    },
    [upperMainGeo, upperSideGeo, lowerStepGeo, waterfallMat, basinMat, poolMat, particleGeo, mistTex]
  );

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.08);
    // Wrap uTime to prevent floating-point drift & shimmer on mobile GPUs during long sessions
    const nextTime = (waterfallMat.uniforms.uTime.value + dt) % TIME_WRAP;
    waterfallMat.uniforms.uTime.value = nextTime;
    basinMat.uniforms.uTime.value = nextTime;
    poolMat.uniforms.uTime.value = nextTime;

    // Sync waterfall illumination & fog with live day/dusk/night/Blood Moon cycle
    const timeOfDay = seasonManager.getLiveTimeOfDay();
    const angle = (timeOfDay - 0.25) * Math.PI * 2;
    const sunHeight = Math.sin(angle);
    const dayW = THREE.MathUtils.clamp((sunHeight + 0.12) / 0.52, 0, 1);
    const duskW = THREE.MathUtils.clamp(1 - Math.abs(sunHeight - 0.08) / 0.28, 0, 1);
    const nightEvent = useGameStore.getState().activeNightEvent;
    _tmpWaterLight.copy(nightEvent === 'blood_moon' ? _bloodTint : _nightTint).lerp(_dayTint, dayW);
    if (duskW > 0.05 && nightEvent !== 'blood_moon') _tmpWaterLight.lerp(_duskTint, duskW * 0.4);

    waterfallMat.uniforms.uLightTint.value.copy(_tmpWaterLight);
    basinMat.uniforms.uLightTint.value.copy(_tmpWaterLight);
    poolMat.uniforms.uLightTint.value.copy(_tmpWaterLight);
    if (scene.fog instanceof THREE.Fog) {
      waterfallMat.uniforms.uFogColor.value.copy(scene.fog.color);
      waterfallMat.uniforms.uFogNear.value = scene.fog.near;
      waterfallMat.uniforms.uFogFar.value = scene.fog.far;
      basinMat.uniforms.uFogColor.value.copy(scene.fog.color);
      basinMat.uniforms.uFogNear.value = scene.fog.near;
      basinMat.uniforms.uFogFar.value = scene.fog.far;
      poolMat.uniforms.uFogColor.value.copy(scene.fog.color);
      poolMat.uniforms.uFogNear.value = scene.fog.near;
      poolMat.uniforms.uFogFar.value = scene.fog.far;
    }

    if (particleRef.current && !isWinter) {
      const posAttr = particleGeo.attributes.position as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      for (let i = 0; i < PARTICLE_COUNT; i++) {
        const idx = i * 3;
        arr[idx] += particleSeeds[idx + 1] * dt;
        arr[idx + 1] += particleSeeds[idx] * dt * 1.3;
        arr[idx + 2] += particleSeeds[idx + 2] * dt;

        if (arr[idx + 1] > 4.2) {
          arr[idx] = (Math.random() - 0.5) * 5.6;
          arr[idx + 1] = 0.1 + Math.random() * 0.4;
          arr[idx + 2] = (Math.random() - 0.5) * 2.2;
        }
      }
      posAttr.needsUpdate = true;
    }
  });

  const gorgeTints = useMemo((): MaterialTints | undefined => {
    if (isWinter) {
      return {
        MossCap: '#e2e8f0',
        CliffVine: '#cbd5e1',
        PineLeaf: '#cbd5e1',
        GoldBush: '#e2e8f0',
        LimeBush: '#d1dce8',
        CliffRock: '#9ca3af',
      };
    }
    if (season === 'autumn') {
      return { MossCap: '#8a732a', CliffVine: '#9a7a26', LimeBush: '#c98a26' };
    }
    return undefined;
  }, [isWinter, season]);

  return (
    <group position={[originX, 0, originZ]} scale={[1.08, 1.24, 1.08]} raycast={() => null}>
      {/* Sculpted Blender Basalt Column Waterfall Gorge w/ Hanging Vines & Mid-Lip Boulders */}
      <Suspense fallback={null}>
        <GltfModel url={GORGE_URL} tints={gorgeTints} />
      </Suspense>

      {/* Upper Mountain Stream Pool feeding the twin cascades */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0.1, 10.18, -4.35]} material={basinMat}>
        <planeGeometry args={[7.6, 4.2]} />
      </mesh>

      {/* Tier 1: Split Upper Twin Cascades with Silky Vertical Ribbon Shader */}
      <mesh geometry={upperMainGeo} material={waterfallMat} position={[-1.45, 3.10, -3.05]} />
      <mesh geometry={upperSideGeo} material={waterfallMat} position={[2.60, 3.10, -2.95]} />

      {/* Mid-Level Swirling Turquoise Basin (soft rounded shader edges, no hard blue bar!) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0.05, 3.14, -0.50]} material={basinMat}>
        <planeGeometry args={[7.6, 3.4]} />
      </mesh>

      {/* Tier 2: Wide Lower Stepped Cascade spilling cleanly into the recessed river at WATER_LEVEL */}
      <mesh geometry={lowerStepGeo} material={waterfallMat} position={[0.0, WATER_LEVEL, 0.82]} />

      {/* Animated Stylized 3D Splash Foam Clouds at BOTH Mid-Basin & Lower Plunge Pool */}
      <SplashFoamPuffs puffs={foamPuffs} frozen={isWinter} />

      {/* Lower Plunge Pool Swirling Ripple Ring resting on the unified river surface */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, WATER_LEVEL + 0.06, 3.55]} material={poolMat}>
        <circleGeometry args={[4.6, 32]} />
      </mesh>

      {/* Soft Rising Mist Cloud Particles */}
      <points ref={particleRef} geometry={particleGeo} position={[0, WATER_LEVEL + 0.25, 3.25]}>
        <pointsMaterial
          map={mistTex}
          color="#e8fbff"
          size={isWinter ? 1.4 : 3.2}
          transparent
          opacity={isWinter ? 0.18 : 0.40}
          depthWrite={false}
        />
      </points>
    </group>
  );
};
