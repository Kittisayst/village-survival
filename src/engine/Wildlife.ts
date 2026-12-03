import { useGameStore } from '../store/useGameStore';
import { DeerEntity, Season } from '../types/game.types';
import { gridManager } from './GridManager';

/*
 * Deer are game animals: they harm nobody and nothing hunts them but hunters.
 * They amble around the forest edge and do not flee.
 */

export const MAX_DEER = 8;
export const MEAT_PER_DEER = 2;
const SPEED = 0.7;
const MIN_RADIUS = 9;
const MAX_RADIUS = 19;

const randomSpot = (): [number, number] => {
  for (let attempt = 0; attempt < 20; attempt++) {
    const angle = Math.random() * Math.PI * 2;
    const radius = MIN_RADIUS + Math.random() * (MAX_RADIUS - MIN_RADIUS);
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    if (gridManager.isWalkableWorld(x, z)) return [x, z];
  }
  return [MIN_RADIUS, 0];
};

export const makeDeer = (count: number): DeerEntity[] =>
  Array.from({ length: count }, () => {
    const [x, z] = randomSpot();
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
    };
  });

/** A few more wander in each morning, fewer in winter. */
export const replenishDeer = (season: Season): void => {
  const { deer } = useGameStore.getState();
  const count = Math.min(season === 'winter' ? 1 : 2, MAX_DEER - deer.length);
  if (count > 0) useGameStore.setState({ deer: [...deer, ...makeDeer(count)] });
};

/** Wanders the deer. Positions change in place, like other units. */
export const updateDeer = (delta: number): void => {
  const { deer, villagers, gameSpeed } = useGameStore.getState();
  if (gameSpeed === 0) return;
  const dt = Math.min(delta, 0.1) * gameSpeed;

  // A deer that a hunter is lining up on stands still
  const aimedAt = new Set(
    villagers.filter((v) => v.targetType === 'deer' && v.state === 'WORK').map((v) => v.targetEntityId)
  );

  for (const d of deer) {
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
