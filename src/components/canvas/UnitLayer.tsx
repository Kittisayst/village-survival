import { bodyTunicColor, hasCart } from '../../data/equipment';
import { modelUrl, useModelClone } from './GltfModel';
import { COAT_COLOUR } from '../../data/hides';
import React, { Suspense, useCallback, useRef, useState } from 'react';
import { ThreeEvent, useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { useGameStore } from '../../store/useGameStore';
import { useUIStore } from '../../store/useUIStore';
import { JOBS_CONFIG } from '../../data/jobsConfig';
import {
  AnimalKind,
  AnimalModel,
  CharacterKind,
  CharacterModel,
  Pose,
} from './CharacterModel';
import { ENEMY_CONFIG } from '../../data/wavesConfig';
import {
  CarcassEntity,
  DeerEntity,
  EnemyEntity,
  JobType,
  ProjectileEntity,
  ResourceType,
  VillagerEntity,
} from '../../types/game.types';
import { villagerAI } from '../../engine/VillagerAI';
import { combatSystem } from '../../engine/CombatSystem';
import { GatherPopup } from './GatherPopup';
import { VillagerPortrait } from '../ui/VillagerPortrait';
import { HAUL_LOAD } from '../../data/construction';
import { updateDeer } from '../../engine/Wildlife';
import { updateWanderers } from '../../engine/Wanderers';
import { WandererLayer } from './WandererLayer';
import { debugClock } from '../../engine/debugClock';
import { gridManager } from '../../engine/GridManager';
import { WATER_LEVEL } from '../../data/maps';
import { isNight, restPoseFor } from '../../data/restPose';
import { isIndoors } from '../../data/housing';

const RESOURCE_BUNDLE_COLORS: Record<ResourceType, string> = {
  wood: '#92400e',
  stone: '#94a3b8',
  food: '#65a30d',
  firewood: '#ea580c',
  iron: '#38bdf8',
  hide: COAT_COLOUR,
  herb: '#10b981',
  coal: '#1e293b',
};

const JOB_TOOLS: Partial<Record<JobType, string>> = {
  builder: 'hammer',
  toolsmith: 'hammer',
  lumberjack: 'axe',
  farmer: 'hoe',
  miner: 'pickaxe',
  hunter: 'bow',
  tailor: 'scissors',
  forager: 'sickle',
  healer: 'mortar',
};

/** Animated 3D bamboo fishing rod + line + bobber + water ripple for working Fishers. */
const FishingRodFX: React.FC<{ phase: number }> = ({ phase }) => {
  const rodPivotRef = useRef<THREE.Group>(null);
  const lineRef = useRef<THREE.Mesh>(null);
  const bobberRef = useRef<THREE.Group>(null);
  const rippleRef = useRef<THREE.Mesh>(null);

  // Relative Y of the river surface from the jetty deck (y = 0.28)
  const waterY = WATER_LEVEL - 0.28;
  const handX = 0.2;
  const handY = 0.56;
  const handZ = 0.14;
  const rodLen = 1.55;

  useFrame(({ clock }) => {
    const gameSpeed = useGameStore.getState().gameSpeed;
    if (gameSpeed === 0) return;
    const t = clock.getElapsedTime() * Math.max(1, gameSpeed) + phase;
    const cycle = ((t * 0.22) % 1 + 1) % 1; // ~4.5s cast -> wait -> bite/tug loop

    let rodPitch = 0.62; // radians forward from vertical
    let bobberDip = 0;
    let rippleScale = 0.6;
    let rippleOpacity = 0.28;

    if (cycle < 0.14) {
      // Cast: draw back then whip forward
      const p = cycle / 0.14;
      rodPitch = p < 0.45 ? 0.62 - (p / 0.45) * 0.72 : -0.1 + ((p - 0.45) / 0.55) * 0.78;
      bobberDip = 0.08 * (1 - p);
      rippleScale = 0.4 + p * 0.9;
      rippleOpacity = 0.45 * (1 - p * 0.5);
    } else if (cycle < 0.8) {
      // Waiting: gentle rod sway & rhythmic bobber float
      const sway = Math.sin(t * 2.4) * 0.045;
      rodPitch = 0.65 + sway;
      bobberDip = Math.sin(t * 3.8) * 0.035;
      const rPhase = (t * 0.7) % 1;
      rippleScale = 0.55 + rPhase * 1.15;
      rippleOpacity = (1 - rPhase) * 0.32;
    } else {
      // Fish bite & tug!
      const p = (cycle - 0.8) / 0.2;
      const tug = Math.sin(p * Math.PI * 3);
      rodPitch = 0.65 - Math.abs(tug) * 0.34;
      bobberDip = -Math.abs(tug) * 0.14;
      rippleScale = 0.7 + ((p * 2) % 1) * 1.65;
      rippleOpacity = 0.55 * (1 - ((p * 2) % 1));
    }

    if (rodPivotRef.current) {
      rodPivotRef.current.rotation.x = rodPitch;
    }

    // Rod tip in villager-local space (rod extends along +Y inside rodPivot rotated by rodPitch around X)
    const tipX = handX;
    const tipY = handY + Math.cos(rodPitch) * rodLen;
    const tipZ = handZ + Math.sin(rodPitch) * rodLen;

    const bobX = handX;
    const bobY = waterY + bobberDip;
    const bobZ = handZ + Math.sin(0.65) * rodLen + 0.18;

    if (bobberRef.current) {
      bobberRef.current.position.set(bobX, bobY, bobZ);
      bobberRef.current.rotation.z = Math.sin(t * 5) * 0.12;
    }

    if (lineRef.current) {
      const dx = bobX - tipX;
      const dy = bobY - tipY;
      const dz = bobZ - tipZ;
      const len = Math.max(0.05, Math.hypot(dx, dy, dz));
      lineRef.current.position.set((tipX + bobX) * 0.5, (tipY + bobY) * 0.5, (tipZ + bobZ) * 0.5);
      lineRef.current.scale.set(1, len, 1);
      lineRef.current.rotation.set(Math.atan2(dz, -dy), 0, 0);
    }

    if (rippleRef.current) {
      rippleRef.current.position.set(bobX, waterY + 0.02, bobZ);
      rippleRef.current.scale.setScalar(rippleScale);
      const mat = rippleRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = rippleOpacity;
    }
  });

  return (
    <group raycast={() => null}>
      {/* Bamboo fishing rod pivoting from right hand */}
      <group ref={rodPivotRef} position={[handX, handY, handZ]} rotation={[0.65, 0, 0]}>
        <mesh position={[0, rodLen * 0.5, 0]} castShadow>
          <cylinderGeometry args={[0.012, 0.024, rodLen, 6]} />
          <meshStandardMaterial color="#b48a4e" roughness={0.85} />
        </mesh>
      </group>

      {/* Taut fishing line connecting rod tip to floating bobber */}
      <mesh ref={lineRef}>
        <cylinderGeometry args={[0.005, 0.005, 1, 4]} />
        <meshBasicMaterial color="#e2e8f0" transparent opacity={0.75} />
      </mesh>

      {/* Red-and-white floating bobber */}
      <group ref={bobberRef} position={[handX, waterY, handZ + 1.1]}>
        <mesh position={[0, 0.03, 0]}>
          <sphereGeometry args={[0.048, 7, 6]} />
          <meshStandardMaterial color="#ef4444" roughness={0.4} />
        </mesh>
        <mesh position={[0, -0.02, 0]}>
          <sphereGeometry args={[0.044, 7, 6]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.5} />
        </mesh>
      </group>

      {/* Expanding water ripple ring around bobber */}
      <mesh ref={rippleRef} position={[handX, waterY + 0.02, handZ + 1.1]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.1, 0.16, 16]} />
        <meshBasicMaterial color="#e0f2fe" transparent opacity={0.3} depthWrite={false} />
      </mesh>
    </group>
  );
};

