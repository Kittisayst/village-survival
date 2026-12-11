import {
  BuildingEntity,
  BuildingType,
  JobType,
  NatureNodeEntity,
  ResourceType,
  Resources,
  VillagerEntity,
} from '../types/game.types';
import { BUILDINGS_CONFIG, CAMPFIRE_BUILD_WOOD } from './buildingsConfig';

/*
 * A building site must receive its materials, carried a load at a time, before
 * anyone can build it. Upgrades are different: they are paid from the store.
 */

/** The base wood, stone or iron one villager carries at once (carts/packs/brawny increase this). */
export const HAUL_LOAD = 8;

/** How long gathering one load of material takes, in game seconds. */
export const MATERIAL_GATHER_SECONDS = 12;

/** These jobs keep what they gather for building sites instead of storing it. */
export const keepsPouch = (job: JobType): boolean => job === 'laborer' || job === 'builder';

export const MATERIAL_NODE: Partial<Record<ResourceType, NatureNodeEntity['type']>> = {
  wood: 'tree',
  stone: 'rock',
  iron: 'iron_ore',
};

export const isMaterialNode = (type: NatureNodeEntity['type']): boolean => type !== 'berry';

/**
 * Seconds ONE dedicated Builder (ຊ່າງກໍ່ສ້າງ) needs to construct each building at 1x speed.
 * Multiple workers stack additively (2 builders = half the time).
 * Non-builder Laborers (ແຮງງານ) work at LABORER_BUILD_RATIO slower (2.2x base time).
 */
export const LABORER_BUILD_RATIO = 2.2;

/** The first campfire is shared by all 6 starting villagers: 90s / 6 = 15 seconds. */
const BUILD_SECONDS_CAMPFIRE = 90;

/** Tiered base build times (seconds for 1 Builder at 1x speed). */
export const BUILD_SECONDS_BY_TYPE: Record<BuildingType, number> = {
  // Starting fire & Town Hall upgrade
  campfire: BUILD_SECONDS_CAMPFIRE,
  town_hall: 100,

  // 1x1 quick tactical & utility structures
  bridge: 12,
  wall: 14,
  gate: 18,

  // 2x2 basic village & gathering huts
  woodcutter: 35,
  forager_hut: 35,
  fishing_hut: 35,
  house: 40,
  hunting_lodge: 40,
  watchtower: 45,

  // 3x3 open field
  farm: 45,

  // 2x2 mid-tier workshops, storage, mines & pier
  gear_store: 55,
  workshop: 55,
  tailor: 55,
  apothecary: 55,
  toolsmith: 65,
  pier: 65,
  quarry: 70,
  iron_mine: 70,
  coal_mine: 70,

  // 3x3 monumental & military buildings
  barracks: 90,
  ancient_altar: 120,
};

/** Base construction seconds for 1 Builder at 1x speed (used for UI estimates too). */
export const baseBuildSeconds = (type: BuildingType, isHallUpgrade = false): number => {
  if (type === 'campfire' && isHallUpgrade) return BUILD_SECONDS_BY_TYPE.town_hall;
  return BUILD_SECONDS_BY_TYPE[type] ?? 50;
};

export const buildSeconds = (job: JobType, site: BuildingEntity): number => {
  // First campfire is built equally fast by everyone so the village starts briskly
  if (site.type === 'campfire' && site.hallProgress === undefined) {
    return BUILD_SECONDS_CAMPFIRE;
  }
  const base =
    site.type === 'bridge'
      ? Math.min(60, 10 + Math.max(1, site.size[0] * site.size[1]) * 6)
      : baseBuildSeconds(site.type, site.hallProgress !== undefined);
  return job === 'builder' ? base : Math.round(base * LABORER_BUILD_RATIO);
};

/** Counts active workers at a site and estimates remaining construction seconds at 1x speed. */
export const estimateSiteProgress = (
  site: BuildingEntity,
  villagers: VillagerEntity[]
): { activeBuilders: number; activeHaulers: number; remainingSeconds: number | null } => {
  const activeBuilders = villagers.filter(
    (v) =>
      !v.onExpeditionId &&
      v.targetEntityId === site.id &&
      v.targetType === 'building' &&
      (v.state === 'WORK' || v.state === 'MOVE_TO_TARGET')
  );
  const activeHaulers = villagers.filter(
    (v) => !v.onExpeditionId && v.haulSiteId === site.id
  ).length;

  const progress = site.hallProgress ?? site.constructionProgress;
  const remainingFrac = Math.max(0, (100 - progress) / 100);
  if (remainingFrac <= 0) {
    return { activeBuilders: activeBuilders.length, activeHaulers, remainingSeconds: 0 };
  }

  // Sum per-second completion rate of villagers currently building this site
  let ratePerSec = 0;
  for (const v of activeBuilders) {
    const secs = buildSeconds(v.job, site);
    if (secs > 0) ratePerSec += 1 / secs;
  }
  const remainingSeconds = ratePerSec > 0 ? Math.max(1, Math.ceil(remainingFrac / ratePerSec)) : null;

  return {
    activeBuilders: activeBuilders.length,
    activeHaulers,
    remainingSeconds,
  };
};

export const materialsFor = (type: BuildingType, size?: [number, number]): Partial<Resources> => {
  if (type === 'campfire') return { wood: CAMPFIRE_BUILD_WOOD };
  const base = BUILDINGS_CONFIG[type].levels[0].cost;
  if (type === 'bridge' && size) {
    const span = Math.max(1, size[0] * size[1]);
    const scaled: Partial<Resources> = {};
    for (const [k, v] of Object.entries(base) as [ResourceType, number][]) {
      scaled[k] = v * span;
    }
    return scaled;
  }
  return base;
};

export interface MaterialLine {
  type: ResourceType;
  required: number;
  delivered: number;
}

export const materialLines = (b: BuildingEntity): MaterialLine[] =>
  (Object.entries(materialsFor(b.type, b.size)) as [ResourceType, number][])
    .filter(([, required]) => required > 0)
    .map(([type, required]) => ({
      type,
      required,
      delivered: Math.min(required, b.delivered?.[type] ?? 0),
    }));

export const materialsComplete = (b: BuildingEntity): boolean =>
  materialLines(b).every((line) => line.delivered >= line.required);

/** Share of all materials that has arrived, 0 to 100. */
export const deliveryPercent = (b: BuildingEntity): number => {
  const lines = materialLines(b);
  const required = lines.reduce((total, l) => total + l.required, 0);
  if (required === 0) return 100;
  return Math.round((lines.reduce((total, l) => total + l.delivered, 0) / required) * 100);
};
