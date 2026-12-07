import { useGameStore } from '../store/useGameStore';
import { useUIStore } from '../store/useUIStore';
import { damageTakenMultiplier } from '../data/equipment';
import { playSfx } from '../utils/audioManager';
import { DeerEntity, Season } from '../types/game.types';
import { gridManager } from './GridManager';

/*
 * Deer and wild boars are game animals: they never raid the village on their own.
 * Deer amble passively; wild boars fight back against the hunter who shoots them.
 */

export const MAX_DEER = 8;
export const MEAT_PER_DEER = 2;
export const BOAR_MAX_HP = 35;
const BOAR_TUSK_DAMAGE = 7;
const BOAR_ATTACK_COOLDOWN = 1.15;
const BOAR_CHARGE_SPEED = 2.6;
const BOAR_MELEE_RANGE = 1.25;
const SPEED = 0.7;
const MIN_RADIUS = 10;
const MAX_RADIUS = 22;

const randomSpot = (preferWest = false): [number, number] => {
  const halfW = gridManager.width / 2 - 3;
  const halfH = gridManager.height / 2 - 3;
  for (let attempt = 0; attempt < 35; attempt++) {
    if (gridManager.mapId === 'twin_banks') {
      const x = preferWest
        ? -halfW + Math.random() * (halfW - 6)
        : 6 + Math.random() * (halfW - 6);
      const z = (Math.random() * 2 - 1) * halfH;
      if (Math.hypot(x - -26.5, z - 0.5) < 7) continue;
      if (gridManager.isWalkableWorld(x, z)) return [x, z];
      continue;
    }
    const angle = Math.random() * Math.PI * 2;
    const radius = MIN_RADIUS + Math.random() * (MAX_RADIUS - MIN_RADIUS);
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    if (gridManager.isWalkableWorld(x, z)) return [x, z];
  }
  return gridManager.mapId === 'twin_banks' ? [-38, -12] : [MIN_RADIUS, 0];
};

export const makeDeer = (count: number): DeerEntity[] =>
  Array.from({ length: count }, (_, idx) => {
    const [x, z] = randomSpot(idx % 2 === 0);
    const isBoar = Math.random() < 0.3;
    return {
      id: `${isBoar ? 'boar' : 'deer'}_${Math.floor(Math.random() * 1e9)}`,
      kind: isBoar ? 'boar' : 'deer',
      x,
      z,
      rotationY: Math.random() * Math.PI * 2,
      targetX: x,
      targetZ: z,
      rest: Math.random() * 4,
      ...(isBoar ? { hp: BOAR_MAX_HP, maxHp: BOAR_MAX_HP, attackCooldown: 0 } : {}),
    };
  });

/** A few more wander in each morning, fewer in winter. */
export const replenishDeer = (season: Season): void => {
  const { deer } = useGameStore.getState();
  const count = Math.min(season === 'winter' ? 1 : 2, MAX_DEER - deer.length);
  if (count > 0) useGameStore.setState({ deer: [...deer, ...makeDeer(count)] });
};

/** Wanders game animals and runs wild boar retaliation against attacking hunters. */
export const updateDeer = (delta: number): void => {
  const { deer, villagers, gameSpeed } = useGameStore.getState();
  if (gameSpeed === 0) return;
  const dt = Math.min(delta, 0.1) * gameSpeed;

  // A passive deer that a hunter is lining up on stands still (aggro'd boars charge instead!)
  const aimedAt = new Set(
    villagers.filter((v) => v.targetType === 'deer' && v.state === 'WORK').map((v) => v.targetEntityId)
  );

  for (const d of deer) {
    // Provoked wild boar charges and attacks ONLY the hunter who shot it
    if (d.kind === 'boar' && d.aggroHunterId) {
      d.attackCooldown = Math.max(0, (d.attackCooldown ?? 0) - dt);
      const hunter = villagers.find((v) => v.id === d.aggroHunterId && v.hp > 0);
      if (
        !hunter ||
        hunter.targetEntityId !== d.id ||
        hunter.hp < hunter.maxHp * 0.25 ||
        Math.hypot(hunter.x - d.x, hunter.z - d.z) > 10
      ) {
        d.aggroHunterId = undefined;
        d.rest = 1.2;
        continue;
      }

      const dx = hunter.x - d.x;
      const dz = hunter.z - d.z;
      const dist = Math.hypot(dx, dz);
      d.rotationY = Math.atan2(dx, dz);
      d.rest = 0;

      if (dist > BOAR_MELEE_RANGE) {
        const step = Math.min(BOAR_CHARGE_SPEED * dt, dist - BOAR_MELEE_RANGE * 0.85);
        const nx = d.x + (dx / (dist || 1)) * step;
        const nz = d.z + (dz / (dist || 1)) * step;
        if (gridManager.isWalkableWorld(nx, nz)) {
          d.x = nx;
          d.z = nz;
        }
      } else if (d.attackCooldown <= 0) {
        d.attackCooldown = BOAR_ATTACK_COOLDOWN;
        const dmg = Math.max(2, Math.round(BOAR_TUSK_DAMAGE * damageTakenMultiplier(hunter)));
        hunter.hp = Math.max(0, hunter.hp - dmg);
        playSfx('boar_grunt');
        useGameStore.getState().sayVillager(hunter.id, `🐗 ຖືກໝູປ່າຊົນ -${dmg}!`);
        if (hunter.hp <= 0) {
          useUIStore.getState().showNotification(`🐗 ${hunter.name} ຖືກໝູປ່າຊົນຈົນລົ້ມ!`);
          useGameStore.getState().removeDeadVillager(hunter.id);
          d.aggroHunterId = undefined;
        }
      }
      continue;
    }

    if (aimedAt.has(d.id)) continue;
    if (d.rest > 0) {
      d.rest -= dt;
      continue;
    }
    const dx = d.targetX - d.x;
    const dz = d.targetZ - d.z;
    const distance = Math.hypot(dx, dz);
    const step = Math.min(SPEED * dt, distance);
    const x = d.x + (dx / (distance || 1)) * step;
    const z = d.z + (dz / (distance || 1)) * step;

    if (distance < 0.1 || !gridManager.isWalkableWorld(x, z)) {
      // Arrived, or something is in the way: graze, then head somewhere nearby
      d.rest = 1 + Math.random() * 4;
      d.targetX = d.x + (Math.random() - 0.5) * 6;
      d.targetZ = d.z + (Math.random() - 0.5) * 6;
      const radius = Math.hypot(d.targetX, d.targetZ);
      if (radius < MIN_RADIUS || radius > MAX_RADIUS) [d.targetX, d.targetZ] = randomSpot();
      continue;
    }
    d.x = x;
    d.z = z;
    d.rotationY = Math.atan2(dx, dz);
  }
};
