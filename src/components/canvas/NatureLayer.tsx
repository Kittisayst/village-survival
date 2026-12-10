import React, {
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { ThreeEvent, useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { useGameStore } from '../../store/useGameStore';
import { useUIStore } from '../../store/useUIStore';
import { GRID_HEIGHT, GRID_WIDTH, gridManager } from '../../engine/GridManager';
import { NatureNodeEntity, Season } from '../../types/game.types';
import { MaterialTints, modelUrl, useModelClone } from './GltfModel';
import { playSfx } from '../../utils/audioManager';

// Built in art/blender/nature.blend
const MODELS = {
  tree_a: modelUrl('nature/tree_a.glb'),
  tree_b: modelUrl('nature/tree_b.glb'),
  rock_a: modelUrl('nature/rock_a.glb'),
  rock_b: modelUrl('nature/rock_b.glb'),
  iron_ore: modelUrl('nature/iron_ore.glb'),
  stone_deposit: modelUrl('nature/stone_deposit.glb'),
  iron_deposit: modelUrl('nature/iron_deposit.glb'),
  coal_deposit: modelUrl('nature/coal_deposit.glb'),
  berry_bush: modelUrl('nature/berry_bush.glb'),
  mushroom: modelUrl('nature/mushroom.glb'),
  herb_bush: modelUrl('nature/herb_bush.glb'),
};
type ModelKey = keyof typeof MODELS;
const MODEL_KEYS = Object.keys(MODELS) as ModelKey[];
MODEL_KEYS.forEach((key) => useGLTF.preload(MODELS[key]));

const FOREST_PROP_MODELS = {
  dead_tree: modelUrl('nature/dead_tree.glb'),
  fallen_log: modelUrl('nature/fallen_log.glb'),
  tree_stump: modelUrl('nature/tree_stump.glb'),
  forest_fern: modelUrl('nature/forest_fern.glb'),
};
type ForestPropKey = keyof typeof FOREST_PROP_MODELS;
const FOREST_PROP_KEYS = Object.keys(FOREST_PROP_MODELS) as ForestPropKey[];
FOREST_PROP_KEYS.forEach((k) => useGLTF.preload(FOREST_PROP_MODELS[k]));

// Keys are material names inside the models
const SEASON_TINTS: Record<Season, MaterialTints> = {
  spring: { Foliage: '#15803d', FoliageTop: '#22c55e', Leaves: '#15803d', Moss: '#4a783c' },
  summer: { Foliage: '#166534', FoliageTop: '#15803d', Leaves: '#15803d', Moss: '#3f6e2d' },
  autumn: { Foliage: '#c2410c', FoliageTop: '#ea580c', Leaves: '#b45309', Moss: '#7c6b32' },
  winter: { Foliage: '#cbd5e1', FoliageTop: '#f8fafc', Leaves: '#cbd5e1', Moss: '#cbd5e1' },
};

const modelFor = (node: NatureNodeEntity): ModelKey => {
  const second = (node.gridX * 7 + node.gridZ * 13) % 2 === 1;
  if (node.type === 'tree') return second ? 'tree_b' : 'tree_a';
  if (node.type === 'rock') {
    if ((node.size?.[0] ?? 1) >= 2) return 'stone_deposit';
    return second ? 'rock_b' : 'rock_a';
  }
  if (node.type === 'iron_ore') {
    return (node.size?.[0] ?? 1) >= 2 ? 'iron_deposit' : 'iron_ore';
  }
  if (node.type === 'coal_ore') return 'coal_deposit';
  if (node.type === 'mushroom') return 'mushroom';
  if (node.type === 'herb') return 'herb_bush';
  return 'berry_bush';
};

const nodePosition = (node: NatureNodeEntity): [number, number, number] => {
  const [w, d] = node.size ?? [1, 1];
  const [x, z] = gridManager.gridToWorldCenter(node.gridX, node.gridZ, w, d);
  return [x, 0, z];
};

const placement = new THREE.Object3D();

/** One draw call for every node that shares this part of a model. */
const InstancedPart: React.FC<{
  geometry: THREE.BufferGeometry;
  source: THREE.MeshStandardMaterial;
  color?: string;
  visible: boolean;
  nodes: NatureNodeEntity[];
  onSelect: (id: string, e: ThreeEvent<MouseEvent>) => void;
}> = ({ geometry, source, color, visible, nodes, onSelect }) => {
  const ref = useRef<THREE.InstancedMesh>(null);
  // Room to spare, so felling a tree does not rebuild the mesh
  const capacity = Math.max(32, Math.ceil(nodes.length / 32) * 32);

  const material = useMemo(() => {
    const m = source.clone();
    if (geometry.getAttribute('color')) {
      m.vertexColors = true;
    }
    return m;
  }, [source, geometry]);
  useEffect(() => () => material.dispose(), [material]);
  useLayoutEffect(() => {
    material.color.copy(source.color);
    if (color) material.color.set(color);
  }, [material, source, color]);

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    nodes.forEach((node, i) => {
      placement.position.set(...nodePosition(node));
      placement.rotation.set(0, node.rotation, 0);
      placement.scale.setScalar(node.scale);
      placement.updateMatrix();
      mesh.setMatrixAt(i, placement.matrix);
    });
    mesh.count = nodes.length;
    mesh.instanceMatrix.needsUpdate = true;
    // Raycasting and culling use this, and three.js caches it
    mesh.computeBoundingSphere();
  }, [nodes, capacity]);

  return (
    <instancedMesh
      key={capacity}
      ref={ref}
      args={[geometry, material, capacity]}
      dispose={null}
      visible={visible}
      castShadow
      receiveShadow
      onClick={(e) => {
        const node = e.instanceId === undefined ? undefined : nodes[e.instanceId];
        if (node) onSelect(node.id, e);
      }}
    />
  );
};

