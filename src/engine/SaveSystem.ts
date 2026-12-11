import { EMPTY_GEAR } from '../data/equipment';
import { computeMaxHp, rollVillagerStats } from '../data/villagerStats';
import { employerOf } from '../data/workplaces';
import { BUILDINGS_CONFIG, isVillageCenter } from '../data/buildingsConfig';
import { GameState, useGameStore } from '../store/useGameStore';
import { useUIStore } from '../store/useUIStore';
import { gridManager } from './GridManager';
import { autoAssignHousing } from '../data/housing';
import { materialsFor } from '../data/construction';
import { MapId } from '../types/game.types';

export const SAVE_KEY = 'village-survival:save';
export const SLOT_COUNT = 5;

// Slot 1 keeps the original key, so a save from before slots existed still loads
const slotKey = (slot: number) => (slot === 1 ? SAVE_KEY : `${SAVE_KEY}:${slot}`);
const backupKey = (slot: number) => `${slotKey(slot)}.bak`;

let activeSlot = 1;
/** The slot that saving, autosave and game over act on. */
export const setActiveSlot = (slot: number): void => {
  activeSlot = slot;
};
// Bump when the saved shape changes, and migrate older versions in parse()
export const SAVE_VERSION = 1;
const DAYS_PER_YEAR = 25;

/** Everything needed to resume a village. Projectiles in flight are not worth keeping. */
const SAVED_FIELDS = [
  'mapId',
  'difficulty',
  'resources',
  'storageCapacity',
  'day',
  'year',
  'season',
  'timeOfDay',
  'temperature',
  'gameStatus',
  'bossDefeated',
  'wavesCleared',
  'enemiesKilled',
  'rallyPoint',
  'rallyPointB',
  'alarmActive',
  'holdGround',
  'activeNightEvent',
  'upcomingNightEvent',
  'bonfireOverdriveUntilDay',
  'feastBuffUntilDay',
  'feastCooldownUntilDay',
  'relics',
  'altarCharged',
  'activeExpedition',
  'nextEventDay',
  'recentEventIds',
  'chronicle',
  'buildings',
  'natureNodes',
  'villagers',
  'enemies',
  'deer',
  'questsDone',
  'wanderers',
  'nextVisitDay',
  'welcomed',
  'firstWolfCame',
  'fireLit',
  'carcasses',
  'gear',
  'roads',
  'priorityNatureIds',
] as const;

type SavedState = Pick<GameState, (typeof SAVED_FIELDS)[number]>;
type SaveFile = { version: number; savedAt?: number; state: SavedState };

function parse(raw: string | null): SaveFile | null {
  if (!raw) return null;
  try {
    const data = JSON.parse(raw) as SaveFile;
    // Newer or unknown versions are refused rather than half-loaded
    if (data.version !== SAVE_VERSION) return null;

    const s = data.state;
    // Legacy saves from before multiple maps existed are on the original River Valley map
    s.mapId ??= 'river_valley';
    s.difficulty ??= 'normal';
    s.nextEventDay ??= (s.year - 1) * DAYS_PER_YEAR + s.day + 2;
    s.recentEventIds ??= [];
    // Saves from before deer existed: more wander in each morning
    s.deer ??= [];
    s.questsDone ??= [];
    // Saves from before strangers came out of the forest
    s.wanderers ??= [];
    s.nextVisitDay ??= (s.year - 1) * DAYS_PER_YEAR + s.day + 1;
    s.welcomed ??= 0;
    // Villages saved before the first-night wolf are past that lesson
    s.firstWolfCame ??= true;
    s.fireLit ??= true;
    // Saves from before animals gave hides, herbs, coal, or gear store existed
    s.carcasses ??= [];
    s.resources.hide ??= 0;
    s.resources.herb ??= 0;
    s.resources.coal ??= 0;
    const rawGear = (s.gear ?? {}) as Record<string, number>;
    if (rawGear.iron_weapon) {
      rawGear.iron_sword = (rawGear.iron_sword ?? 0) + rawGear.iron_weapon;
      delete rawGear.iron_weapon;
    }
    s.gear = { ...EMPTY_GEAR, ...rawGear };
    s.roads ??= {};
    s.rallyPointB ??= null;
    s.alarmActive ??= false;
    s.holdGround ??= false;
    s.activeNightEvent ??= 'none';
    s.upcomingNightEvent ??= 'none';
    s.bonfireOverdriveUntilDay ??= 0;
    s.feastBuffUntilDay ??= 0;
    s.feastCooldownUntilDay ??= 0;
    s.relics ??= 0;
    s.altarCharged ??= false;
    s.activeExpedition ??= null;
    s.chronicle ??= [];
    for (const v of s.villagers) {
      if (v.hasCoat && !v.equippedBody) {
        v.equippedBody = 'leather_coat';
      }
      if ((v.equippedHand as string | undefined) === 'iron_weapon') {
        v.equippedHand = 'iron_sword';
      }
      if (!v.gender) {
        v.gender = v.name.startsWith('ນາງ') ? 'female' : 'male';
      }
      if (v.level === undefined || v.trait === undefined) {
        const rolled = rollVillagerStats(v.id);
        v.level ??= rolled.level;
        v.xp ??= rolled.xp;
        v.str ??= rolled.str;
        v.agi ??= rolled.agi;
        v.int ??= rolled.int;
        v.trait ??= rolled.trait;
        v.maxHp = computeMaxHp(v.job, v.level, v.str, v.trait);
        v.hp = Math.min(v.hp, v.maxHp);
      }
      v.speech = undefined;
    }
    // Sites saved before hauling existed had already paid for their materials
    for (const b of s.buildings) {
      if (b.isConstructed || b.delivered) continue;
      const paid = b.type !== 'campfire' || b.constructionProgress > 0;
      b.delivered = paid ? { ...materialsFor(b.type, b.size) } : {};
    }
    // Jobs come from buildings now: anyone without one is a general labourer again
    for (const v of s.villagers) {
      if (v.job === 'laborer' || employerOf(v, s.buildings)) continue;
      v.job = 'laborer';
      v.workplaceId = undefined;
      v.maxHp = 100;
      v.hp = Math.min(v.hp, 100);
    }
    const valid =
      SAVED_FIELDS.every((key) => s[key] !== undefined) &&
      [s.buildings, s.natureNodes, s.villagers, s.enemies].every(Array.isArray) &&
      Object.values(s.resources).every(Number.isFinite) &&
      s.buildings.every((b) => b.type in BUILDINGS_CONFIG && Number.isFinite(b.gridX)) &&
      s.buildings.some(isVillageCenter);
    return valid ? data : null;
  } catch {
    return null;
  }
}

