import React, { Suspense, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Html, useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { GRID_HEIGHT, GRID_WIDTH, gridManager } from '../../engine/GridManager';
import { seasonManager } from '../../engine/SeasonManager';
import {
  innerRiverCarveDepth,
  innerRiverCenterWorldX,
  MAP2_COAL_MINESHAFT_GRID,
  MAP2_IRON_MINESHAFT_GRID,
  WATER_LEVEL,
} from '../../data/maps';
import { useGameStore } from '../../store/useGameStore';
import { useRiverTraderStore } from '../../data/riverTrader';
import { Season } from '../../types/game.types';
import { MaterialTints, modelUrl } from './GltfModel';
import { getGameTexture } from '../../utils/textures';
import { useMobileLayout } from '../../hooks/useMobile';

const HALF_W = GRID_WIDTH / 2; // 52 (Map 1 = -52..-2, River = -2..+2, Map 2 = +2..+52)
const HALF_H = GRID_HEIGHT / 2; // 25
const WORLD_EXTENT_X = 420;
const WORLD_EXTENT_Z = 300;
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

/** Deterministic 2D value noise in [-1..1] for sharp ridged multifractal mountain chains. */
function hash2(ix: number, iz: number): number {
  const h = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
  return (h - Math.floor(h)) * 2 - 1;
}

function valueNoise2D(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

/**
 * Domain-warped Multi-octave Ridged Multifractal noise + simulated hydraulic gully erosion:
 * - Domain warping twists coordinates organically so ridges sweep in natural geological chains
 * - Broad aspect ratio (base:height ~4:1) produces realistic, sweeping stylized mountains instead of spikes
 */
function domainWarpedMountain(x: number, z: number): { ridge: number; massif: number } {
  // 1. Domain warp: twist input coordinates with low-frequency organic flow
  const warpX = x + valueNoise2D(x * 0.014 + 4.1, z * 0.014 - 2.3) * 26.0;
  const warpZ = z + valueNoise2D(x * 0.014 - 7.8, z * 0.014 + 5.6) * 26.0;

  // 2. Broad tectonic massif base (prevents skinny spikes, gives wide natural shoulders)
  const massif =
    0.5 +
    0.34 * valueNoise2D(warpX * 0.015 + 1.2, warpZ * 0.015 + 3.4) +
    0.16 * valueNoise2D(warpX * 0.032 - 5.1, warpZ * 0.032 + 2.7);

  // 3. Ridged multifractal spine network (3 octaves, gentle exponent so ridges stay broad & natural)
  let sum = 0;
  let amp = 0.56;
  let freq = 0.022;
  let weight = 1.0;
  for (let i = 0; i < 3; i++) {
    const n = valueNoise2D(warpX * freq + i * 19.7, warpZ * freq - i * 13.1);
    let r = 1.0 - Math.abs(n);
    r = Math.pow(r, 1.55) * weight;
    weight = Math.min(1.0, Math.max(0.25, r * 1.5));
    sum += r * amp;
    freq *= 2.02;
    amp *= 0.48;
  }

  // 4. Subtle downhill gully carving (erosion ribs along slopes)
  const gully = Math.abs(valueNoise2D(warpX * 0.075, warpZ * 0.075));
  const eroded = Math.max(0, sum - gully * 0.12);

  return { ridge: eroded, massif: Math.max(0.15, massif) };
}

function riverCenterS(x: number): number {
  return HALF_H + 14.5 + Math.sin(x * 0.032) * 4.2;
}

/**
 * Computes natural 3-sided Lao Highland Twin-Valley elevation around the 104×50 playable area:
 * - Inside [-52..+52] × [-25..+25]: sits beneath the playable meadow (-0.05 - innerRiverCarveDepth)
 * - West (x < -52), North (z < -25), AND East (x > +52): continuous domain-warped green mountain horseshoe!
 * - South (z > +25): slopes gently into the wide South Main River (y = -3.4) across the full Map 1 + Map 2 width,
 *   joined cleanly in the middle by the Northern Waterfall tributary!
 */
function valleyHeight(x: number, z: number): number {
  const edgeX = Math.abs(x) - (HALF_W - 0.5);
  const edgeZ = Math.abs(z) - (HALF_H - 0.5);
  const outside = Math.max(edgeX, edgeZ);

  if (outside <= 0) {
    return -0.05 - innerRiverCarveDepth(x, z);
  }

  const blend = Math.min(1, outside / 5.5);

  const cS = riverCenterS(x);

  let riverCut = 0;
  const distS = Math.abs(z - cS);
  if (distS < RIVER_HALF_WIDTH) {
    riverCut = Math.max(
      riverCut,
      Math.cos((distS / RIVER_HALF_WIDTH) * (Math.PI / 2)) ** 1.25 * 3.6
    );
  }

  // Exact shared tributary & confluence estuary carving (seamless match with Terrain.tsx!)
  const tribCarve = innerRiverCarveDepth(x, z);
  if (tribCarve > 0) {
    riverCut = Math.max(riverCut, tribCarve * 1.08);
  }

  // Continuous 3-sided domain-warped mountain horseshoe: West, North, AND East!
  // Only push East/West mountains where z is North of the South Main River so the South River runs freely West↔East
  const northOfRiver = Math.max(0, Math.min(1, (cS - RIVER_HALF_WIDTH + 4 - z) / 14));
  const northFactor = Math.max(0, (-z - (HALF_H + 0.5)) / 38);
  const westFactor = Math.max(0, (-x - (HALF_W + 0.5)) / 38) * northOfRiver;
  const eastFactor = Math.max(0, (x - (HALF_W + 0.5)) / 38) * northOfRiver;
  const farSouthFactor = Math.max(0, (z - (cS + RIVER_HALF_WIDTH - 2)) / 42);

  const rimDist = Math.max(northFactor, westFactor, eastFactor);
  const rimEnv = Math.tanh(Math.pow(rimDist, 1.08) * 0.98);
  const farEnv = Math.tanh(Math.pow(farSouthFactor, 1.15) * 0.82);

  // Boost Map 2 (East side, x > 0) mountains taller & steeper for dramatic highland mining backdrop
  const map2Boost = 1.0 + 0.42 * Math.max(0, Math.min(1, (x + 4) / 28));

  const { ridge, massif } = domainWarpedMountain(x, z);
  const detail = fbm(x * 1.6, z * 1.6) * 0.85;

  const channelClear = Math.max(0, 1 - riverCut / 1.3);
  let mountainH =
    (rimEnv * (17.5 * massif + 25.0 * ridge * (0.55 + 0.55 * massif)) * map2Boost +
      farEnv * (9.5 * massif + 11.0 * ridge) +
      Math.max(0, detail) * blend) *
    channelClear;

  // Dramatic steep cliff walls rising directly behind Map 2's North Iron Mineshaft & East Coal Mineshaft
  const ironWx = MAP2_IRON_MINESHAFT_GRID[0] - HALF_W + 1;
  const coalWz = MAP2_COAL_MINESHAFT_GRID[1] - HALF_H + 1;
  if (z < -HALF_H + 0.5 && z > -HALF_H - 22 && Math.abs(x - ironWx) < 16) {
    const along = Math.cos((Math.abs(x - ironWx) / 16) * (Math.PI / 2));
    const depth = Math.min(1, (-HALF_H + 0.5 - z) / 6.5);
    mountainH = Math.max(mountainH, (4.5 + depth * (16.5 + 8.0 * ridge)) * along * channelClear);
  }
  if (x > HALF_W - 0.5 && x < HALF_W + 24 && Math.abs(z - coalWz) < 15) {
    const along = Math.cos((Math.abs(z - coalWz) / 15) * (Math.PI / 2));
    const depth = Math.min(1, (x - (HALF_W - 0.5)) / 6.5);
    mountainH = Math.max(mountainH, (4.5 + depth * (17.0 + 8.5 * ridge)) * along * channelClear);
  }

  // Sculpt a taller, grander Northern waterfall mountain massif directly INTO the continuous range
  if (z < -HALF_H + 1 && z > -HALF_H - 42) {
    const wfX = innerRiverCenterWorldX(-HALF_H);
    const dx = Math.abs(x - wfX);
    const zIntoNorth = -HALF_H - z;

    if (dx >= 4.5 && dx < 38 && zIntoNorth > 0) {
      const flank =
        Math.exp(-Math.pow((dx - 15.0) / 12.5, 2)) *
        Math.exp(-Math.pow((zIntoNorth - 15.0) / 13.5, 2));
      mountainH += flank * (19.5 + 11.5 * ridge) * channelClear;
    }

    if (dx < 24 && zIntoNorth > 8.5) {
      const backLift = Math.min(1, (zIntoNorth - 8.5) / 8.5) * Math.cos((dx / 24) * (Math.PI / 2));
      mountainH = Math.max(mountainH, (15.5 + backLift * (21.5 + 11.0 * ridge)) * channelClear);
    }

    if (dx < 8.5 && zIntoNorth < 10.5) {
      const slotX = Math.min(1, Math.max(0, (dx - 4.2) / 4.3));
      const slotZ = Math.min(1, Math.max(0, (zIntoNorth - 7.8) / 2.7));
      const keep = Math.max(slotX, slotZ);
      mountainH *= keep * keep;
    }
  }

  // Only force full riverbed depth inside the carved tributary/confluence channel (rawTrib > 0)!
  const baseH = (mountainH - riverCut) * blend;
  const rawTrib = innerRiverCarveDepth(x, z);
  return rawTrib > 0 ? Math.min(baseH, -0.05 - rawTrib) : baseH;
}

export const SEASON_FOG_COLORS: Record<Season, string> = {
  spring: '#92bdd4',
  summer: '#9bc4da',
  autumn: '#bca58a',
  winter: '#d4e0ec',
};

// Matched directly to Terrain.tsx SEASON_PALETTES + lush green jagged alpine ridges
const SEASON_SKIRT_COLORS: Record<
  Season,
  {
    grass: string;
    grassAlt: string;
    ridgeLight: string;
    ridgeDark: string;
    bank: string;
    wetBank: string;
    rock: string;
    peak: string;
  }
> = {
  spring: {
    grass: '#4b7321',
    grassAlt: '#5c8c26',
    ridgeLight: '#5a9427',
    ridgeDark: '#2f591c',
    bank: '#c9ae82',
    wetBank: '#8d7756',
    rock: '#6e7366',
    peak: '#cfd9c6',
  },
  summer: {
    grass: '#4d7c1b',
    grassAlt: '#5d8e23',
    ridgeLight: '#548d22',
    ridgeDark: '#2a5219',
    bank: '#ceb385',
    wetBank: '#887252',
    rock: '#6a7062',
    peak: '#c9d4c0',
  },
  autumn: {
    grass: '#8c6223',
    grassAlt: '#9f722b',
    ridgeLight: '#9c7828',
    ridgeDark: '#543f19',
    bank: '#bf9e70',
    wetBank: '#81684a',
    rock: '#786e60',
    peak: '#d6cebc',
  },
  winter: {
    grass: '#dde6f0',
    grassAlt: '#ced9e6',
    ridgeLight: '#e2ebf5',
    ridgeDark: '#96a8ba',
    bank: '#cfd9e3',
    wetBank: '#9fb0c2',
    rock: '#788898',
    peak: '#ffffff',
  },
};

// Foliage tints match NatureLayer.tsx SEASON_TINTS 1:1 so outer forest & village trees are one unified world
const SEASON_ENV_TINTS: Record<Season, MaterialTints> = {
  spring: {
    MountainGrass: '#62ad28',
    MountainForest: '#3c7e1f',
    MountainRock: '#285717',
    MountainRockDark: '#1f4714',
    MountainPeak: '#e2ead3',
    CliffGrass: '#528c24',
    CliffRock: '#8b867f',
    CliffRockDark: '#6b6761',
    Foliage: '#1d6b24',
    FoliageTop: '#22c55e',
    BushFlower: '#fde047',
    ReedStalk: '#467824',
    ReedBlade: '#659b34',
    RiverMoss: '#4d7c2b',
  },
  summer: {
    MountainGrass: '#5da622',
    MountainForest: '#34731b',
    MountainRock: '#245215',
    MountainRockDark: '#1b4011',
    MountainPeak: '#dce6cc',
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
    MountainGrass: '#9a7a26',
    MountainForest: '#7a591c',
    MountainRock: '#594218',
    MountainRockDark: '#423113',
    MountainPeak: '#dfd6c2',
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
  const { isCompact, isTouch } = useMobileLayout();
  const isMobileGpu = isCompact || isTouch;

  const geometry = useMemo(() => {
    const segX = isMobileGpu ? 120 : 210;
    const segZ = isMobileGpu ? 84 : 150;
    const plane = new THREE.PlaneGeometry(WORLD_EXTENT_X, WORLD_EXTENT_Z, segX, segZ);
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
  }, [isMobileGpu]);

  useEffect(() => () => geometry.dispose(), [geometry]);

  // Natural slope + elevation per-face coloring: lush forested mountain slopes, exposed rock on steep cliffs, soft alpine mist crests
  useLayoutEffect(() => {
    const pos = geometry.attributes.position;
    const norm = geometry.attributes.normal;
    const pal = SEASON_SKIRT_COLORS[season];
    const cGrass = new THREE.Color(pal.grass);
    const cGrassAlt = new THREE.Color(pal.grassAlt);
    const cRidgeLight = new THREE.Color(pal.ridgeLight);
    const cRidgeDark = new THREE.Color(pal.ridgeDark);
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
      const nx = norm.getX(i);
      const ny = norm.getY(i);
      const nz = norm.getZ(i);

      const steepness = 1.0 - Math.max(0, ny);
      const sunFacing = nx * 0.55 + nz * 0.45;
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
      } else if (y < 4.5) {
        col.copy(grassMix);
      } else {
        const elevT = Math.min(1, (y - 4.5) / 18.0);
        const shadeMix = Math.min(1, Math.max(0, 0.52 + sunFacing * 0.65 - steepness * 0.35));
        col.copy(cRidgeDark).lerp(cRidgeLight, shadeMix);
        if (elevT < 0.32) {
          col.lerp(grassMix, 1 - elevT / 0.32);
        }
        // Steep rocky cliff faces naturally expose weathered highland stone
        if (steepness > 0.22 && y > 7.0) {
          const rockT = Math.min(0.82, ((steepness - 0.22) / 0.32) * Math.min(1, (y - 7.0) / 8.0));
          col.lerp(cRock, rockT);
        }
        // Subtle sunlit ridge highlights / snow on the very highest alpine crests (never candy-striped!)
        if (y > 22.0 && steepness < 0.42) {
          const crestT = Math.min(0.75, ((y - 22.0) / 11.0) * (1 - steepness * 1.3));
          col.lerp(cPeak, crestT);
        }
      }
      // Lift vertex colors gently (~1.24x) so multiplying by hand-painted terrain texture stays vibrant
      const lift = season === 'winter' ? 1.12 : 1.26;
      colors[i * 3] = Math.min(1, col.r * lift);
      colors[i * 3 + 1] = Math.min(1, col.g * lift);
      colors[i * 3 + 2] = Math.min(1, col.b * lift);
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  }, [geometry, season]);

  const skirtMaterial = useMemo(() => {
    const slopeMap = getGameTexture(
      'mountain_slope',
      Math.round(WORLD_EXTENT_X / 11),
      Math.round(WORLD_EXTENT_Z / 11)
    );
    const sandMap = getGameTexture('riverbank_sand', 1, 1);
    const mat = new THREE.MeshStandardMaterial({
      map: slopeMap,
      vertexColors: true,
      roughness: 0.94,
      metalness: 0.02,
      flatShading: true,
    });
    // Blend sandy riverbank texture near the shoreline (y < 0.35) into mountain_slope on hills & peaks
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uSandMap = { value: sandMap };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying float vSkirtY;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSkirtY = position.y;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D uSandMap;\nvarying float vSkirtY;')
        .replace(
          '#include <map_fragment>',
          `#ifdef USE_MAP
            vec4 slopeSample = texture2D( map, vMapUv );
            vec4 sandSample = texture2D( uSandMap, vMapUv * 1.4 );
            float bankFactor = 1.0 - smoothstep(-0.22, 0.38, vSkirtY);
            vec4 sampledDiffuseColor = mix( slopeSample, sandSample, bankFactor );
            diffuseColor *= sampledDiffuseColor;
          #endif`
        );
    };
    mat.customProgramCacheKey = () => 'valley_skirt_sand_slope';
    return mat;
  }, []);
  useEffect(() => () => skirtMaterial.dispose(), [skirtMaterial]);

  return <mesh geometry={geometry} material={skirtMaterial} receiveShadow raycast={() => null} />;
};

/**
 * Stylized Cozy Highland River Water Shader:
 * - Vibrant aqua-jade shallows blending to fresh river teal (harmonizes with village greenery)
 * - Smooth directional flowing current ribbons (no grid polka-dots!)
 * - Organic animated shoreline foam hugging both winding riverbanks
 * - Freezes into crystalline pale ice sheet in winter
 */
const WATER_TIME_WRAP = 628.3185307;
const _wDayTint = new THREE.Color('#ffffff');
const _wDuskTint = new THREE.Color('#ffd0a3');
const _wNightTint = new THREE.Color('#415b85');
const _wBloodTint = new THREE.Color('#8c2a36');
const _wReflectDay = new THREE.Color('#c7eeff');
const _wReflectDusk = new THREE.Color('#fdba74');
const _wReflectNight = new THREE.Color('#64748b');
const _wReflectBlood = new THREE.Color('#f87171');
const _wTmpLight = new THREE.Color();
const _wTmpReflect = new THREE.Color();

const StylizedRiverWater: React.FC<{ season: Season }> = ({ season }) => {
  const matRef = useRef<THREE.ShaderMaterial>(null);
  const { scene } = useThree();
  const mapId = useGameStore((s) => s.mapId);
  const { isCompact, isTouch } = useMobileLayout();
  const isMobileGpu = isCompact || isTouch;

  const geometry = useMemo(() => {
    const segX = isMobileGpu ? 64 : 128;
    const segZ = isMobileGpu ? 48 : 96;
    const plane = new THREE.PlaneGeometry(WORLD_EXTENT_X - 4, WORLD_EXTENT_Z - 4, segX, segZ);
    plane.rotateX(-Math.PI / 2);
    const geo = plane.toNonIndexed();
    geo.computeVertexNormals();
    return geo;
  }, [isMobileGpu]);

  useEffect(() => () => geometry.dispose(), [geometry]);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uFrozen: { value: 0 },
      uHasTrib: { value: mapId === 'twin_banks' ? 1 : 0 },
      uDeepColor: { value: new THREE.Color('#1a6f8f') },
      uMidColor: { value: new THREE.Color('#2b96ad') },
      uShallowColor: { value: new THREE.Color('#5ad3c9') },
      uFoamColor: { value: new THREE.Color('#f0fbff') },
      uIceColor: { value: new THREE.Color('#d2e8f7') },
      uLightTint: { value: new THREE.Color('#ffffff') },
      uSkyReflect: { value: new THREE.Color('#c7eeff') },
      uFogColor: { value: new THREE.Color('#cbd5e1') },
      uFogNear: { value: 78 },
      uFogFar: { value: 225 },
    }),
    []
  );

  useEffect(() => {
    if (matRef.current) {
      matRef.current.uniforms.uHasTrib.value = mapId === 'twin_banks' ? 1 : 0;
    }
  }, [mapId]);

  useFrame((_, delta) => {
    const mat = matRef.current;
    if (!mat) return;
    const state = useGameStore.getState();
    const speed = state.gameSpeed;
    const targetFrozen = season === 'winter' ? 1 : 0;
    mat.uniforms.uFrozen.value += (targetFrozen - mat.uniforms.uFrozen.value) * Math.min(1, delta * 3);
    if (speed > 0) {
      mat.uniforms.uTime.value =
        (mat.uniforms.uTime.value +
          delta * Math.max(0.6, speed * 0.9) * (1 - mat.uniforms.uFrozen.value * 0.96)) %
        WATER_TIME_WRAP;
    }

    // Sync water lighting, Fresnel sky glint & distance fog with day/dusk/night/Blood Moon
    const timeOfDay = seasonManager.getLiveTimeOfDay();
    const angle = (timeOfDay - 0.25) * Math.PI * 2;
    const sunHeight = Math.sin(angle);
    const dayW = THREE.MathUtils.clamp((sunHeight + 0.12) / 0.52, 0, 1);
    const duskW = THREE.MathUtils.clamp(1 - Math.abs(sunHeight - 0.08) / 0.28, 0, 1);
    const isBlood = state.activeNightEvent === 'blood_moon';

    _wTmpLight.copy(isBlood ? _wBloodTint : _wNightTint).lerp(_wDayTint, dayW);
    _wTmpReflect.copy(isBlood ? _wReflectBlood : _wReflectNight).lerp(_wReflectDay, dayW);
    if (duskW > 0.05 && !isBlood) {
      _wTmpLight.lerp(_wDuskTint, duskW * 0.42);
      _wTmpReflect.lerp(_wReflectDusk, duskW * 0.65);
    }
    mat.uniforms.uLightTint.value.copy(_wTmpLight);
    mat.uniforms.uSkyReflect.value.copy(_wTmpReflect);
    if (scene.fog instanceof THREE.Fog) {
      mat.uniforms.uFogColor.value.copy(scene.fog.color);
      mat.uniforms.uFogNear.value = scene.fog.near;
      mat.uniforms.uFogFar.value = scene.fog.far;
    }
  });

  const mainCenter = (HALF_H + 14.5).toFixed(1);
  const halfHStr = HALF_H.toFixed(1);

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
          varying vec3 vViewDir;
          varying float vFogDepth;

          void main() {
            vec3 p = position;
            float w1 = sin(p.x * 0.28 + p.z * 0.14 - uTime * 1.3) * 0.06;
            float w2 = cos(p.z * 0.26 - p.x * 0.12 - uTime * 1.0) * 0.05;
            float wave = (w1 + w2) * (1.0 - uFrozen);
            p.y += wave;
            vWave = wave;
            vWorldXZ = p.xz;
            vec4 worldPos = modelMatrix * vec4(p, 1.0);
            vViewDir = cameraPosition - worldPos.xyz;
            vec4 mvPos = viewMatrix * worldPos;
            vFogDepth = -mvPos.z;
            gl_Position = projectionMatrix * mvPos;
          }
        `}
        fragmentShader={`
          uniform float uTime;
          uniform float uFrozen;
          uniform float uHasTrib;
          uniform vec3 uDeepColor;
          uniform vec3 uMidColor;
          uniform vec3 uShallowColor;
          uniform vec3 uFoamColor;
          uniform vec3 uIceColor;
          uniform vec3 uLightTint;
          uniform vec3 uSkyReflect;
          uniform vec3 uFogColor;
          uniform float uFogNear;
          uniform float uFogFar;
          varying float vWave;
          varying vec2 vWorldXZ;
          varying vec3 vViewDir;
          varying float vFogDepth;

          void main() {
            // 1. Wide South Main River flowing West↔East across both Map 1 & Map 2
            float cS = ${mainCenter} + sin(vWorldXZ.x * 0.032) * 4.2;
            float halfW = 17.5;
            float dS = clamp(1.0 - abs(vWorldXZ.y - cS) / halfW, 0.0, 1.0);

            // 2. Inner dividing tributary from Northern waterfall + flared confluence estuary (exact match to maps.ts!)
            float dTrib = 0.0;
            if (uHasTrib > 0.5 && vWorldXZ.y > -${halfHStr} - 6.0 && vWorldXZ.y < ${halfHStr} + 20.0) {
              float cz = clamp(vWorldXZ.y, -${halfHStr}, ${halfHStr});
              float gz = cz + ${halfHStr} - 0.5;
              float tribCX = sin(gz * 0.115 + 0.4) * 1.9 + cos(gz * 0.055) * 0.65;
              float mouthT = smoothstep(${halfHStr} - 7.0, ${halfHStr} + 9.0, vWorldXZ.y);
              float tribHW = (1.95 + 0.25 * sin(gz * 0.09 - 0.4) + 0.35) + mouthT * mouthT * 5.6 + 0.85;
              float rawT = clamp(1.0 - abs(vWorldXZ.x - tribCX) / tribHW, 0.0, 1.0);
              float northCap = smoothstep(-${halfHStr} - 5.5, -${halfHStr} - 1.5, vWorldXZ.y);
              float southCap = 1.0 - smoothstep(${halfHStr} + 8.0, ${halfHStr} + 18.0, vWorldXZ.y);
              dTrib = rawT * northCap * southCap;
            }

            // Smooth union of tributary & South main river — ONE seamless body of water!
            float channelDepth = max(dS, dTrib * 0.88);
            float confluence = smoothstep(0.08, 0.55, dTrib) * smoothstep(0.08, 0.55, dS);

            vec3 water = mix(uShallowColor, uMidColor, smoothstep(0.16, 0.48, channelDepth));
            water = mix(water, uDeepColor, smoothstep(0.48, 0.90, channelDepth));

            float crestT = smoothstep(-0.08, 0.10, vWave);
            water = mix(water, uShallowColor, crestT * 0.18);

            float shoreWobble = sin(vWorldXZ.x * 0.48 + uTime * 1.5) * 0.024
                              + cos(vWorldXZ.y * 0.42 - uTime * 1.3) * 0.024;
            float shoreFoam = 1.0 - smoothstep(0.18, 0.32, channelDepth + shoreWobble);
            float innerRipple = smoothstep(0.32, 0.36, channelDepth + shoreWobble * 1.3)
                              * (1.0 - smoothstep(0.36, 0.42, channelDepth + shoreWobble * 1.3));

            // Flow-vector blended current ribbons: Southward (+z) in tributary, Eastward (+x) in South main river!
            float tribDominance = smoothstep(0.0, 0.45, dTrib - dS * 0.65);
            float along = mix(vWorldXZ.x, vWorldXZ.y, tribDominance);
            float across = mix(vWorldXZ.y, vWorldXZ.x, tribDominance);
            float warp = sin(along * 0.16 - uTime * 1.05) * mix(1.8, 0.75, tribDominance);
            float ribbon1 = sin((across + warp) * mix(1.35, 1.9, tribDominance)) * 0.5 + 0.5;
            float ribbonMask = sin(along * 0.22 - uTime * 1.85 + across * 0.28) * 0.5 + 0.5;
            float flowRibbon = smoothstep(0.84, 0.97, ribbon1 * ribbonMask)
                             * smoothstep(0.28, 0.68, channelDepth) * 0.34;

            float eddy = sin(vWorldXZ.x * 1.1 + sin(vWorldXZ.y * 0.7 - uTime * 1.8) * 1.4) * 0.5 + 0.5;
            float eddyMask = sin(vWorldXZ.y * 0.9 - uTime * 2.1) * 0.5 + 0.5;
            float confluenceFoam = confluence * smoothstep(0.68, 0.92, eddy * eddyMask) * 0.42;

            float totalFoam = clamp(shoreFoam * 0.76 + innerRipple * 0.30 + flowRibbon + confluenceFoam, 0.0, 0.86);
            water = mix(water, uFoamColor, totalFoam);

            float frost = smoothstep(0.86, 0.98, abs(sin(vWorldXZ.x * 0.28 + vWorldXZ.y * 0.22)));
            vec3 ice = mix(uIceColor, vec3(0.96, 0.99, 1.0), frost * 0.42 + shoreFoam * 0.35);
            vec3 col = mix(water, ice, uFrozen);

            // Fresnel grazing sky reflection glint (normalized interpolated viewDir in world space)
            vec3 viewDir = normalize(vViewDir);
            vec3 rippleN = normalize(vec3(
              cos(vWorldXZ.x * 0.28 + uTime * 1.2) * 0.06 * (1.0 - uFrozen),
              1.0,
              sin(vWorldXZ.y * 0.26 - uTime * 1.0) * 0.06 * (1.0 - uFrozen)
            ));
            float fresnel = pow(1.0 - clamp(dot(rippleN, viewDir), 0.0, 1.0), 3.0);
            col = col * uLightTint + uSkyReflect * fresnel * (0.28 + 0.14 * (1.0 - uFrozen));

            // Distance fog blend matching scene.fog
            float fogFactor = smoothstep(uFogNear, uFogFar, vFogDepth);
            col = mix(col, uFogColor, fogFactor);
            float alpha = mix(0.92, 0.97, uFrozen);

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

    // 1. Continuous 3-sided Domain-Warped Mountain Horseshoe (West, North, East)
    const wfX = innerRiverCenterWorldX(-HALF_H);
    const wfZ = -HALF_H - 4.8;
    const ironPortalX = MAP2_IRON_MINESHAFT_GRID[0] - HALF_W + 1;
    const ironPortalZ = -HALF_H;
    const coalPortalX = HALF_W;
    const coalPortalZ = MAP2_COAL_MINESHAFT_GRID[1] - HALF_H + 1;
    const nearMinePortal = (px: number, pz: number, r = 6.5) =>
      Math.hypot(px - ironPortalX, pz - ironPortalZ) < r ||
      Math.hypot(px - coalPortalX, pz - coalPortalZ) < r;

    // 2. Stratified Cliff Outcrops framing the 3-sided valley foothills (West, North, East)
    const cliffAnchors: Array<[number, number, number]> = [
      [-HALF_W - 10, -HALF_H - 8, 1.15],
      [-HALF_W + 18, -HALF_H - 10, 1.10],
      [HALF_W - 18, -HALF_H - 10, 1.10],
      [HALF_W + 10, -HALF_H - 8, 1.15],
      [-HALF_W - 10, -8, 1.15],
      [-HALF_W - 9, 12, 1.10],
      [HALF_W + 10, -8, 1.15],
      [HALF_W + 9, 12, 1.10],
      [-28, HALF_H + 34, 1.10],
      [28, HALF_H + 34, 1.10],
    ];
    cliffAnchors.forEach(([cx, cz, sc]) => {
      if (Math.hypot(cx - wfX, cz - wfZ) < 22) return;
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

    // 3. Seamless Valley-Border Forest Belt wrapping West, North, and East outside [-HALF_W..HALF_W] x [-HALF_H..HALF_H]
    for (let i = 0; i < 760 && pList.length + oList.length < 280; i++) {
      const x = (rand() - 0.5) * (HALF_W + 14) * 2;
      const z = (rand() - 0.5) * (HALF_H + 14) * 2;
      const insidePlayable = Math.abs(x) < HALF_W + 0.6 && Math.abs(z) < HALF_H + 0.6;
      if (insidePlayable) continue;
      if (Math.hypot(x - wfX, z - wfZ) < 10 || nearMinePortal(x, z, 6.0)) continue;
      const y = valleyHeight(x, z);
      if (y < 0.05 || y > 10.5) continue;
      const s = 0.92 + rand() * 0.38;
      const tr: InstanceTransform = {
        x,
        y: y - 0.12,
        z,
        sx: s,
        sy: s * (0.92 + rand() * 0.2),
        sz: s,
        rotY: rand() * Math.PI * 2,
      };
      if (rand() < 0.48) oList.push(tr);
      else pList.push(tr);
    }

    // 4. Mid & Outer 3-Sided Mountain Foothill + Far South Bank Mixed Forest
    for (let i = 0; i < 1800 && pList.length + oList.length < 860; i++) {
      const x = (rand() - 0.5) * (HALF_W + 72) * 2;
      const z = (rand() - 0.5) * (HALF_H + 68) * 2;
      if (Math.abs(x) < HALF_W + 10 && Math.abs(z) < HALF_H + 10) continue;
      if (Math.hypot(x - wfX, z - wfZ) < 12 || nearMinePortal(x, z, 7.5)) continue;
      const y = valleyHeight(x, z);
      if (y < 0.08 || y > 18.0) continue;
      const distOut = Math.max(Math.abs(x) - HALF_W, Math.abs(z) - HALF_H);
      const distBoost = Math.min(0.45, Math.max(0, (distOut - 10) / 70));
      const s = 1.0 + rand() * 0.48 + distBoost;
      const tr: InstanceTransform = {
        x,
        y: y - 0.16,
        z,
        sx: s,
        sy: s * (0.92 + rand() * 0.24),
        sz: s,
        rotY: rand() * Math.PI * 2,
      };
      if (y < 4.5 && rand() < 0.42) oList.push(tr);
      else pList.push(tr);
    }

    // 5. Lush Wild Shrubs along valley border & South riverbank grass line
    for (let i = 0; i < 820 && buList.length < 240; i++) {
      const x = (rand() - 0.5) * (HALF_W + 32) * 2;
      const z = (rand() - 0.5) * (HALF_H + 36) * 2;
      if (Math.abs(x) < HALF_W + 0.2 && Math.abs(z) < HALF_H + 0.2) continue;
      const y = valleyHeight(x, z);
      if (y < -0.15 || y > 5.5) continue;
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

    // 6. Riverbank Boulders along the full South Main River shoreline
    for (let i = 0; i < 520 && boList.length < 110; i++) {
      const x = (rand() - 0.5) * (HALF_W + 40) * 2;
      const z = HALF_H + (rand() - 0.1) * 44;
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

    // 7. Riverbank Reeds & Cattails hugging the South river shallow water line
    for (let i = 0; i < 720 && rList.length < 190; i++) {
      const x = (rand() - 0.5) * (HALF_W + 38) * 2;
      const z = HALF_H + (rand() - 0.05) * 42;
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

    // 8. Mossy Fallen Driftwood Logs along sandy South riverbanks & forest edges
    for (let i = 0; i < 260 && lList.length < 34; i++) {
      const x = (rand() - 0.5) * (HALF_W + 30) * 2;
      const z = HALF_H + (rand() - 0.05) * 38;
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
    const [pierWx] = pier
      ? gridManager.gridToWorldCenter(pier.gridX, pier.gridZ, pier.size[0], pier.size[1])
      : [-22, HALF_H - 1];
    const bob = Math.sin(clock.getElapsedTime() * 2.4) * 0.06;

    // Trader boat always sails along the wide South Main River (West → Pier → East)
    const dockX = pierWx;
    const x =
      boatProgress <= 1
        ? THREE.MathUtils.lerp(-HALF_W - 22, dockX, boatProgress)
        : THREE.MathUtils.lerp(dockX, HALF_W + 22, boatProgress - 1);
    const z = riverCenterS(x) - 4.2;
    groupRef.current.position.set(x, WATER_LEVEL + 0.14 + bob, z);
    groupRef.current.rotation.set(
      Math.sin(clock.getElapsedTime() * 1.9) * 0.03,
      Math.PI / 2,
      Math.cos(clock.getElapsedTime() * 1.7) * 0.03
    );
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