/** 3D Hot Soup Bowl + Lao Sticky-Rice Basket (ຕິບເຂົ້າ) + rising steam shown while a villager eats. */
const MealProps: React.FC = () => {
  const steamRef = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (!steamRef.current) return;
    const t = clock.getElapsedTime();
    steamRef.current.children.forEach((child, i) => {
      const phase = ((t * 0.85 + i * 0.33) % 1 + 1) % 1;
      child.position.y = phase * 0.34;
      child.position.x = Math.sin(t * 3 + i * 2) * 0.03;
      const s = 0.6 + phase * 0.7;
      child.scale.setScalar(s);
      const m = (child as THREE.Mesh).material as THREE.MeshBasicMaterial;
      m.opacity = (1 - phase) * 0.45;
    });
  });

  return (
    <group position={[0, 0.22, -0.02]}>
      {/* Wooden soup bowl in lap/hands */}
      <mesh position={[0.04, 0.14, 0.20]}>
        <cylinderGeometry args={[0.105, 0.072, 0.075, 9]} />
        <meshStandardMaterial color="#784421" roughness={0.85} />
      </mesh>
      <mesh position={[0.04, 0.175, 0.20]}>
        <cylinderGeometry args={[0.09, 0.09, 0.015, 9]} />
        <meshStandardMaterial color="#d97706" emissive="#b45309" emissiveIntensity={0.35} roughness={0.4} />
      </mesh>
      {/* Rising warm steam wisps */}
      <group ref={steamRef} position={[0.04, 0.20, 0.20]}>
        {[0, 1, 2].map((i) => (
          <mesh key={i}>
            <sphereGeometry args={[0.032, 6, 5]} />
            <meshBasicMaterial color="#f8fafc" transparent opacity={0.35} depthWrite={false} />
          </mesh>
        ))}
      </group>
      {/* Traditional Lao bamboo sticky-rice basket (ຕິບເຂົ້າ / Kratib) beside the villager */}
      <group position={[-0.24, -0.11, 0.16]}>
        <mesh>
          <cylinderGeometry args={[0.085, 0.075, 0.13, 9]} />
          <meshStandardMaterial color="#cfa056" roughness={0.88} />
        </mesh>
        <mesh position={[0, 0.075, 0]}>
          <cylinderGeometry args={[0.072, 0.09, 0.045, 9]} />
          <meshStandardMaterial color="#b8843b" roughness={0.86} />
        </mesh>
        <mesh position={[0, -0.075, 0]}>
          <cylinderGeometry args={[0.055, 0.068, 0.03, 8]} />
          <meshStandardMaterial color="#7a5224" roughness={0.9} />
        </mesh>
      </group>
    </group>
  );
};

/** Resting at the campfire: arrived, not still walking to a seat. */
const isAtFire = (v: VillagerEntity) =>
  v.state === 'GATHERING' && v.path.length === 0 && !isIndoors(v);

/** Sat down with a meal. */
const isEating = (v: VillagerEntity) => v.state === 'SEEKING_FOOD' && v.path.length === 0;

const HandcartMesh: React.FC = () => {
  const model = useModelClone(modelUrl('characters/handcart.glb'));
  return <primitive object={model} position={[0, 0, 0.72]} scale={0.9} />;
};

/** The torch a guard carries on their rounds. */
const Torch: React.FC<{ villager: VillagerEntity }> = ({ villager }) => {
  const flameRef = useRef<THREE.Group>(null);
  const lightRef = useRef<THREE.PointLight>(null);

  useFrame(({ clock }) => {
    const { timeOfDay, enemies } = useGameStore.getState();
    const lit = isNight(timeOfDay) || enemies.length > 0;
    const flicker = 1 + Math.sin(clock.getElapsedTime() * 14) * 0.12;
    if (flameRef.current) {
      flameRef.current.visible = lit && !isIndoors(villager);
      flameRef.current.scale.setScalar(flicker);
    }
    // Dimmed, not hidden: changing the number of lights would rebuild every shader
    if (lightRef.current) {
      lightRef.current.intensity = lit && !isIndoors(villager) ? 7 * flicker : 0;
    }
  });

  return (
    <group position={[-0.28, 0.62, 0.14]}>
      <mesh>
        <cylinderGeometry args={[0.025, 0.02, 0.5, 6]} />
        <meshStandardMaterial color="#6b4423" roughness={0.9} />
      </mesh>
      <group ref={flameRef} position={[0, 0.32, 0]}>
        <mesh>
          <coneGeometry args={[0.08, 0.2, 7]} />
          <meshBasicMaterial color="#fb923c" />
        </mesh>
        <mesh position={[0, -0.03, 0]}>
          <sphereGeometry args={[0.05, 7, 6]} />
          <meshBasicMaterial color="#fde047" />
        </mesh>
      </group>
      <pointLight ref={lightRef} position={[0, 0.4, 0]} color="#fb923c" distance={7} decay={2} />
    </group>
  );
};

/**
 * 3D Lao woven bamboo backpack (ຖົງຕິດຕົວ) with distinct 3D resource contents
 * (wood logs, stone chunks, blue/rust iron ore, glossy black coal, food, herbs, hides).
 * Toggles active resource mesh in place via ref for zero React re-renders.
 */
