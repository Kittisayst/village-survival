import React, { useMemo } from 'react';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const modelUrl = (path: string): string => `${import.meta.env.BASE_URL}models/${path}`;

/** Each file is built in art/blender/<type>.blend; the campfire has no levels. */
export const buildingUrl = (type: string, level: number): string =>
  modelUrl(type === 'campfire' ? 'buildings/campfire.glb' : `buildings/${type}_lv${level}.glb`);

/** Recolours every material whose name starts with the key, e.g. { Roof: '#f1f5f9' }. */
export type MaterialTints = Record<string, string>;

// The models are flat colours, so one material with vertex colours draws them all
const painted = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });

/** Prepared models, shared by every instance with the same colours. */
const templates = new WeakMap<THREE.Object3D, Map<string, THREE.Object3D>>();

const isUntransformed = (o: THREE.Object3D) =>
  o.position.lengthSq() === 0 &&
  o.quaternion.x === 0 &&
  o.quaternion.y === 0 &&
  o.quaternion.z === 0 &&
  o.scale.x === 1 &&
  o.scale.y === 1 &&
  o.scale.z === 1;

/**
 * The loader turns each material of a Blender object into its own mesh. This
 * folds those siblings back into one, which is one draw call instead of several.
 */
const mergeByColour = (scene: THREE.Object3D, tints: MaterialTints, hidden?: string) => {
  const template = scene.clone(true);
  const entries = Object.entries(tints);
  const parents: THREE.Object3D[] = [];
  template.traverse((o) => parents.push(o));

  for (const parent of parents) {
    const pieces = parent.children.filter((child): child is THREE.Mesh => {
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh || mesh.children.length > 0 || !isUntransformed(mesh)) return false;
      // Named parts and glowing surfaces stay separate
      if (
        mesh.name.startsWith('Tool_') ||
        mesh.name.startsWith('Hat_') ||
        mesh.name.startsWith('Gear_') ||
        mesh.name.startsWith('Flame_')
      )
        return false;
      const emissive = (mesh.material as THREE.MeshStandardMaterial).emissive;
      return !emissive || emissive.r + emissive.g + emissive.b === 0;
    });
    if (pieces.length === 0) continue;

    const coloured: THREE.BufferGeometry[] = [];
    for (const mesh of pieces) {
      parent.remove(mesh);
      const material = mesh.material as THREE.MeshStandardMaterial;
      if (hidden && material.name.startsWith(hidden)) continue;

      const tint = entries.find(([prefix]) => material.name.startsWith(prefix));
      const colour = tint ? new THREE.Color(tint[1]) : material.color;
      const geometry = new THREE.BufferGeometry();
      geometry.setIndex(mesh.geometry.getIndex());
      geometry.setAttribute('position', mesh.geometry.getAttribute('position'));
      geometry.setAttribute('normal', mesh.geometry.getAttribute('normal'));

      const count = mesh.geometry.getAttribute('position').count;
      const colours = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) colour.toArray(colours, i * 3);
      geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
      coloured.push(geometry);
    }
    if (coloured.length === 0) continue;

    const merged = new THREE.Mesh(mergeGeometries(coloured), painted);
    merged.name = `${parent.name}_merged`;
    parent.add(merged);
  }

  template.traverse((o) => {
    if (!(o as THREE.Mesh).isMesh) return;
    o.castShadow = true;
    o.receiveShadow = true;
  });
  return template;
};

/** A private copy of a loaded model, with shadows on and optional material tints. */
export const useModelClone = (
  url: string,
  tints?: MaterialTints,
  hidden?: string
): THREE.Object3D => {
  const { scene } = useGLTF(url);
  const tintKey = JSON.stringify(tints ?? {});

  return useMemo(() => {
    let variants = templates.get(scene);
    if (!variants) templates.set(scene, (variants = new Map()));
    const key = `${tintKey}|${hidden ?? ''}`;
    let template = variants.get(key);
    if (!template) {
      template = mergeByColour(scene, JSON.parse(tintKey) as MaterialTints, hidden);
      variants.set(key, template);
    }
    // Clones share geometry and material, so they cost little memory
    return template.clone(true);
  }, [scene, tintKey, hidden]);
};

export const GltfModel: React.FC<{
  url: string;
  tints?: MaterialTints;
  /** Meshes whose material name starts with this are not drawn. */
  hidden?: string;
}> = ({ url, tints, hidden }) => {
  const model = useModelClone(url, tints, hidden);
  return <primitive object={model} />;
};
