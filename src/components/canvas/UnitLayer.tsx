import React, { useRef } from 'react';
import { ThreeEvent, useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { useGameStore } from '../../store/useGameStore';
import { useUIStore } from '../../store/useUIStore';
import { JOBS_CONFIG } from '../../data/jobsConfig';
import { ENEMY_CONFIG } from '../../data/wavesConfig';
import {
  EnemyEntity,
  ProjectileEntity,
  ResourceType,
  VillagerEntity,
} from '../../types/game.types';
import { villagerAI } from '../../engine/VillagerAI';
import { combatSystem } from '../../engine/CombatSystem';
import { debugClock } from '../../engine/debugClock';

const RESOURCE_BUNDLE_COLORS: Record<ResourceType, string> = {
  wood: '#92400e',
  stone: '#94a3b8',
  food: '#65a30d',
  firewood: '#ea580c',
  iron: '#38bdf8',
};

const VillagerMesh: React.FC<{
  villager: VillagerEntity;
  index: number;
  isSelected: boolean;
  onSelect: (e: ThreeEvent<MouseEvent>) => void;
}> = ({ villager, index, isSelected, onSelect }) => {
  const groupRef = useRef<THREE.Group>(null);
  const toolArmRef = useRef<THREE.Mesh>(null);
  const carryBundleRef = useRef<THREE.Mesh>(null);

  const jobCfg = JOBS_CONFIG[villager.job];
  const isSoldier = villager.job === 'soldier';
  const isArcher = villager.job === 'archer';

  useFrame(({ clock }) => {
    if (!groupRef.current) return;
    const gameSpeed = useGameStore.getState().gameSpeed;
    const t = clock.getElapsedTime() * Math.max(1, gameSpeed) + index * 1.3;

    groupRef.current.position.x = villager.x;
    groupRef.current.position.z = villager.z;
    groupRef.current.rotation.y = villager.rotationY;

    const isMoving =
      villager.state === 'MOVE_TO_TARGET' ||
      villager.state === 'RETURN_TO_STORAGE' ||
      villager.state === 'SEEKING_FOOD' ||
      villager.state === 'SEEKING_WARMTH' ||
      (villager.state === 'GATHERING' && villager.path.length > 0);

    if (isMoving && gameSpeed > 0) {
      groupRef.current.position.y = Math.abs(Math.sin(t * 10)) * 0.08;
    } else {
      groupRef.current.position.y = 0;
    }

    if (toolArmRef.current) {
      if ((villager.state === 'WORK' || villager.state === 'COMBAT') && gameSpeed > 0) {
        toolArmRef.current.rotation.x = Math.sin(t * 14) * 0.85;
      } else {
        toolArmRef.current.rotation.x = 0.2;
      }
    }

    if (carryBundleRef.current) {
      carryBundleRef.current.visible = villager.carryingAmount > 0;
    }
  });

  const bundleColor = villager.carryingResource
    ? RESOURCE_BUNDLE_COLORS[villager.carryingResource]
    : '#d97706';

  const showHpBar = villager.hp < villager.maxHp || isSelected;
  const hpPercent = Math.max(0, Math.min(100, (villager.hp / villager.maxHp) * 100));

  return (
    <group
      ref={groupRef}
      position={[villager.x, 0, villager.z]}
      onClick={onSelect}
    >
      {isSelected && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]}>
          <ringGeometry args={[0.28, 0.38, 20]} />
          <meshBasicMaterial color="#fbbf24" />
        </mesh>
      )}

      {/* Body Capsule */}
      <mesh position={[0, 0.32, 0]} castShadow>
        <capsuleGeometry args={[0.14, 0.26, 4, 8]} />
        <meshStandardMaterial color={jobCfg.color} roughness={0.6} />
      </mesh>

      {/* Head */}
      <mesh position={[0, 0.65, 0]} castShadow>
        <sphereGeometry args={[0.13, 12, 12]} />
        <meshStandardMaterial color="#fde68a" roughness={0.5} />
      </mesh>

      {/* Military Helmet / Hood */}
      {(isSoldier || isArcher) && (
        <mesh position={[0, 0.74, 0]} castShadow>
          <coneGeometry args={[0.16, 0.18, 6]} />
          <meshStandardMaterial
            color={isSoldier ? '#94a3b8' : '#be185d'}
            metalness={isSoldier ? 0.7 : 0.2}
            roughness={0.4}
          />
        </mesh>
      )}

      {/* Soldier Shield on Left Arm */}
      {isSoldier && (
        <mesh position={[-0.2, 0.38, 0.08]} rotation={[0, 0.3, 0]} castShadow>
          <boxGeometry args={[0.05, 0.28, 0.22]} />
          <meshStandardMaterial color="#475569" metalness={0.6} roughness={0.4} />
        </mesh>
      )}

      {/* Swinging Tool / Sword / Bow */}
      <mesh ref={toolArmRef} position={[0.18, 0.38, 0.14]} castShadow>
        <boxGeometry
          args={
            isSoldier
              ? [0.05, 0.05, 0.45]
              : isArcher
              ? [0.05, 0.32, 0.08]
              : [0.06, 0.06, 0.28]
          }
        />
        <meshStandardMaterial
          color={isArcher ? '#78350f' : '#e2e8f0'}
          metalness={isArcher ? 0.1 : 0.7}
          roughness={0.35}
        />
      </mesh>

      {/* Carried Resource Bundle */}
      <mesh ref={carryBundleRef} position={[0, 0.42, 0.2]} visible={false} castShadow>
        <boxGeometry args={[0.2, 0.18, 0.2]} />
        <meshStandardMaterial color={bundleColor} roughness={0.8} />
      </mesh>

      {/* Floating HP Bar & Info Tag */}
      {showHpBar && (
        <Html position={[0, 1.08, 0]} center distanceFactor={22}>
          <div className="flex flex-col items-center gap-0.5 pointer-events-none">
            {isSelected && (
              <div className="px-2 py-0.5 rounded-full bg-slate-900/95 border border-amber-400/70 text-amber-200 text-[10px] font-semibold whitespace-nowrap shadow-md">
                {villager.name} • {villager.statusText}
              </div>
            )}
            <div className="w-12 h-1.5 bg-slate-900/90 border border-slate-700 rounded-full overflow-hidden">
              <div
                className={`h-full ${
                  hpPercent > 50 ? 'bg-emerald-400' : 'bg-rose-500'
                }`}
                style={{ width: `${hpPercent}%` }}
              />
            </div>
          </div>
        </Html>
      )}
    </group>
  );
};