const ResourcePack3D: React.FC<{
  packRef: React.RefObject<THREE.Group>;
  contentsRef: React.RefObject<THREE.Group>;
  position: [number, number, number];
  showStraps?: boolean;
}> = ({ packRef, contentsRef, position, showStraps = true }) => (
  <group ref={packRef} position={position} visible={false}>
    {/* Woven Lao bamboo pack basket */}
    <mesh position={[0, 0.14, 0]} castShadow>
      <cylinderGeometry args={[0.155, 0.115, 0.28, 8]} />
      <meshStandardMaterial color="#c99c52" roughness={0.9} flatShading />
    </mesh>
    {/* Dark bamboo top & bottom weave rims */}
    <mesh position={[0, 0.275, 0]}>
      <cylinderGeometry args={[0.165, 0.16, 0.032, 8]} />
      <meshStandardMaterial color="#875b28" roughness={0.9} flatShading />
    </mesh>
    <mesh position={[0, 0.02, 0]}>
      <cylinderGeometry args={[0.122, 0.118, 0.03, 8]} />
      <meshStandardMaterial color="#7a5122" roughness={0.92} flatShading />
    </mesh>
    {showStraps && (
      <>
        <mesh position={[-0.085, 0.17, 0.11]} rotation={[0.15, 0, 0]}>
          <boxGeometry args={[0.032, 0.24, 0.024]} />
          <meshStandardMaterial color="#5c3a1e" roughness={0.92} />
        </mesh>
        <mesh position={[0.085, 0.17, 0.11]} rotation={[0.15, 0, 0]}>
          <boxGeometry args={[0.032, 0.24, 0.024]} />
          <meshStandardMaterial color="#5c3a1e" roughness={0.92} />
        </mesh>
      </>
    )}

    {/* Resource-specific 3D contents protruding from basket top */}
    <group ref={contentsRef} position={[0, 0.26, 0]}>
      {/* 0: wood — 3 round timber logs with pale cut ends */}
      <group name="wood" visible={false}>
        {[
          [-0.055, 0.08, 0.02, 0.08, -0.14],
          [0.055, 0.09, -0.02, -0.06, 0.12],
          [0.0, 0.11, 0.04, -0.12, 0.04],
        ].map(([x, y, z, rx, rz], i) => (
          <group key={i} position={[x, y, z]} rotation={[rx, 0, rz]}>
            <mesh castShadow>
              <cylinderGeometry args={[0.042, 0.045, 0.24, 6]} />
              <meshStandardMaterial color="#7a4622" roughness={0.92} flatShading />
            </mesh>
            <mesh position={[0, 0.122, 0]}>
              <cylinderGeometry args={[0.038, 0.038, 0.01, 6]} />
              <meshStandardMaterial color="#d4aa72" roughness={0.85} />
            </mesh>
          </group>
        ))}
      </group>

      {/* 1: firewood — split warm orange-brown billets */}
      <group name="firewood" visible={false}>
        {[
          [-0.05, 0.08, 0.03, 0.1, -0.15],
          [0.05, 0.08, -0.02, -0.08, 0.14],
          [0.01, 0.10, -0.04, 0.06, 0.02],
        ].map(([x, y, z, rx, rz], i) => (
          <mesh key={i} position={[x, y, z]} rotation={[rx, 0.4, rz]} castShadow>
            <boxGeometry args={[0.065, 0.22, 0.055]} />
            <meshStandardMaterial color={i === 1 ? '#c25920' : '#9a4418'} roughness={0.9} flatShading />
          </mesh>
        ))}
      </group>

      {/* 2: stone — chunky angular pale-grey limestone boulders */}
      <group name="stone" visible={false}>
        <mesh position={[-0.045, 0.05, 0.02]} rotation={[0.3, 0.5, 0.2]} castShadow>
          <dodecahedronGeometry args={[0.095, 0]} />
          <meshStandardMaterial color="#bdb7ae" roughness={0.9} flatShading />
        </mesh>
        <mesh position={[0.06, 0.045, -0.025]} rotation={[0.8, 0.2, 0.4]} castShadow>
          <dodecahedronGeometry args={[0.082, 0]} />
          <meshStandardMaterial color="#918b82" roughness={0.92} flatShading />
        </mesh>
        <mesh position={[0.01, 0.12, 0.0]} rotation={[0.4, 1.1, 0.1]} castShadow>
          <dodecahedronGeometry args={[0.072, 0]} />
          <meshStandardMaterial color="#d1cbc2" roughness={0.88} flatShading />
        </mesh>
      </group>

      {/* 3: iron — gleaming steel-blue & rust-orange metallic ore chunks */}
      <group name="iron" visible={false}>
        <mesh position={[-0.045, 0.07, 0.02]} rotation={[0.4, 0.3, 0.5]} castShadow>
          <octahedronGeometry args={[0.095, 0]} />
          <meshStandardMaterial color="#67b8e8" metalness={0.82} roughness={0.25} flatShading />
        </mesh>
        <mesh position={[0.055, 0.06, -0.02]} rotation={[0.2, 0.8, -0.3]} castShadow>
          <octahedronGeometry args={[0.085, 0]} />
          <meshStandardMaterial color="#d96b27" metalness={0.45} roughness={0.42} flatShading />
        </mesh>
        <mesh position={[0.01, 0.13, 0.01]} rotation={[0.6, 0.2, 0.2]} castShadow>
          <octahedronGeometry args={[0.072, 0]} />
          <meshStandardMaterial color="#90d5f7" metalness={0.85} roughness={0.22} flatShading />
        </mesh>
      </group>

      {/* 4: coal — glossy jet-black faceted coal chunks */}
      <group name="coal" visible={false}>
        <mesh position={[-0.045, 0.055, 0.025]} rotation={[0.4, 0.7, 0.2]} castShadow>
          <dodecahedronGeometry args={[0.092, 0]} />
          <meshStandardMaterial color="#181b22" metalness={0.55} roughness={0.18} flatShading />
        </mesh>
        <mesh position={[0.055, 0.05, -0.02]} rotation={[0.9, 0.3, 0.5]} castShadow>
          <dodecahedronGeometry args={[0.085, 0]} />
          <meshStandardMaterial color="#242933" metalness={0.45} roughness={0.24} flatShading />
        </mesh>
        <mesh position={[0.01, 0.125, -0.01]} rotation={[0.2, 1.0, 0.3]} castShadow>
          <dodecahedronGeometry args={[0.075, 0]} />
          <meshStandardMaterial color="#14171d" metalness={0.6} roughness={0.16} flatShading />
        </mesh>
      </group>

      {/* 5: food — lush green & golden harvest bundle */}
      <group name="food" visible={false}>
        <mesh position={[-0.04, 0.06, 0.02]} castShadow>
          <dodecahedronGeometry args={[0.08, 0]} />
          <meshStandardMaterial color="#84cc16" roughness={0.85} flatShading />
        </mesh>
        <mesh position={[0.05, 0.06, -0.02]} castShadow>
          <dodecahedronGeometry args={[0.075, 0]} />
          <meshStandardMaterial color="#eab308" roughness={0.85} flatShading />
        </mesh>
        <mesh position={[0.0, 0.11, 0.01]} castShadow>
          <dodecahedronGeometry args={[0.06, 0]} />
          <meshStandardMaterial color="#dc2626" roughness={0.6} flatShading />
        </mesh>
      </group>

      {/* 6: herb — bright emerald medicinal leaves */}
      <group name="herb" visible={false}>
        <mesh position={[-0.03, 0.08, 0.02]} rotation={[0.3, 0, 0.3]} castShadow>
          <coneGeometry args={[0.07, 0.18, 5]} />
          <meshStandardMaterial color="#10b981" roughness={0.85} flatShading />
        </mesh>
        <mesh position={[0.04, 0.08, -0.02]} rotation={[-0.25, 0.5, -0.3]} castShadow>
          <coneGeometry args={[0.065, 0.17, 5]} />
          <meshStandardMaterial color="#34d399" roughness={0.85} flatShading />
        </mesh>
      </group>

      {/* 7: hide — rolled leather hide */}
      <group name="hide" visible={false}>
        <mesh position={[0, 0.07, 0]} rotation={[0, 0.2, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.068, 0.068, 0.24, 7]} />
          <meshStandardMaterial color={COAT_COLOUR} roughness={0.85} flatShading />
        </mesh>
      </group>
    </group>
  </group>
);

const CARRY_BUNDLE_GEO = new THREE.BoxGeometry(0.2, 0.18, 0.2);
const FISH_BASKET_GEO = new THREE.CylinderGeometry(0.14, 0.11, 0.18, 8);
const FISH_BODY_A_GEO = new THREE.CapsuleGeometry(0.042, 0.16, 4, 6);
const FISH_BODY_B_GEO = new THREE.CapsuleGeometry(0.038, 0.14, 4, 6);
const FISH_BASKET_MAT = new THREE.MeshStandardMaterial({
  color: '#b48347',
  roughness: 0.92,
  flatShading: true,
});
const FISH_BODY_A_MAT = new THREE.MeshStandardMaterial({
  color: '#38bdf8',
  metalness: 0.35,
  roughness: 0.35,
  flatShading: true,
});
const FISH_BODY_B_MAT = new THREE.MeshStandardMaterial({
  color: '#e0f2fe',
  metalness: 0.4,
  roughness: 0.3,
  flatShading: true,
});