const InstancedModel: React.FC<{
  modelKey: ModelKey;
  nodes: NatureNodeEntity[];
  season: Season;
  onSelect: (id: string, e: ThreeEvent<MouseEvent>) => void;
}> = ({ modelKey, nodes, season, onSelect }) => {
  const { scene } = useGLTF(MODELS[modelKey]);

  const parts = useMemo(() => {
    const found: { geometry: THREE.BufferGeometry; material: THREE.MeshStandardMaterial }[] = [];
    scene.updateMatrixWorld(true);
    scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const geo = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
      if (!geo.getAttribute('color')) {
        const pos = geo.getAttribute('position');
        const norm = geo.getAttribute('normal');
        const cols = new Float32Array(pos.count * 3);
        let maxY = 0.5;
        for (let i = 0; i < pos.count; i++) {
          const y = pos.getY(i);
          if (y > maxY) maxY = y;
        }
        for (let i = 0; i < pos.count; i++) {
          const h = Math.min(1, Math.max(0, pos.getY(i) / maxY));
          const ny = norm ? norm.getY(i) : 0;
          const shade = (0.76 + 0.28 * h) * (ny > 0.3 ? 1.06 : ny < -0.2 ? 0.85 : 1.0);
          const c = Math.min(1.12, shade);
          cols[i * 3] = c;
          cols[i * 3 + 1] = c;
          cols[i * 3 + 2] = c;
        }
        geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
      }
      found.push({
        geometry: geo,
        material: mesh.material as THREE.MeshStandardMaterial,
      });
    });
    return found;
  }, [scene]);
  useEffect(() => () => parts.forEach((p) => p.geometry.dispose()), [parts]);

  return (
    <>
      {parts.map((part, idx) => (
        <InstancedPart
          key={`${modelKey}_${part.material.name}_${idx}`}
          geometry={part.geometry}
          source={part.material}
          color={SEASON_TINTS[season][part.material.name]}
          // No berries on the bushes in winter
          visible={!(season === 'winter' && part.material.name === 'Berry')}
          nodes={nodes}
          onSelect={onSelect}
        />
      ))}
    </>
  );
};

