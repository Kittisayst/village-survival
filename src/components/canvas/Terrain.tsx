import React, { Suspense, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { GRID_HEIGHT, GRID_WIDTH, gridManager } from '../../engine/GridManager';
import {
  innerRiverCenterWorldX,
  innerRiverGroundY,
  innerRiverHalfWidthWorld,
  WATER_LEVEL,
} from '../../data/maps';
import { MountainWaterfall } from './MountainWaterfall';
import { useUIStore } from '../../store/useUIStore';
import { useGameStore } from '../../store/useGameStore';
import { BUILDINGS_CONFIG } from '../../data/buildingsConfig';
import {
  MINING_PROXIMITY_RADIUS,
  REQUIRED_DEPOSIT_FOR_BUILDING,
} from '../../data/deposits';
import { Season } from '../../types/game.types';
import { buildingUrl, modelUrl, useModelClone } from './GltfModel';
import { getGameTexture } from '../../utils/textures';
import { useMobileLayout } from '../../hooks/useMobile';
import { Html, useGLTF } from '@react-three/drei';
import { computeWallLine, confirmPlacement } from '../ui/confirmPlacement';

const SEASON_PALETTES: Record<
  Season,
  { base: string; patchA: string; patchB: string; bladeA: string; bladeB: string; flower: string[] }
> = {
  spring: {
    base: '#4b7321',
    patchA: '#3d611a',
    patchB: '#5f8b2d',
    bladeA: '#365a16',
    bladeB: '#6da134',
    flower: ['#fde047', '#f8fafc', '#f9a8d4'],
  },
  summer: {
    base: '#4d7c1b',
    patchA: '#3b6414',
    patchB: '#639426',
    bladeA: '#355c12',
    bladeB: '#74ab2e',
    flower: ['#facc15', '#ffffff', '#fb923c'],
  },
  autumn: {
    base: '#8c6223',
    patchA: '#704b19',
    patchB: '#a6772e',
    bladeA: '#6b4717',
    bladeB: '#c28b36',
    flower: ['#ea580c', '#d97706', '#b45309'],
  },
  winter: {
    base: '#dde6f0',
    patchA: '#cbd5e1',
    patchB: '#eff6ff',
    bladeA: '#bfccdb',
    bladeB: '#f8fafc',
    flower: ['#e2e8f0'],
  },
};

/** Deterministic pseudo-random helper so terrain tufts & props stay consistent across reloads. */
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Season meadow texture & tint so hand-painted meadow adapts naturally to all 4 seasons. */
const SEASON_MEADOW_MATERIAL: Record<
  Season,
  { key: 'grass_meadow' | 'mountain_slope' | 'riverbank_sand'; tint: string }
> = {
  spring: { key: 'grass_meadow', tint: '#e4f5cf' },
  summer: { key: 'grass_meadow', tint: '#cee8ae' },
  autumn: { key: 'mountain_slope', tint: '#d9a45b' },
  winter: { key: 'riverbank_sand', tint: '#eef5fc' },
};

/** Stylized 3D grass tufts & tiny wildflowers scattered across open meadow tiles (2 draw calls total). */
const MeadowTufts: React.FC<{ season: Season }> = ({ season }) => {
  const mapId = useGameStore((s) => s.mapId);
  const buildings = useGameStore((s) => s.buildings);
  const roads = useGameStore((s) => s.roads);
  const { isCompact, isTouch } = useMobileLayout();
  const isMobileGpu = isCompact || isTouch;
  const maxTufts = isMobileGpu ? 850 : 1500;
  const maxFlowers = isMobileGpu ? 120 : 240;
  const tuftRef = useRef<THREE.InstancedMesh>(null);
  const flowerRef = useRef<THREE.InstancedMesh>(null);

  // Crossed tapered 3-blade grass tuft geometry (low-poly, lush silhouette)
  const tuftGeo = useMemo(() => {
    const positions: number[] = [];
    const normals: number[] = [];
    const blades = [
      { ang: 0, h: 0.24, w: 0.045, lean: 0.05 },
      { ang: 2.09, h: 0.20, w: 0.042, lean: 0.06 },
      { ang: 4.18, h: 0.22, w: 0.042, lean: 0.05 },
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
      // Front face
      positions.push(x0, 0, z0, x1, 0, z1, xt, b.h, zt);
      normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
      // Back face
      positions.push(x1, 0, z1, x0, 0, z0, xt, b.h, zt);
      normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    return geo;
  }, []);

  const flowerGeo = useMemo(() => new THREE.IcosahedronGeometry(0.055, 0), []);
  useEffect(
    () => () => {
      tuftGeo.dispose();
      flowerGeo.dispose();
    },
    [tuftGeo, flowerGeo]
  );

  // Pre-generate deterministic meadow scatter points with O(1) occupied-cell lookup (smooth road painting!)
  const { tufts, flowers } = useMemo(() => {
    const rand = mulberry32(42077);
    const halfW = GRID_WIDTH / 2 - 0.8;
    const halfH = GRID_HEIGHT / 2 - 0.8;

    // Compact world-space footprints so meadow grass grows snugly up to each building's feathered apron
    // (replaces the old 1-tile-wide bald rectangular cutout around every building)
    const footprints = buildings.map((b) => {
      const [bw, bd] = b.size;
      const [cx, cz] = gridManager.gridToWorldCenter(b.gridX, b.gridZ, bw, bd);
      const margin = b.type === 'wall' || b.type === 'gate' ? 0.04 : 0.14;
      return { cx, cz, halfW: bw / 2 + margin, halfD: bd / 2 + margin };
    });

    const isBlocked = (wx: number, wz: number) => {
      for (let i = 0; i < footprints.length; i++) {
        const f = footprints[i];
        const dx = Math.abs(wx - f.cx);
        const dz = Math.abs(wz - f.cz);
        if (dx < f.halfW && dz < f.halfD) {
          // Softly rounded corners let stray meadow tufts nestle near building corners
          const ex = Math.max(0, dx - (f.halfW - 0.25));
          const ez = Math.max(0, dz - (f.halfD - 0.25));
          if (ex * ex + ez * ez < 0.25 * 0.25) return true;
        }
      }
      const [gx, gz] = gridManager.worldToGrid(wx, wz);
      if (roads[`${gx},${gz}`]) return true;
      if (gridManager.isWaterCell(gx, gz) || (mapId === 'twin_banks' && innerRiverGroundY(wx, wz) < -0.15)) {
        return true;
      }
      return false;
    };

    const tList: Array<{ x: number; z: number; rot: number; s: number; shade: number }> = [];
    const totalAttempts = isMobileGpu ? 1300 : 2400;
    for (let i = 0; i < totalAttempts && tList.length < maxTufts; i++) {
      const x = (rand() - 0.5) * halfW * 2;
      const z = (rand() - 0.5) * halfH * 2;
      if (isBlocked(x, z)) continue;
      tList.push({
        x,
        z,
        rot: rand() * Math.PI * 2,
        s: 0.75 + rand() * 0.85,
        shade: rand(),
      });
    }

    const fList: Array<{ x: number; z: number; s: number; idx: number }> = [];
    const flowerAttempts = isMobileGpu ? 180 : 340;
    for (let i = 0; i < flowerAttempts && fList.length < maxFlowers; i++) {
      const x = (rand() - 0.5) * halfW * 2;
      const z = (rand() - 0.5) * halfH * 2;
      if (isBlocked(x, z)) continue;
      fList.push({ x, z, s: 0.7 + rand() * 0.7, idx: i });
    }
    return { tufts: tList, flowers: fList };
  }, [mapId, buildings, roads, isMobileGpu, maxTufts, maxFlowers]);

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    const cA = new THREE.Color(SEASON_PALETTES[season].bladeA);
    const cB = new THREE.Color(SEASON_PALETTES[season].bladeB);
    const col = new THREE.Color();

    if (tuftRef.current) {
      const count = season === 'winter' ? Math.floor(tufts.length * 0.2) : tufts.length;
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

    if (flowerRef.current) {
      const fColors = SEASON_PALETTES[season].flower.map((h) => new THREE.Color(h));
      const count = season === 'winter' ? 0 : flowers.length;
      for (let i = 0; i < count; i++) {
        const f = flowers[i];
        dummy.position.set(f.x, 0.08 * f.s, f.z);
        dummy.rotation.set(0, f.idx, 0);
        dummy.scale.setScalar(f.s);
        dummy.updateMatrix();
        flowerRef.current.setMatrixAt(i, dummy.matrix);
        flowerRef.current.setColorAt(i, fColors[f.idx % fColors.length]);
      }
      flowerRef.current.count = count;
      flowerRef.current.instanceMatrix.needsUpdate = true;
      if (flowerRef.current.instanceColor) flowerRef.current.instanceColor.needsUpdate = true;
    }
  }, [tufts, flowers, season]);

  return (
    <>
      <instancedMesh
        ref={tuftRef}
        args={[tuftGeo, undefined, 1500]}
        receiveShadow
        raycast={() => null}
      >
        <meshStandardMaterial roughness={0.9} metalness={0.0} />
      </instancedMesh>
      <instancedMesh
        ref={flowerRef}
        args={[flowerGeo, undefined, 240]}
        raycast={() => null}
      >
        <meshStandardMaterial roughness={0.75} metalness={0.0} />
      </instancedMesh>
    </>
  );
};

/** Auto-connecting 4-direction 3D roads (textured dirt packed earth & cobblestone stone pavers). */
const RoadLayer: React.FC<{ season: Season }> = ({ season }) => {
  const roads = useGameStore((s) => s.roads);
  const dirtHubRef = useRef<THREE.InstancedMesh>(null);
  const dirtLinkRef = useRef<THREE.InstancedMesh>(null);
  const stoneHubRef = useRef<THREE.InstancedMesh>(null);
  const stoneLinkRef = useRef<THREE.InstancedMesh>(null);
  const paverRef = useRef<THREE.InstancedMesh>(null);

  const hubGeo = useMemo(() => new THREE.CylinderGeometry(0.42, 0.45, 0.024, 8), []);
  const linkGeo = useMemo(() => new THREE.BoxGeometry(0.68, 0.022, 0.56), []);
  const paverGeo = useMemo(() => new THREE.BoxGeometry(0.28, 0.032, 0.24), []);
  useEffect(
    () => () => {
      hubGeo.dispose();
      linkGeo.dispose();
      paverGeo.dispose();
    },
    [hubGeo, linkGeo, paverGeo]
  );

  const dirtTex = useMemo(() => getGameTexture('road_dirt', 1, 1), []);
  const stoneTex = useMemo(() => getGameTexture('road_stone', 1, 1), []);
  const paverTex = useMemo(() => getGameTexture('road_stone', 0.45, 0.45), []);

  const entries = useMemo(
    () =>
      Object.entries(roads).map(([key, type]) => {
        const [gx, gz] = key.split(',').map(Number);
        return { gx, gz, type };
      }),
    [roads]
  );

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    const dirtColor = new THREE.Color(season === 'winter' ? '#d8d2cb' : '#f2e5d5');
    const stoneBase = new THREE.Color(season === 'winter' ? '#dfe8f2' : '#eef1f4');
    const paverA = new THREE.Color(season === 'winter' ? '#e8f0f8' : '#f5f6f8');
    const paverB = new THREE.Color(season === 'winter' ? '#d4e0ec' : '#dfe3e8');

    let dirtHubCount = 0;
    let dirtLinkCount = 0;
    let stoneHubCount = 0;
    let stoneLinkCount = 0;
    let paverCount = 0;

    for (const { gx, gz, type } of entries) {
      const [wx, wz] = gridManager.gridToWorldCenter(gx, gz, 1, 1);
      const isStone = type === 'stone';

      // Center rounded road pad
      if (isStone) {
        if (stoneHubRef.current && stoneHubCount < 1200) {
          dummy.position.set(wx, 0.012, wz);
          dummy.rotation.set(0, Math.PI / 8, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          stoneHubRef.current.setMatrixAt(stoneHubCount, dummy.matrix);
          stoneHubRef.current.setColorAt(stoneHubCount, stoneBase);
          stoneHubCount++;
        }
      } else if (dirtHubRef.current && dirtHubCount < 1200) {
        dummy.position.set(wx, 0.012, wz);
        dummy.rotation.set(0, Math.PI / 8, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        dirtHubRef.current.setMatrixAt(dirtHubCount, dummy.matrix);
        dirtHubRef.current.setColorAt(dirtHubCount, dirtColor);
        dirtHubCount++;
      }

      // Auto-connect North (-Z), South (+Z), West (-X), East (+X)
      const dirs: Array<[number, number, number]> = [
        [0, -1, 0],
        [0, 1, 0],
        [-1, 0, Math.PI / 2],
        [1, 0, Math.PI / 2],
      ];
      for (const [dx, dz, rotY] of dirs) {
        if (!roads[`${gx + dx},${gz + dz}`]) continue;
        dummy.position.set(wx + dx * 0.28, 0.011, wz + dz * 0.28);
        dummy.rotation.set(0, rotY, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        if (isStone) {
          if (stoneLinkRef.current && stoneLinkCount < 2400) {
            stoneLinkRef.current.setMatrixAt(stoneLinkCount, dummy.matrix);
            stoneLinkRef.current.setColorAt(stoneLinkCount, stoneBase);
            stoneLinkCount++;
          }
        } else if (dirtLinkRef.current && dirtLinkCount < 2400) {
          dirtLinkRef.current.setMatrixAt(dirtLinkCount, dummy.matrix);
          dirtLinkRef.current.setColorAt(dirtLinkCount, dirtColor);
          dirtLinkCount++;
        }
      }

      // Cobblestone pavers on stone roads
      if (isStone && paverRef.current) {
        const offsets = [
          [-0.2, -0.18, 0.08],
          [0.19, -0.16, -0.12],
          [-0.18, 0.19, -0.06],
          [0.2, 0.18, 0.1],
        ];
        for (let k = 0; k < offsets.length && paverCount < 2400; k++) {
          const [ox, oz, ry] = offsets[k];
          dummy.position.set(wx + ox, 0.018, wz + oz);
          dummy.rotation.set(0, ry, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          paverRef.current.setMatrixAt(paverCount, dummy.matrix);
          paverRef.current.setColorAt(paverCount, k % 2 === 0 ? paverA : paverB);
          paverCount++;
        }
      }
    }

    const sync = (mesh: THREE.InstancedMesh | null, count: number) => {
      if (!mesh) return;
      mesh.count = count;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    };
    sync(dirtHubRef.current, dirtHubCount);
    sync(dirtLinkRef.current, dirtLinkCount);
    sync(stoneHubRef.current, stoneHubCount);
    sync(stoneLinkRef.current, stoneLinkCount);
    sync(paverRef.current, paverCount);
  }, [entries, roads, season]);

  return (
    <>
      <instancedMesh ref={dirtHubRef} args={[hubGeo, undefined, 1200]} receiveShadow raycast={() => null}>
        <meshStandardMaterial map={dirtTex} roughness={0.94} metalness={0.02} />
      </instancedMesh>
      <instancedMesh ref={dirtLinkRef} args={[linkGeo, undefined, 2400]} receiveShadow raycast={() => null}>
        <meshStandardMaterial map={dirtTex} roughness={0.94} metalness={0.02} />
      </instancedMesh>
      <instancedMesh ref={stoneHubRef} args={[hubGeo, undefined, 1200]} receiveShadow raycast={() => null}>
        <meshStandardMaterial map={stoneTex} roughness={0.88} metalness={0.04} />
      </instancedMesh>
      <instancedMesh ref={stoneLinkRef} args={[linkGeo, undefined, 2400]} receiveShadow raycast={() => null}>
        <meshStandardMaterial map={stoneTex} roughness={0.88} metalness={0.04} />
      </instancedMesh>
      <instancedMesh ref={paverRef} args={[paverGeo, undefined, 2400]} receiveShadow raycast={() => null}>
        <meshStandardMaterial map={paverTex} roughness={0.84} metalness={0.05} />
      </instancedMesh>
    </>
  );
};

/** The building about to be placed, drawn see-through in green or red. */
const GhostModel: React.FC<{ url: string; color: string }> = ({ url, color }) => {
  const model = useModelClone(url);
  const material = useMemo(
    () => new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.45, depthWrite: false }),
    []
  );
  useEffect(() => () => material.dispose(), [material]);
  material.color.set(color);

  useMemo(() => {
    model.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.material = material;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
    });
  }, [model, material]);

  return <primitive object={model} />;
};