const VillagerMesh: React.FC<{
  villager: VillagerEntity;
  index: number;
  isSelected: boolean;
  onSelectId: (id: string, e: ThreeEvent<MouseEvent>) => void;
}> = React.memo(({ villager, index, isSelected, onSelectId }) => {
  const groupRef = useRef<THREE.Group>(null);
  const poseRef = useRef<Pose>('idle');
  const carryBundleRef = useRef<THREE.Mesh>(null);
  const carryBundleMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const fishCarryRef = useRef<THREE.Group>(null);
  const pouchRef = useRef<THREE.Group>(null);
  const pouchContentsRef = useRef<THREE.Group>(null);
  const groundPackRef = useRef<THREE.Group>(null);
  const groundContentsRef = useRef<THREE.Group>(null);
  const [isFishingNow, setIsFishingNow] = useState(
    () =>
      villager.job === 'fisher' &&
      villager.state === 'WORK' &&
      villager.targetType === 'building' &&
      Boolean(villager.targetEntityId)
  );
  const isFishingRef = useRef(isFishingNow);
  const [isInjured, setIsInjured] = useState(() => villager.hp < villager.maxHp);
  const injuredRef = useRef(villager.hp < villager.maxHp);
  const lastHpRef = useRef(villager.hp);
  const hitTimerRef = useRef(0);
  const chipPctRef = useRef(
    Math.max(0, Math.min(100, (villager.hp / Math.max(1, villager.maxHp)) * 100))
  );
  const chipDelayRef = useRef(0);
  const hpFillRef = useRef<HTMLDivElement>(null);
  const chipFillRef = useRef<HTMLDivElement>(null);
  const hpTrackRef = useRef<HTMLDivElement>(null);

  const jobCfg = JOBS_CONFIG[villager.job];
  const kind: CharacterKind =
    villager.job === 'soldier' ||
    villager.job === 'shieldbearer' ||
    villager.job === 'archer'
      ? villager.job
      : villager.gender === 'female'
      ? 'villager_female'
      : 'villager';
  const sleeping =
    isAtFire(villager) &&
    restPoseFor(villager.job, useGameStore.getState().timeOfDay) === 'sleep';

  useFrame(({ clock }, delta) => {
    if (!groupRef.current) return;
    const state = useGameStore.getState();
    const gameSpeed = state.gameSpeed;
    const realDt = Math.min(delta, 0.05);
    const t = clock.getElapsedTime() * Math.max(1, gameSpeed) + index * 1.3;

    // Live 60fps HP tracking (bypasses React.memo so HP bars & hit recoil react immediately)
    const hpPct = Math.max(0, Math.min(100, (villager.hp / Math.max(1, villager.maxHp)) * 100));
    if (villager.hp < lastHpRef.current - 0.01) {
      hitTimerRef.current = 0.2;
      chipDelayRef.current = 0.16;
    }
    lastHpRef.current = villager.hp;
    const nowInjured = villager.hp < villager.maxHp - 0.01;
    if (nowInjured !== injuredRef.current) {
      injuredRef.current = nowInjured;
      setIsInjured(nowInjured);
    }
    if (hitTimerRef.current > 0) {
      hitTimerRef.current = Math.max(0, hitTimerRef.current - realDt);
    }
    if (chipPctRef.current > hpPct) {
      if (chipDelayRef.current > 0) {
        chipDelayRef.current = Math.max(0, chipDelayRef.current - realDt);
      } else {
        chipPctRef.current = Math.max(hpPct, chipPctRef.current - realDt * 55);
      }
    } else {
      chipPctRef.current = hpPct;
    }

    if (hpFillRef.current) {
      hpFillRef.current.style.width = `${hpPct}%`;
      hpFillRef.current.style.backgroundColor =
        hpPct > 50 ? '#34d399' : hpPct > 25 ? '#fbbf24' : '#f43f5e';
    }
    if (chipFillRef.current) {
      chipFillRef.current.style.width = `${chipPctRef.current}%`;
    }
    if (hpTrackRef.current) {
      hpTrackRef.current.style.borderColor = hitTimerRef.current > 0 ? '#ffffff' : '#334155';
    }

    // Working Fishers stand at the tip of their Fishing Hut's overhanging jetty facing the water
    const fishingHut =
      villager.job === 'fisher' &&
      villager.state === 'WORK' &&
      villager.targetType === 'building' &&
      villager.targetEntityId
        ? state.buildings.find(
            (b) => b.id === villager.targetEntityId && b.type === 'fishing_hut' && b.isConstructed
          )
        : undefined;

    const nowFishing = Boolean(fishingHut);
    if (nowFishing !== isFishingRef.current) {
      isFishingRef.current = nowFishing;
      setIsFishingNow(nowFishing);
    }

    if (fishingHut) {
      const [hx, hz] = gridManager.gridToWorldCenter(
        fishingHut.gridX,
        fishingHut.gridZ,
        fishingHut.size[0],
        fishingHut.size[1]
      );
      const ry = -THREE.MathUtils.degToRad(fishingHut.rotation);
      const fx = Math.sin(ry);
      const fz = Math.cos(ry);
      const sx = Math.cos(ry);
      const sz = -Math.sin(ry);
      const crew = state.villagers
        .filter((o) => o.workplaceId === fishingHut.id && o.job === 'fisher')
        .map((o) => o.id)
        .sort();
      const slotIdx = Math.max(0, crew.indexOf(villager.id));
      const lateral = (slotIdx - (crew.length - 1) / 2) * 0.42;
      groupRef.current.position.x = hx + fx * 1.66 + sx * lateral;
      groupRef.current.position.z = hz + fz * 1.66 + sz * lateral;
      groupRef.current.position.y = 0.28;
      groupRef.current.rotation.y = Math.atan2(fx, fz);
      groupRef.current.visible = true;
    } else {
      groupRef.current.position.x = villager.x;
      groupRef.current.position.z = villager.z;
      groupRef.current.rotation.y = villager.rotationY;
      groupRef.current.visible = !isIndoors(villager);

      const isMoving =
        villager.state === 'MOVE_TO_TARGET' ||
        villager.state === 'RETURN_TO_STORAGE' ||
        (villager.state === 'SEEKING_FOOD' && villager.path.length > 0) ||
        (villager.state === 'SEEKING_WARMTH' && villager.path.length > 0) ||
        (villager.state === 'GATHERING' && villager.path.length > 0);

      if (isIndoors(villager)) {
        groupRef.current.position.y = -50;
      } else if (villager.garrisonedBuildingId) {
        // Standing visibly on top of the Watchtower's wooden platform
        groupRef.current.position.y = 2.45;
      } else if (isMoving && gameSpeed > 0) {
        groupRef.current.position.y = Math.abs(Math.sin(t * 10)) * 0.08;
      } else {
        groupRef.current.position.y = 0;
      }
    }

    // Subtle hit-recoil squash & jolt when a villager takes combat damage
    if (hitTimerRef.current > 0 && !isIndoors(villager)) {
      const p = hitTimerRef.current / 0.2;
      const bounce = Math.sin(p * Math.PI);
      groupRef.current.scale.set(1 + bounce * 0.12, 1 - bounce * 0.12, 1 + bounce * 0.12);
      if (!fishingHut) {
        groupRef.current.position.y += bounce * 0.12;
        groupRef.current.position.x -= Math.sin(villager.rotationY) * bounce * 0.12;
        groupRef.current.position.z -= Math.cos(villager.rotationY) * bounce * 0.12;
      }
    } else {
      groupRef.current.scale.set(1, 1, 1);
    }

    const isMoving =
      !fishingHut &&
      (villager.state === 'MOVE_TO_TARGET' ||
        villager.state === 'RETURN_TO_STORAGE' ||
        (villager.state === 'SEEKING_FOOD' && villager.path.length > 0) ||
        (villager.state === 'SEEKING_WARMTH' && villager.path.length > 0) ||
        (villager.state === 'GATHERING' && villager.path.length > 0));

    poseRef.current = fishingHut
      ? 'idle'
      : isEating(villager)
      ? 'eat'
      : isAtFire(villager)
      ? restPoseFor(villager.job, state.timeOfDay)
      : villager.state === 'COMBAT'
      ? villager.job === 'shieldbearer'
        ? 'shield'
        : 'attack'
      : villager.state === 'WORK' && villager.targetType === 'heal'
      ? 'heal'
      : villager.state === 'WORK' && villager.job === 'healer'
      ? 'heal'
      : villager.state === 'WORK' && villager.targetEntityId !== 'patrol'
      ? villager.job === 'lumberjack' ||
        villager.job === 'miner' ||
        villager.job === 'builder' ||
        villager.job === 'toolsmith'
        ? 'chop'
        : villager.job === 'farmer'
        ? 'farm'
        : villager.job === 'forager' || villager.job === 'mine_hauler'
        ? 'forage'
        : villager.job === 'tailor'
        ? 'sew'
        : 'work'
      : isMoving && hasCart(villager)
      ? 'push_cart'
      : villager.carryingAmount > 0
      ? 'carry'
      : isMoving
      ? 'walk'
      : 'idle';

    const carryingFish =
      villager.job === 'fisher' &&
      villager.carryingResource === 'food' &&
      villager.carryingAmount > 0;
    if (carryBundleRef.current) {
      carryBundleRef.current.visible = villager.carryingAmount > 0 && !carryingFish;
      if (carryBundleRef.current.visible && carryBundleMatRef.current) {
        carryBundleMatRef.current.color.set(
          villager.carryingResource
            ? RESOURCE_BUNDLE_COLORS[villager.carryingResource]
            : '#d97706'
        );
      }
    }
    if (fishCarryRef.current) {
      fishCarryRef.current.visible = carryingFish;
    }

    // Sync 3D backpack (ຖົງຕິດຕົວ): worn on back while awake, set neatly upright outside campfire while sleeping!
    const held = villager.pouchAmount ?? 0;
    const res = villager.pouchResource;
    const isSleepingOutdoors =
      isAtFire(villager) && restPoseFor(villager.job, useGameStore.getState().timeOfDay) === 'sleep';
    const hasPack = held > 0 && Boolean(res) && !isIndoors(villager);
    const fillScale = 0.65 + 0.45 * Math.min(1, held / HAUL_LOAD);

    const syncContents = (contents: THREE.Group | null) => {
      if (!contents || !res) return;
      contents.scale.set(1, fillScale, 1);
      for (const child of contents.children) {
        child.visible = child.name === res;
      }
    };

    if (pouchRef.current) {
      pouchRef.current.visible = hasPack && !isSleepingOutdoors;
      if (pouchRef.current.visible) syncContents(pouchContentsRef.current);
    }
    if (groundPackRef.current) {
      groundPackRef.current.visible = hasPack && isSleepingOutdoors;
      if (groundPackRef.current.visible) syncContents(groundContentsRef.current);
    }
  });

  const bundleColor = villager.carryingResource
    ? RESOURCE_BUNDLE_COLORS[villager.carryingResource]
    : '#d97706';

  const home = isIndoors(villager)
    ? useGameStore.getState().buildings.find((b) => b.id === villager.targetEntityId)
    : undefined;
  const roof = home
    ? gridManager.gridToWorldCenter(home.gridX, home.gridZ, home.size[0], home.size[1])
    : null;

  const showHpBar = !home && (isInjured || isSelected);
  const hpPercent = Math.max(0, Math.min(100, (villager.hp / Math.max(1, villager.maxHp)) * 100));
  const usesConstructionPack =
    villager.job === 'laborer' || villager.job === 'builder' || (villager.pouchAmount ?? 0) > 0;

  return (
    <>
    {roof && (
      <Html position={[roof[0], 2.4, roof[1]]} center distanceFactor={22} zIndexRange={[5, 0]}>
        <div className="text-[15px] font-bold pointer-events-none animate-pulse">💤</div>
      </Html>
    )}
    <group
      ref={groupRef}
      position={[villager.x, 0, villager.z]}
      onClick={(e) => onSelectId(villager.id, e)}
    >
      {isSelected && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]}>
          <ringGeometry args={[0.28, 0.38, 20]} />
          <meshBasicMaterial color="#fbbf24" />
        </mesh>
      )}

      <Suspense fallback={null}>
        <CharacterModel
          kind={kind}
          // Soldiers and archers keep their own colours unless wearing a coat or armor
          tints={(() => {
            const gearColor = bodyTunicColor(villager);
            if (gearColor) return { Tunic: gearColor };
            return kind === 'villager' || kind === 'villager_female'
              ? { Tunic: jobCfg.color }
              : undefined;
          })()}
          job={villager.job}
          tool={isEating(villager) || sleeping ? undefined : JOB_TOOLS[villager.job]}
          getPose={() => poseRef.current}
          phase={index * 1.3}
          hp={villager.hp}
        />
      </Suspense>

      {isEating(villager) && <MealProps />}
      {isFishingNow && <FishingRodFX phase={index * 1.7} />}

      {sleeping && (
        <Html position={[0, 0.7, -0.9]} center distanceFactor={22}>
          <div className="text-[13px] font-bold text-sky-200 pointer-events-none animate-pulse">
            💤
          </div>
        </Html>
      )}

      {/* Bonfire-style 3D Speech Bubble with mini portrait */}
      {villager.speech && villager.speech.until > Date.now() && (
        <Html position={[0.45, 1.85, 0]} center distanceFactor={22}>
          <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-md bg-stone-200/95 border border-stone-500/80 text-slate-900 shadow-xl pointer-events-none whitespace-nowrap">
            <VillagerPortrait job={villager.job} gender={villager.gender} className="!w-8 !h-8 !rounded" />
            <div className="leading-tight">
              <div className="text-[10px] font-bold text-slate-700">{villager.name}</div>
              <div className="text-[11px] font-semibold text-slate-950">
                {villager.speech.text}
              </div>
            </div>
          </div>
        </Html>
      )}

      {villager.job === 'guard' && <Torch villager={villager} />}

      {isEating(villager) && (
        <Html position={[0, 1.25, 0]} center distanceFactor={22} zIndexRange={[5, 0]}>
          <div className="text-[13px] pointer-events-none">🍲</div>
        </Html>
      )}

      <GatherPopup villager={villager} />

      {/* 3D Handcart pushed in front of villager when equipped */}
      {hasCart(villager) && (
        <Suspense fallback={null}>
          <HandcartMesh />
        </Suspense>
      )}

      {/* Carried Resource Bundle */}
      <mesh
        ref={carryBundleRef}
        geometry={CARRY_BUNDLE_GEO}
        position={[0, 0.5, 0.34]}
        visible={false}
        castShadow
      >
        <meshStandardMaterial ref={carryBundleMatRef} color={bundleColor} roughness={0.8} />
      </mesh>

      {/* Carried 3D Fish Basket (mounted only for Fishers; shared GPU geometries & materials) */}
      {villager.job === 'fisher' && (
        <group ref={fishCarryRef} position={[0, 0.44, 0.34]} visible={false}>
          <mesh geometry={FISH_BASKET_GEO} material={FISH_BASKET_MAT} castShadow />
          <mesh
            geometry={FISH_BODY_A_GEO}
            material={FISH_BODY_A_MAT}
            position={[-0.04, 0.12, 0.02]}
            rotation={[0.35, 0.3, -0.3]}
            castShadow
          />
          <mesh
            geometry={FISH_BODY_B_GEO}
            material={FISH_BODY_B_MAT}
            position={[0.05, 0.11, -0.02]}
            rotation={[-0.25, -0.4, 0.35]}
            castShadow
          />
        </group>
      )}

      {/* 3D Lao Bamboo Backpack (ຖົງຕິດຕົວ) — mounted only for laborers/builders who haul site pouches */}
      {usesConstructionPack && (
        <>
          <ResourcePack3D
            packRef={pouchRef}
            contentsRef={pouchContentsRef}
            position={[0, 0.36, -0.24]}
            showStraps
          />
          <ResourcePack3D
            packRef={groundPackRef}
            contentsRef={groundContentsRef}
            position={[0.38, 0.0, -0.82]}
            showStraps={false}
          />
        </>
      )}

      {/* Floating HP Bar & Info Tag */}
      {showHpBar && (
        <Html position={[0, 1.4, 0]} center distanceFactor={22}>
          <div className="flex flex-col items-center gap-0.5 pointer-events-none">
            {isSelected && (
              <div className="px-2 py-0.5 rounded-full bg-slate-900/95 border border-amber-400/70 text-amber-200 text-[10px] font-semibold whitespace-nowrap shadow-md">
                {villager.name} • {villager.statusText}
              </div>
            )}
            <div
              ref={hpTrackRef}
              className="relative w-12 h-1.5 bg-slate-950/90 border border-slate-700 rounded-full overflow-hidden shadow"
            >
              <div
                ref={chipFillRef}
                className="absolute inset-y-0 left-0 bg-amber-100/95"
                style={{ width: `${hpPercent}%` }}
              />
              <div
                ref={hpFillRef}
                className="relative h-full"
                style={{
                  width: `${hpPercent}%`,
                  backgroundColor:
                    hpPercent > 50 ? '#34d399' : hpPercent > 25 ? '#fbbf24' : '#f43f5e',
                }}
              />
            </div>
          </div>
        </Html>
      )}
    </group>
    </>
  );
});