function readKey(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

const readSave = (slot: number): SaveFile | null =>
  parse(readKey(slotKey(slot))) ?? parse(readKey(backupKey(slot)));

export type SaveStatus = 'none' | 'ready' | 'unreadable';

export interface SlotSummary {
  slot: number;
  status: SaveStatus;
  mapId?: MapId;
  day?: number; // Days since the village was founded
  population?: number;
  savedAt?: number;
}

export function getSlotSummary(slot: number): SlotSummary {
  const save = readSave(slot);
  if (save) {
    const { state, savedAt } = save;
    return {
      slot,
      status: 'ready',
      mapId: state.mapId ?? 'river_valley',
      day: (state.year - 1) * DAYS_PER_YEAR + state.day,
      population: state.villagers.length,
      savedAt,
    };
  }
  const present = readKey(slotKey(slot)) || readKey(backupKey(slot));
  return { slot, status: present ? 'unreadable' : 'none' };
}

/** Returns the most recently saved playable slot across all slots, or null if none exist. */
export function getLatestReadySlot(): SlotSummary | null {
  let latest: SlotSummary | null = null;
  for (let i = 1; i <= SLOT_COUNT; i++) {
    const sum = getSlotSummary(i);
    if (sum.status !== 'ready') continue;
    if (!latest || (sum.savedAt ?? 0) > (latest.savedAt ?? 0)) {
      latest = sum;
    }
  }
  return latest;
}

/** Exports a validated JSON string of the given save slot for offline backup. */
export function exportSlotJson(slot: number): string | null {
  const save = readSave(slot);
  if (!save) return null;
  return JSON.stringify(save, null, 2);
}

/** Validates and imports a JSON backup string into the specified save slot. */
export function importSlotJson(slot: number, raw: string): boolean {
  const parsed = parse(raw);
  if (!parsed) return false;
  try {
    const previous = localStorage.getItem(slotKey(slot));
    if (parse(previous)) localStorage.setItem(backupKey(slot), previous!);
    localStorage.setItem(
      slotKey(slot),
      JSON.stringify({ ...parsed, savedAt: Date.now() })
    );
    return true;
  } catch {
    return false;
  }
}

/** Writes the current village. Returns false if there is nothing to save or storage failed. */
export function saveGame(): boolean {
  const game = useGameStore.getState();
  if (game.gameStatus === 'gameover' || !game.buildings.some(isVillageCenter)) return false;

  const state = Object.fromEntries(SAVED_FIELDS.map((key) => [key, game[key]]));
  try {
    const previous = localStorage.getItem(slotKey(activeSlot));
    if (parse(previous)) localStorage.setItem(backupKey(activeSlot), previous!);
    localStorage.setItem(
      slotKey(activeSlot),
      JSON.stringify({ version: SAVE_VERSION, savedAt: Date.now(), state })
    );
    return true;
  } catch {
    useUIStore.getState().showNotification('⚠️ ບັນທຶກເກມບໍ່ສຳເລັດ!');
    return false;
  }
}

export function clearSave(slot: number = activeSlot): void {
  try {
    localStorage.removeItem(slotKey(slot));
    localStorage.removeItem(backupKey(slot));
  } catch {
    // Storage is unavailable, so there is nothing to remove
  }
}

/** Replaces the running game with the saved one, paused. */
export function loadGame(slot: number = activeSlot): boolean {
  const save = readSave(slot);
  if (!save) return false;
  setActiveSlot(slot);
  const { state } = save;

  gridManager.resetGrid(state.mapId ?? 'river_valley');
  for (const b of state.buildings) gridManager.occupyBuilding(b);
  gridManager.syncRoads(state.roads ?? {});
  for (const n of state.natureNodes) {
    const [w, d] = n.size ?? [1, 1];
    const walkable = n.type === 'berry' || n.type === 'herb' || n.type === 'mushroom';
    gridManager.occupyRect(n.gridX, n.gridZ, w, d, n.type, n.id, walkable);
  }
  // Ensure any existing bridge landings are free of blocking shoreline trees
  // and clamp legacy trees to the max 20 wood cap
  const cleanedNatureNodes = gridManager
    .clearBridgeheadTrees(state.buildings, state.natureNodes)
    .map((n) =>
      n.type === 'tree' && (n.maxAmount > 20 || n.amount > 20)
        ? { ...n, maxAmount: Math.min(n.maxAmount, 20), amount: Math.min(n.amount, 20) }
        : n
    );

  useGameStore.setState((current) => ({
    ...state,
    villagers: autoAssignHousing(state.villagers, state.buildings),
    natureNodes: cleanedNatureNodes,
    gameSpeed: 0,
    gameOverReason: undefined,
    projectiles: [],
    gridVersion: current.gridVersion + 1,
  }));
  return true;
}
