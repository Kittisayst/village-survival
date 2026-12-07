import React, { Suspense, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html, useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { GRID_SIZE, gridManager } from '../../engine/GridManager';
import { useGameStore } from '../../store/useGameStore';
import { useRiverTraderStore } from '../../data/riverTrader';
import { Season } from '../../types/game.types';
import { MaterialTints, modelUrl } from './GltfModel';

const HALF = GRID_SIZE / 2; // 25
const WORLD_EXTENT = 340;
const WATER_LEVEL = -1.05;
const RIVER_HALF_WIDTH = 17.5;

const ENV_MODELS = {
  mountain_a: modelUrl('environment/mountain_karst_a.glb'),
  mountain_b: modelUrl('environment/mountain_karst_b.glb'),
  cliff: modelUrl('environment/cliff_outcrop.glb'),
  boulder: modelUrl('environment/river_boulder_cluster.glb'),
  reeds: modelUrl('environment/river_reeds.glb'),
  log: modelUrl('environment/river_log.glb'),
  pine: modelUrl('environment/pine_distant.glb'),
  oak: modelUrl('environment/oak_distant.glb'),
  bush: modelUrl('environment/bush_distant.glb'),
};
Object.values(ENV_MODELS).forEach((url) => useGLTF.preload(url));

/** Deterministic smooth 2D trigonometric noise (fast, zero external deps). */
function fbm(x: number, z: number): number {
  const n1 = Math.sin(x * 0.055 + 0.4) * Math.cos(z * 0.052 - 0.7);
  const n2 = Math.sin(x * 0.11 - z * 0.09 + 1.3) * 0.5;
  const n3 = Math.cos(x * 0.21 + z * 0.19 - 0.5) * 0.25;
  return (n1 + n2 + n3) / 1.75;
}

function riverCenterS(x: number): number {
  return HALF + 13.5 + Math.sin(x * 0.038) * 5.2;
}

function riverCenterE(z: number): number {
  return HALF + 13.5 + Math.cos(z * 0.038) * 5.2;
}

/**
 * Computes natural Lao Highland River Valley elevation around the 50x50 playable valley:
 * - Inside [-24.5..24.5]: sits just beneath the playable meadow (y = -0.05) to avoid z-fighting
 * - North (z < -25) & West (x < -25): rises smoothly into rolling forested foothills & highland ridges
 * - South (z > 25) & East (x > 25): slopes gently into a wide winding river channel (y = -3.4)
 *   then rises into scenic far-bank hills (> 48 units out)
 * - Outer hills saturate smoothly (tanh) so there are no awkward vertical walls at the horizon
 */
function valleyHeight(x: number, z: number): number {
  const edgeX = Math.abs(x) - (HALF - 0.5);
  const edgeZ = Math.abs(z) - (HALF - 0.5);
  const outside = Math.max(edgeX, edgeZ);

  if (outside <= 0) {
    return -0.05;
  }

  const blend = Math.min(1, outside / 5.5);

  const cS = riverCenterS(x);
  const cE = riverCenterE(z);

  let riverCut = 0;
  const distS = Math.abs(z - cS);
  if (distS < RIVER_HALF_WIDTH) {
    riverCut = Math.max(
      riverCut,
      Math.cos((distS / RIVER_HALF_WIDTH) * (Math.PI / 2)) ** 1.25 * 3.6
    );
  }
  const distE = Math.abs(x - cE);
  if (distE < RIVER_HALF_WIDTH) {
    riverCut = Math.max(
      riverCut,
      Math.cos((distE / RIVER_HALF_WIDTH) * (Math.PI / 2)) ** 1.25 * 3.6
    );
  }

  // Rolling foothills + smooth highland backdrop (bounded with tanh so far terrain never forms sheer walls)
  const northFactor = Math.max(0, (-z - HALF) / 42);
  const westFactor = Math.max(0, (-x - HALF) / 42);
  const farSouthFactor = Math.max(0, (z - (cS + RIVER_HALF_WIDTH - 2)) / 44);
  const farEastFactor = Math.max(0, (x - (cE + RIVER_HALF_WIDTH - 2)) / 44);

  const nwSlope = Math.tanh(Math.pow(Math.max(northFactor, westFactor), 1.15) * 0.85);
  const farSlope = Math.tanh(Math.pow(Math.max(farSouthFactor, farEastFactor), 1.1) * 0.78);

  const ridgeNoise = 0.58 + 0.42 * Math.abs(fbm(x * 0.85, z * 0.85));
  const detail = fbm(x * 1.9, z * 1.9) * 1.35;

  const channelClear = Math.max(0, 1 - riverCut / 1.3);
  const mountainH =
    (nwSlope * 17.5 * ridgeNoise + farSlope * 11.5 * ridgeNoise + Math.max(0, detail) * blend) *
    channelClear;

  return (mountainH - riverCut) * blend;
}

export const SEASON_FOG_COLORS: Record<Season, string> = {
  spring: '#92bdd4',
  summer: '#9bc4da',
  autumn: '#bca58a',
  winter: '#d4e0ec',
};

// Matched directly to Terrain.tsx SEASON_PALETTES so the 50x50 village border blends seamlessly
const SEASON_SKIRT_COLORS: Record<
  Season,
  { grass: string; grassAlt: string; bank: string; wetBank: string; rock: string; peak: string }
> = {
  spring: {
    grass: '#4b7321',
    grassAlt: '#5a8529',
    bank: '#c9ae82',
    wetBank: '#8d7756',
    rock: '#82807a',
    peak: '#aebac6',
  },
  summer: {
    grass: '#4d7c1b',
    grassAlt: '#5d8f24',
    bank: '#ceb385',
    wetBank: '#887252',
    rock: '#7e7c76',
    peak: '#a6b3bf',
  },
  autumn: {
    grass: '#8c6223',
    grassAlt: '#9f722b',
    bank: '#bf9e70',
    wetBank: '#81684a',
    rock: '#7e766c',
    peak: '#b0a79b',
  },
  winter: {
    grass: '#dde6f0',
    grassAlt: '#ced9e6',
    bank: '#cfd9e3',
    wetBank: '#9fb0c2',
    rock: '#8391a0',
    peak: '#f8fafc',
  },
};

// Foliage tints match NatureLayer.tsx SEASON_TINTS 1:1 so outer forest & village trees are one unified world
const SEASON_ENV_TINTS: Record<Season, MaterialTints> = {
  spring: {
    MountainGrass: '#4b7321',
    MountainForest: '#2e6f2c',
    MountainRock: '#8d8981',
    MountainRockDark: '#706c65',
    MountainPeak: '#b6c2ce',
    CliffGrass: '#4b7321',
    CliffRock: '#8b867f',
    CliffRockDark: '#6b6761',
    Foliage: '#15803d',
    FoliageTop: '#22c55e',
    BushFlower: '#fde047',
    ReedStalk: '#467824',
    ReedBlade: '#659b34',
    RiverMoss: '#4d7c2b',
  },
  summer: {
    MountainGrass: '#4d7c1b',
    MountainForest: '#266126',
    MountainRock: '#89857d',
    MountainRockDark: '#6c6861',
    MountainPeak: '#aebbc7',
    CliffGrass: '#4d7c1b',
    CliffRock: '#87827b',
    CliffRockDark: '#68645e',
    Foliage: '#166534',
    FoliageTop: '#15803d',
    BushFlower: '#facc15',
    ReedStalk: '#417021',
    ReedBlade: '#5b922e',
    RiverMoss: '#437323',
  },
  autumn: {
    MountainGrass: '#8c6223',
    MountainForest: '#9a5218',
    MountainRock: '#857d73',
    MountainRockDark: '#686159',
    MountainPeak: '#b5aa9c',
    CliffGrass: '#8c6223',
    CliffRock: '#847b71',
    CliffRockDark: '#665f57',
    Foliage: '#c2410c',
    FoliageTop: '#ea580c',
    BushFlower: '#fb923c',
    ReedStalk: '#a68232',
    ReedBlade: '#c49b40',
    RiverMoss: '#7c6b32',
  },
  winter: {
    MountainGrass: '#dde6f0',
    MountainForest: '#c8d6e5',
    MountainRock: '#8694a4',
    MountainRockDark: '#687686',
    MountainPeak: '#f8fafc',
    CliffGrass: '#dde6f0',
    CliffRock: '#8a98a8',
    CliffRockDark: '#6a7888',
    Foliage: '#cbd5e1',
    FoliageTop: '#f8fafc',
    BushFlower: '#e2e8f0',
    ReedStalk: '#b7c2ce',
    ReedBlade: '#d6dfe8',
    RiverMoss: '#cbd5e1',
  },
};

interface InstanceTransform {
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
  rotY: number;
}

const dummyObj = new THREE.Object3D();

/** Instanced renderer for a multi-material Blender GLB environment kit piece. */
const InstancedEnvAsset: React.FC<{
  url: string;
  instances: InstanceTransform[];
  tints: MaterialTints;
  castShadow?: boolean;
  receiveShadow?: boolean;
}> = ({ url, instances, tints, castShadow = false, receiveShadow = true }) => {
  const { scene } = useGLTF(url);

  const parts = useMemo(() => {
    const result: Array<{ key: string; geometry: THREE.BufferGeometry; material: THREE.MeshStandardMaterial }> = [];
    scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        const mat = m.material as THREE.MeshStandardMaterial;
        result.push({
          key: `${m.name}_${mat.name}`,
          geometry: m.geometry,
          material: mat,
        });
      }
    });
    return result;
  }, [scene]);

  if (instances.length === 0) return null;

  return (
    <>
      {parts.map((part) => (
        <InstancedEnvPart
          key={part.key}
          geometry={part.geometry}
          source={part.material}
          tint={tints[part.material.name]}
          instances={instances}
          castShadow={castShadow}
          receiveShadow={receiveShadow}
        />
      ))}
    </>
  );
};