const EnemyMesh: React.FC<{
  enemy: EnemyEntity;
  isSelected: boolean;
  onSelectId: (id: string, e: ThreeEvent<MouseEvent>) => void;
}> = React.memo(({ enemy, isSelected, onSelectId }) => {
  const groupRef = useRef<THREE.Group>(null);
  const cfg = ENEMY_CONFIG[enemy.type];
  const isAnimal =
    enemy.type === 'wolf' ||
    enemy.type === 'bear' ||
    enemy.type === 'alpha_wolf' ||
    enemy.type === 'shadow_wolf' ||
    enemy.type === 'alpha_bear';
  const animalKind: AnimalKind =
    enemy.type === 'alpha_bear' || enemy.type === 'bear'
      ? 'bear'
      : enemy.type === 'shadow_wolf' || enemy.type === 'alpha_wolf'
      ? 'alpha_wolf'
      : 'wolf';
  const charKind: CharacterKind =
    enemy.type === 'bandit_captain'
      ? 'bandit_raider'
      : enemy.type === 'bandit_thief'
      ? 'bandit'
      : (enemy.type as CharacterKind);
  const poseRef = useRef<Pose>('idle');
  const last = useRef({ x: enemy.x, z: enemy.z });
  const lastHpRef = useRef(enemy.hp);
  const lastShownHpRef = useRef(-1);
  const hitTimerRef = useRef(0);
  const chipPctRef = useRef(
    Math.max(0, Math.min(100, (enemy.hp / Math.max(1, enemy.maxHp)) * 100))
  );
  const chipDelayRef = useRef(0);
  const hpFillRef = useRef<HTMLDivElement>(null);
  const chipFillRef = useRef<HTMLDivElement>(null);
  const hpTrackRef = useRef<HTMLDivElement>(null);
  const hpTextRef = useRef<HTMLSpanElement>(null);

  useFrame(({ clock }, delta) => {
    if (!groupRef.current) return;
    const gameSpeed = useGameStore.getState().gameSpeed;
    const realDt = Math.min(delta, 0.05);
    const t = clock.getElapsedTime() * Math.max(1, gameSpeed);

    // Live 60fps HP, trailing chip bar & hit-recoil detection (bypasses React.memo)
    const hpPct = Math.max(0, Math.min(100, (enemy.hp / Math.max(1, enemy.maxHp)) * 100));
    if (enemy.hp < lastHpRef.current - 0.01) {
      hitTimerRef.current = 0.22;
      chipDelayRef.current = 0.16;
    }
    lastHpRef.current = enemy.hp;

    if (hitTimerRef.current > 0) {
      hitTimerRef.current = Math.max(0, hitTimerRef.current - realDt);
    }
    if (chipPctRef.current > hpPct) {
      if (chipDelayRef.current > 0) {
        chipDelayRef.current = Math.max(0, chipDelayRef.current - realDt);
      } else {
        chipPctRef.current = Math.max(hpPct, chipPctRef.current - realDt * 58);
      }
    } else {
      chipPctRef.current = hpPct;
    }

    const baseScale = cfg.scale;
    let hitBounceY = 0;
    let recoilX = 0;
    let recoilZ = 0;
    if (hitTimerRef.current > 0) {
      const p = hitTimerRef.current / 0.22;
      const bounce = Math.sin(p * Math.PI);
      groupRef.current.scale.set(
        baseScale * (1 + bounce * 0.16),
        baseScale * (1 - bounce * 0.14),
        baseScale * (1 + bounce * 0.16)
      );
      hitBounceY = bounce * 0.16;
      recoilX = -Math.sin(enemy.rotationY) * bounce * 0.18;
      recoilZ = -Math.cos(enemy.rotationY) * bounce * 0.18;
    } else {
      groupRef.current.scale.set(baseScale, baseScale, baseScale);
    }

    groupRef.current.position.x = enemy.x + recoilX;
    groupRef.current.position.z = enemy.z + recoilZ;
    groupRef.current.rotation.y = enemy.rotationY;

    // Enemies have no state field. The cooldown is only running after a strike,
    // so standing still while it runs means fighting.
    const moved = Math.hypot(enemy.x - last.current.x, enemy.z - last.current.z) > 0.001;
    last.current = { x: enemy.x, z: enemy.z };
    const attackPose: Pose =
      enemy.type === 'bandit_raider' || enemy.type === 'bandit_boss' ? 'heavy_attack' : 'attack';
    poseRef.current = moved ? 'walk' : enemy.attackCooldown > 0 ? attackPose : 'idle';

    const walkBob = gameSpeed > 0 ? Math.abs(Math.sin(t * 11)) * 0.08 : 0;
    groupRef.current.position.y = walkBob + hitBounceY;

    if (hpFillRef.current) {
      hpFillRef.current.style.width = `${hpPct}%`;
    }
    if (chipFillRef.current) {
      chipFillRef.current.style.width = `${chipPctRef.current}%`;
    }
    if (hpTrackRef.current) {
      hpTrackRef.current.style.borderColor =
        hitTimerRef.current > 0
          ? '#ffffff'
          : enemy.isBoss || enemy.isMiniBoss
          ? '#fbbf24'
          : '#881337';
      hpTrackRef.current.style.transform = hitTimerRef.current > 0 ? 'scale(1.08)' : 'scale(1)';
    }
    if (hpTextRef.current) {
      const showNum =
        isSelected || enemy.isBoss || enemy.isMiniBoss || enemy.hp < enemy.maxHp - 0.01;
      hpTextRef.current.style.display = showNum ? 'block' : 'none';
      const shownHp = Math.max(0, Math.ceil(enemy.hp));
      if (showNum && shownHp !== lastShownHpRef.current) {
        lastShownHpRef.current = shownHp;
        hpTextRef.current.textContent = `${shownHp}/${enemy.maxHp}`;
      }
    }
  });

  const hpPercent = Math.max(0, Math.min(100, (enemy.hp / Math.max(1, enemy.maxHp)) * 100));
  const isHeavy = Boolean(enemy.isBoss || enemy.isMiniBoss);

  return (
    <group
      ref={groupRef}
      position={[enemy.x, 0, enemy.z]}
      scale={cfg.scale}
      onClick={(e) => onSelectId(enemy.id, e)}
    >
      {isSelected && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]}>
          <ringGeometry args={[0.35, 0.48, 20]} />
          <meshBasicMaterial color="#ef4444" />
        </mesh>
      )}

      {isAnimal ? (
        <Suspense fallback={null}>
          <AnimalModel kind={animalKind} getPose={() => poseRef.current} />
        </Suspense>
      ) : (
        <Suspense fallback={null}>
          <CharacterModel kind={charKind} getPose={() => poseRef.current} hp={enemy.hp} />
        </Suspense>
      )}

      {/* Overhead Enemy HP Bar (60fps ref-driven with trailing chip bar & live HP readout) */}
      <Html position={[0, 1.45, 0]} center distanceFactor={24}>
        <div className="flex flex-col items-center gap-0.5 pointer-events-none">
          {(isSelected || enemy.isBoss || enemy.isMiniBoss || enemy.type === 'bandit_thief') && (
            <span className="text-[10px] font-bold whitespace-nowrap text-rose-200 bg-slate-950/90 px-1.5 py-0.5 rounded border border-rose-500/40 shadow">
              {enemy.fleeing ? '💨 ກຳລັງໜີ! ' : ''}
              {enemy.nameLao}
            </span>
          )}
          <span
            ref={hpTextRef}
            style={{ display: isSelected || isHeavy || enemy.hp < enemy.maxHp ? 'block' : 'none' }}
            className="text-[9px] font-black tabular-nums leading-none text-white bg-slate-950/85 px-1.5 py-0.5 rounded border border-rose-500/40 shadow"
          >
            {Math.max(0, Math.ceil(enemy.hp))}/{enemy.maxHp}
          </span>
          <div
            ref={hpTrackRef}
            className={`relative ${
              isHeavy ? 'w-20 h-2.5' : 'w-14 h-2'
            } bg-slate-950/95 border border-rose-900 rounded-full overflow-hidden shadow-md transition-transform duration-75`}
          >
            <div
              ref={chipFillRef}
              className="absolute inset-y-0 left-0 bg-amber-100/95"
              style={{ width: `${hpPercent}%` }}
            />
            <div
              ref={hpFillRef}
              className="relative h-full bg-gradient-to-r from-rose-600 to-rose-400"
              style={{ width: `${hpPercent}%` }}
            />
          </div>
        </div>
      </Html>
    </group>
  );
});