export const Terrain: React.FC = () => {
  const selectedBuildType = useUIStore((s) => s.selectedBuildType);
  const roadBrush = useUIStore((s) => s.roadBrush);
  const setRoadBrush = useUIStore((s) => s.setRoadBrush);
  const isSettingRallyPoint = useUIStore((s) => s.isSettingRallyPoint);
  const rallySlot = useUIStore((s) => s.rallySlot);
  const setSettingRallyPoint = useUIStore((s) => s.setSettingRallyPoint);
  const buildRotation = useUIStore((s) => s.buildRotation);
  const hoveredGridCell = useUIStore((s) => s.hoveredGridCell);
  const pinnedCell = useUIStore((s) => s.pinnedCell);
  const wallEndCell = useUIStore((s) => s.wallEndCell);
  const showGridLines = useUIStore((s) => s.showGridLines);
  const setHoveredGridCell = useUIStore((s) => s.setHoveredGridCell);
  const selectBuilding = useUIStore((s) => s.selectBuilding);
  const selectNature = useUIStore((s) => s.selectNature);
  const selectVillager = useUIStore((s) => s.selectVillager);
  const selectEnemy = useUIStore((s) => s.selectEnemy);
  const showNotification = useUIStore((s) => s.showNotification);

  const season = useGameStore((s) => s.season);
  const setRallyPoint = useGameStore((s) => s.setRallyPoint);
  const canPlaceBuilding = useGameStore((s) => s.canPlaceBuilding);
  const getEffectiveSize = useGameStore((s) => s.getEffectiveSize);
  const paintRoad = useGameStore((s) => s.paintRoad);
  const gridVersion = useGameStore((s) => s.gridVersion);

  const isPaintingRoad = useRef(false);
  const lastPaintedCell = useRef<string | null>(null);
  const wallDragStart = useRef<[number, number] | null>(null);
  const skipNextWallClick = useRef(false);

  useEffect(() => {
    const stopPaint = () => {
      isPaintingRoad.current = false;
      lastPaintedCell.current = null;
      if (wallDragStart.current) {
        const start = wallDragStart.current;
        wallDragStart.current = null;
        const { selectedBuildType: bType, wallEndCell: end } = useUIStore.getState();
        if (bType === 'wall' && end && (end[0] !== start[0] || end[1] !== start[1])) {
          skipNextWallClick.current = true;
          confirmPlacement();
        }
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && useUIStore.getState().roadBrush) {
        setRoadBrush(null);
      }
    };
    window.addEventListener('pointerup', stopPaint);
    window.addEventListener('pointercancel', stopPaint);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerup', stopPaint);
      window.removeEventListener('pointercancel', stopPaint);
      window.removeEventListener('keydown', onKey);
    };
  }, [setRoadBrush]);

  const applyRoadAt = (gx: number, gz: number) => {
    if (!roadBrush) return;
    const key = `${gx},${gz}`;
    if (lastPaintedCell.current === key) return;
    lastPaintedCell.current = key;
    const res = paintRoad(gx, gz, roadBrush);
    if (!res.ok && res.reason) showNotification(res.reason);
  };

  const handlePointerDown = (e: ThreeEvent<PointerEvent>) => {
    if (roadBrush) {
      if (e.pointerType !== 'touch' && e.button !== 0) return;
      e.stopPropagation();
      const [gx, gz] = gridManager.worldToGrid(e.point.x, e.point.z);
      if (!gridManager.isInBounds(gx, gz)) return;
      isPaintingRoad.current = true;
      applyRoadAt(gx, gz);
      return;
    }
    // PC left-button click-drag to draw straight wall rows effortlessly
    if (selectedBuildType === 'wall' && e.pointerType !== 'touch' && e.button === 0) {
      e.stopPropagation();
      const [gx, gz] = gridManager.worldToGrid(e.point.x, e.point.z);
      if (!gridManager.isInBounds(gx, gz)) return;
      wallDragStart.current = [gx, gz];
      useUIStore.setState({ pinnedCell: [gx, gz], wallEndCell: [gx, gz] });
    }
  };

  const handlePointerMove = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    const [gx, gz] = gridManager.worldToGrid(e.point.x, e.point.z);
    if (gridManager.isInBounds(gx, gz)) {
      if (!hoveredGridCell || hoveredGridCell[0] !== gx || hoveredGridCell[1] !== gz) {
        setHoveredGridCell([gx, gz]);
      }
      if (isPaintingRoad.current && roadBrush) {
        applyRoadAt(gx, gz);
      } else if (wallDragStart.current && selectedBuildType === 'wall') {
        const curEnd = useUIStore.getState().wallEndCell;
        if (!curEnd || curEnd[0] !== gx || curEnd[1] !== gz) {
          useUIStore.setState({ wallEndCell: [gx, gz] });
        }
      }
    } else {
      setHoveredGridCell(null);
    }
  };

  const handlePointerOut = () => {
    setHoveredGridCell(null);
  };

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (skipNextWallClick.current) {
      skipNextWallClick.current = false;
      return;
    }
    if (e.delta > 10) return;
    if (e.button !== 0 || roadBrush) return;

    const [gx, gz] = gridManager.worldToGrid(e.point.x, e.point.z);
    if (!gridManager.isInBounds(gx, gz)) return;

    if (isSettingRallyPoint) {
      const [wx, wz] = gridManager.gridToWorldCenter(gx, gz, 1, 1);
      setRallyPoint([wx, wz], rallySlot);
      setSettingRallyPoint(false);
      showNotification(`🚩 ຕັ້ງຈຸດລວມພົນ ${rallySlot} ຢູ່ພິກັດ (${gx}, ${gz}) ແລ້ວ!`);
      return;
    }

    if (selectedBuildType === 'wall') {
      // 2-tap straight-line wall building (ideal for mobile touch without fighting 1-finger pan!)
      if (!pinnedCell) {
        useUIStore.setState({ pinnedCell: [gx, gz], wallEndCell: null });
      } else if (!wallEndCell) {
        if (pinnedCell[0] === gx && pinnedCell[1] === gz) {
          confirmPlacement();
        } else {
          useUIStore.setState({ wallEndCell: [gx, gz] });
        }
      } else if (wallEndCell[0] === gx && wallEndCell[1] === gz) {
        confirmPlacement();
      } else {
        useUIStore.setState({ pinnedCell: [gx, gz], wallEndCell: null });
      }
    } else if (selectedBuildType) {
      // First click chooses the spot; clicking it again confirms
      if (pinnedCell && pinnedCell[0] === gx && pinnedCell[1] === gz) confirmPlacement();
      else useUIStore.setState({ pinnedCell: [gx, gz], wallEndCell: null });
    } else {
      selectBuilding(null);
      selectNature(null);
      selectVillager(null);
      selectEnemy(null);
    }
  };

  const wallLinePreview = useMemo(() => {
    if (selectedBuildType !== 'wall' || !pinnedCell || !wallEndCell) return null;
    const rawCells = computeWallLine(pinnedCell, wallEndCell);
    if (rawCells.length <= 1) return null;
    const cells = rawCells.map(([gx, gz]) => {
      const [wx, wz] = gridManager.gridToWorldCenter(gx, gz, 1, 1);
      const valid = canPlaceBuilding('wall', gx, gz, buildRotation);
      return { gx, gz, wx, wz, valid };
    });
    const validCount = cells.filter((c) => c.valid).length;
    const mid = cells[Math.floor(cells.length / 2)];
    return { cells, validCount, midX: mid.wx, midZ: mid.wz };
  }, [selectedBuildType, pinnedCell, wallEndCell, buildRotation, canPlaceBuilding, gridVersion]);

  const ghostData = useMemo(() => {
    const cell = pinnedCell ?? hoveredGridCell;
    if (!selectedBuildType || !cell) return null;
    const [rawGx, rawGz] = cell;
    const config = BUILDINGS_CONFIG[selectedBuildType];
    if (selectedBuildType === 'bridge') {
      const span = gridManager.getBridgeSpan(rawGx, rawGz);
      if (span) {
        const [wx, wz] = gridManager.gridToWorldCenter(span.gridX, span.gridZ, span.length, 1);
        return {
          gx: span.gridX,
          gz: span.gridZ,
          wx,
          wz,
          w: span.length,
          d: 1,
          isValid: true,
          config,
        };
      }
    }
    const [w, d] = getEffectiveSize(selectedBuildType, buildRotation);
    const [wx, wz] = gridManager.gridToWorldCenter(rawGx, rawGz, w, d);
    const isValid = canPlaceBuilding(selectedBuildType, rawGx, rawGz, buildRotation);

    return {
      gx: rawGx,
      gz: rawGz,
      wx,
      wz,
      w,
      d,
      isValid,
      config,
    };
  }, [
    selectedBuildType,
    hoveredGridCell,
    pinnedCell,
    buildRotation,
    getEffectiveSize,
    canPlaceBuilding,
    gridVersion,
  ]);

  const hoverCursorPos = useMemo(() => {
    if (selectedBuildType || !hoveredGridCell) return null;
    const [wx, wz] = gridManager.gridToWorldCenter(hoveredGridCell[0], hoveredGridCell[1], 1, 1);
    return [wx, wz] as [number, number];
  }, [selectedBuildType, hoveredGridCell]);

  const natureNodes = useGameStore((s) => s.natureNodes);
  const depositRings = useMemo(() => {
    if (!selectedBuildType) return [];
    const req = REQUIRED_DEPOSIT_FOR_BUILDING[selectedBuildType];
    if (!req) return [];
    const color =
      req === 'iron_ore' ? '#38bdf8' : req === 'coal_ore' ? '#f97316' : '#34d399';
    return natureNodes
      .filter((n) => n.type === req)
      .map((n) => {
        const [w, d] = n.size ?? [1, 1];
        const [wx, wz] = gridManager.gridToWorldCenter(n.gridX, n.gridZ, w, d);
        return { id: n.id, wx, wz, color };
      });
  }, [selectedBuildType, natureNodes]);

  const mapId = useGameStore((s) => s.mapId);
  const { isCompact, isTouch } = useMobileLayout();
  const isMobileGpu = isCompact || isTouch;
  const meadowMat = useMemo(() => {
    const cfg = SEASON_MEADOW_MATERIAL[season];
    const landMap = getGameTexture(cfg.key, Math.round(GRID_WIDTH / 5.5), Math.round(GRID_HEIGHT / 5.5));
    const sandMap = getGameTexture('riverbank_sand', 1, 1);
    const mat = new THREE.MeshStandardMaterial({
      map: landMap,
      color: cfg.tint,
      vertexColors: true,
      roughness: 0.94,
      metalness: 0.02,
    });
    // Smoothly blend hand-painted meadow into sandy riverbank along the recessed inner river channel
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uSandMap = { value: sandMap };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying float vTerrainY;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTerrainY = position.y;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D uSandMap;\nvarying float vTerrainY;')
        .replace(
          '#include <map_fragment>',
          `#ifdef USE_MAP
            vec4 landSample = texture2D( map, vMapUv );
            vec4 sandSample = texture2D( uSandMap, vMapUv * 1.25 );
            float bankSand = 1.0 - smoothstep(-0.42, -0.08, vTerrainY);
            vec4 sampledDiffuseColor = mix( landSample, sandSample, bankSand );
            diffuseColor *= sampledDiffuseColor;
          #endif`
        );
    };
    mat.customProgramCacheKey = () => `meadow_sand_${season}`;
    return mat;
  }, [season]);
  useEffect(() => () => meadowMat.dispose(), [meadowMat]);

  // Carved playable 104x50 meadow geometry: flat y=0 on Map 1 & Map 2, recessed 3D riverbed along the center river
  const meadowGeo = useMemo(() => {
    const segX = mapId === 'twin_banks' ? (isMobileGpu ? 136 : 208) : 2;
    const segZ = mapId === 'twin_banks' ? (isMobileGpu ? 68 : 100) : 2;
    const geo = new THREE.PlaneGeometry(GRID_WIDTH, GRID_HEIGHT, segX, segZ);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const cLand = new THREE.Color('#ffffff');
    const cSand = new THREE.Color(season === 'winter' ? '#d4dee8' : '#e6cf9e');
    const cWetBed = new THREE.Color(season === 'winter' ? '#8b9eb0' : '#6c624e');
    const col = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = mapId === 'twin_banks' ? innerRiverGroundY(x, z) : 0;
      pos.setY(i, y);

      if (y > -0.14) {
        col.copy(cLand);
      } else if (y > WATER_LEVEL) {
        const t = Math.min(1, (-0.14 - y) / (-0.14 - WATER_LEVEL));
        col.copy(cLand).lerp(cSand, Math.pow(t, 0.75));
      } else {
        const t = Math.min(1, (WATER_LEVEL - y) / 1.15);
        col.copy(cSand).lerp(cWetBed, t);
      }
      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    return geo;
  }, [mapId, season, isMobileGpu]);
  useEffect(() => () => meadowGeo.dispose(), [meadowGeo]);

  return (
    <group>
      {/* Carved 3D Painterly Meadow Ground Mesh (recessed riverbed reveals unified water surface below!) */}
      <mesh geometry={meadowGeo} material={meadowMat} receiveShadow raycast={() => null} />

      {/* Flat invisible y=0 interaction plane so grid hover, clicks, roads & bridge placement stay exact */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.005, 0]}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerOut={handlePointerOut}
        onClick={handleClick}
      >
        <planeGeometry args={[GRID_WIDTH, GRID_HEIGHT]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      {/* Blender River Props & Northern Mountain Waterfall (water itself comes from unified StylizedRiverWater) */}
      {mapId === 'twin_banks' && (
        <>
          <InnerRiverProps season={season} />
          <MountainWaterfall season={season} />
        </>
      )}

      {/* Stylized 3D Meadow Grass Tufts & Wildflowers */}
      <MeadowTufts season={season} />

      {/* Auto-Connecting 3D Dirt & Stone Roads */}
      <RoadLayer season={season} />

      {/* Grid Overlay Lines — only shown while placing a building or painting roads */}
      {showGridLines && (selectedBuildType || roadBrush) && (
        <RectangularGridOverlay season={season} />
      )}

      {/* Road Brush Cell Preview */}
      {hoverCursorPos && roadBrush && (
        <mesh
          rotation={[-Math.PI / 2, 0, 0]}
          position={[hoverCursorPos[0], 0.03, hoverCursorPos[1]]}
        >
          <planeGeometry args={[0.92, 0.92]} />
          <meshBasicMaterial
            color={roadBrush === 'erase' ? '#f43f5e' : roadBrush === 'stone' ? '#cbd5e1' : '#d97706'}
            transparent
            opacity={0.55}
            side={THREE.DoubleSide}
          />
        </mesh>
      )}

      {/* Subtle Hover Ring only when setting rally point */}
      {hoverCursorPos && isSettingRallyPoint && (
        <mesh
          rotation={[-Math.PI / 2, 0, 0]}
          position={[hoverCursorPos[0], 0.025, hoverCursorPos[1]]}
        >
          <ringGeometry args={[0.32, 0.44, 24]} />
          <meshBasicMaterial
            color="#fde047"
            transparent
            opacity={0.55}
            side={THREE.DoubleSide}
          />
        </mesh>
      )}

      {/* Deposit Proximity Rings when placing Quarry / Iron Mine */}
      {depositRings.map((ring) => (
        <group key={ring.id} position={[ring.wx, 0.03, ring.wz]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry
              args={[MINING_PROXIMITY_RADIUS - 0.18, MINING_PROXIMITY_RADIUS + 0.08, 40]}
            />
            <meshBasicMaterial
              color={ring.color}
              transparent
              opacity={0.75}
              side={THREE.DoubleSide}
            />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.005, 0]}>
            <circleGeometry args={[MINING_PROXIMITY_RADIUS - 0.18, 40]} />
            <meshBasicMaterial
              color={ring.color}
              transparent
              opacity={0.12}
              side={THREE.DoubleSide}
            />
          </mesh>
        </group>
      ))}

      {/* Straight-Line Wall Preview (PC drag or mobile 2-tap) */}
      {wallLinePreview && (
        <group>
          {wallLinePreview.cells.map((c) => (
            <group key={`${c.gx}_${c.gz}`} position={[c.wx, 0, c.wz]}>
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]}>
                <planeGeometry args={[0.92, 0.92]} />
                <meshBasicMaterial
                  color={c.valid ? '#22c55e' : '#ef4444'}
                  transparent
                  opacity={0.48}
                  side={THREE.DoubleSide}
                />
              </mesh>
              <mesh position={[0, 0.62, 0]}>
                <boxGeometry args={[0.82, 1.18, 0.34]} />
                <meshStandardMaterial
                  color={c.valid ? '#4ade80' : '#f87171'}
                  transparent
                  opacity={0.68}
                />
              </mesh>
            </group>
          ))}
          {wallLinePreview.validCount > 0 && (
            <Html
              position={[wallLinePreview.midX, 1.85, wallLinePreview.midZ]}
              center
              distanceFactor={24}
              zIndexRange={[10, 0]}
            >
              <div className="px-2.5 py-1 rounded-full bg-slate-950/92 border border-emerald-400/80 text-emerald-200 text-[11px] font-bold whitespace-nowrap shadow-lg pointer-events-none">
                🧱 ກຳແພງ {wallLinePreview.validCount} ຊ່ອງ • 🪵 {wallLinePreview.validCount * 10} ໄມ້
              </div>
            </Html>
          )}
        </group>
      )}

      {/* Building Ghost Preview */}
      {ghostData && !wallLinePreview && (
        <group position={[ghostData.wx, 0, ghostData.wz]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]}>
            <planeGeometry args={[ghostData.w - 0.08, ghostData.d - 0.08]} />
            <meshBasicMaterial
              color={ghostData.isValid ? '#22c55e' : '#ef4444'}
              transparent
              opacity={0.45}
              side={THREE.DoubleSide}
            />
          </mesh>

          <group
            rotation={[
              0,
              -THREE.MathUtils.degToRad(
                ghostData.config.type === 'fishing_hut'
                  ? gridManager.waterFacingRotation(ghostData.gx, ghostData.gz, ghostData.w, ghostData.d)
                  : buildRotation
              ),
              0,
            ]}
          >
            {ghostData.config.type === 'bridge' ? (
              <group>
                <mesh position={[0, 0.16, 0]}>
                  <boxGeometry args={[ghostData.w - 0.04, 0.14, 0.94]} />
                  <meshStandardMaterial
                    color={ghostData.isValid ? '#4ade80' : '#f87171'}
                    transparent
                    opacity={0.72}
                  />
                </mesh>
                {ghostData.isValid && (
                  <Html position={[0, 1.05, 0]} center distanceFactor={24} zIndexRange={[10, 0]}>
                    <div className="px-2.5 py-1 rounded-full bg-slate-950/90 border border-emerald-400/80 text-emerald-200 text-[11px] font-bold whitespace-nowrap shadow-lg pointer-events-none">
                      🌉 ຂົວຍາວ {ghostData.w} ຊ່ອງ • 🪵 {ghostData.w * (ghostData.config.levels[0].cost.wood ?? 6)} ໄມ້
                    </div>
                  </Html>
                )}
              </group>
            ) : ghostData.config.type === 'fishing_hut' ? (
              <group>
                {/* Stilt deck + overhanging riverside jetty + shelter silhouette */}
                <mesh position={[0, 0.24, 0]}>
                  <boxGeometry args={[1.76, 0.14, 1.76]} />
                  <meshStandardMaterial
                    color={ghostData.isValid ? '#4ade80' : '#f87171'}
                    transparent
                    opacity={0.7}
                  />
                </mesh>
                <mesh position={[0, 0.24, 1.48]}>
                  <boxGeometry args={[1.24, 0.12, 1.28]} />
                  <meshStandardMaterial
                    color={ghostData.isValid ? '#38bdf8' : '#f87171'}
                    transparent
                    opacity={0.75}
                  />
                </mesh>
                <mesh position={[-0.22, 0.72, -0.22]}>
                  <boxGeometry args={[1.05, 0.85, 1.05]} />
                  <meshStandardMaterial
                    color={ghostData.isValid ? '#4ade80' : '#f87171'}
                    transparent
                    opacity={0.65}
                  />
                </mesh>
                <mesh position={[-0.22, 1.38, -0.22]} rotation={[0, Math.PI / 4, 0]}>
                  <coneGeometry args={[1.0, 0.65, 4]} />
                  <meshStandardMaterial
                    color={ghostData.isValid ? '#4ade80' : '#f87171'}
                    transparent
                    opacity={0.75}
                  />
                </mesh>
              </group>
            ) : ghostData.config.type === 'ancient_altar' ? (
              <group>
                {/* Sacred Stupa 3x3 courtyard & tiered spire silhouette */}
                <mesh position={[0, 0.22, 0]}>
                  <boxGeometry args={[2.7, 0.44, 2.7]} />
                  <meshStandardMaterial
                    color={ghostData.isValid ? '#4ade80' : '#f87171'}
                    transparent
                    opacity={0.68}
                  />
                </mesh>
                <mesh position={[0, 1.2, 0]}>
                  <cylinderGeometry args={[0.45, 0.85, 1.4, 8]} />
                  <meshStandardMaterial
                    color={ghostData.isValid ? '#4ade80' : '#f87171'}
                    transparent
                    opacity={0.7}
                  />
                </mesh>
                <mesh position={[0, 2.45, 0]}>
                  <coneGeometry args={[0.38, 1.25, 8]} />
                  <meshStandardMaterial
                    color={ghostData.isValid ? '#4ade80' : '#f87171'}
                    transparent
                    opacity={0.76}
                  />
                </mesh>
              </group>
            ) : (
              <Suspense fallback={null}>
                <GhostModel
                  url={buildingUrl(ghostData.config.type, 1)}
                  color={ghostData.isValid ? '#4ade80' : '#f87171'}
                />
              </Suspense>
            )}
          </group>
        </group>
      )}
    </group>
  );
};