interface FallingTreeItem {
  id: string;
  x: number;
  z: number;
  rotation: number;
  scale: number;
  modelKey: 'tree_a' | 'tree_b';
  fallDir: number;
  elapsed: number;
  thudded: boolean;
}

const FALL_TIP_END = 0.85;
const FALL_BOUNCE_END = 1.1;
const FALL_FADE_START = 4.3;
const FALL_DURATION = 5.0;

/** Single falling tree: gravity tip, impact bounce, rests on the ground, then sinks & disappears at 5s. */
const FallingTreeMesh: React.FC<{
  item: FallingTreeItem;
  season: Season;
  onDone: (id: string) => void;
}> = React.memo(({ item, season, onDone }) => {
  const pivotRef = useRef<THREE.Group>(null);
  const stumpRef = useRef<THREE.Group>(null);
  const treeClone = useModelClone(MODELS[item.modelKey], SEASON_TINTS[season]);
  const stumpClone = useModelClone(FOREST_PROP_MODELS.tree_stump, SEASON_TINTS[season]);
  const doneRef = useRef(false);

  useFrame((_, delta) => {
    if (!pivotRef.current || doneRef.current) return;
    const speed = useGameStore.getState().gameSpeed;
    if (speed === 0) return;
    item.elapsed += Math.min(delta, 0.08);
    const t = item.elapsed;

    if (t < FALL_TIP_END) {
      // Accelerating gravity fall from 0 -> ~88 deg
      const p = t / FALL_TIP_END;
      const tilt = p * p * (Math.PI * 0.49);
      pivotRef.current.rotation.x = tilt;
      pivotRef.current.position.y = 0;
      pivotRef.current.scale.setScalar(item.scale);
    } else if (t < FALL_BOUNCE_END) {
      // Impact thud + subtle bounce on forest floor
      if (!item.thudded) {
        item.thudded = true;
        playSfx('place');
      }
      const p = (t - FALL_TIP_END) / (FALL_BOUNCE_END - FALL_TIP_END);
      const bounce = Math.sin(p * Math.PI) * 0.09;
      pivotRef.current.rotation.x = Math.PI * 0.49 - bounce;
      pivotRef.current.position.y = 0;
      pivotRef.current.scale.setScalar(item.scale);
    } else if (t < FALL_FADE_START) {
      // Rest visibly on the forest floor until near 5 seconds
      pivotRef.current.rotation.x = Math.PI * 0.49;
      pivotRef.current.position.y = 0;
      pivotRef.current.scale.setScalar(item.scale);
    } else if (t < FALL_DURATION) {
      // Smoothly sink and shrink away (trunk + freshly cut stump) over the final 0.7s
      const p = (t - FALL_FADE_START) / (FALL_DURATION - FALL_FADE_START);
      const ease = p * p;
      pivotRef.current.rotation.x = Math.PI * 0.49;
      pivotRef.current.position.y = -ease * 0.65;
      pivotRef.current.scale.setScalar(item.scale * Math.max(0.01, 1 - ease * 0.92));
      if (stumpRef.current) {
        stumpRef.current.position.y = -ease * 0.25;
        stumpRef.current.scale.setScalar(item.scale * 0.85 * Math.max(0.01, 1 - ease * 0.95));
      }
    } else {
      doneRef.current = true;
      onDone(item.id);
    }
  });

  return (
    <group position={[item.x, 0, item.z]} rotation={[0, item.fallDir, 0]}>
      <group ref={pivotRef} scale={item.scale}>
        <primitive object={treeClone} rotation={[0, item.rotation - item.fallDir, 0]} />
      </group>
      {/* Freshly cut stump at the base while the fallen trunk rests */}
      <group ref={stumpRef} scale={item.scale * 0.85}>
        <primitive object={stumpClone} />
      </group>
    </group>
  );
});

interface FadingBerryItem {
  id: string;
  x: number;
  z: number;
  rotation: number;
  scale: number;
  elapsed: number;
}