const InstancedEnvPart: React.FC<{
  geometry: THREE.BufferGeometry;
  source: THREE.MeshStandardMaterial;
  tint?: string;
  instances: InstanceTransform[];
  castShadow: boolean;
  receiveShadow: boolean;
}> = ({ geometry, source, tint, instances, castShadow, receiveShadow }) => {
  const ref = useRef<THREE.InstancedMesh>(null);

  const material = useMemo(() => {
    const m = source.clone();
    m.flatShading = true;
    if (geometry.getAttribute('color')) {
      m.vertexColors = true;
    }
    return m;
  }, [source, geometry]);

  useEffect(() => () => material.dispose(), [material]);

  useLayoutEffect(() => {
    material.color.copy(source.color);
    if (tint) material.color.set(tint);
  }, [material, source, tint]);

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    instances.forEach((inst, i) => {
      dummyObj.position.set(inst.x, inst.y, inst.z);
      dummyObj.rotation.set(0, inst.rotY, 0);
      dummyObj.scale.set(inst.sx, inst.sy, inst.sz);
      dummyObj.updateMatrix();
      mesh.setMatrixAt(i, dummyObj.matrix);
    });
    mesh.count = instances.length;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [instances]);

  return (
    <instancedMesh
      ref={ref}
      args={[geometry, material, instances.length]}
      dispose={null}
      castShadow={castShadow}
      receiveShadow={receiveShadow}
      raycast={() => null}
    />
  );
};

