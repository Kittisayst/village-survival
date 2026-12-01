import { BuildingEntity, BuildingType, JobType, VillagerEntity } from '../types/game.types';

/** Which jobs each building employs, and how many slots it has at each level. */
export const WORKPLACES: Partial<Record<BuildingType, { job: JobType; slots: number[] }[]>> = {
  campfire: [
    { job: 'guard', slots: [5] },
    { job: 'builder', slots: [2] },
    { job: 'miner', slots: [2] },
  ],
  town_hall: [
    { job: 'guard', slots: [5, 5, 5] },
    { job: 'builder', slots: [2, 3, 4] },
    { job: 'miner', slots: [2, 3, 4] },
  ],
  farm: [{ job: 'farmer', slots: [2, 3] }],
  woodcutter: [{ job: 'lumberjack', slots: [2, 3] }],
  hunting_lodge: [{ job: 'hunter', slots: [2, 3] }],
  barracks: [
    { job: 'soldier', slots: [3, 4] },
    { job: 'archer', slots: [0, 3] },
  ],
};

export const workplaceSlots = (building: BuildingEntity) =>
  (WORKPLACES[building.type] ?? []).map(({ job, slots }) => ({
    job,
    slots: slots[building.level - 1] ?? 0,
  }));

export const workersAt = (villagers: VillagerEntity[], buildingId: string, job: JobType) =>
  villagers.filter((v) => v.workplaceId === buildingId && v.job === job);

/** Villagers who can be hired for a job: free laborers, or that job without a building. */
export const availableFor = (
  villagers: VillagerEntity[],
  buildings: BuildingEntity[],
  job: JobType
) =>
  villagers.filter(
    (v) =>
      v.job === 'laborer' ||
      (v.job === job && !buildings.some((b) => b.id === v.workplaceId))
  );