const BERRY_RUSTLE_END = 0.55;
const BERRY_WITHER_DURATION = 2.5;

/** Depleted or winter-frosted berry bush: gentle rustle, then withers & shrinks into the ground over 2.5s. */
const FadingBerryMesh: React.FC<{
  item: FadingBerryItem;
  season: Season;
  onDone: (id: string) => void;
}> = React.memo(({ item, season, onDone }) => {
  const groupRef = useRef<THREE.Group>(null);
  const bushClone = useModelClone(MODELS.berry_bush, SEASON_TINTS[season], 'Berry');
  const doneRef = useRef(false);

  useFrame((_, delta) => {
    if (!groupRef.current || doneRef.current) return;
    const speed = useGameStore.getState().gameSpeed;
    if (speed === 0) return;
    item.elapsed += Math.min(delta, 0.08);
    const t = item.elapsed;

    if (t < BERRY_RUSTLE_END) {
      const p = t / BERRY_RUSTLE_END;
      const wobble = Math.sin(t * 28) * 0.14 * (1 - p);
      groupRef.current.rotation.set(wobble * 0.5, item.rotation, wobble);
      groupRef.current.position.y = 0;
      groupRef.current.scale.set(
        item.scale * (1 + p * 0.06),
        item.scale * (1 - p * 0.14),
        item.scale * (1 + p * 0.06)
      );
    } else if (t < BERRY_WITHER_DURATION) {
      const p = (t - BERRY_RUSTLE_END) / (BERRY_WITHER_DURATION - BERRY_RUSTLE_END);
      const ease = p * p;
      groupRef.current.rotation.set(0, item.rotation, 0);
      groupRef.current.position.y = -ease * 0.35;
      const s = item.scale * Math.max(0.01, 1 - ease * 0.96);
      groupRef.current.scale.set(s, s * 0.86, s);
    } else {
      doneRef.current = true;
      onDone(item.id);
    }
  });

  return (
    <group position={[item.x, 0, item.z]}>
      <group ref={groupRef} rotation={[0, item.rotation, 0]} scale={item.scale}>
        <primitive object={bushClone} />
      </group>
    </group>
  );
});

interface PropSpot {
  x: number;
  z: number;
  rot: number;
  scale: number;
}

const propDummy = new THREE.Object3D();

const InstancedForestProp: React.FC<{
  propKey: ForestPropKey;
  spots: PropSpot[];
  season: Season;
}> = ({ propKey, spots, season }) => {
  const { scene } = useGLTF(FOREST_PROP_MODELS[propKey]);

  const parts = useMemo(() => {
    const found: { geometry: THREE.BufferGeometry; material: THREE.MeshStandardMaterial }[] = [];
    scene.updateMatrixWorld(true);
    scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      found.push({
        geometry: mesh.geometry,
        material: mesh.material as THREE.MeshStandardMaterial,
      });
    });
    return found;
  }, [scene]);

  if (spots.length === 0) return null;

  return (
    <>
      {parts.map((part, idx) => (
        <InstancedForestPropPart
          key={`${propKey}_${part.material.name}_${idx}`}
          geometry={part.geometry}
          source={part.material}
          tint={SEASON_TINTS[season][part.material.name]}
          spots={spots}
        />
      ))}
    </>
  );
};

const InstancedForestPropPart: React.FC<{
  geometry: THREE.BufferGeometry;
  source: THREE.MeshStandardMaterial;
  tint?: string;
  spots: PropSpot[];
}> = ({ geometry, source, tint, spots }) => {
  const ref = useRef<THREE.InstancedMesh>(null);
  const material = useMemo(() => {
    const m = source.clone();
    m.flatShading = true;
    return m;
  }, [source]);
  useEffect(() => () => material.dispose(), [material]);

  useLayoutEffect(() => {
    material.color.copy(source.color);
    if (tint) material.color.set(tint);
  }, [material, source, tint]);

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    spots.forEach((s, i) => {
      propDummy.position.set(s.x, 0, s.z);
      propDummy.rotation.set(0, s.rot, 0);
      propDummy.scale.setScalar(s.scale);
      propDummy.updateMatrix();
      mesh.setMatrixAt(i, propDummy.matrix);
    });
    mesh.count = spots.length;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [spots]);

  return (
    <instancedMesh
      ref={ref}
      args={[geometry, material, spots.length]}
      dispose={null}
      castShadow
      receiveShadow
      raycast={() => null}
    />
  );
};