const RIVER_PROP_URLS = {
  pebble: modelUrl('environment/river_pebble_bank.glb'),
  boulder: modelUrl('environment/river_boulder_cluster.glb'),
  reeds: modelUrl('environment/river_reeds.glb'),
  bamboo: modelUrl('environment/river_willow_bamboo.glb'),
  lily: modelUrl('environment/river_lily_cluster.glb'),
  trap: modelUrl('environment/river_fishing_trap.glb'),
  log: modelUrl('environment/river_log.glb'),
} as const;
type RiverPropKind = keyof typeof RIVER_PROP_URLS;
Object.values(RIVER_PROP_URLS).forEach((u) => useGLTF.preload(u));

interface RiverPropSpot {
  x: number;
  y: number;
  z: number;
  rot: number;
  scale: number;
}

/** Instanced renderer for a multi-material Blender river GLB prop (non-interactive). */
const InstancedRiverProp: React.FC<{
  kind: RiverPropKind;
  spots: RiverPropSpot[];
}> = ({ kind, spots }) => {
  const { scene } = useGLTF(RIVER_PROP_URLS[kind]);
  const meshParts = useMemo(() => {
    const parts: Array<{ geo: THREE.BufferGeometry; mat: THREE.Material }> = [];
    scene.updateWorldMatrix(true, true);
    scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.geometry && obj.material) {
        const geo = obj.geometry.clone();
        geo.applyMatrix4(obj.matrixWorld);
        const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
        parts.push({ geo, mat });
      }
    });
    return parts;
  }, [scene]);

  useEffect(() => () => meshParts.forEach((p) => p.geo.dispose()), [meshParts]);

  const refs = useRef<Array<THREE.InstancedMesh | null>>([]);
  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    for (let pIdx = 0; pIdx < meshParts.length; pIdx++) {
      const im = refs.current[pIdx];
      if (!im) continue;
      for (let i = 0; i < spots.length; i++) {
        const s = spots[i];
        dummy.position.set(s.x, s.y, s.z);
        dummy.rotation.set(0, s.rot, 0);
        dummy.scale.setScalar(s.scale);
        dummy.updateMatrix();
        im.setMatrixAt(i, dummy.matrix);
      }
      im.count = spots.length;
      im.instanceMatrix.needsUpdate = true;
    }
  }, [meshParts, spots]);

  if (spots.length === 0) return null;
  return (
    <group raycast={() => null}>
      {meshParts.map((part, idx) => (
        <instancedMesh
          key={idx}
          ref={(el) => {
            refs.current[idx] = el;
          }}
          args={[part.geo, part.mat, spots.length]}
          castShadow={kind !== 'lily' && kind !== 'pebble'}
          receiveShadow
          raycast={() => null}
        />
      ))}
    </group>
  );
};