/** Continuous sculpted valley terrain skirt with mottled meadow colors, sandy banks & warm highland ridges. */
const ValleySkirt: React.FC<{ season: Season }> = ({ season }) => {
  const geometry = useMemo(() => {
    const segs = 136;
    const plane = new THREE.PlaneGeometry(WORLD_EXTENT, WORLD_EXTENT, segs, segs);
    plane.rotateX(-Math.PI / 2);

    const pos = plane.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      pos.setY(i, valleyHeight(x, z));
    }

    const geo = plane.toNonIndexed();
    geo.computeVertexNormals();
    return geo;
  }, []);

  useEffect(() => () => geometry.dispose(), [geometry]);

  // Recolor vertices per season with organic meadow mottling so the village border blends cleanly
  useLayoutEffect(() => {
    const pos = geometry.attributes.position;
    const pal = SEASON_SKIRT_COLORS[season];
    const cGrass = new THREE.Color(pal.grass);
    const cGrassAlt = new THREE.Color(pal.grassAlt);
    const cBank = new THREE.Color(pal.bank);
    const cWetBank = new THREE.Color(pal.wetBank);
    const cRock = new THREE.Color(pal.rock);
    const cPeak = new THREE.Color(pal.peak);
    const col = new THREE.Color();
    const grassMix = new THREE.Color();

    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);

      // Subtle organic grass variation matching painterly village meadow
      const mottle = 0.5 + 0.5 * fbm(x * 1.4, z * 1.4);
      grassMix.copy(cGrass).lerp(cGrassAlt, mottle * 0.55);

      if (y < WATER_LEVEL - 0.12) {
        col.copy(cWetBank).lerp(cRock, Math.min(1, (WATER_LEVEL - 0.12 - y) / 2.2));
      } else if (y < -0.22) {
        const t = (y - (WATER_LEVEL - 0.12)) / (-0.22 - (WATER_LEVEL - 0.12));
        col.copy(cWetBank).lerp(cBank, Math.min(1, Math.max(0, t)));
      } else if (y < 0.25) {
        const t = (y + 0.22) / 0.47;
        col.copy(cBank).lerp(grassMix, Math.min(1, Math.max(0, t)));
      } else if (y < 5.2) {
        col.copy(grassMix);
      } else if (y < 12.0) {
        col.copy(grassMix).lerp(cRock, (y - 5.2) / 6.8);
      } else {
        col.copy(cRock).lerp(cPeak, Math.min(1, (y - 12.0) / 6.0));
      }
      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  }, [geometry, season]);

  return (
    <mesh geometry={geometry} receiveShadow raycast={() => null}>
      <meshStandardMaterial vertexColors roughness={0.94} metalness={0.02} flatShading />
    </mesh>
  );
};