/** Decorative non-blocking woodland props (dead trees, mossy fallen logs, stumps, ferns) for rich forest mood. */
const ForestAtmosphereProps: React.FC<{ season: Season }> = ({ season }) => {
  const mapId = useGameStore((s) => s.mapId);
  const buildings = useGameStore((s) => s.buildings);
  const roads = useGameStore((s) => s.roads);

  const byProp = useMemo(() => {
    let seed = 91427;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const halfW = GRID_WIDTH / 2 - 1.2;
    const halfH = GRID_HEIGHT / 2 - 1.2;
    const isBlocked = (wx: number, wz: number) => {
      const [gx, gz] = gridManager.worldToGrid(wx, wz);
      if (gridManager.isWaterCell(gx, gz)) return true;
      if (roads[`${gx},${gz}`]) return true;
      return buildings.some((b) => {
        const [cx, cz] = gridManager.gridToWorldCenter(b.gridX, b.gridZ, b.size[0], b.size[1]);
        return (
          Math.abs(wx - cx) < b.size[0] / 2 + 0.65 && Math.abs(wz - cz) < b.size[1] / 2 + 0.65
        );
      });
    };

    const lists: Record<ForestPropKey, PropSpot[]> = {
      dead_tree: [],
      fallen_log: [],
      tree_stump: [],
      forest_fern: [],
    };

    const scatter = (
      key: ForestPropKey,
      target: number,
      minClear: number,
      minS: number,
      maxS: number
    ) => {
      for (let i = 0; i < target * 5 && lists[key].length < target; i++) {
        const wx = (rand() - 0.5) * halfW * 2;
        const wz = (rand() - 0.5) * halfH * 2;
        // Keep starting clearing on Map 1 (-26.5, 0.5) tidy
        if (Math.hypot(wx + 26.5, wz - 0.5) < minClear) continue;
        if (isBlocked(wx, wz)) continue;
        lists[key].push({
          x: wx,
          z: wz,
          rot: rand() * Math.PI * 2,
          scale: minS + rand() * (maxS - minS),
        });
      }
    };

    scatter('dead_tree', 42, 9.5, 0.85, 1.25);
    scatter('fallen_log', 56, 8.0, 0.85, 1.25);
    scatter('tree_stump', 46, 7.5, 0.85, 1.20);
    scatter('forest_fern', 180, 7.0, 0.80, 1.35);

    return lists;
  }, [mapId, buildings, roads]);

  return (
    <Suspense fallback={null}>
      {FOREST_PROP_KEYS.map((key) => (
        <InstancedForestProp key={key} propKey={key} spots={byProp[key]} season={season} />
      ))}
    </Suspense>
  );
};

