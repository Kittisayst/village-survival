import { BuildingEntity, Season } from '../types/game.types';
import { BUILDINGS_CONFIG } from './buildingsConfig';

/*
 * The village fire burns firewood every night. At first labourers pick up sticks
 * and keep a small pile at the campfire; a woodcutter's hut splits logs and
 * stores far more.
 */

const NIGHT_BURN = 4;
const AUTUMN_NIGHT_BURN = 6;
const WINTER_NIGHT_BURN = 10;
/** One cold villager warming up. */
export const WARMUP_BURN = 2;
export const STICKS_PER_TRIP = 1;
export const STICK_SECONDS = 12;
export const WOOD_PER_SPLIT = 1;
export const FIREWOOD_PER_SPLIT = 2;
export const SPLIT_SECONDS = 12;
/** Picking up the night's firewood at the hut. */
export const FETCH_SECONDS = 2;
/** What fits in the pile beside the campfire. */
const CAMPFIRE_PILE = 20;
const HUT_STORE = [60, 120];

export const nightBurn = (season: Season): number => {
  if (season === 'winter') return WINTER_NIGHT_BURN;
  if (season === 'autumn') return AUTUMN_NIGHT_BURN;
  return NIGHT_BURN;
};

export const finishedHuts = (buildings: BuildingEntity[]) =>
  buildings.filter((b) => b.type === 'woodcutter' && b.isConstructed);

export const firewoodCapacity = (buildings: BuildingEntity[]): number => {
  const huts = finishedHuts(buildings);
  return CAMPFIRE_PILE + huts.reduce((total, b) => total + (HUT_STORE[b.level - 1] ?? HUT_STORE[0]), 0);
};

export const splitYield = (hut: BuildingEntity): number => {
  const level = BUILDINGS_CONFIG.woodcutter.levels.find((l) => l.level === hut.level);
  return Math.round(FIREWOOD_PER_SPLIT * (level?.productionBonus ?? 1));
};