const DeerMesh: React.FC<{ deer: DeerEntity }> = React.memo(({ deer }) => {
  const groupRef = useRef<THREE.Group>(null);
  const poseRef = useRef<Pose>('idle');
  const hpWrapRef = useRef<HTMLDivElement>(null);
  const hpBarRef = useRef<HTMLDivElement>(null);

  useFrame(() => {
    if (!groupRef.current) return;
    if (deer.kind === 'boar' && deer.aggroHunterId) {
      poseRef.current = (deer.attackCooldown ?? 0) > 0.7 ? 'attack' : 'walk';
    } else {
      poseRef.current = deer.rest > 0 ? 'idle' : 'walk';
    }
    groupRef.current.position.set(deer.x, 0, deer.z);
    groupRef.current.rotation.y = deer.rotationY;
    if (hpWrapRef.current && hpBarRef.current && deer.kind === 'boar') {
      const maxHp = deer.maxHp ?? 35;
      const hp = deer.hp ?? maxHp;
      const injured = hp < maxHp && hp > 0;
      hpWrapRef.current.style.display = injured ? 'block' : 'none';
      if (injured) {
        hpBarRef.current.style.width = `${Math.max(0, Math.min(100, (hp / maxHp) * 100))}%`;
      }
    }
  });

  return (
    <group ref={groupRef} position={[deer.x, 0, deer.z]}>
      <Suspense fallback={null}>
        <AnimalModel kind={deer.kind === 'boar' ? 'boar' : 'deer'} getPose={() => poseRef.current} />
      </Suspense>
      {deer.kind === 'boar' &&
        deer.maxHp !== undefined &&
        deer.hp !== undefined &&
        deer.hp < deer.maxHp &&
        deer.hp > 0 && (
        <Html position={[0, 1.1, 0]} center distanceFactor={24}>
          <div
            ref={hpWrapRef}
            className="w-9 h-1.5 bg-slate-950 border border-amber-700 rounded-full overflow-hidden pointer-events-none"
          >
            <div ref={hpBarRef} className="h-full bg-amber-500 transition-all duration-100" />
          </div>
        </Html>
      )}
    </group>
  );
});