/**
 * Stylized Cozy Highland River Water Shader:
 * - Vibrant aqua-jade shallows blending to fresh river teal (harmonizes with village greenery)
 * - Smooth directional flowing current ribbons (no grid polka-dots!)
 * - Organic animated shoreline foam hugging both winding riverbanks
 * - Freezes into crystalline pale ice sheet in winter
 */
const StylizedRiverWater: React.FC<{ season: Season }> = ({ season }) => {
  const matRef = useRef<THREE.ShaderMaterial>(null);

  const geometry = useMemo(() => {
    const plane = new THREE.PlaneGeometry(WORLD_EXTENT - 4, WORLD_EXTENT - 4, 88, 88);
    plane.rotateX(-Math.PI / 2);
    const geo = plane.toNonIndexed();
    geo.computeVertexNormals();
    return geo;
  }, []);

  useEffect(() => () => geometry.dispose(), [geometry]);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uFrozen: { value: 0 },
      uDeepColor: { value: new THREE.Color('#1a6f8f') },
      uMidColor: { value: new THREE.Color('#2b96ad') },
      uShallowColor: { value: new THREE.Color('#5ad3c9') },
      uFoamColor: { value: new THREE.Color('#f0fbff') },
      uIceColor: { value: new THREE.Color('#d2e8f7') },
    }),
    []
  );

  useFrame((_, delta) => {
    const mat = matRef.current;
    if (!mat) return;
    const speed = useGameStore.getState().gameSpeed;
    const targetFrozen = season === 'winter' ? 1 : 0;
    mat.uniforms.uFrozen.value += (targetFrozen - mat.uniforms.uFrozen.value) * Math.min(1, delta * 3);
    if (speed > 0) {
      mat.uniforms.uTime.value +=
        delta * Math.max(0.6, speed * 0.9) * (1 - mat.uniforms.uFrozen.value * 0.96);
    }
  });

  return (
    <mesh geometry={geometry} position={[0, WATER_LEVEL, 0]} raycast={() => null}>
      <shaderMaterial
        ref={matRef}
        uniforms={uniforms}
        transparent
        vertexShader={`
          uniform float uTime;
          uniform float uFrozen;
          varying float vWave;
          varying vec2 vWorldXZ;

          void main() {
            vec3 p = position;
            float w1 = sin(p.x * 0.28 + p.z * 0.14 - uTime * 1.3) * 0.09;
            float w2 = cos(p.z * 0.26 - p.x * 0.12 - uTime * 1.0) * 0.07;
            float wave = (w1 + w2) * (1.0 - uFrozen);
            p.y += wave;
            vWave = wave;
            vWorldXZ = p.xz;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
          }
        `}
        fragmentShader={`
          uniform float uTime;
          uniform float uFrozen;
          uniform vec3 uDeepColor;
          uniform vec3 uMidColor;
          uniform vec3 uShallowColor;
          uniform vec3 uFoamColor;
          uniform vec3 uIceColor;
          varying float vWave;
          varying vec2 vWorldXZ;

          void main() {
            // Exact winding river channel distance (0 = outer bank, 1 = deep center)
            float cS = 38.5 + sin(vWorldXZ.x * 0.038) * 5.2;
            float cE = 38.5 + cos(vWorldXZ.y * 0.038) * 5.2;
            float halfW = 17.5;

            float dS = clamp(1.0 - abs(vWorldXZ.y - cS) / halfW, 0.0, 1.0);
            float dE = clamp(1.0 - abs(vWorldXZ.x - cE) / halfW, 0.0, 1.0);
            float channelDepth = max(dS, dE);

            // Vibrant shallow-to-mid-to-deep color blend
            vec3 water = mix(uShallowColor, uMidColor, smoothstep(0.18, 0.50, channelDepth));
            water = mix(water, uDeepColor, smoothstep(0.50, 0.92, channelDepth));

            // Gentle sunlit water-surface highlights
            float crestT = smoothstep(-0.10, 0.14, vWave);
            water = mix(water, uShallowColor, crestT * 0.18);

            // Organic shoreline foam lapping gently along both banks
            float shoreWobble = sin(vWorldXZ.x * 0.42 + uTime * 1.5) * 0.025
                              + cos(vWorldXZ.y * 0.38 - uTime * 1.3) * 0.025;
            float shoreFoam = 1.0 - smoothstep(0.24, 0.35, channelDepth + shoreWobble);
            float innerRipple = smoothstep(0.35, 0.38, channelDepth + shoreWobble * 1.4)
                              * (1.0 - smoothstep(0.38, 0.43, channelDepth + shoreWobble * 1.4));

            // Elongated flowing current ribbons (aligned along South +X and East +Z channels)
            float isSouth = step(dE, dS);
            float along = mix(vWorldXZ.y, vWorldXZ.x, isSouth);
            float across = mix(vWorldXZ.x, vWorldXZ.y, isSouth);
            float warp = sin(along * 0.14 - uTime * 0.9) * 1.8;
            float ribbon1 = sin((across + warp) * 1.35) * 0.5 + 0.5;
            float ribbonMask = sin(along * 0.18 - uTime * 1.65 + across * 0.25) * 0.5 + 0.5;
            float flowRibbon = smoothstep(0.86, 0.98, ribbon1 * ribbonMask)
                             * smoothstep(0.32, 0.70, channelDepth) * 0.32;

            float totalFoam = clamp(shoreFoam * 0.78 + innerRipple * 0.32 + flowRibbon, 0.0, 0.85);
            water = mix(water, uFoamColor, totalFoam);

            // Winter frozen river ice sheet with delicate frost lines
            float frost = smoothstep(0.86, 0.98, abs(sin(vWorldXZ.x * 0.28 + vWorldXZ.y * 0.22)));
            vec3 ice = mix(uIceColor, vec3(0.96, 0.99, 1.0), frost * 0.42 + shoreFoam * 0.35);
            vec3 col = mix(water, ice, uFrozen);
            float alpha = mix(0.90, 0.97, uFrozen);

            gl_FragColor = vec4(col, alpha);
          }
        `}
      />
    </mesh>
  );
};

