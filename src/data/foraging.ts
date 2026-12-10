import { BuildingEntity, NatureNodeEntity, ResourceType, Season } from '../types/game.types';
import { BUILDINGS_CONFIG } from './buildingsConfig';
import { getInnerRiverSpan } from './maps';
import { GRID_HEIGHT, GRID_WIDTH, gridManager } from '../engine/GridManager';
import { useGameStore } from '../store/useGameStore';

/*
 * Wild plants gathered by foragers. Adding new plants (mushrooms, herbs, etc.)
 * only requires adding an entry to FORAGE_CONFIG and spawning its NatureNode.
 */

export interface ForagePlantConfig {
  nodeType: NatureNodeEntity['type'];
  resource: ResourceType;
  baseYield: number;
  gatherSeconds: number;
  /** Seasons when this plant bears fruit and can be gathered. */
  seasons: Season[];
  /** If true, only a dedicated forager can gather this plant (laborers cannot). */
  foragerOnly?: boolean;
}

export const FORAGE_CONFIG: Partial<Record<NatureNodeEntity['type'], ForagePlantConfig>> = {
  berry: {
    nodeType: 'berry',
    resource: 'food',
    baseYield: 2,
    gatherSeconds: 10,
    seasons: ['spring', 'summer', 'autumn'],
    foragerOnly: false,
  },
  mushroom: {
    nodeType: 'mushroom',
    resource: 'food',
    baseYield: 3,
    gatherSeconds: 11,
    seasons: ['autumn'],
    foragerOnly: true,
  },
  herb: {
    nodeType: 'herb',
    resource: 'herb',
    baseYield: 2,
    gatherSeconds: 10,
    seasons: ['spring', 'summer'],
    foragerOnly: true,
  },
};

export const FORAGE_NODE_TYPES = Object.keys(FORAGE_CONFIG) as NatureNodeEntity['type'][];

export const isForageableInSeason = (
  nodeType: NatureNodeEntity['type'],
  season: Season
): boolean => {
  const cfg = FORAGE_CONFIG[nodeType];
  return !!cfg && cfg.seasons.includes(season);
};

export const foragerSeconds = (nodeType: NatureNodeEntity['type']): number =>
  FORAGE_CONFIG[nodeType]?.gatherSeconds ?? 8;

export const foragerYield = (
  nodeType: NatureNodeEntity['type'],
  hut?: BuildingEntity
): number => {
  const base = FORAGE_CONFIG[nodeType]?.baseYield ?? 2;
  const bonus =
    BUILDINGS_CONFIG.forager_hut.levels.find((l) => l.level === hut?.level)
      ?.productionBonus ?? 1;
  return Math.round(base * bonus);
};

/** Maximum wild plants maintained in the forest. */
const MAX_BERRY_BUSHES = 14;
const MAX_HERB_BUSHES = 16;
const MAX_MUSHROOMS = 18;

const berryAmountForScale = (scale: number): number =>
  Math.round(10 + Math.max(0, Math.min(1, (scale - 0.85) / 0.3)) * 6); // 10..16 berries

