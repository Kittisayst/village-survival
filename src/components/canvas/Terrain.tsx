import React, { Suspense, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { GRID_SIZE, gridManager } from '../../engine/GridManager';
import { useUIStore } from '../../store/useUIStore';
import { useGameStore } from '../../store/useGameStore';
import { BUILDINGS_CONFIG } from '../../data/buildingsConfig';
import {
  MINING_PROXIMITY_RADIUS,
  REQUIRED_DEPOSIT_FOR_BUILDING,
} from '../../data/deposits';
import { Season } from '../../types/game.types';
import { buildingUrl, useModelClone } from './GltfModel';
import { confirmPlacement } from '../ui/confirmPlacement';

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

/** Deterministic pseudo-random helper so terrain grass looks consistent across reloads. */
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

/** Generates a seamless painterly grass/meadow texture for a given season. */
function buildSeasonGrassTexture(season: Season): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const pal = SEASON_PALETTES[season];
  const rand = mulberry32(season.charCodeAt(0) * 997 + 13);

  if (ctx) {
    ctx.fillStyle = pal.base;
    ctx.fillRect(0, 0, size, size);

    // Soft organic meadow blotches (wrapped across edges for seamless tiling)
    for (let i = 0; i < 90; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 24 + rand() * 54;
      const color = i % 2 === 0 ? pal.patchA : pal.patchB;
      for (const ox of [-size, 0, size]) {
        for (const oy of [-size, 0, size]) {
          if (x + ox + r < 0 || x + ox - r > size || y + oy + r < 0 || y + oy - r > size) continue;
          const g = ctx.createRadialGradient(x + ox, y + oy, 2, x + ox, y + oy, r);
          g.addColorStop(0, color + '55');
          g.addColorStop(1, color + '00');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Painterly short grass strokes / snow grain
    ctx.lineCap = 'round';
    const strokes = season === 'winter' ? 900 : 2400;
    for (let i = 0; i < strokes; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const len = season === 'winter' ? 4 + rand() * 8 : 5 + rand() * 11;
      const ang = -Math.PI / 2 + (rand() - 0.5) * 0.9;
      ctx.strokeStyle = i % 2 === 0 ? pal.bladeA + '88' : pal.bladeB + '99';
      ctx.lineWidth = 1.2 + rand() * 1.4;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      ctx.stroke();
    }

    // Subtle dirt / pebble flecks
    if (season !== 'winter') {
      ctx.fillStyle = '#4a3a2244';
      for (let i = 0; i < 240; i++) {
        ctx.fillRect(rand() * size, rand() * size, 2 + rand() * 2, 2 + rand() * 2);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(10, 10);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Stylized 3D grass tufts & tiny wildflowers scattered across open meadow tiles (2 draw calls total). */
const MeadowTufts: React.FC<{ season: Season }> = ({ season }) => {
  const buildings = useGameStore((s) => s.buildings);
  const roads = useGameStore((s) => s.roads);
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

  // Pre-generate deterministic meadow scatter points (filtered out under buildings)
  const { tufts, flowers } = useMemo(() => {
    const rand = mulberry32(42077);
    const half = GRID_SIZE / 2 - 0.8;
    const isBlocked = (wx: number, wz: number) => {
      const [gx, gz] = gridManager.worldToGrid(wx, wz);
      if (roads[`${gx},${gz}`]) return true;
      return buildings.some((b) => {
        const [cx, cz] = gridManager.gridToWorldCenter(b.gridX, b.gridZ, b.size[0], b.size[1]);
        return (
          Math.abs(wx - cx) < b.size[0] / 2 + 0.35 && Math.abs(wz - cz) < b.size[1] / 2 + 0.35
        );
      });
    };

    const tList: Array<{ x: number; z: number; rot: number; s: number; shade: number }> = [];
    for (let i = 0; i < 1500; i++) {
      const x = (rand() - 0.5) * half * 2;
      const z = (rand() - 0.5) * half * 2;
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
    for (let i = 0; i < 240; i++) {
      const x = (rand() - 0.5) * half * 2;
      const z = (rand() - 0.5) * half * 2;
      if (isBlocked(x, z)) continue;
      fList.push({ x, z, s: 0.7 + rand() * 0.7, idx: i });
    }
    return { tufts: tList, flowers: fList };
  }, [buildings, roads]);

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

/** Auto-connecting 4-direction 3D roads (dirt packed earth & sculpted stone pavers) in 3 draw calls. */
const RoadLayer: React.FC<{ season: Season }> = ({ season }) => {
  const roads = useGameStore((s) => s.roads);
  const hubRef = useRef<THREE.InstancedMesh>(null);
  const linkRef = useRef<THREE.InstancedMesh>(null);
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
    const dirtColor = new THREE.Color(season === 'winter' ? '#9c8c78' : '#9c784c');
    const stoneBase = new THREE.Color(season === 'winter' ? '#b8c4d0' : '#858a91');
    const paverA = new THREE.Color(season === 'winter' ? '#d4dee8' : '#a8adb5');
    const paverB = new THREE.Color(season === 'winter' ? '#c2cedb' : '#949aa3');

    let hubCount = 0;
    let linkCount = 0;
    let paverCount = 0;

    for (const { gx, gz, type } of entries) {
      if (hubCount >= 1200) break;
      const [wx, wz] = gridManager.gridToWorldCenter(gx, gz, 1, 1);
      const col = type === 'stone' ? stoneBase : dirtColor;

      // Center rounded road pad
      if (hubRef.current) {
        dummy.position.set(wx, 0.012, wz);
        dummy.rotation.set(0, Math.PI / 8, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        hubRef.current.setMatrixAt(hubCount, dummy.matrix);
        hubRef.current.setColorAt(hubCount, col);
        hubCount++;
      }

      // Auto-connect North (-Z), South (+Z), West (-X), East (+X)
      const dirs: Array<[number, number, number]> = [
        [0, -1, 0],
        [0, 1, 0],
        [-1, 0, Math.PI / 2],
        [1, 0, Math.PI / 2],
      ];
      for (const [dx, dz, rotY] of dirs) {
        if (!roads[`${gx + dx},${gz + dz}`] || linkCount >= 2400) continue;
        if (linkRef.current) {
          dummy.position.set(wx + dx * 0.28, 0.011, wz + dz * 0.28);
          dummy.rotation.set(0, rotY, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          linkRef.current.setMatrixAt(linkCount, dummy.matrix);
          linkRef.current.setColorAt(linkCount, col);
          linkCount++;
        }
      }

      // Cobblestone pavers on stone roads
      if (type === 'stone' && paverRef.current) {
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

    if (hubRef.current) {
      hubRef.current.count = hubCount;
      hubRef.current.instanceMatrix.needsUpdate = true;
      if (hubRef.current.instanceColor) hubRef.current.instanceColor.needsUpdate = true;
    }
    if (linkRef.current) {
      linkRef.current.count = linkCount;
      linkRef.current.instanceMatrix.needsUpdate = true;
      if (linkRef.current.instanceColor) linkRef.current.instanceColor.needsUpdate = true;
    }
    if (paverRef.current) {
      paverRef.current.count = paverCount;
      paverRef.current.instanceMatrix.needsUpdate = true;
      if (paverRef.current.instanceColor) paverRef.current.instanceColor.needsUpdate = true;
    }
  }, [entries, roads, season]);

  return (
    <>
      <instancedMesh ref={hubRef} args={[hubGeo, undefined, 1200]} receiveShadow raycast={() => null}>
        <meshStandardMaterial roughness={0.94} metalness={0.02} />
      </instancedMesh>
      <instancedMesh ref={linkRef} args={[linkGeo, undefined, 2400]} receiveShadow raycast={() => null}>
        <meshStandardMaterial roughness={0.94} metalness={0.02} />
      </instancedMesh>
      <instancedMesh ref={paverRef} args={[paverGeo, undefined, 2400]} receiveShadow raycast={() => null}>
        <meshStandardMaterial roughness={0.86} metalness={0.05} />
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
  const setSettingRallyPoint = useUIStore((s) => s.setSettingRallyPoint);
  const buildRotation = useUIStore((s) => s.buildRotation);
  const hoveredGridCell = useUIStore((s) => s.hoveredGridCell);
  const pinnedCell = useUIStore((s) => s.pinnedCell);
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

  useEffect(() => {
    const stopPaint = () => {
      isPaintingRoad.current = false;
      lastPaintedCell.current = null;
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && useUIStore.getState().roadBrush) {
        setRoadBrush(null);
      }
    };
    window.addEventListener('pointerup', stopPaint);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerup', stopPaint);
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
    if (!roadBrush || e.button !== 0) return;
    e.stopPropagation();
    const [gx, gz] = gridManager.worldToGrid(e.point.x, e.point.z);
    if (!gridManager.isInBounds(gx, gz)) return;
    isPaintingRoad.current = true;
    applyRoadAt(gx, gz);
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
    if (e.button !== 0 || roadBrush) return;

    const [gx, gz] = gridManager.worldToGrid(e.point.x, e.point.z);
    if (!gridManager.isInBounds(gx, gz)) return;

    if (isSettingRallyPoint) {
      const [wx, wz] = gridManager.gridToWorldCenter(gx, gz, 1, 1);
      setRallyPoint([wx, wz]);
      setSettingRallyPoint(false);
      showNotification(`🚩 ຕັ້ງຈຸດລວມພົນທະຫານຢູ່ພິກັດ (${gx}, ${gz}) ແລ້ວ!`);
      return;
    }

    if (selectedBuildType) {
      // First click chooses the spot; clicking it again confirms
      if (pinnedCell && pinnedCell[0] === gx && pinnedCell[1] === gz) confirmPlacement();
      else useUIStore.setState({ pinnedCell: [gx, gz] });
    } else {
      selectBuilding(null);
      selectNature(null);
      selectVillager(null);
      selectEnemy(null);
    }
  };

  const ghostData = useMemo(() => {
    const cell = pinnedCell ?? hoveredGridCell;
    if (!selectedBuildType || !cell) return null;
    const [gx, gz] = cell;
    const config = BUILDINGS_CONFIG[selectedBuildType];
    const [w, d] = getEffectiveSize(selectedBuildType, buildRotation);
    const [wx, wz] = gridManager.gridToWorldCenter(gx, gz, w, d);
    const isValid = canPlaceBuilding(selectedBuildType, gx, gz, buildRotation);

    return {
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

  const grassTexture = useMemo(() => buildSeasonGrassTexture(season), [season]);
  useEffect(() => () => grassTexture.dispose(), [grassTexture]);

  return (
    <group>
      {/* Main Painterly Grass Ground Plane (50x50) */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0, 0]}
        receiveShadow
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerOut={handlePointerOut}
        onClick={handleClick}
      >
        <planeGeometry args={[GRID_SIZE, GRID_SIZE]} />
        <meshStandardMaterial map={grassTexture} roughness={0.94} metalness={0.02} />
      </mesh>

      {/* Stylized 3D Meadow Grass Tufts & Wildflowers */}
      <MeadowTufts season={season} />

      {/* Auto-Connecting 3D Dirt & Stone Roads */}
      <RoadLayer season={season} />

      {/* Grid Overlay Lines — only shown while placing a building or painting roads */}
      {showGridLines && (selectedBuildType || roadBrush) && (
        <gridHelper
          args={[
            GRID_SIZE,
            GRID_SIZE,
            season === 'winter' ? '#64748b' : '#d9f99d',
            season === 'winter' ? '#94a3b8' : '#ecfccb',
          ]}
          position={[0, 0.015, 0]}
          material-opacity={0.16}
          material-transparent={true}
        />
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

      {/* Building Ghost Preview */}
      {ghostData && (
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

          <group rotation={[0, -THREE.MathUtils.degToRad(buildRotation), 0]}>
            <Suspense fallback={null}>
              <GhostModel
                url={buildingUrl(ghostData.config.type, 1)}
                color={ghostData.isValid ? '#4ade80' : '#f87171'}
              />
            </Suspense>
          </group>
        </group>
      )}
    </group>
  );
};
