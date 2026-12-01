import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { useGameStore } from '../../store/useGameStore';
import { MaterialTints, modelUrl, useModelClone } from './GltfModel';

// Built by art/blender/characters.py as rigid parts with joint origins
export type CharacterKind = 'villager' | 'soldier' | 'archer' | 'bandit' | 'bandit_boss';
export type Pose = 'idle' | 'walk' | 'work' | 'attack' | 'carry' | 'sit' | 'sleep';

const characterUrl = (kind: string) => modelUrl(`characters/${kind}.glb`);
(['villager', 'soldier', 'archer', 'bandit', 'bandit_boss'] as CharacterKind[]).forEach((kind) =>
  useGLTF.preload(characterUrl(kind))
);

/** Models are life-size to the grid; the camera is far, so units are drawn larger. */
const UNIT_SCALE = 1.35;

type Angles = { armL: number; armR: number; legL: number; legR: number };

/** Joint angles around X; a negative arm angle swings the hand forward. */
const poseAngles = (pose: Pose, bow: boolean, t: number): Angles => {
  if (pose === 'walk') {
    const s = Math.sin(t * 10);
    return { armL: -s * 0.55, armR: s * 0.55, legL: s * 0.65, legR: -s * 0.65 };
  }
  if (pose === 'carry') {
    const s = Math.sin(t * 10);
    return { armL: -1.15, armR: -1.15, legL: s * 0.5, legR: -s * 0.5 };
  }
  if (pose === 'sit') {
    // Legs stretched out towards the fire, hands resting on the knees
    const breathe = Math.sin(t * 1.6) * 0.03;
    return { armL: -0.7 + breathe, armR: -0.7 - breathe, legL: -1.5, legR: -1.5 };
  }
  if (pose === 'sleep') {
    const breathe = Math.sin(t * 1.3) * 0.03;
    return { armL: 0.12 + breathe, armR: -0.12 - breathe, legL: 0, legR: 0 };
  }
  // The bow is in the left hand; the right hand draws the string
  if (bow && (pose === 'attack' || pose === 'work')) {
    return { armL: -1.5, armR: -1.2 + Math.max(0, Math.sin(t * 6)) * 0.5, legL: 0.2, legR: -0.2 };
  }
  if (pose === 'work') {
    return { armL: -0.2, armR: -1.1 + Math.sin(t * 12) * 0.85, legL: 0, legR: 0 };
  }
  if (pose === 'attack') {
    return { armL: -0.5, armR: -1.2 + Math.sin(t * 15) * 1.1, legL: 0.3, legR: -0.3 };
  }
  const breathe = Math.sin(t * 2) * 0.06;
  return { armL: breathe, armR: -breathe, legL: 0, legR: 0 };
};

/** Where the whole body goes for a resting pose: [tilt, height, forward shift]. */
const restTransform = (pose: Pose): [number, number, number] => {
  if (pose === 'sleep') return [-Math.PI / 2, 0.19, 0.2]; // lying on the back, feet to the fire
  if (pose === 'sit') return [0, -0.26, -0.25]; // hips on the ground
  return [0, 0, 0];
};