const EnemyMesh: React.FC<{
  enemy: EnemyEntity;
  isSelected: boolean;
  onSelect: (e: ThreeEvent<MouseEvent>) => void;
}> = ({ enemy, isSelected, onSelect }) => {
  const groupRef = useRef<THREE.Group>(null);
  const cfg = ENEMY_CONFIG[enemy.type];
  const isAnimal = enemy.type === 'wolf' || enemy.type === 'bear';

  useFrame(({ clock }) => {
    if (!groupRef.current) return;
    const gameSpeed = useGameStore.getState().gameSpeed;
    const t = clock.getElapsedTime() * Math.max(1, gameSpeed);

    groupRef.current.position.x = enemy.x;
    groupRef.current.position.z = enemy.z;
    groupRef.current.rotation.y = enemy.rotationY;

    if (gameSpeed > 0) {
      groupRef.current.position.y = Math.abs(Math.sin(t * 11)) * 0.08;
    }
  });

  const hpPercent = Math.max(0, Math.min(100, (enemy.hp / enemy.maxHp) * 100));

  return (
    <group
      ref={groupRef}
      position={[enemy.x, 0, enemy.z]}
      scale={cfg.scale}
      onClick={onSelect}
    >
      {isSelected && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]}>
          <ringGeometry args={[0.35, 0.48, 20]} />
          <meshBasicMaterial color="#ef4444" />
        </mesh>
      )}

      {isAnimal ? (
        /* Four-legged Wolf / Bear silhouette */
        <group>
          <mesh position={[0, 0.25, 0]} castShadow>
            <boxGeometry args={[0.32, 0.26, 0.58]} />
            <meshStandardMaterial color={cfg.color} roughness={0.85} />
          </mesh>
          <mesh position={[0, 0.36, 0.32]} castShadow>
            <boxGeometry args={[0.24, 0.22, 0.26]} />
            <meshStandardMaterial color={cfg.color} roughness={0.8} />
          </mesh>
        </group>
      ) : (
        /* Bandit / Bandit Boss silhouette */
        <group>
          <mesh position={[0, 0.34, 0]} castShadow>
            <capsuleGeometry args={[0.16, 0.28, 4, 8]} />
            <meshStandardMaterial color={cfg.color} roughness={0.7} />
          </mesh>
          <mesh position={[0, 0.68, 0]} castShadow>
            <sphereGeometry args={[0.14, 12, 12]} />
            <meshStandardMaterial color="#fca5a5" roughness={0.6} />
          </mesh>
          {/* Bandit Weapon */}
          <mesh position={[0.22, 0.42, 0.18]} castShadow>
            <boxGeometry args={[0.07, 0.07, 0.48]} />
            <meshStandardMaterial color="#94a3b8" metalness={0.7} roughness={0.3} />
          </mesh>
          {enemy.isBoss && (
            <mesh position={[0, 0.85, 0]} castShadow>
              <coneGeometry args={[0.16, 0.2, 5]} />
              <meshStandardMaterial color="#fbbf24" metalness={0.8} roughness={0.2} />
            </mesh>
          )}
        </group>
      )}

      {/* Overhead Enemy HP Bar */}
      <Html position={[0, 1.1, 0]} center distanceFactor={24}>
        <div className="flex flex-col items-center gap-0.5 pointer-events-none">
          <span className="text-[10px] font-bold text-rose-300 bg-slate-950/85 px-1.5 py-0.2 rounded">
            {enemy.nameLao}
          </span>
          <div className="w-14 h-1.5 bg-slate-950 border border-rose-900 rounded-full overflow-hidden">
            <div
              className="h-full bg-rose-500 transition-all duration-150"
              style={{ width: `${hpPercent}%` }}
            />
          </div>
        </div>
      </Html>
    </group>
  );
};