const ProjectileMesh: React.FC<{ projectile: ProjectileEntity }> = React.memo(({ projectile }) => {
  const meshRef = useRef<THREE.Mesh>(null);

  // progress is advanced in place by CombatSystem, so read it every frame
  useFrame(() => {
    if (!meshRef.current) return;
    const p = Math.min(1, projectile.progress);
    // Parabolic arc height
    const arc = Math.sin(p * Math.PI) * 1.4;
    meshRef.current.position.set(
      THREE.MathUtils.lerp(projectile.fromX, projectile.toX, p),
      THREE.MathUtils.lerp(projectile.fromY, projectile.toY, p) + arc,
      THREE.MathUtils.lerp(projectile.fromZ, projectile.toZ, p)
    );
  });

  return (
    <mesh ref={meshRef} geometry={PROJECTILE_GEO} position={[projectile.fromX, projectile.fromY, projectile.fromZ]}>
      <meshBasicMaterial color={projectile.color} />
    </mesh>
  );
});

const PROJECTILE_GEO = new THREE.SphereGeometry(0.11, 8, 8);

const IDLE_POSE = (): Pose => 'idle';

/** Fallen wild beast lying on the ground until guards haul meat (Trip 1) and skin hide (Trip 2). */
const CarcassMesh: React.FC<{ carcass: CarcassEntity }> = React.memo(({ carcass }) => {
  const kind: AnimalKind =
    carcass.kind === 'bear' || carcass.kind === 'alpha_bear'
      ? 'bear'
      : carcass.kind === 'alpha_wolf' || carcass.kind === 'shadow_wolf'
      ? 'alpha_wolf'
      : 'wolf';
  const baseScale = ENEMY_CONFIG[carcass.kind]?.scale ?? 0.95;
  // Deterministic yaw from id so fallen beasts lie at natural angles
  let hash = 0;
  for (let i = 0; i < carcass.id.length; i++) hash = (hash * 31 + carcass.id.charCodeAt(i)) | 0;
  const yaw = ((hash >>> 0) % 360) * (Math.PI / 180);
  const meatTaken = carcass.meat <= 0;

  return (
    <group position={[carcass.x, 0, carcass.z]}>
      {/* Fallen 3D animal lying on its side (slightly flatter once meat is harvested, leaving hide) */}
      <group
        position={[0, meatTaken ? 0.16 : 0.24, 0]}
        rotation={[0, yaw, Math.PI / 2]}
        scale={[
          baseScale * (meatTaken ? 0.88 : 1),
          baseScale * (meatTaken ? 0.82 : 1),
          baseScale * (meatTaken ? 0.88 : 1),
        ]}
      >
        <Suspense fallback={null}>
          <AnimalModel kind={kind} getPose={IDLE_POSE} />
        </Suspense>
      </group>
      {/* Subtle folded hide roll beside carcass once meat has been hauled away */}
      {meatTaken && carcass.hides > 0 && (
        <mesh position={[0.26, 0.08, 0.12]} rotation={[0, yaw + 0.5, Math.PI / 2]}>
          <cylinderGeometry args={[0.09, 0.09, 0.34, 7]} />
          <meshStandardMaterial color={COAT_COLOUR} roughness={0.88} flatShading />
        </mesh>
      )}
    </group>
  );
});

