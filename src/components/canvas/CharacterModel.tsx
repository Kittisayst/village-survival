import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { useGameStore } from '../../store/useGameStore';
import { MaterialTints, modelUrl, useModelClone } from './GltfModel';

// Built by art/blender/characters.py as rigid parts with joint origins
export type CharacterKind = 'villager' | 'soldier' | 'archer' | 'bandit' | 'bandit_boss';
export type Pose = 'idle' | 'walk' | 'work' | 'attack' | 'carry';

const characterUrl = (kind: CharacterKind) => modelUrl(`characters/${kind}.glb`);
(['villager', 'soldier', 'archer', 'bandit', 'bandit_boss'] as CharacterKind[]).forEach((kind) =>
  useGLTF.preload(characterUrl(kind))
);

type Angles = { armL: number; armR: number; legL: number; legR: number };

/** Joint angles around X; a negative arm angle swings the hand forward. */
const poseAngles = (pose: Pose, kind: CharacterKind, t: number): Angles => {
  if (pose === 'walk') {
    const s = Math.sin(t * 10);
    return { armL: -s * 0.55, armR: s * 0.55, legL: s * 0.65, legR: -s * 0.65 };
  }
  if (pose === 'carry') {
    const s = Math.sin(t * 10);
    return { armL: -1.15, armR: -1.15, legL: s * 0.5, legR: -s * 0.5 };
  }
  if (pose === 'work') {
    return { armL: -0.2, armR: -1.1 + Math.sin(t * 12) * 0.85, legL: 0, legR: 0 };
  }
  if (pose === 'attack') {
    // The bow is in the left hand; the right hand draws the string
    if (kind === 'archer') {
      return { armL: -1.5, armR: -1.2 + Math.max(0, Math.sin(t * 6)) * 0.5, legL: 0.2, legR: -0.2 };
    }
    return { armL: -0.5, armR: -1.2 + Math.sin(t * 15) * 1.1, legL: 0.3, legR: -0.3 };
  }
  const breathe = Math.sin(t * 2) * 0.06;
  return { armL: breathe, armR: -breathe, legL: 0, legR: 0 };
};

export const CharacterModel: React.FC<{
  kind: CharacterKind;
  tints?: MaterialTints;
  /** Name of the tool to hold, e.g. "axe"; other Tool_* parts are hidden. */
  tool?: string;
  /** Read every frame, because positions and states change without re-rendering. */
  getPose: () => Pose;
  phase?: number;
}> = ({ kind, tints, tool, getPose, phase = 0 }) => {
  const model = useModelClone(characterUrl(kind), tints);
  const time = useRef(phase);

  const joints = useMemo(() => {
    const find = (name: string) => model.getObjectByName(name) ?? new THREE.Object3D();
    return { armL: find('ArmL'), armR: find('ArmR'), legL: find('LegL'), legR: find('LegR') };
  }, [model]);

  useMemo(() => {
    model.traverse((o) => {
      if (o.name.startsWith('Tool_') && o.parent?.name === 'ArmR') {
        // Single-tool characters always show theirs
        o.visible = kind !== 'villager' || o.name === `Tool_${tool}`;
      }
    });
  }, [model, kind, tool]);

  useFrame((_, delta) => {
    const speed = useGameStore.getState().gameSpeed;
    if (speed === 0) return; // freeze while paused
    time.current += delta * speed;
    const angles = poseAngles(getPose(), kind, time.current);
    joints.armL.rotation.x = angles.armL;
    joints.armR.rotation.x = angles.armR;
    joints.legL.rotation.x = angles.legL;
    joints.legR.rotation.x = angles.legR;
  });

  return <primitive object={model} />;
};
