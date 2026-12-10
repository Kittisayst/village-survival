import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { useGameStore } from '../../store/useGameStore';
import { MaterialTints, modelUrl, useModelClone } from './GltfModel';

export type CharacterKind =
  | 'villager'
  | 'villager_female'
  | 'soldier'
  | 'shieldbearer'
  | 'archer'
  | 'bandit'
  | 'bandit_archer'
  | 'bandit_raider'
  | 'bandit_boss';

export type Pose =
  | 'idle'
  | 'walk'
  | 'work'
  | 'chop'
  | 'farm'
  | 'forage'
  | 'sew'
  | 'attack'
  | 'heavy_attack'
  | 'shield'
  | 'carry'
  | 'push_cart'
  | 'eat'
  | 'heal'
  | 'sit'
  | 'sleep';

const characterUrl = (kind: string) => modelUrl(`characters/${kind}.glb`);
// Eagerly preload starting villager models; defer combat/late-game units to idle time for faster boot
(['villager', 'villager_female'] as CharacterKind[]).forEach((kind) =>
  useGLTF.preload(characterUrl(kind))
);
if (typeof window !== 'undefined') {
  const deferredKinds: CharacterKind[] = [
    'soldier',
    'archer',
    'shieldbearer',
    'bandit',
    'bandit_archer',
    'bandit_raider',
    'bandit_boss',
  ];
  let idx = 0;
  const preloadNext = () => {
    const end = Math.min(idx + 2, deferredKinds.length);
    for (; idx < end; idx++) {
      useGLTF.preload(characterUrl(deferredKinds[idx]));
    }
    if (idx < deferredKinds.length) {
      const ric = (
        window as Window & {
          requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => void;
        }
      ).requestIdleCallback;
      if (ric) ric(preloadNext, { timeout: 2500 });
      else window.setTimeout(preloadNext, 700);
    }
  };
  window.setTimeout(preloadNext, 2200);
}

/** Models are life-size to the grid; the camera is far, so units are drawn larger. */
const UNIT_SCALE = 1.35;

type Angles = { armL: number; armR: number; legL: number; legR: number };