const ProjectileMesh: React.FC<{ projectile: ProjectileEntity }> = ({ projectile }) => {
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
    <mesh ref={meshRef} position={[projectile.fromX, projectile.fromY, projectile.fromZ]}>
      <sphereGeometry args={[0.11, 8, 8]} />
      <meshBasicMaterial color={projectile.color} />
    </mesh>
  );
};

export const UnitLayer: React.FC = () => {
  const villagers = useGameStore((s) => s.villagers);
  const enemies = useGameStore((s) => s.enemies);
  const projectiles = useGameStore((s) => s.projectiles);
  const rallyPoint = useGameStore((s) => s.rallyPoint);

  const selectedVillagerId = useUIStore((s) => s.selectedVillagerId);
  const selectedEnemyId = useUIStore((s) => s.selectedEnemyId);
  const selectedBuildType = useUIStore((s) => s.selectedBuildType);
  const selectVillager = useUIStore((s) => s.selectVillager);
  const selectEnemy = useUIStore((s) => s.selectEnemy);

  // Run both VillagerAI and CombatSystem in the 60fps loop
  useFrame((_, delta) => {
    for (let i = 0; i < debugClock.steps; i++) {
      villagerAI.update(delta);
      combatSystem.update(delta);
    }
  });

  return (
    <group>
      {/* Rally Point 3D Flag Marker */}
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
              🚩 ຈຸດລວມພົນທະຫານ
            </div>
          </Html>
        </group>
      )}

      {/* Villagers & Soldiers */}
      {villagers.map((v, idx) => (
        <VillagerMesh
          key={v.id}
          villager={v}
          index={idx}
          isSelected={selectedVillagerId === v.id}
          onSelect={(e) => {
            if (selectedBuildType) return;
            e.stopPropagation();
            selectVillager(v.id);
          }}
        />
      ))}

      {/* Wild Animals & Bandits */}
      {enemies.map((enemy) => (
        <EnemyMesh
          key={enemy.id}
          enemy={enemy}
          isSelected={selectedEnemyId === enemy.id}
          onSelect={(e) => {
            if (selectedBuildType) return;
            e.stopPropagation();
            selectEnemy(enemy.id);
          }}
        />
      ))}

      {/* Arrows & Projectiles */}
      {projectiles.map((proj) => (
        <ProjectileMesh key={proj.id} projectile={proj} />
      ))}
    </group>
  );
};
