import React, { useEffect, useMemo } from 'react';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';

export const modelUrl = (path: string): string => `${import.meta.env.BASE_URL}models/${path}`;

/** Recolours every material whose name starts with the key, e.g. { Roof: '#f1f5f9' }. */
export type MaterialTints = Record<string, string>;

/** A private copy of a loaded model, with shadows on and optional material tints. */
export const useModelClone = (url: string, tints?: MaterialTints): THREE.Object3D => {
  const { scene } = useGLTF(url);
  const tintKey = JSON.stringify(tints ?? {});

  const { model, ownMaterials } = useMemo(() => {
    const clone = scene.clone(true);
    const entries = Object.entries(JSON.parse(tintKey) as MaterialTints);
    const tinted = new Map<THREE.Material, THREE.Material>();
    clone.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      const material = mesh.material as THREE.MeshStandardMaterial;
      const match = entries.find(([prefix]) => material.name.startsWith(prefix));
      if (!match) return;
      let copy = tinted.get(material) as THREE.MeshStandardMaterial | undefined;
      if (!copy) {
        copy = material.clone();
        copy.color.set(match[1]);
        tinted.set(material, copy);
      }
      mesh.material = copy;
    });
    return { model: clone, ownMaterials: [...tinted.values()] };
  }, [scene, tintKey]);

  useEffect(() => () => ownMaterials.forEach((m) => m.dispose()), [ownMaterials]);

  return model;
};

export const GltfModel: React.FC<{ url: string; tints?: MaterialTints }> = ({ url, tints }) => {
  const model = useModelClone(url, tints);
  return <primitive object={model} />;
};
