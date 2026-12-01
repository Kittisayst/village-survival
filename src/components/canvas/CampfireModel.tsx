import React, { useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { modelUrl, useModelClone } from './GltfModel';

// Built in art/blender/campfire.blend. Meshes named Flame_* are animated here.
const MODEL_URL = modelUrl('buildings/campfire.glb');

export const CampfireModel: React.FC<{ lit?: boolean }> = ({ lit = true }) => {
  const model = useModelClone(MODEL_URL);

  const flames = useMemo(() => {
    const found: THREE.Object3D[] = [];
    model.traverse((o) => {
      if (!o.name.startsWith('Flame_')) return;
      o.castShadow = false;
      o.receiveShadow = false;
      found.push(o);
    });
    return found;
  }, [model]);

  useMemo(() => {
    flames.forEach((flame) => (flame.visible = lit));
  }, [flames, lit]);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    flames.forEach((flame, i) => {
      const phase = i * 1.7;
      flame.scale.y = 1 + Math.sin(t * 9 + phase) * 0.12 + Math.sin(t * 23 + phase) * 0.06;
      flame.rotation.y = Math.sin(t * 3 + phase) * 0.25;
    });
  });

  return <primitive object={model} />;
};

useGLTF.preload(MODEL_URL);