const spawnForageType = (
  type: 'berry' | 'herb' | 'mushroom',
  maxCount: number,
  countToAdd: number,
  amount: number
): NatureNodeEntity[] => {
  const state = useGameStore.getState();
  const currentCount = state.natureNodes.filter((n) => n.type === type).length;
  if (currentCount >= maxCount) return [];

  const toAdd = Math.min(maxCount - currentCount, countToAdd);
  const startX = state.mapId === 'twin_banks' ? 25 : Math.floor(GRID_WIDTH / 2);
  const startZ = Math.floor(GRID_HEIGHT / 2);
  const added: NatureNodeEntity[] = [];

  for (let i = 0; i < toAdd; i++) {
    for (let tries = 0; tries < 30; tries++) {
      // Keep new berry bushes mostly within walking reach of the village clearing
      let x: number;
      let z: number;
      if (type === 'berry' && tries < 20) {
        const angle = Math.random() * Math.PI * 2;
        const dist = 6 + Math.random() * 11;
        x = Math.round(startX + Math.cos(angle) * dist);
        z = Math.round(startZ + Math.sin(angle) * dist);
        if (x < 2 || z < 2 || x >= GRID_WIDTH - 2 || z >= GRID_HEIGHT - 2) continue;
      } else {
        x = 2 + Math.floor(Math.random() * (GRID_WIDTH - 4));
        z = 2 + Math.floor(Math.random() * (GRID_HEIGHT - 4));
      }
      const dist = Math.hypot(x - startX, z - startZ);
      if (dist < 6) continue;
      if (state.mapId === 'twin_banks') {
        const [riverMinX, riverMaxX] = getInnerRiverSpan(z);
        if (x >= riverMinX - 2 && x <= riverMaxX + 2) continue;
      }
      if (!gridManager.canPlaceRect(x, z, 1, 1)) continue;

      const id = `${type}_${x}_${z}_${Date.now()}_${i}`;
      const scale = type === 'berry' ? 0.85 + Math.random() * 0.3 : 0.9 + Math.random() * 0.25;
      const nodeAmount = type === 'berry' ? berryAmountForScale(scale) : amount;
      gridManager.occupyRect(x, z, 1, 1, type, id, true);
      added.push({
        id,
        type,
        gridX: x,
        gridZ: z,
        amount: nodeAmount,
        maxAmount: nodeAmount,
        scale,
        rotation: Math.random() * Math.PI * 2,
      });
      break;
    }
  }
  return added;
};

/**
 * Clears all wild berry bushes from the map when Winter begins so they physically disappear
 * until Spring brings fresh sprouts back.
 */
export function clearWinterBerries(): void {
  const state = useGameStore.getState();
  const berries = state.natureNodes.filter((n) => n.type === 'berry');
  if (berries.length === 0) return;

  const removedIds = new Set<string>();
  for (const b of berries) {
    removedIds.add(b.id);
    const [nw, nd] = b.size ?? [1, 1];
    gridManager.clearRect(b.gridX, b.gridZ, nw, nd);
  }

  useGameStore.setState((s) => ({
    natureNodes: s.natureNodes.filter((n) => n.type !== 'berry'),
    priorityNatureIds: s.priorityNatureIds.filter((id) => !removedIds.has(id)),
    gridVersion: s.gridVersion + 1,
  }));
}

/**
 * Each season morning, wild berries, herbs (Spring/Summer), and mushrooms (Autumn)
 * sprout in open forest tiles so forager huts stay useful across years.
 */
export function replenishForageNodes(season: Season, isSeasonStart = false): void {
  const added: NatureNodeEntity[] = [];
  if (season === 'spring') {
    const berryBurst = isSeasonStart ? 6 : 2;
    added.push(...spawnForageType('berry', MAX_BERRY_BUSHES, berryBurst, 14));
    added.push(...spawnForageType('herb', MAX_HERB_BUSHES, 2, 30));
  } else if (season === 'summer') {
    added.push(...spawnForageType('berry', MAX_BERRY_BUSHES, 1, 14));
    added.push(...spawnForageType('herb', MAX_HERB_BUSHES, 2, 30));
  } else if (season === 'autumn') {
    added.push(...spawnForageType('mushroom', MAX_MUSHROOMS, 4, 40));
  }

  if (added.length > 0) {
    useGameStore.setState((s) => ({
      natureNodes: [...s.natureNodes, ...added],
      gridVersion: s.gridVersion + 1,
    }));
  }
}

const MAX_FOREST_TREES = 180;
const TREES_PER_SPRING_DAY = 3;
const TREES_PER_SUMMER_DAY = 2;

