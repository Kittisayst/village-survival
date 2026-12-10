import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { BuildingEntity, BuildingType, Season } from '../../types/game.types';
import { gridManager } from '../../engine/GridManager';
import { getGameTexture } from '../../utils/textures';

type ApronKind = 'earth' | 'stone' | 'soil' | 'site';

const STONE_APRON_TYPES = new Set<BuildingType>([
  'town_hall',
  'barracks',
  'watchtower',
  'gear_store',
  'toolsmith',
  'quarry',
  'iron_mine',
  'coal_mine',
  'ancient_altar',
]);

const SKIP_APRON_TYPES = new Set<BuildingType>(['bridge', 'fishing_hut', 'pier']);

/** Deterministic PRNG for consistent organic edges & corner stone placement. */
function hash2d(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function smoothNoise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2d(ix, iy);
  const b = hash2d(ix + 1, iy);
  const c = hash2d(ix, iy + 1);
  const d = hash2d(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm(x: number, y: number): number {
  return (
    smoothNoise(x, y) * 0.55 +
    smoothNoise(x * 2.13 + 7.4, y * 2.13 - 3.1) * 0.3 +
    smoothNoise(x * 4.31 - 2.2, y * 4.31 + 5.7) * 0.15
  );
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

/**
 * Rounded-box SDF in normalized [-1, 1] space with organic noise feathering
 * so building ground yards dissolve naturally into meadow grass.
 */
function makeFeatheredAlphaTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const img = ctx.createImageData(size, size);
    const data = img.data;
    const halfBox = 0.62;
    const cornerR = 0.22;

    for (let py = 0; py < size; py++) {
      const ny = (py / (size - 1)) * 2 - 1;
      for (let px = 0; px < size; px++) {
        const nx = (px / (size - 1)) * 2 - 1;
        const qx = Math.abs(nx) - (halfBox - cornerR);
        const qy = Math.abs(ny) - (halfBox - cornerR);
        const dist =
          Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - cornerR;

        // Multi-frequency organic edge warp + speckled meadow-edge breakup
        const edgeWarp = (fbm(nx * 3.4 + 11.2, ny * 3.4 + 4.8) - 0.5) * 0.24;
        const microSpeckle = (fbm(nx * 11.5 - 3.7, ny * 11.5 + 8.1) - 0.5) * 0.1;
        const d = dist + edgeWarp + microSpeckle;

        // Soft outer feather from 0.0 -> 0.34, full opacity inside core
        let alpha = 1 - smoothstep(-0.02, 0.34, d);
        // Subtle organic variation near outer skirt so dirt blends with grass blades
        const rim = smoothstep(-0.06, 0.22, d);
        alpha *= 1 - rim * (0.12 + 0.18 * fbm(nx * 9.0, ny * 9.0));
        alpha = Math.max(0, Math.min(1, alpha));

        const v = Math.round(alpha * 255);
        const idx = (py * size + px) * 4;
        data[idx] = v;
        data[idx + 1] = v;
        data[idx + 2] = v;
        data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/** Soft dark contact Ambient Occlusion pad that anchors building walls to the ground. */
function makeContactAoTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const img = ctx.createImageData(size, size);
    const data = img.data;
    const halfBox = 0.68;
    const cornerR = 0.16;

    for (let py = 0; py < size; py++) {
      const ny = (py / (size - 1)) * 2 - 1;
      for (let px = 0; px < size; px++) {
        const nx = (px / (size - 1)) * 2 - 1;
        const qx = Math.abs(nx) - (halfBox - cornerR);
        const qy = Math.abs(ny) - (halfBox - cornerR);
        const dist =
          Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - cornerR;

        const a = 1 - smoothstep(-0.14, 0.28, dist);
        const idx = (py * size + px) * 4;
        data[idx] = 12;
        data[idx + 1] = 16;
        data[idx + 2] = 10;
        data[idx + 3] = Math.round(a * a * 125);
      }
    }
    ctx.putImageData(img, 0, 0);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

// Shared static geometry & procedural textures (created lazily once on first render)
const UNIT_PLANE_GEO = new THREE.PlaneGeometry(1, 1);

let cachedAlphaMap: THREE.CanvasTexture | null = null;
let cachedAoMat: THREE.MeshBasicMaterial | null = null;
let cachedApronMats: Record<ApronKind, THREE.MeshStandardMaterial> | null = null;

const SEASON_APRON_TINTS: Record<Season, Record<ApronKind, string>> = {
  spring: {
    earth: '#cbb18b',
    stone: '#c7c5bc',
    soil: '#9e7d54',
    site: '#a6875e',
  },
  summer: {
    earth: '#c4a982',
    stone: '#c4c2b8',
    soil: '#94744c',
    site: '#9e8058',
  },
  autumn: {
    earth: '#b89464',
    stone: '#bbb2a2',
    soil: '#8d6c45',
    site: '#96764c',
  },
  winter: {
    earth: '#c9d3de',
    stone: '#d4dfe9',
    soil: '#cbd5e1',
    site: '#b8c4d0',
  },
};

function getSharedApronResources() {
  if (!cachedAlphaMap) {
    cachedAlphaMap = makeFeatheredAlphaTexture();
  }
  if (!cachedAoMat) {
    cachedAoMat = new THREE.MeshBasicMaterial({
      map: makeContactAoTexture(),
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
  }
  if (!cachedApronMats) {
    const dirtTex = getGameTexture('road_dirt', 1.6, 1.6);
    const stoneTex = getGameTexture('road_stone', 1.8, 1.8);
    const soilTex = getGameTexture('farm_soil', 1.5, 1.5);
    const makeMat = (map: THREE.Texture, opacity: number) =>
      new THREE.MeshStandardMaterial({
        map,
        alphaMap: cachedAlphaMap!,
        transparent: true,
        opacity,
        roughness: 0.96,
        metalness: 0.0,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      });
    cachedApronMats = {
      earth: makeMat(dirtTex, 0.84),
      stone: makeMat(stoneTex, 0.86),
      soil: makeMat(soilTex, 0.82),
      site: makeMat(dirtTex, 0.88),
    };
  }
  return { aoMat: cachedAoMat, apronMats: cachedApronMats };
}

/** Syncs shared ground-apron seasonal colors once per season change (zero per-building cost). */
export const BuildingApronSeasonSync: React.FC<{ season: Season }> = ({ season }) => {
  useLayoutEffect(() => {
    const { apronMats, aoMat } = getSharedApronResources();
    const palette = SEASON_APRON_TINTS[season];
    apronMats.earth.color.set(palette.earth);
    apronMats.stone.color.set(palette.stone);
    apronMats.soil.color.set(palette.soil);
    apronMats.site.color.set(palette.site);
    aoMat.opacity = season === 'winter' ? 0.65 : 0.92;
  }, [season]);
  return null;
};

function apronKindFor(building: BuildingEntity): ApronKind {
  if (!building.isConstructed && building.type !== 'campfire') return 'site';
  if (building.type === 'farm') return 'soil';
  if (
    STONE_APRON_TYPES.has(building.type) ||
    ((building.type === 'wall' || building.type === 'gate') && building.level >= 2)
  ) {
    return 'stone';
  }
  return 'earth';
}

/** Organic feathered ground apron + soft contact AO shadow rendered directly under a land building. */
export const BuildingGroundApron: React.FC<{
  building: BuildingEntity;
}> = React.memo(({ building }) => {
  if (SKIP_APRON_TYPES.has(building.type)) return null;

  const { aoMat, apronMats } = getSharedApronResources();
  const [w, d] = building.size;
  const kind = apronKindFor(building);

  const isWallOrGate = building.type === 'wall' || building.type === 'gate';
  const isFarm = building.type === 'farm';
  const isCampfire = building.type === 'campfire';

  // Compact natural spread: +0.55 tiles per side on regular buildings, tighter on walls & farms
  const pad = isWallOrGate ? 0.24 : isFarm ? 0.42 : isCampfire ? 0.48 : 0.55;
  const apronW = w + pad * 2;
  const apronD = d + pad * 2;

  // Deterministic 90°/180° flip so adjacent identical buildings don't mirror the exact same noise silhouette
  const rotStep = ((building.gridX * 3 + building.gridZ * 7) & 3) * (Math.PI / 2);
  const swapRot = rotStep === Math.PI / 2 || rotStep === (3 * Math.PI) / 2;
  const planeX = swapRot ? apronD : apronW;
  const planeY = swapRot ? apronW : apronD;

  // Contact AO hugs the true wall footprint (skipped on flat farms & unbuilt sites)
  const showAo =
    building.isConstructed && !isFarm && building.type !== 'campfire';
  const aoW = isWallOrGate ? w + 0.28 : w + 0.36;
  const aoD = isWallOrGate ? d + 0.28 : d + 0.36;

  return (
    <group raycast={() => null}>
      <mesh
        geometry={UNIT_PLANE_GEO}
        material={apronMats[kind]}
        position={[0, 0.014, 0]}
        rotation={[-Math.PI / 2, 0, rotStep]}
        scale={[planeX, planeY, 1]}
        receiveShadow
      />
      {showAo && (
        <mesh
          geometry={UNIT_PLANE_GEO}
          material={aoMat}
          position={[0, 0.019, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          scale={[aoW, aoD, 1]}
        />
      )}
    </group>
  );
});

/** Crossed 3-blade grass tuft geometry matching Terrain's MeadowTufts silhouette. */
function makeEdgeTuftGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const blades = [
    { ang: 0, h: 0.22, w: 0.044, lean: 0.05 },
    { ang: 2.09, h: 0.18, w: 0.04, lean: 0.055 },
    { ang: 4.18, h: 0.2, w: 0.04, lean: 0.048 },
  ];
  for (const b of blades) {
    const ca = Math.cos(b.ang);
    const sa = Math.sin(b.ang);
    const x0 = -ca * b.w;
    const z0 = -sa * b.w;
    const x1 = ca * b.w;
    const z1 = sa * b.w;
    const xt = -sa * b.lean;
    const zt = ca * b.lean;
    positions.push(x0, 0, z0, x1, 0, z1, xt, b.h, zt);
    normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
    positions.push(x1, 0, z1, x0, 0, z0, xt, b.h, zt);
    normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  return geo;
}

const EDGE_TUFT_COLORS: Record<Season, [string, string]> = {
  spring: ['#2f5214', '#5c8f29'],
  summer: ['#2d5010', '#639625'],
  autumn: ['#664316', '#b07b2c'],
  winter: ['#b8c7d8', '#e6eef7'],
};

const EDGE_STONE_COLORS: Record<Season, [string, string]> = {
  spring: ['#78756e', '#9c9689'],
  summer: ['#75726b', '#969084'],
  autumn: ['#7c7264', '#9a8c76'],
  winter: ['#aeb9c5', '#d5dee8'],
};

const MAX_EDGE_TUFTS = 520;
const MAX_EDGE_STONES = 320;

/**
 * Instanced perimeter grass tufts & tiny corner footing stones tucked snugly around
 * building foundations to break up straight seams (only 2 draw calls for the whole village).
 */
export const BuildingEdgeDetails: React.FC<{
  buildings: BuildingEntity[];
  roads: Record<string, string>;
  season: Season;
}> = React.memo(({ buildings, roads, season }) => {
  const tuftRef = useRef<THREE.InstancedMesh>(null);
  const stoneRef = useRef<THREE.InstancedMesh>(null);

  const tuftGeo = useMemo(() => makeEdgeTuftGeometry(), []);
  const stoneGeo = useMemo(() => new THREE.DodecahedronGeometry(0.115, 0), []);
  useEffect(
    () => () => {
      tuftGeo.dispose();
      stoneGeo.dispose();
    },
    [tuftGeo, stoneGeo]
  );

  // Compact structural signature so HP changes / ore stock ticks don't recompute edge props
  const layoutSig = useMemo(
    () =>
      buildings
        .map((b) => `${b.id}:${b.gridX},${b.gridZ},${b.size[0]}x${b.size[1]},${b.isConstructed ? 1 : 0}`)
        .join('|'),
    [buildings]
  );

  const { tufts, stones } = useMemo(() => {
    const tList: Array<{ x: number; z: number; rot: number; s: number; shade: number }> = [];
    const sList: Array<{ x: number; z: number; rot: number; sx: number; sy: number; sz: number; shade: number }> = [];

    // Fast lookup of cells inside any building footprint so corner props never poke into neighbors
    const insideBuilding = new Set<number>();
    for (const b of buildings) {
      for (let dz = 0; dz < b.size[1]; dz++) {
        for (let dx = 0; dx < b.size[0]; dx++) {
          insideBuilding.add((b.gridZ + dz) * gridManager.width + (b.gridX + dx));
        }
      }
    }

    const canPlaceEdgeProp = (wx: number, wz: number, selfId: string): boolean => {
      const [gx, gz] = gridManager.worldToGrid(wx, wz);
      if (gridManager.isWaterCell(gx, gz)) return false;
      if (roads[`${gx},${gz}`]) return false;
      // Avoid poking into a DIFFERENT building's solid interior
      if (insideBuilding.has(gz * gridManager.width + gx)) {
        const cell = gridManager.getCell(gx, gz);
        if (cell?.occupantType === 'building' && cell.occupantId !== selfId) return false;
      }
      return true;
    };

    for (const b of buildings) {
      if (!b.isConstructed || SKIP_APRON_TYPES.has(b.type) || b.type === 'farm') continue;

      const [w, d] = b.size;
      const [cx, cz] = gridManager.gridToWorldCenter(b.gridX, b.gridZ, w, d);
      const halfW = w / 2;
      const halfD = d / 2;
      const isSmall = w === 1 && d === 1;

      // Perimeter anchor spots (4 corners + mid-edges for 2x2 / 3x3 buildings)
      const anchors: Array<[number, number]> = isSmall
        ? [
            [-halfW + 0.04, -halfD + 0.04],
            [halfW - 0.04, -halfD + 0.04],
            [-halfW + 0.04, halfD - 0.04],
            [halfW - 0.04, halfD - 0.04],
          ]
        : [
            [-halfW - 0.06, -halfD - 0.05],
            [halfW + 0.06, -halfD - 0.05],
            [-halfW - 0.06, halfD + 0.05],
            [halfW + 0.06, halfD + 0.05],
            [0, -halfD - 0.08],
            [-halfW - 0.08, 0],
            [halfW + 0.08, 0],
            // Leave front doorway (0, +halfD) open so villagers walk cleanly out the door!
            [-halfW * 0.55, halfD + 0.07],
            [halfW * 0.55, halfD + 0.07],
          ];

      for (let i = 0; i < anchors.length; i++) {
        const seedA = hash2d(b.gridX * 13 + i * 7.1, b.gridZ * 17 + i * 3.7);
        const seedB = hash2d(b.gridX * 5.3 + i * 11.9, b.gridZ * 23 + i * 2.3);
        const seedC = hash2d(b.gridX * 19.1 + i * 4.3, b.gridZ * 9.7 + i * 13.1);

        // Walls get sparser edge accents (keep wall lines crisp); larger buildings get lush corner clusters
        if (isSmall && seedA > 0.45) continue;

        const [ox, oz] = anchors[i];
        const jx = (seedB - 0.5) * 0.22;
        const jz = (seedC - 0.5) * 0.22;
        const px = cx + ox + jx;
        const pz = cz + oz + jz;

        if (!canPlaceEdgeProp(px, pz, b.id)) continue;

        if (tList.length < MAX_EDGE_TUFTS && seedA < 0.78) {
          tList.push({
            x: px,
            z: pz,
            rot: seedB * Math.PI * 2,
            s: 0.8 + seedC * 0.65,
            shade: seedA,
          });
        }

        // Tuck small corner stones at selected corners (especially stone/fortified/house bases)
        const stoneChance = STONE_APRON_TYPES.has(b.type) || b.type === 'wall' || b.type === 'gate' ? 0.55 : 0.36;
        if (sList.length < MAX_EDGE_STONES && i < 4 && seedB < stoneChance) {
          const sx = cx + ox * 0.94 + (seedC - 0.5) * 0.14;
          const sz = cz + oz * 0.94 + (seedA - 0.5) * 0.14;
          if (canPlaceEdgeProp(sx, sz, b.id)) {
            sList.push({
              x: sx,
              z: sz,
              rot: seedA * Math.PI * 2,
              sx: 0.75 + seedB * 0.65,
              sy: 0.42 + seedC * 0.26,
              sz: 0.72 + seedA * 0.6,
              shade: seedC,
            });
          }
        }
      }
    }

    return { tufts: tList, stones: sList };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layoutSig, roads]);

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();

    if (tuftRef.current) {
      const [hexA, hexB] = EDGE_TUFT_COLORS[season];
      const cA = new THREE.Color(hexA);
      const cB = new THREE.Color(hexB);
      const count = season === 'winter' ? Math.floor(tufts.length * 0.3) : tufts.length;
      for (let i = 0; i < count; i++) {
        const t = tufts[i];
        dummy.position.set(t.x, 0, t.z);
        dummy.rotation.set(0, t.rot, 0);
        dummy.scale.set(t.s, season === 'winter' ? t.s * 0.55 : t.s, t.s);
        dummy.updateMatrix();
        tuftRef.current.setMatrixAt(i, dummy.matrix);
        col.copy(cA).lerp(cB, t.shade);
        tuftRef.current.setColorAt(i, col);
      }
      tuftRef.current.count = count;
      tuftRef.current.instanceMatrix.needsUpdate = true;
      if (tuftRef.current.instanceColor) tuftRef.current.instanceColor.needsUpdate = true;
    }

    if (stoneRef.current) {
      const [hexA, hexB] = EDGE_STONE_COLORS[season];
      const cA = new THREE.Color(hexA);
      const cB = new THREE.Color(hexB);
      for (let i = 0; i < stones.length; i++) {
        const s = stones[i];
        dummy.position.set(s.x, 0.035 * s.sy, s.z);
        dummy.rotation.set(0.12, s.rot, 0.08);
        dummy.scale.set(s.sx, s.sy, s.sz);
        dummy.updateMatrix();
        stoneRef.current.setMatrixAt(i, dummy.matrix);
        col.copy(cA).lerp(cB, s.shade);
        stoneRef.current.setColorAt(i, col);
      }
      stoneRef.current.count = stones.length;
      stoneRef.current.instanceMatrix.needsUpdate = true;
      if (stoneRef.current.instanceColor) stoneRef.current.instanceColor.needsUpdate = true;
    }
  }, [tufts, stones, season]);

  return (
    <group raycast={() => null}>
      <instancedMesh
        ref={tuftRef}
        args={[tuftGeo, undefined, MAX_EDGE_TUFTS]}
        receiveShadow
        raycast={() => null}
      >
        <meshStandardMaterial roughness={0.92} metalness={0.0} />
      </instancedMesh>
      <instancedMesh
        ref={stoneRef}
        args={[stoneGeo, undefined, MAX_EDGE_STONES]}
        castShadow
        receiveShadow
        raycast={() => null}
      >
        <meshStandardMaterial roughness={0.88} metalness={0.05} flatShading />
      </instancedMesh>
    </group>
  );
});
