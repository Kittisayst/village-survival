import { BuildingEntity, BuildingType, JobType, VillagerEntity } from '../types/game.types';

/** Which jobs each building employs, and how many slots it has at each level. */
export const WORKPLACES: Partial<Record<BuildingType, { job: JobType; slots: number[] }[]>> = {
  campfire: [{ job: 'guard', slots: [5] }],
  town_hall: [{ job: 'guard', slots: [5, 5, 5] }],
  workshop: [{ job: 'builder', slots: [2, 3] }],
  quarry: [
    { job: 'miner', slots: [2, 3] },
    { job: 'mine_hauler', slots: [1, 2] },
  ],
  iron_mine: [
    { job: 'miner', slots: [2, 3] },
    { job: 'mine_hauler', slots: [1, 2] },
  ],
  coal_mine: [
    { job: 'miner', slots: [2, 3] },
    { job: 'mine_hauler', slots: [1, 2] },
  ],
  apothecary: [{ job: 'healer', slots: [1, 2] }],
  tailor: [{ job: 'tailor', slots: [1, 2] }],
  toolsmith: [{ job: 'toolsmith', slots: [1, 2] }],
  farm: [{ job: 'farmer', slots: [2, 3] }],
  fishing_hut: [{ job: 'fisher', slots: [2, 3] }],
  woodcutter: [{ job: 'lumberjack', slots: [2, 3] }],
  forager_hut: [{ job: 'forager', slots: [2, 3] }],
  hunting_lodge: [{ job: 'hunter', slots: [2, 3] }],
  watchtower: [{ job: 'archer', slots: [1, 2] }],
  barracks: [
    { job: 'soldier', slots: [3, 4] },
    { job: 'archer', slots: [2, 3] },
    { job: 'shieldbearer', slots: [0, 2] },
  ],
};

export const workplaceSlots = (building: BuildingEntity) =>
  (WORKPLACES[building.type] ?? []).map(({ job, slots }) => ({
    job,
    slots: slots[building.level - 1] ?? 0,
  }));

export const workersAt = (villagers: VillagerEntity[], buildingId: string, job: JobType) =>
  villagers.filter((v) => v.workplaceId === buildingId && v.job === job);

/** The building that gives this villager their job, if it still stands and does. */
export const employerOf = (v: VillagerEntity, buildings: BuildingEntity[]) =>
  buildings.find(
    (b) =>
      b.id === v.workplaceId &&
      b.isConstructed &&
      workplaceSlots(b).some((s) => s.job === v.job && s.slots > 0)
  );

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