export const NatureLayer: React.FC = () => {
  const natureNodes = useGameStore((s) => s.natureNodes);
  const season = useGameStore((s) => s.season);
  const selectedNatureId = useUIStore((s) => s.selectedNatureId);
  const selectedBuildType = useUIStore((s) => s.selectedBuildType);
  const selectNature = useUIStore((s) => s.selectNature);

  const [fallingTrees, setFallingTrees] = useState<FallingTreeItem[]>([]);
  const [fadingBerries, setFadingBerries] = useState<FadingBerryItem[]>([]);
  const prevTreesRef = useRef<Map<string, NatureNodeEntity>>(new Map());
  const prevBerriesRef = useRef<Map<string, NatureNodeEntity>>(new Map());

  // Detect felled trees & depleted/winter-cleared berry bushes and play their disappear animations
  useEffect(() => {
    const currTrees = new Map<string, NatureNodeEntity>();
    const currBerries = new Map<string, NatureNodeEntity>();
    for (const n of natureNodes) {
      if (n.type === 'tree') currTrees.set(n.id, n);
      else if (n.type === 'berry') currBerries.set(n.id, n);
    }

    const removedTrees: NatureNodeEntity[] = [];
    if (prevTreesRef.current.size > 0) {
      prevTreesRef.current.forEach((node, id) => {
        if (!currTrees.has(id)) removedTrees.push(node);
      });
    }
    prevTreesRef.current = currTrees;

    const removedBerries: NatureNodeEntity[] = [];
    if (prevBerriesRef.current.size > 0) {
      prevBerriesRef.current.forEach((node, id) => {
        if (!currBerries.has(id)) removedBerries.push(node);
      });
    }
    prevBerriesRef.current = currBerries;

    // Ignore full map resets/loads where many trees disappear simultaneously
    const isMapReset = removedTrees.length > 6;
    if (isMapReset) {
      setFallingTrees([]);
      setFadingBerries([]);
      return;
    }

    if (removedTrees.length > 0) {
      const spawned: FallingTreeItem[] = removedTrees.map((n) => {
        const [x, , z] = nodePosition(n);
        return {
          id: `${n.id}_fall_${Date.now()}`,
          x,
          z,
          rotation: n.rotation,
          scale: n.scale,
          modelKey: modelFor(n) === 'tree_b' ? 'tree_b' : 'tree_a',
          fallDir: Math.random() * Math.PI * 2,
          elapsed: 0,
          thudded: false,
        };
      });
      setFallingTrees((prev) => [...prev, ...spawned]);
    }

    if (removedBerries.length > 0 && removedBerries.length <= 16) {
      const spawnedBerries: FadingBerryItem[] = removedBerries.map((n) => {
        const [x, , z] = nodePosition(n);
        return {
          id: `${n.id}_wither_${Date.now()}`,
          x,
          z,
          rotation: n.rotation,
          scale: n.scale,
          elapsed: 0,
        };
      });
      setFadingBerries((prev) => [...prev, ...spawnedBerries]);
    }
  }, [natureNodes]);

  const handleFallDone = useCallback((id: string) => {
    setFallingTrees((prev) => prev.filter((f) => f.id !== id));
  }, []);

  const handleBerryFadeDone = useCallback((id: string) => {
    setFadingBerries((prev) => prev.filter((b) => b.id !== id));
  }, []);

  const groups = useMemo(() => {
    const byModel = new Map<ModelKey, NatureNodeEntity[]>(MODEL_KEYS.map((k) => [k, []]));
    natureNodes.forEach((node) => byModel.get(modelFor(node))!.push(node));
    return byModel;
  }, [natureNodes]);

  const handleSelect = (id: string, e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 10 || selectedBuildType) return;
    e.stopPropagation();
    selectNature(id);
  };

  const selected = natureNodes.find((n) => n.id === selectedNatureId);

  return (
    <group>
      <Suspense fallback={null}>
        {MODEL_KEYS.map((key) => (
          <InstancedModel
            key={key}
            modelKey={key}
            nodes={groups.get(key)!}
            season={season}
            onSelect={handleSelect}
          />
        ))}
        {fallingTrees.map((item) => (
          <FallingTreeMesh
            key={item.id}
            item={item}
            season={season}
            onDone={handleFallDone}
          />
        ))}
        {fadingBerries.map((item) => (
          <FadingBerryMesh
            key={item.id}
            item={item}
            season={season}
            onDone={handleBerryFadeDone}
          />
        ))}
      </Suspense>

      <ForestAtmosphereProps season={season} />

      {selected && (
        <group position={nodePosition(selected)} scale={selected.scale}>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]}>
            <ringGeometry args={selected.type === 'berry' ? [0.4, 0.52, 24] : [0.45, 0.58, 24]} />
            <meshBasicMaterial color="#38bdf8" />
          </mesh>
        </group>
      )}
    </group>
  );
};