/**
 * Blender-crafted scenic outer environment:
 * - Deep-anchored Lao limestone forested mountain ridges (zero floating!)
 * - Stratified cliff outcrops on foothills & river bends
 * - Village-matched mixed forest (pines + broadleaf oaks + flowering shrubs) blending seamlessly across the border
 * - Detailed riverbanks: mossy boulders, driftwood logs, lush cattail reeds & Lao pier
 */
const BlenderSurroundingsKit: React.FC<{ season: Season }> = ({ season }) => {
  const tints = SEASON_ENV_TINTS[season];

  const { mountainsA, mountainsB, cliffs, pines, oaks, bushes, boulders, reeds, logs } = useMemo(() => {
    let seed = 88213;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const mA: InstanceTransform[] = [];
    const mB: InstanceTransform[] = [];
    const cList: InstanceTransform[] = [];
    const pList: InstanceTransform[] = [];
    const oList: InstanceTransform[] = [];
    const buList: InstanceTransform[] = [];
    const boList: InstanceTransform[] = [];
    const rList: InstanceTransform[] = [];
    const lList: InstanceTransform[] = [];

    // 1. Deep-Anchored Forested Lao Karst Mountain Range (sampled at footprint min height so ZERO floating!)
    const peakAnchors: Array<[number, number, number, boolean]> = [
      // North highland ridge backdrop
      [-74, -74, 1.75, true],
      [-46, -68, 1.55, false],
      [-18, -66, 1.70, true],
      [12, -70, 1.85, false],
      [42, -74, 1.65, true],
      [-56, -96, 2.10, false],
      [-8, -98, 2.20, true],
      [38, -96, 2.00, false],
      // West highland ridge backdrop
      [-70, -40, 1.65, false],
      [-68, -12, 1.75, true],
      [-72, 18, 1.55, false],
      [-78, 52, 1.45, true],
      [-98, -26, 2.15, true],
      [-94, 28, 1.95, false],
      // Far South hills beyond river
      [-44, 82, 1.40, false],
      [-8, 86, 1.50, true],
      [28, 84, 1.38, false],
      [74, 88, 1.65, true],
      // Far East hills beyond river
      [82, -38, 1.45, true],
      [86, -4, 1.55, false],
      [84, 30, 1.40, true],
    ];

    peakAnchors.forEach(([px, pz, scale, isA]) => {
      const distS = Math.abs(pz - riverCenterS(px));
      const distE = Math.abs(px - riverCenterE(pz));
      if (distS < RIVER_HALF_WIDTH + 9 || distE < RIVER_HALF_WIDTH + 9) return;

      // Sample minimum ground elevation around footprint so the peak is solidly embedded into slopes
      const rad = 10 * scale;
      const minGround = Math.min(
        valleyHeight(px, pz),
        valleyHeight(px + rad, pz),
        valleyHeight(px - rad, pz),
        valleyHeight(px, pz + rad),
        valleyHeight(px, pz - rad)
      );
      const sx = scale * (0.95 + rand() * 0.22);
      const sy = scale * (0.85 + rand() * 0.25);
      const sz = scale * (0.95 + rand() * 0.22);
      const item: InstanceTransform = {
        x: px,
        y: minGround - 0.8,
        z: pz,
        sx,
        sy,
        sz,
        rotY: rand() * Math.PI * 2,
      };
      if (isA) mA.push(item);
      else mB.push(item);
    });

    // 2. Stratified Cliff Outcrops framing the valley foothills & river bends
    const cliffAnchors: Array<[number, number, number]> = [
      [-34, -34, 1.15],
      [-14, -36, 1.10],
      [8, -37, 1.20],
      [25, -35, 1.05],
      [-36, -12, 1.15],
      [-35, 10, 1.10],
      [-33, 25, 1.00],
      [56, -20, 1.05],
      [59, 14, 1.15],
      [22, 59, 1.10],
      [-14, 59, 1.10],
    ];
    cliffAnchors.forEach(([cx, cz, sc]) => {
      const y = Math.min(
        valleyHeight(cx, cz),
        valleyHeight(cx + 2.5, cz),
        valleyHeight(cx - 2.5, cz),
        valleyHeight(cx, cz + 2.5),
        valleyHeight(cx, cz - 2.5)
      );
      if (y < -0.4) return;
      cList.push({
        x: cx,
        y: y - 0.35,
        z: cz,
        sx: sc * (0.9 + rand() * 0.25),
        sy: sc * (0.82 + rand() * 0.25),
        sz: sc * (0.9 + rand() * 0.25),
        rotY: rand() * Math.PI * 2,
      });
    });

    // 3. Seamless Village-Border Forest Belt (exact village scale 0.92..1.28 right outside [-25..25])
    //    Hides the 50x50 rectangular seam so village woods flow organically into the valley!
    for (let i = 0; i < 420 && pList.length + oList.length < 185; i++) {
      const x = (rand() - 0.5) * 76;
      const z = (rand() - 0.5) * 76;
      const maxC = Math.max(Math.abs(x), Math.abs(z));
      if (maxC < HALF + 0.6 || maxC > HALF + 13.5) continue;
      // Keep pier entrance clear
      if (Math.abs(x - 4) < 4.5 && z > HALF - 1 && z < HALF + 10) continue;
      const y = valleyHeight(x, z);
      if (y < 0.05 || y > 8.5) continue;
      const s = 0.92 + rand() * 0.38;
      const tr: InstanceTransform = {
        x,
        y: y - 0.06,
        z,
        sx: s,
        sy: s * (0.92 + rand() * 0.2),
        sz: s,
        rotY: rand() * Math.PI * 2,
      };
      if (rand() < 0.52) oList.push(tr);
      else pList.push(tr);
    }

    // 4. Mid & Outer Foothill + Far-Bank Mixed Forest (pines + broadleaf oaks)
    for (let i = 0; i < 950 && pList.length + oList.length < 560; i++) {
      const x = (rand() - 0.5) * 156;
      const z = (rand() - 0.5) * 156;
      if (Math.abs(x) < HALF + 11 && Math.abs(z) < HALF + 11) continue;
      const y = valleyHeight(x, z);
      if (y < 0.08 || y > 11.5) continue;
      // Gently scale slightly larger on distant high slopes (1.05..1.55)
      const distBoost = Math.min(0.35, Math.max(0, (Math.max(Math.abs(x), Math.abs(z)) - 38) / 80));
      const s = 1.0 + rand() * 0.45 + distBoost;
      const tr: InstanceTransform = {
        x,
        y: y - 0.08,
        z,
        sx: s,
        sy: s * (0.92 + rand() * 0.24),
        sz: s,
        rotY: rand() * Math.PI * 2,
      };
      // Higher altitudes favor pines, lower foothills & riverbanks mix oaks + pines
      if (y < 4.5 && rand() < 0.45) oList.push(tr);
      else pList.push(tr);
    }

    // 5. Lush Wild Shrubs along village border, riverbank grass line & forest undergrowth
    for (let i = 0; i < 650 && buList.length < 210; i++) {
      const x = (rand() - 0.5) * 124;
      const z = (rand() - 0.5) * 124;
      const maxC = Math.max(Math.abs(x), Math.abs(z));
      if (maxC < HALF + 0.15) continue;
      if (Math.abs(x - 4) < 4.2 && z > HALF - 1 && z < HALF + 9) continue;
      const y = valleyHeight(x, z);
      if (y < -0.15 || y > 5.5) continue;
      // Bias slightly denser near village edge & riverbanks
      if (maxC > HALF + 6 && y > 1.8 && rand() < 0.55) continue;
      const s = 0.75 + rand() * 0.65;
      buList.push({
        x,
        y: y - 0.05,
        z,
        sx: s * (0.9 + rand() * 0.25),
        sy: s * (0.85 + rand() * 0.25),
        sz: s * (0.9 + rand() * 0.25),
        rotY: rand() * Math.PI * 2,
      });
    }

    // 6. Riverbank Boulders along shorelines, shoals & river bends
    for (let i = 0; i < 420 && boList.length < 95; i++) {
      const x = (rand() - 0.5) * 130;
      const z = (rand() - 0.5) * 130;
      if (Math.abs(x) < HALF + 0.8 && Math.abs(z) < HALF + 0.8) continue;
      if (Math.abs(x - 4) < 5.5 && Math.abs(z - (HALF + 6)) < 6.0) continue;
      const y = valleyHeight(x, z);
      if (y < WATER_LEVEL - 0.35 || y > 0.75) continue;
      const s = 0.65 + rand() * 0.90;
      boList.push({
        x,
        y: y - 0.06,
        z,
        sx: s * (0.9 + rand() * 0.3),
        sy: s * (0.72 + rand() * 0.35),
        sz: s * (0.9 + rand() * 0.3),
        rotY: rand() * Math.PI * 2,
      });
    }

    // 7. Riverbank Reeds & Cattails hugging the shallow water line
    for (let i = 0; i < 620 && rList.length < 160; i++) {
      const x = (rand() - 0.5) * 124;
      const z = (rand() - 0.5) * 124;
      if (Math.abs(x) < HALF + 0.5 && Math.abs(z) < HALF + 0.5) continue;
      if (Math.abs(x - 4) < 5.5 && Math.abs(z - (HALF + 6)) < 6.5) continue;
      const y = valleyHeight(x, z);
      if (y < WATER_LEVEL - 0.16 || y > WATER_LEVEL + 0.65) continue;
      const s = 0.78 + rand() * 0.60;
      rList.push({
        x,
        y: y - 0.04,
        z,
        sx: s,
        sy: s * (0.85 + rand() * 0.35),
        sz: s,
        rotY: rand() * Math.PI * 2,
      });
    }

    // 8. Mossy Fallen Driftwood Logs along sandy riverbanks & forest edges
    for (let i = 0; i < 220 && lList.length < 28; i++) {
      const x = (rand() - 0.5) * 116;
      const z = (rand() - 0.5) * 116;
      if (Math.abs(x) < HALF + 1.5 && Math.abs(z) < HALF + 1.5) continue;
      if (Math.abs(x - 4) < 5.5 && Math.abs(z - (HALF + 6)) < 6.5) continue;
      const y = valleyHeight(x, z);
      if (y < WATER_LEVEL + 0.15 || y > 1.2) continue;
      const s = 0.85 + rand() * 0.55;
      lList.push({
        x,
        y: y - 0.05,
        z,
        sx: s,
        sy: s,
        sz: s,
        rotY: rand() * Math.PI * 2,
      });
    }

    return {
      mountainsA: mA,
      mountainsB: mB,
      cliffs: cList,
      pines: pList,
      oaks: oList,
      bushes: buList,
      boulders: boList,
      reeds: rList,
      logs: lList,
    };
  }, []);

  return (
    <group>
      <InstancedEnvAsset url={ENV_MODELS.mountain_a} instances={mountainsA} tints={tints} />
      <InstancedEnvAsset url={ENV_MODELS.mountain_b} instances={mountainsB} tints={tints} />
      <InstancedEnvAsset url={ENV_MODELS.cliff} instances={cliffs} tints={tints} />
      <InstancedEnvAsset url={ENV_MODELS.pine} instances={pines} tints={tints} />
      <InstancedEnvAsset url={ENV_MODELS.oak} instances={oaks} tints={tints} />
      <InstancedEnvAsset url={ENV_MODELS.bush} instances={bushes} tints={tints} />
      <InstancedEnvAsset url={ENV_MODELS.boulder} instances={boulders} tints={tints} />
      <InstancedEnvAsset url={ENV_MODELS.reeds} instances={reeds} tints={tints} />
      <InstancedEnvAsset url={ENV_MODELS.log} instances={logs} tints={tints} />
    </group>
  );
};

