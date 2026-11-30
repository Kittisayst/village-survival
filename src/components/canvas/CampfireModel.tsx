import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';

// Built in art/blender/campfire.blend. Meshes named Flame_* are animated here.
const MODEL_URL = `${import.meta.env.BASE_URL}models/buildings/campfire.glb`;

export const CampfireModel: React.FC = () => {
  const { scene } = useGLTF(MODEL_URL);
  const flames = useRef<THREE.Object3D[]>([]);

  const model = useMemo(() => {
    const clone = scene.clone(true);
    const found: THREE.Object3D[] = [];
    clone.traverse((o) => {
      const isFlame = o.name.startsWith('Flame_');
      if (isFlame) found.push(o);
      if ((o as THREE.Mesh).isMesh) {
        o.castShadow = !isFlame;
        o.receiveShadow = !isFlame;
      }
    });
    flames.current = found;
    return clone;
  }, [scene]);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    flames.current.forEach((flame, i) => {
      const phase = i * 1.7;
      flame.scale.y = 1 + Math.sin(t * 9 + phase) * 0.12 + Math.sin(t * 23 + phase) * 0.06;
      flame.rotation.y = Math.sin(t * 3 + phase) * 0.25;
    });
  });

  return <primitive object={model} />;
};

useGLTF.preload(MODEL_URL);