/** Joint angles around X; a negative arm angle swings the hand forward. */
const poseAngles = (pose: Pose, bow: boolean, t: number): Angles => {
  if (pose === 'walk') {
    const s = Math.sin(t * 10);
    return { armL: -s * 0.55, armR: s * 0.55, legL: s * 0.65, legR: -s * 0.65 };
  }
  if (pose === 'push_cart') {
    const s = Math.sin(t * 9);
    return { armL: -1.25, armR: -1.25, legL: s * 0.55, legR: -s * 0.55 };
  }
  if (pose === 'carry') {
    const s = Math.sin(t * 10);
    return { armL: -1.15, armR: -1.15, legL: s * 0.5, legR: -s * 0.5 };
  }
  if (pose === 'eat') {
    // Left arm cradles soup bowl; right arm scoops to mouth then pauses to chew
    const cycle = ((t % 2.2) + 2.2) % 2.2;
    const scoop = cycle < 0.75 ? Math.sin((cycle / 0.75) * Math.PI) * 0.58 : 0;
    return { armL: -0.95, armR: -0.92 - scoop, legL: -1.5, legR: -1.5 };
  }
  if (pose === 'heal') {
    const mix = Math.sin(t * 7) * 0.28;
    return { armL: -0.95 + mix, armR: -1.05 - mix, legL: 0, legR: 0 };
  }
  if (pose === 'chop') {
    // Heavy overhead axe/pickaxe/hammer strike
    const swing = Math.sin(t * 11);
    return { armL: -0.45 + swing * 0.35, armR: -1.42 + swing * 1.05, legL: 0.14, legR: -0.14 };
  }
  if (pose === 'farm') {
    // Rhythmic hoeing motion
    const hoe = Math.sin(t * 7.5);
    return { armL: -0.95 + hoe * 0.42, armR: -1.15 + hoe * 0.52, legL: 0.12, legR: -0.12 };
  }
  if (pose === 'forage') {
    // Crouching forward, plucking herbs/berries/mushrooms with both hands
    const pluck = Math.sin(t * 8.5) * 0.32;
    return { armL: -1.05 + pluck, armR: -1.05 - pluck, legL: -0.22, legR: -0.22 };
  }
  if (pose === 'sew') {
    // Quick alternating tailoring/stitching motion
    const stitch = Math.sin(t * 14);
    return { armL: -0.88 + stitch * 0.22, armR: -0.95 - stitch * 0.28, legL: 0, legR: 0 };
  }
  if (pose === 'sit') {
    const breathe = Math.sin(t * 1.6) * 0.03;
    return { armL: -0.7 + breathe, armR: -0.7 - breathe, legL: -1.5, legR: -1.5 };
  }
  if (pose === 'sleep') {
    // Cozy sleeping pose: gently curled arms & slightly bent knees with slow breathing
    const breathe = Math.sin(t * 1.45) * 0.05;
    const shift = Math.sin(t * 0.42) * 0.08;
    return {
      armL: -0.35 + breathe,
      armR: -0.58 - breathe,
      legL: -0.24 + shift,
      legR: -0.10 - shift,
    };
  }
  if (pose === 'shield') {
    // Left arm raises tower shield forward; right arm thrusts short sword
    return { armL: -1.35, armR: -1.0 + Math.sin(t * 11) * 0.75, legL: 0.25, legR: -0.25 };
  }
  if (pose === 'heavy_attack') {
    // Overhead two-handed war-axe smash
    const smash = -1.6 + Math.sin(t * 9) * 1.25;
    return { armL: smash * 0.8, armR: smash, legL: 0.35, legR: -0.35 };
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

/** Where the whole body goes for a resting or leaning pose: [tilt, height, forward shift]. */
const restTransform = (pose: Pose, t: number): [number, number, number] => {
  if (pose === 'sleep') {
    const chestRise = Math.sin(t * 1.45) * 0.014;
    return [-Math.PI / 2, 0.19 + chestRise, 0.2];
  }
  if (pose === 'eat') return [0.04, -0.26, -0.25];
  if (pose === 'sit') return [0, -0.26, -0.25];
  if (pose === 'forage') return [0.24, -0.06, 0.04];
  if (pose === 'farm') return [0.14 + Math.sin(t * 7.5) * 0.06, -0.02, 0.02];
  if (pose === 'chop') return [0.08 + Math.sin(t * 11) * 0.07, 0, 0];
  return [0, 0, 0];
};

export const CharacterModel: React.FC<{
  kind: CharacterKind;
  tints?: MaterialTints;
  job?: string;
  tool?: string;
  getPose: () => Pose;
  phase?: number;
  /** Optional current HP so taking a hit triggers a brief recoil shake. */
  hp?: number;
}> = ({ kind, tints, job, tool, getPose, phase = 0, hp }) => {
  const model = useModelClone(characterUrl(kind), tints);
  const time = useRef(phase);
  const body = useRef<THREE.Group>(null);
  const prevHp = useRef(hp);
  const hitRecoil = useRef(0);

  const joints = useMemo(() => {
    const find = (name: string) => model.getObjectByName(name) ?? new THREE.Object3D();
    const parts = { armL: find('ArmL'), armR: find('ArmR'), legL: find('LegL'), legR: find('LegR') };
    [parts.armL, parts.armR].forEach((arm) => arm.traverse((o) => (o.castShadow = false)));
    return parts;
  }, [model]);

  useMemo(() => {
    if (kind !== 'villager' && kind !== 'villager_female') return;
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

  const bow = kind === 'archer' || kind === 'bandit_archer' || tool === 'bow';

  useFrame((_, delta) => {
    const speed = useGameStore.getState().gameSpeed;
    if (speed === 0) return;
    time.current += delta * speed;

    if (hp !== undefined && prevHp.current !== undefined && hp < prevHp.current) {
      hitRecoil.current = 1;
    }
    prevHp.current = hp;
    if (hitRecoil.current > 0) {
      hitRecoil.current = Math.max(0, hitRecoil.current - delta * 5);
    }

    const pose = getPose();
    const angles = poseAngles(pose, bow, time.current);
    joints.armL.rotation.x = angles.armL;
    joints.armR.rotation.x = angles.armR;
    joints.legL.rotation.x = angles.legL;
    joints.legR.rotation.x = angles.legR;

    const group = body.current;
    if (group) {
      const [tilt, height, shift] = restTransform(pose, time.current);
      const isMoving = pose === 'walk' || pose === 'carry' || pose === 'push_cart';
      const bounce = isMoving ? Math.abs(Math.sin(time.current * 10)) * 0.045 : 0;
      const sway = isMoving
        ? Math.sin(time.current * 10) * 0.04
        : pose === 'sleep'
          ? 0.20 + Math.sin(time.current * 0.42) * 0.09
          : 0;
      const recoilTilt = hitRecoil.current * -0.25;
      const ease = 1 - Math.exp(-delta * 8);
      group.rotation.x += (tilt + recoilTilt - group.rotation.x) * ease;
      group.rotation.z += (sway - group.rotation.z) * ease;
      group.position.y += (height + bounce - group.position.y) * ease;
      group.position.z += (shift - group.position.z) * ease;
      // Subtle chest breathing expansion while sleeping
      const breathScale = pose === 'sleep' ? 1 + Math.sin(time.current * 1.45) * 0.028 : 1;
      group.scale.y += (breathScale - group.scale.y) * ease;
    }
  });

  return (
    <group ref={body}>
      <primitive object={model} scale={UNIT_SCALE} />
    </group>
  );
};

export type AnimalKind = 'wolf' | 'bear' | 'deer' | 'boar' | 'alpha_wolf';
(['wolf', 'bear', 'deer', 'boar', 'alpha_wolf'] as AnimalKind[]).forEach((kind) =>
  useGLTF.preload(characterUrl(kind))
);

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
    if (speed === 0) return;
    time.current += delta * speed;
    const t = time.current;
    const pose = getPose();
    const [frontL, frontR, backL, backR, head, tail] = joints;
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
