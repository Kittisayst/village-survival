import { BuildingEntity, BuildingType, ResourceType, Resources } from '../types/game.types';
import { BUILDINGS_CONFIG, CAMPFIRE_BUILD_WOOD } from './buildingsConfig';

/*
 * A building site must receive its materials, carried a load at a time, before
 * anyone can build it. Upgrades are different: they are paid from the store.
 */

/** How much one villager carries to a site per trip. */
export const HAUL_LOAD = 10;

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
