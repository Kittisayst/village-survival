import { BUILDINGS_CONFIG, isVillageCenter } from '../data/buildingsConfig';
import { GameState, useGameStore } from '../store/useGameStore';
import { useUIStore } from '../store/useUIStore';
import { gridManager } from './GridManager';

export const SAVE_KEY = 'village-survival:save';
export const BACKUP_KEY = 'village-survival:save.bak';
// Bump when the saved shape changes, and migrate older versions in parse()
export const SAVE_VERSION = 1;

/** Everything needed to resume a village. Projectiles in flight are not worth keeping. */
const SAVED_FIELDS = [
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
  'buildings',
  'natureNodes',
  'villagers',
  'enemies',
  'priorityNatureIds',
] as const;

type SavedState = Pick<GameState, (typeof SAVED_FIELDS)[number]>;
type SaveFile = { version: number; state: SavedState };

function parse(raw: string | null): SaveFile | null {
  if (!raw) return null;
  try {
    const data = JSON.parse(raw) as SaveFile;
    // Newer or unknown versions are refused rather than half-loaded
    if (data.version !== SAVE_VERSION) return null;

    const s = data.state;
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

const readSave = (): SaveFile | null => parse(readKey(SAVE_KEY)) ?? parse(readKey(BACKUP_KEY));

export type SaveStatus = 'none' | 'ready' | 'unreadable';

export function getSaveStatus(): SaveStatus {
  if (readSave()) return 'ready';
  return readKey(SAVE_KEY) || readKey(BACKUP_KEY) ? 'unreadable' : 'none';
}

/** Writes the current village. Returns false if there is nothing to save or storage failed. */
export function saveGame(): boolean {
  const game = useGameStore.getState();
  if (game.gameStatus === 'gameover' || !game.buildings.some(isVillageCenter)) return false;

  const state = Object.fromEntries(SAVED_FIELDS.map((key) => [key, game[key]]));
  try {
    const previous = localStorage.getItem(SAVE_KEY);
    if (parse(previous)) localStorage.setItem(BACKUP_KEY, previous!);
    localStorage.setItem(SAVE_KEY, JSON.stringify({ version: SAVE_VERSION, state }));
    return true;
  } catch {
    useUIStore.getState().showNotification('⚠️ ບັນທຶກເກມບໍ່ສຳເລັດ!');
    return false;
  }
}

export function clearSave(): void {
  try {
    localStorage.removeItem(SAVE_KEY);
    localStorage.removeItem(BACKUP_KEY);
  } catch {
    // Storage is unavailable, so there is nothing to remove
  }
}

/** Replaces the running game with the saved one, paused. */
export function loadGame(): boolean {
  const save = readSave();
  if (!save) return false;
  const { state } = save;

  gridManager.resetGrid();
  for (const b of state.buildings) gridManager.occupyBuilding(b);
  for (const n of state.natureNodes) {
    gridManager.occupyRect(n.gridX, n.gridZ, 1, 1, n.type, n.id, n.type === 'berry');
  }

  useGameStore.setState((current) => ({
    ...state,
    gameSpeed: 0,
    gameOverReason: undefined,
    projectiles: [],
    gridVersion: current.gridVersion + 1,
  }));
  return true;
}
