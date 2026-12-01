import {
  BuildingEntity,
  BuildingType,
  JobType,
  NatureNodeEntity,
  ResourceType,
  Resources,
} from '../types/game.types';
import { BUILDINGS_CONFIG, CAMPFIRE_BUILD_WOOD } from './buildingsConfig';

/*
 * A building site must receive its materials, carried a load at a time, before
 * anyone can build it. Upgrades are different: they are paid from the store.
 */

/** The most wood, stone or iron one villager carries at once. */
export const HAUL_LOAD = 5;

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
 * Seconds one villager needs to build a whole site, at 1x speed. People working
 * together add up: two builders take half as long. Change build times here only.
 */
const BUILD_SECONDS_BUILDER = 80;
const BUILD_SECONDS_OTHER = 333;
/** The first campfire is quick, so a new village gets going: 6 people take 15 seconds. */
const BUILD_SECONDS_CAMPFIRE = 90;

export const buildSeconds = (job: JobType, site: BuildingEntity): number => {
  // A campfire with hallProgress is being upgraded, which takes the normal time
  if (site.type === 'campfire' && site.hallProgress === undefined) return BUILD_SECONDS_CAMPFIRE;
  return job === 'builder' ? BUILD_SECONDS_BUILDER : BUILD_SECONDS_OTHER;
};

export const materialsFor = (type: BuildingType): Partial<Resources> =>
  type === 'campfire' ? { wood: CAMPFIRE_BUILD_WOOD } : BUILDINGS_CONFIG[type].levels[0].cost;

export interface MaterialLine {
  type: ResourceType;
  required: number;
  delivered: number;
}

export const materialLines = (b: BuildingEntity): MaterialLine[] =>
  (Object.entries(materialsFor(b.type)) as [ResourceType, number][])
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