/** Natural forest regrowth in Spring and Summer on open outer tiles so wood never runs out. */
export function replenishTrees(season: Season): void {
  if (season !== 'spring' && season !== 'summer') return;
  const state = useGameStore.getState();
  const currentCount = state.natureNodes.filter((n) => n.type === 'tree').length;
  if (currentCount >= MAX_FOREST_TREES) return;

  const toAdd = Math.min(
    MAX_FOREST_TREES - currentCount,
    season === 'spring' ? TREES_PER_SPRING_DAY : TREES_PER_SUMMER_DAY
  );

  const startX = 25;
  const startZ = Math.floor(GRID_HEIGHT / 2);
  const added: NatureNodeEntity[] = [];

  for (let i = 0; i < toAdd; i++) {
    for (let tries = 0; tries < 25; tries++) {
      const x = 2 + Math.floor(Math.random() * (GRID_WIDTH - 4));
      const z = 2 + Math.floor(Math.random() * (GRID_HEIGHT - 4));
      const dist = Math.hypot(x - startX, z - startZ);
      if (dist < 10) continue;
      if (state.mapId === 'twin_banks') {
        const [riverMinX, riverMaxX] = getInnerRiverSpan(z);
        if (x >= riverMinX - 2 && x <= riverMaxX + 2) continue;
      }
      if (!gridManager.canPlaceRect(x, z, 1, 1)) continue;

      const id = `tree_${x}_${z}_${Date.now()}_${i}`;
      const scale = 0.75 + Math.random() * 0.6;
      const woodAmount = Math.round(10 + ((scale - 0.75) / 0.6) * 10); // 10..20 wood by tree size
      gridManager.occupyRect(x, z, 1, 1, 'tree', id, false);
      added.push({
        id,
        type: 'tree',
        gridX: x,
        gridZ: z,
        amount: woodAmount,
        maxAmount: woodAmount,
        scale,
        rotation: Math.random() * Math.PI * 2,
      });
      break;
    }
  }

  if (added.length > 0) {
    useGameStore.setState((s) => ({
      natureNodes: [...s.natureNodes, ...added],
      gridVersion: s.gridVersion + 1,
    }));
  }
}

/**
 * Woodcutter Lv.2 sustainable forestry: plants up to 2 fresh saplings per day
 * around each constructed Lv.2 Woodcutter Hut (outside winter & riverbanks).
 */
export function replantWoodcutterTrees(season: Season): void {
  if (season === 'winter') return;
  const state = useGameStore.getState();
  const huts = state.buildings.filter(
    (b) => b.type === 'woodcutter' && b.isConstructed && b.level >= 2
  );
  if (huts.length === 0) return;

  const currentCount = state.natureNodes.filter((n) => n.type === 'tree').length;
  if (currentCount >= MAX_FOREST_TREES + 40) return;

  const added: NatureNodeEntity[] = [];
  for (const hut of huts) {
    const cx = hut.gridX + Math.floor(hut.size[0] / 2);
    const cz = hut.gridZ + Math.floor(hut.size[1] / 2);
    let planted = 0;
    for (let tries = 0; tries < 30 && planted < 2; tries++) {
      const angle = Math.random() * Math.PI * 2;
      const dist = 3 + Math.random() * 6;
      const x = Math.round(cx + Math.cos(angle) * dist);
      const z = Math.round(cz + Math.sin(angle) * dist);
      if (x < 2 || z < 2 || x >= GRID_WIDTH - 2 || z >= GRID_HEIGHT - 2) continue;
      if (state.mapId === 'twin_banks') {
        const [riverMinX, riverMaxX] = getInnerRiverSpan(z);
        if (x >= riverMinX - 2 && x <= riverMaxX + 2) continue;
      }
      if (!gridManager.canPlaceRect(x, z, 1, 1)) continue;
      if (state.roads[`${x},${z}`]) continue;

      const id = `tree_replant_${x}_${z}_${Date.now()}_${planted}`;
      const scale = 0.78 + Math.random() * 0.45;
      const woodAmount = Math.round(10 + ((scale - 0.75) / 0.6) * 10);
      gridManager.occupyRect(x, z, 1, 1, 'tree', id, false);
      added.push({
        id,
        type: 'tree',
        gridX: x,
        gridZ: z,
        amount: woodAmount,
        maxAmount: woodAmount,
        scale,
        rotation: Math.random() * Math.PI * 2,
      });
      planted++;
    }
  }

  if (added.length > 0) {
    useGameStore.setState((s) => ({
      natureNodes: [...s.natureNodes, ...added],
      gridVersion: s.gridVersion + 1,
    }));
  }
}
