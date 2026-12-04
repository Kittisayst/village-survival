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

// Shared window/lantern material whose emissive intensity rises smoothly at dusk/night
export const nightWindowMaterial = new THREE.MeshStandardMaterial({
  color: '#f6c667',
  emissive: '#ffaa33',
  emissiveIntensity: 0.08,
  roughness: 0.35,
  metalness: 0.05,
});

/** Smooth 0..1 night-glow factor: ramps up 17:30->19:30, stays lit overnight, fades 05:00->06:30. */
export function nightGlowFactor(timeOfDay: number): number {
  const hour = timeOfDay * 24;
  if (hour >= 19.5 || hour < 5.0) return 1;
  if (hour >= 17.5) return (hour - 17.5) / 2.0;
  if (hour < 6.5) return 1 - (hour - 5.0) / 1.5;
  return 0;
}

const isWindowMaterial = (name: string) =>
  name.startsWith('Glass') || name.startsWith('LanternGlow');

// The models are flat/vertex-shaded colours, so two shared materials (matte + metal) draw them all
const painted = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.84, metalness: 0.04 });
const paintedMetal = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.34,
  metalness: 0.74,
});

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
      const mat = mesh.material as THREE.MeshStandardMaterial;
      if (isWindowMaterial(mat.name)) {
        mesh.material = nightWindowMaterial;
        return false;
      }
      const emissive = mat.emissive;
      return !emissive || emissive.r + emissive.g + emissive.b === 0;
    });
    if (pieces.length === 0) continue;

    const matteGeos: THREE.BufferGeometry[] = [];
    const metalGeos: THREE.BufferGeometry[] = [];
    for (const mesh of pieces) {
      parent.remove(mesh);
      const material = mesh.material as THREE.MeshStandardMaterial;
      if (hidden && material.name.startsWith(hidden)) continue;

      const tint = entries.find(([prefix]) => material.name.startsWith(prefix));
      const colour = tint ? new THREE.Color(tint[1]) : material.color;
      const geometry = new THREE.BufferGeometry();
      const posAttr = mesh.geometry.getAttribute('position');
      const normAttr = mesh.geometry.getAttribute('normal');
      const srcColor = mesh.geometry.getAttribute('color');
      geometry.setIndex(mesh.geometry.getIndex());
      geometry.setAttribute('position', posAttr);
      geometry.setAttribute('normal', normAttr);

      const count = posAttr.count;
      const colours = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        let ao = 1.0;
        if (srcColor) {
          // Multiply material colour by Blender-baked vertex AO/gradient
          colours[i * 3] = colour.r * srcColor.getX(i);
          colours[i * 3 + 1] = colour.g * srcColor.getY(i);
          colours[i * 3 + 2] = colour.b * srcColor.getZ(i);
          continue;
        }
        // Procedural contact AO & directional sky-bounce shading when no baked vertex colour exists
        const y = posAttr.getY(i);
        const ny = normAttr ? normAttr.getY(i) : 0;
        const groundAO = 0.78 + 0.22 * Math.min(1, Math.max(0, y / 0.85));
        const skyBounce = ny > 0.35 ? 1.0 + 0.08 * ny : ny < -0.25 ? 0.84 : 1.0;
        ao = groundAO * skyBounce;
        colours[i * 3] = Math.min(1, colour.r * ao);
        colours[i * 3 + 1] = Math.min(1, colour.g * ao);
        colours[i * 3 + 2] = Math.min(1, colour.b * ao);
      }
      geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
      if ((material.metalness ?? 0) >= 0.35) {
        metalGeos.push(geometry);
      } else {
        matteGeos.push(geometry);
      }
    }
    if (matteGeos.length > 0) {
      const merged = new THREE.Mesh(mergeGeometries(matteGeos), painted);
      merged.name = `${parent.name}_merged`;
      parent.add(merged);
    }
    if (metalGeos.length > 0) {
      const mergedMetal = new THREE.Mesh(mergeGeometries(metalGeos), paintedMetal);
      mergedMetal.name = `${parent.name}_merged_metal`;
      parent.add(mergedMetal);
    }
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