/** Scatters stylized Blender riverbank details along both sides of the inner dividing river. */
const InnerRiverProps: React.FC<{ season: Season }> = ({ season }) => {
  const buildings = useGameStore((s) => s.buildings);
  const isWinter = season === 'winter';

  const byKind = useMemo(() => {
    const rand = mulberry32(88421);
    const halfH = GRID_HEIGHT / 2;

    const nearBuilding = (wx: number, wz: number, pad = 1.15) =>
      buildings.some((b) => {
        const [cx, cz] = gridManager.gridToWorldCenter(b.gridX, b.gridZ, b.size[0], b.size[1]);
        return (
          Math.abs(wx - cx) < b.size[0] / 2 + pad && Math.abs(wz - cz) < b.size[1] / 2 + pad
        );
      });

    const lists: Record<RiverPropKind, RiverPropSpot[]> = {
      pebble: [],
      boulder: [],
      reeds: [],
      bamboo: [],
      lily: [],
      trap: [],
      log: [],
    };

    // Walk along the entire inner river from just below the waterfall to the rounded South confluence headlands
    for (let z = -halfH + 2.5; z <= halfH - 2.5; z += 1.65) {
      const cx = innerRiverCenterWorldX(z);
      const mouthT = Math.max(0, Math.min(1, (z - (halfH - 7.0)) / 16.0));
      const hw = innerRiverHalfWidthWorld(z) + mouthT * mouthT * 5.6;

      for (const side of [-1, 1] as const) {
        const jz = z + (rand() - 0.5) * 1.1;
        const bankX = cx + side * (hw + 0.55 + rand() * 0.55);
        if (nearBuilding(bankX, jz, 1.35)) continue;

        const roll = rand();
        if (roll < 0.28) {
          const px = cx + side * (hw - 0.15 + rand() * 0.55);
          lists.pebble.push({
            x: px,
            y: Math.max(WATER_LEVEL - 0.08, innerRiverGroundY(px, jz)) + 0.02,
            z: jz,
            rot: rand() * Math.PI * 2,
            scale: 0.72 + rand() * 0.48,
          });
        } else if (roll < 0.52) {
          const rx = cx + side * (hw + 0.15 + rand() * 0.45);
          lists.reeds.push({
            x: rx,
            y: Math.max(WATER_LEVEL - 0.12, innerRiverGroundY(rx, jz)),
            z: jz,
            rot: rand() * Math.PI * 2,
            scale: 0.65 + rand() * 0.45,
          });
        } else if (roll < 0.66) {
          const bx = cx + side * (hw + 1.45 + rand() * 0.65);
          lists.bamboo.push({
            x: bx,
            y: innerRiverGroundY(bx, jz),
            z: jz,
            rot: (side === -1 ? 0 : Math.PI) + (rand() - 0.5) * 0.8,
            scale: 0.72 + rand() * 0.38,
          });
        } else if (roll < 0.76) {
          const bx = cx + side * (hw + 0.1 + rand() * 0.55);
          lists.boulder.push({
            x: bx,
            y: innerRiverGroundY(bx, jz) - 0.08,
            z: jz,
            rot: rand() * Math.PI * 2,
            scale: 0.44 + rand() * 0.32,
          });
        } else if (roll < 0.82) {
          const lx = cx + side * (hw + 0.85 + rand() * 0.5);
          lists.log.push({
            x: lx,
            y: innerRiverGroundY(lx, jz) + 0.02,
            z: jz,
            rot: rand() * Math.PI * 2,
            scale: 0.55 + rand() * 0.35,
          });
        } else if (roll < 0.86) {
          // Traditional Lao bamboo fish trap moored right at the recessed waterline
          lists.trap.push({
            x: cx + side * (hw - 0.75),
            y: WATER_LEVEL + 0.02,
            z: jz,
            rot: (side === -1 ? 0.3 : Math.PI - 0.3) + (rand() - 0.5) * 0.4,
            scale: 0.85 + rand() * 0.25,
          });
        }
      }

      // Floating lily pads & lotus flowers resting directly on the unified water surface (hidden in winter)
      if (!isWinter && rand() < 0.42) {
        const side = rand() < 0.5 ? -1 : 1;
        const lx = cx + side * (hw * (0.35 + rand() * 0.32));
        const lz = z + (rand() - 0.5) * 1.2;
        if (!nearBuilding(lx, lz, 1.0)) {
          lists.lily.push({
            x: lx,
            y: WATER_LEVEL + 0.03,
            z: lz,
            rot: rand() * Math.PI * 2,
            scale: 0.82 + rand() * 0.45,
          });
        }
      }
    }

    return lists;
  }, [buildings, isWinter]);

  return (
    <Suspense fallback={null}>
      {(Object.keys(RIVER_PROP_URLS) as RiverPropKind[]).map((kind) => (
        <InstancedRiverProp key={kind} kind={kind} spots={byKind[kind]} />
      ))}
    </Suspense>
  );
};

/** Exact 1x1 cell grid overlay matching the rectangular GRID_WIDTH x GRID_HEIGHT playable area. */
const RectangularGridOverlay: React.FC<{ season: Season }> = ({ season }) => {
  const geo = useMemo(() => {
    const hw = GRID_WIDTH / 2;
    const hh = GRID_HEIGHT / 2;
    const pts: number[] = [];
    for (let gx = 0; gx <= GRID_WIDTH; gx++) {
      const x = -hw + gx;
      pts.push(x, 0.015, -hh, x, 0.015, hh);
    }
    for (let gz = 0; gz <= GRID_HEIGHT; gz++) {
      const z = -hh + gz;
      pts.push(-hw, 0.015, z, hw, 0.015, z);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    return g;
  }, []);
  useEffect(() => () => geo.dispose(), [geo]);

  return (
    <lineSegments geometry={geo} raycast={() => null}>
      <lineBasicMaterial
        color={season === 'winter' ? '#94a3b8' : '#ecfccb'}
        transparent
        opacity={0.16}
      />
    </lineSegments>
  );
};