export const CharacterModel: React.FC<{
  kind: CharacterKind;
  tints?: MaterialTints;
  /** Villager job; picks the Hat_<job> and Gear_<job> parts. */
  job?: string;
  /** Name of the tool to hold, e.g. "axe"; other Tool_* parts are hidden. */
  tool?: string;
  /** Read every frame, because positions and states change without re-rendering. */
  getPose: () => Pose;
  phase?: number;
}> = ({ kind, tints, job, tool, getPose, phase = 0 }) => {
  const model = useModelClone(characterUrl(kind), tints);
  const time = useRef(phase);
  const body = useRef<THREE.Group>(null);

  const joints = useMemo(() => {
    const find = (name: string) => model.getObjectByName(name) ?? new THREE.Object3D();
    const parts = { armL: find('ArmL'), armR: find('ArmR'), legL: find('LegL'), legR: find('LegR') };
    // Arms and tools are too thin to be worth their own shadow pass
    [parts.armL, parts.armR].forEach((arm) => arm.traverse((o) => (o.castShadow = false)));
    return parts;
  }, [model]);

  useMemo(() => {
    // Only villagers share one model; the others keep every part they were built with
    if (kind !== 'villager') return;
    const is = (name: string, target: string) =>
      target !== '' && (name === target || name.startsWith(`${target}_`));
    const hat = `Hat_${job}`;
    const gear = `Gear_${job}`;
    const held = tool ? `Tool_${tool}` : '';
    model.traverse((o) => {
      if (o.name.startsWith('Hat_')) o.visible = is(o.name, hat);
      else if (o.name.startsWith('Gear_')) o.visible = is(o.name, gear);
      else if (o.name.startsWith('Tool_')) o.visible = is(o.name, held);
    });
  }, [model, kind, job, tool]);

  const bow = kind === 'archer' || tool === 'bow';

  useFrame((_, delta) => {
    const speed = useGameStore.getState().gameSpeed;
    if (speed === 0) return; // freeze while paused
    time.current += delta * speed;
    const pose = getPose();
    const angles = poseAngles(pose, bow, time.current);
    joints.armL.rotation.x = angles.armL;
    joints.armR.rotation.x = angles.armR;
    joints.legL.rotation.x = angles.legL;
    joints.legR.rotation.x = angles.legR;

    // Lie down or sit by easing the whole body, so it settles rather than snaps
    const group = body.current;
    if (group) {
      const [tilt, height, shift] = restTransform(pose);
      const ease = 1 - Math.exp(-delta * 6);
      group.rotation.x += (tilt - group.rotation.x) * ease;
      group.position.y += (height - group.position.y) * ease;
      group.position.z += (shift - group.position.z) * ease;
    }
  });

  return (
    <group ref={body}>
      <primitive object={model} scale={UNIT_SCALE} />
    </group>
  );
};


// Built by art/blender/animals.py
export type AnimalKind = 'wolf' | 'bear' | 'deer';
(['wolf', 'bear', 'deer'] as AnimalKind[]).forEach((kind) => useGLTF.preload(characterUrl(kind)));

const ANIMAL_JOINTS = ['LegFL', 'LegFR', 'LegBL', 'LegBR', 'Head', 'Tail'] as const;

export const AnimalModel: React.FC<{ kind: AnimalKind; getPose: () => Pose }> = ({
  kind,
  getPose,
}) => {
  const model = useModelClone(characterUrl(kind));
  const time = useRef(0);

  const joints = useMemo(
    () => ANIMAL_JOINTS.map((name) => model.getObjectByName(name) ?? new THREE.Object3D()),
    [model]
  );

  useFrame((_, delta) => {
    const speed = useGameStore.getState().gameSpeed;
    if (speed === 0) return; // freeze while paused
    time.current += delta * speed;
    const t = time.current;
    const pose = getPose();
    const [frontL, frontR, backL, backR, head, tail] = joints;
    // Diagonal pairs move together when running
    const stride = pose === 'walk' ? Math.sin(t * (kind === 'bear' ? 8 : 12)) * 0.6 : 0;
    const bite = pose === 'attack' ? Math.max(0, Math.sin(t * 9)) : 0;
    frontL.rotation.x = stride - bite * 0.7;
    backR.rotation.x = stride;
    frontR.rotation.x = -stride;
    backL.rotation.x = -stride;
    head.rotation.x = pose === 'attack' ? bite * 0.5 - 0.15 : Math.sin(t * 2) * 0.07;
    tail.rotation.y = Math.sin(t * (pose === 'idle' ? 3 : 7)) * 0.3;
  });

  return <primitive object={model} scale={UNIT_SCALE} />;
};