const VillagerGuideArrow: React.FC<{ villager: VillagerEntity; onClick: () => void }> = ({
  villager,
  onClick,
}) => {
  const groupRef = useRef<THREE.Group>(null);
  useFrame(() => {
    if (!groupRef.current) return;
    groupRef.current.position.set(villager.x, 1.9, villager.z);
  });
  return (
    <group ref={groupRef} position={[villager.x, 1.9, villager.z]}>
      <Html center zIndexRange={[15, 0]}>
        <button
          onPointerDown={(e) => e.stopPropagation()}
          onClick={onClick}
          aria-label={`ກົດ ${villager.name}`}
          className="guide-glow !rounded-full w-11 h-11 bg-amber-400 border-2 border-white text-xl cursor-pointer"
        >
          <span className="block animate-bounce">👇</span>
        </button>
      </Html>
    </group>
  );
};

export const UnitLayer: React.FC = () => {
  const villagers = useGameStore((s) => s.villagers);
  const enemies = useGameStore((s) => s.enemies);
  const projectiles = useGameStore((s) => s.projectiles);
  const deer = useGameStore((s) => s.deer);
  const carcasses = useGameStore((s) => s.carcasses);
  const rallyPoint = useGameStore((s) => s.rallyPoint);
  const rallyPointB = useGameStore((s) => s.rallyPointB);

  const selectedVillagerId = useUIStore((s) => s.selectedVillagerId);
  const selectedEnemyId = useUIStore((s) => s.selectedEnemyId);
  const selectVillager = useUIStore((s) => s.selectVillager);
  const selectEnemy = useUIStore((s) => s.selectEnemy);
  const guideTarget = useUIStore((s) => s.guide?.target);
  const pointedVillager = villagers.find((v) => guideTarget === `villager:${v.id}`);

  const handleSelectVillager = useCallback(
    (id: string, e: ThreeEvent<MouseEvent>) => {
      if (e.delta > 10 || useUIStore.getState().selectedBuildType) return;
      e.stopPropagation();
      selectVillager(id);
    },
    [selectVillager]
  );

  const handleSelectEnemy = useCallback(
    (id: string, e: ThreeEvent<MouseEvent>) => {
      if (e.delta > 10 || useUIStore.getState().selectedBuildType) return;
      e.stopPropagation();
      selectEnemy(id);
    },
    [selectEnemy]
  );

  // Run both VillagerAI and CombatSystem in the 60fps loop
  useFrame((_, delta) => {
    for (let i = 0; i < debugClock.steps; i++) {
      villagerAI.update(delta);
      combatSystem.update(delta);
      updateDeer(delta);
      updateWanderers(delta);
    }
  });

  return (
    <group>
      {pointedVillager && (
        <VillagerGuideArrow
          villager={pointedVillager}
          onClick={() => selectVillager(pointedVillager.id)}
        />
      )}
      {/* Rally Point A (Red) & B (Sky) 3D Flag Markers */}
      {rallyPoint && (
        <group position={[rallyPoint[0], 0, rallyPoint[1]]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
            <ringGeometry args={[0.5, 0.65, 24]} />
            <meshBasicMaterial color="#ef4444" />
          </mesh>
          <mesh position={[0, 0.6, 0]} castShadow>
            <cylinderGeometry args={[0.04, 0.04, 1.2, 6]} />
            <meshStandardMaterial color="#e2e8f0" />
          </mesh>
          <mesh position={[0.22, 1.0, 0]} castShadow>
            <boxGeometry args={[0.42, 0.25, 0.04]} />
            <meshStandardMaterial color="#ef4444" emissive="#991b1b" emissiveIntensity={0.4} />
          </mesh>
          <Html position={[0, 1.45, 0]} center distanceFactor={24}>
            <div className="px-2 py-0.5 rounded bg-rose-950/90 border border-rose-500/70 text-rose-200 text-[10px] font-bold whitespace-nowrap pointer-events-none">
              🚩 ຈຸດລວມພົນ A
            </div>
          </Html>
        </group>
      )}
      {rallyPointB && (
        <group position={[rallyPointB[0], 0, rallyPointB[1]]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
            <ringGeometry args={[0.5, 0.65, 24]} />
            <meshBasicMaterial color="#38bdf8" />
          </mesh>
          <mesh position={[0, 0.6, 0]} castShadow>
            <cylinderGeometry args={[0.04, 0.04, 1.2, 6]} />
            <meshStandardMaterial color="#e2e8f0" />
          </mesh>
          <mesh position={[0.22, 1.0, 0]} castShadow>
            <boxGeometry args={[0.42, 0.25, 0.04]} />
            <meshStandardMaterial color="#0284c7" emissive="#0369a1" emissiveIntensity={0.4} />
          </mesh>
          <Html position={[0, 1.45, 0]} center distanceFactor={24}>
            <div className="px-2 py-0.5 rounded bg-sky-950/90 border border-sky-400/70 text-sky-200 text-[10px] font-bold whitespace-nowrap pointer-events-none">
              🚩 ຈຸດລວມພົນ B
            </div>
          </Html>
        </group>
      )}

      {/* Villagers & Soldiers (skip villagers away on a river expedition) */}
      {villagers.map((v, idx) =>
        v.onExpeditionId ? null : (
          <VillagerMesh
            key={v.id}
            villager={v}
            index={idx}
            isSelected={selectedVillagerId === v.id}
            onSelectId={handleSelectVillager}
          />
        )
      )}

      {/* Wild Animals & Bandits */}
      {enemies.map((enemy) => (
        <EnemyMesh
          key={enemy.id}
          enemy={enemy}
          isSelected={selectedEnemyId === enemy.id}
          onSelectId={handleSelectEnemy}
        />
      ))}

      <WandererLayer />

      {/* Beasts lying where they fell (Trip 1: meat, Trip 2: hide) */}
      {carcasses.map((c) => (
        <CarcassMesh key={c.id} carcass={c} />
      ))}

      {deer.map((d) => (
        <DeerMesh key={d.id} deer={d} />
      ))}

      {/* Arrows & Projectiles */}
      {projectiles.map((proj) => (
        <ProjectileMesh key={proj.id} projectile={proj} />
      ))}
    </group>
  );
};
