import { BuildingEntity, JobType, VillagerEntity } from '../types/game.types';
import { BUILDINGS_CONFIG } from './buildingsConfig';
import { employerOf } from './workplaces';

/**
 * Jobs with an enclosed workplace building where workers sleep instead of a house.
 * Laborers, guards, miners, soldiers, archers, and farmers sleep at the campfire
 * or in a house once assigned.
 */
const WORKPLACE_SLEEP_JOBS = new Set<JobType>([
  'builder',
  'tailor',
  'toolsmith',
  'healer',
  'hunter',
  'forager',
  'lumberjack',
]);

export const sleepsAtWorkplace = (job: JobType): boolean => WORKPLACE_SLEEP_JOBS.has(job);

/** True for jobs that can be assigned as residents of a House. */
export const needsHouse = (job: JobType): boolean => !WORKPLACE_SLEEP_JOBS.has(job);

/** How many villagers may live in a building; 0 for anything that is not a home. */
export const homeCapacity = (b: BuildingEntity): number =>
  b.isConstructed
    ? BUILDINGS_CONFIG[b.type].levels.find((l) => l.level === b.level)?.housingCapacity ?? 0
    : 0;

export const residentsOf = (villagers: VillagerEntity[], buildingId: string) =>
  villagers.filter((v) => v.homeId === buildingId);

/**
 * Automatically moves homeless villagers (who need a house) into any vacant House or Town Hall beds.
 * Prefers dedicated Houses (firewood savings) over Town Hall. Returns the same array if no changes.
 */
export const autoAssignHousing = (
  villagers: VillagerEntity[],
  buildings: BuildingEntity[]
): VillagerEntity[] => {
  const homes = buildings
    .filter((b) => homeCapacity(b) > 0)
    .sort((a, b) => Number(b.type === 'house') - Number(a.type === 'house'));
  if (homes.length === 0) return villagers;

  const counts = new Map<string, number>();
  for (const h of homes) counts.set(h.id, 0);
  for (const v of villagers) {
    if (v.homeId && counts.has(v.homeId)) {
      counts.set(v.homeId, (counts.get(v.homeId) ?? 0) + 1);
    }
  }

  let changed = false;
  const next = villagers.map((v) => {
    if (!needsHouse(v.job)) return v;
    if (v.homeId && counts.has(v.homeId)) return v;
    const openHome = homes.find((h) => (counts.get(h.id) ?? 0) < homeCapacity(h));
    if (!openHome) return v;
    counts.set(openHome.id, (counts.get(openHome.id) ?? 0) + 1);
    changed = true;
    return { ...v, homeId: openHome.id };
  });

  return changed ? next : villagers;
};

/** The first villagers need no beds; every home adds room for newcomers on top. */
const FOUNDING_PLACES = 6;

export const populationCap = (buildings: BuildingEntity[]): number =>
  buildings.reduce((total, b) => total + homeCapacity(b), FOUNDING_PLACES);

/** Where this villager goes to sleep: their house, or their workplace building if enclosed. */
export const bedOf = (v: VillagerEntity, buildings: BuildingEntity[]) =>
  homeOf(v, buildings) ?? (sleepsAtWorkplace(v.job) ? employerOf(v, buildings) : undefined);

/** Asleep or resting inside a building, out of sight. */
export const isIndoors = (v: VillagerEntity): boolean =>
  v.state === 'GATHERING' &&
  v.path.length === 0 &&
  !!v.targetEntityId &&
  (v.targetEntityId === v.homeId ||
    (sleepsAtWorkplace(v.job) && v.targetEntityId === v.workplaceId));

/** The villager's house, if it is still standing. */
export const homeOf = (v: VillagerEntity, buildings: BuildingEntity[]) =>
  v.homeId ? buildings.find((b) => b.id === v.homeId && homeCapacity(b) > 0) : undefined;

const HOUSE_HEAL_BY_LEVEL = [2.0, 2.5, 3.0];
const LODGE_HEAL = 1.6;
const CAMPFIRE_HEAL = 1.0;
const AWAKE_HEAL = 0.6;

/**
 * HP recovery multiplier based on where the villager is resting:
 * - House (Lv.1 / Lv.2 / Lv.3): 2.0x / 2.5x / 3.0x
 * - Hunting lodge: 1.6x
 * - Lit campfire: 1.0x
 * - Awake / working: 0.6x
 */
export const restHealMultiplier = (
  v: VillagerEntity,
  buildings: BuildingEntity[],
  fireLit: boolean,
  overdriveActive = false
): number => {
  if (isIndoors(v)) {
    const bed = bedOf(v, buildings);
    if (bed?.type === 'house') {
      const warm =
        overdriveActive || Boolean(bed.heatedTonight) || (bed.firewoodStock ?? 0) > 0;
      if (!warm) return 0;
      return HOUSE_HEAL_BY_LEVEL[bed.level - 1] ?? HOUSE_HEAL_BY_LEVEL[0];
    }
    return LODGE_HEAL;
  }
  if (v.state === 'GATHERING' && v.path.length === 0) {
    return fireLit ? CAMPFIRE_HEAL : 0;
  }
  return AWAKE_HEAL;
};
