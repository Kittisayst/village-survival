import { BuildingEntity, VillagerEntity } from '../types/game.types';
import { BUILDINGS_CONFIG } from './buildingsConfig';

/** How many villagers may live in a building; 0 for anything that is not a home. */
export const homeCapacity = (b: BuildingEntity): number =>
  b.isConstructed
    ? BUILDINGS_CONFIG[b.type].levels.find((l) => l.level === b.level)?.housingCapacity ?? 0
    : 0;

export const residentsOf = (villagers: VillagerEntity[], buildingId: string) =>
  villagers.filter((v) => v.homeId === buildingId);

/** The first villagers need no beds; every home adds room for newcomers on top. */
const FOUNDING_PLACES = 6;

export const populationCap = (buildings: BuildingEntity[]): number =>
  buildings.reduce((total, b) => total + homeCapacity(b), FOUNDING_PLACES);

/** The villager's house, if it is still standing. */
export const homeOf = (v: VillagerEntity, buildings: BuildingEntity[]) =>
  v.homeId ? buildings.find((b) => b.id === v.homeId && homeCapacity(b) > 0) : undefined;