/** Animated River Trader boat sailing along the South or East river channel to dock at the player's built Pier. */
const RiverTraderBoat: React.FC = () => {
  const status = useRiverTraderStore((s) => s.status);
  const openModal = useRiverTraderStore((s) => s.openModal);
  const groupRef = useRef<THREE.Group>(null);

  useFrame(({ clock }) => {
    if (!groupRef.current) return;
    const { status: st, boatProgress } = useRiverTraderStore.getState();
    if (st === 'AWAY') {
      groupRef.current.visible = false;
      return;
    }
    groupRef.current.visible = true;

    const pier = useGameStore
      .getState()
      .buildings.find((b) => b.type === 'pier' && b.isConstructed);
    const [pierWx, pierWz] = pier
      ? gridManager.gridToWorldCenter(pier.gridX, pier.gridZ, pier.size[0], pier.size[1])
      : [4, HALF - 1];
    const isEastBank = pierWx > pierWz;
    const bob = Math.sin(clock.getElapsedTime() * 2.4) * 0.06;

    if (isEastBank) {
      const dockZ = pierWz;
      const z =
        boatProgress <= 1
          ? THREE.MathUtils.lerp(-36, dockZ, boatProgress)
          : THREE.MathUtils.lerp(dockZ, 46, boatProgress - 1);
      const x = riverCenterE(z) - 4.2;
      groupRef.current.position.set(x, WATER_LEVEL + 0.14 + bob, z);
      groupRef.current.rotation.set(
        Math.sin(clock.getElapsedTime() * 1.9) * 0.03,
        0,
        Math.cos(clock.getElapsedTime() * 1.7) * 0.03
      );
    } else {
      const dockX = pierWx;
      const x =
        boatProgress <= 1
          ? THREE.MathUtils.lerp(-36, dockX, boatProgress)
          : THREE.MathUtils.lerp(dockX, 46, boatProgress - 1);
      const z = riverCenterS(x) - 4.2;
      groupRef.current.position.set(x, WATER_LEVEL + 0.14 + bob, z);
      groupRef.current.rotation.set(
        Math.sin(clock.getElapsedTime() * 1.9) * 0.03,
        Math.PI / 2,
        Math.cos(clock.getElapsedTime() * 1.7) * 0.03
      );
    }
  });

  if (status === 'AWAY') return null;

  return (
    <group
      ref={groupRef}
      onClick={(e) => {
        if (status !== 'DOCKED') return;
        e.stopPropagation();
        openModal();
      }}
    >
      {/* Trader boat hull */}
      <mesh castShadow>
        <boxGeometry args={[1.35, 0.42, 4.2]} />
        <meshStandardMaterial color="#6b3b1c" roughness={0.86} />
      </mesh>
      <mesh position={[0, 0.2, 0]}>
        <boxGeometry args={[1.1, 0.14, 3.6]} />
        <meshStandardMaterial color="#a6723e" roughness={0.88} />
      </mesh>
      {/* Woven bamboo trading awning */}
      <mesh position={[0, 0.68, -0.35]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.72, 0.72, 1.85, 7, 1, false, 0, Math.PI]} />
        <meshStandardMaterial color="#d4a756" roughness={0.88} side={THREE.DoubleSide} />
      </mesh>
      {/* Cargo crates + amber trade flag */}
      <mesh position={[0, 0.44, 1.05]} castShadow>
        <boxGeometry args={[0.65, 0.48, 0.65]} />
        <meshStandardMaterial color="#b88142" roughness={0.88} />
      </mesh>
      <mesh position={[0.48, 1.15, 1.45]}>
        <cylinderGeometry args={[0.03, 0.03, 1.4, 5]} />
        <meshStandardMaterial color="#5a3418" />
      </mesh>
      <mesh position={[0.48, 1.62, 1.18]}>
        <boxGeometry args={[0.04, 0.34, 0.52]} />
        <meshStandardMaterial color="#f59e0b" emissive="#b45309" emissiveIntensity={0.45} />
      </mesh>

      {status === 'DOCKED' && (
        <Html position={[0, 2.35, 0]} center distanceFactor={28}>
          <button
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              openModal();
            }}
            className="px-2.5 py-1 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs shadow-lg border border-white whitespace-nowrap cursor-pointer"
          >
            ⛵ ເຮືອພໍ່ຄ້າ • ແລກປ່ຽນ
          </button>
        </Html>
      )}
    </group>
  );
};

export const WorldSurroundings: React.FC = () => {
  const season = useGameStore((s) => s.season);
  return (
    <group>
      <ValleySkirt season={season} />
      <StylizedRiverWater season={season} />
      <Suspense fallback={null}>
        <BlenderSurroundingsKit season={season} />
      </Suspense>
      <RiverTraderBoat />
    </group>
  );
};
