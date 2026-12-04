import React, { Suspense, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { ThreeEvent } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { useGameStore } from '../../store/useGameStore';
import { useUIStore } from '../../store/useUIStore';
import { gridManager } from '../../engine/GridManager';
import { NatureNodeEntity, Season } from '../../types/game.types';
import { MaterialTints, modelUrl } from './GltfModel';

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

// Keys are material names inside the models
const SEASON_TINTS: Record<Season, MaterialTints> = {
  spring: { Foliage: '#15803d', FoliageTop: '#22c55e', Leaves: '#15803d' },
  summer: { Foliage: '#166534', FoliageTop: '#15803d', Leaves: '#15803d' },
  autumn: { Foliage: '#c2410c', FoliageTop: '#ea580c', Leaves: '#b45309' },
  winter: { Foliage: '#cbd5e1', FoliageTop: '#f8fafc', Leaves: '#cbd5e1' },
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

export const NatureLayer: React.FC = () => {
  const natureNodes = useGameStore((s) => s.natureNodes);
  const season = useGameStore((s) => s.season);
  const selectedNatureId = useUIStore((s) => s.selectedNatureId);
  const selectedBuildType = useUIStore((s) => s.selectedBuildType);
  const selectNature = useUIStore((s) => s.selectNature);

  const groups = useMemo(() => {
    const byModel = new Map<ModelKey, NatureNodeEntity[]>(MODEL_KEYS.map((k) => [k, []]));
    natureNodes.forEach((node) => byModel.get(modelFor(node))!.push(node));
    return byModel;
  }, [natureNodes]);

  const handleSelect = (id: string, e: ThreeEvent<MouseEvent>) => {
    if (selectedBuildType) return;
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
      </Suspense>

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
