import { isFounded, isVillageCenter } from '../data/buildingsConfig';
import { homeCapacity, populationCap, residentsOf } from '../data/housing';
import { FIRST_VISIT_DAY } from '../data/visits';
import { foodForADay } from '../data/food';
import { useGameStore } from '../store/useGameStore';
import { useUIStore } from '../store/useUIStore';
import { VillagerEntity, WandererEntity } from '../types/game.types';
import { gridManager } from './GridManager';

/*
 * The only way the village grows: strangers walk out of the forest, wait by the
 * fire and ask to stay. The player takes them in or turns them away.
 */

const DAYS_BETWEEN_VISITS = 2;
const WINTER_DAYS_BETWEEN_VISITS = 4;
const DAYS_PER_YEAR = 20;
const SPEED = 2.4;
const FOREST_RADIUS = 20;

const MORNING = 6 / 24;
const NOON = 12 / 24;
const NIGHTFALL = 19 / 24;

const absoluteDay = () => {
  const { day, year } = useGameStore.getState();
  return (year - 1) * DAYS_PER_YEAR + day;
};

const publish = () => useGameStore.setState((s) => ({ wanderers: [...s.wanderers] }));

/**
 * A walkable spot out among the trees that has a way to the village. `place`
 * keeps people who arrive together from waiting on top of each other.
 */
const forestEntry = (place: number): { from: [number, number]; path: [number, number][] } | null => {
  const center = useGameStore.getState().buildings.find(isVillageCenter);
  if (!center) return null;
  for (let attempt = 0; attempt < 30; attempt++) {
    const angle = Math.random() * Math.PI * 2;
    const x = Math.cos(angle) * FOREST_RADIUS;
    const z = Math.sin(angle) * FOREST_RADIUS;
    if (!gridManager.isWalkableWorld(x, z)) continue;
    const [cx, cz] = gridManager.gridToWorldCenter(
      center.gridX,
      center.gridZ,
      center.size[0],
      center.size[1]
    );
    // A row a few steps in front of the fire
    const [gx, gz] = gridManager.worldToGrid(cx + (place - 0.5) * 2, cz + 3);
    const path =
      gridManager.findPathWorld(x, z, gx, gz, 1, 1) ??
      gridManager.findPathWorld(
        x,
        z,
        center.gridX,
        center.gridZ,
        center.size[0],
        center.size[1]
      );
    if (path && path.length > 0) return { from: [x, z], path };
  }
  return null;
};

const sendAway = (w: WandererEntity) => {
  const [gx, gz] = gridManager.worldToGrid(w.entryX, w.entryZ);
  w.path = gridManager.findPathWorld(w.x, w.z, gx, gz, 1, 1) ?? [];
  w.status = 'leaving';
};

const arrive = (count: number) => {
  const state = useGameStore.getState();
  const newcomers: WandererEntity[] = [];
  for (let i = 0; i < count; i++) {
    const entry = forestEntry(state.wanderers.length + i);
    if (!entry) break;
    const used = [...state.villagers, ...state.wanderers, ...newcomers].map((p) => p.name);
    newcomers.push({
      id: `wanderer_${Math.floor(Math.random() * 1e9)}`,
      name: state.freeName(used),
      x: entry.from[0],
      z: entry.from[1],
      entryX: entry.from[0],
      entryZ: entry.from[1],
      rotationY: 0,
      path: entry.path,
      status: 'arriving',
    });
  }
  if (newcomers.length === 0) return;
  useGameStore.setState({ wanderers: [...state.wanderers, ...newcomers] });
  useUIStore
    .getState()
    .showNotification(`🙋 ມີຄົນ ${newcomers.length} ຄົນ ຍ່າງອອກຈາກປ່າ ມາຂໍຢູ່ນຳ`);
};

/** Each morning a visit is due, decide whether anyone comes. */
const checkForVisit = () => {
  const state = useGameStore.getState();
  const { timeOfDay, buildings, villagers, wanderers, resources, season, nextVisitDay } = state;
  const today = absoluteDay();
  if (timeOfDay < MORNING || timeOfDay >= NOON || today < nextVisitDay) return;

  const room = populationCap(buildings) - villagers.length - wanderers.length;
  // Strangers only approach a village with a day's food put by
  const fed = resources.food >= foodForADay(villagers.length);
  if (!isFounded(buildings) || !fed || room <= 0) return;

  // A spare bed makes the village inviting; the very first visit is certain
  const spareBed = buildings.some(
    (b) => residentsOf(villagers, b.id).length < homeCapacity(b)
  );
  if (nextVisitDay > FIRST_VISIT_DAY && !spareBed && Math.random() > 0.7) {
    useGameStore.setState({ nextVisitDay: today + 1 });
    return;
  }

  const gap = season === 'winter' ? WINTER_DAYS_BETWEEN_VISITS : DAYS_BETWEEN_VISITS;
  useGameStore.setState({ nextVisitDay: today + gap });
  arrive(Math.min(room, Math.random() < 0.4 ? 2 : 1));
};

export const updateWanderers = (delta: number): void => {
  if (useGameStore.getState().gameSpeed === 0) return;
  checkForVisit();

  const { wanderers, gameSpeed, timeOfDay } = useGameStore.getState();
  if (wanderers.length === 0) return;
  const dt = Math.min(delta, 0.1) * gameSpeed;
  let changed = false;
  const gone = new Set<string>();

  for (const w of wanderers) {
    // Unanswered by nightfall: back into the forest
    if (w.status !== 'leaving' && timeOfDay >= NIGHTFALL) {
      sendAway(w);
      changed = true;
    }

    const next = w.path[0];
    if (next) {
      const dx = next[0] - w.x;
      const dz = next[1] - w.z;
      const distance = Math.hypot(dx, dz);
      const step = Math.min(SPEED * dt, distance);
      if (distance > 0) {
        w.x += (dx / distance) * step;
        w.z += (dz / distance) * step;
        w.rotationY = Math.atan2(dx, dz);
      }
      if (distance - step < 0.05) w.path.shift();
    } else if (w.status === 'arriving') {
      w.status = 'waiting';
      changed = true;
    } else if (w.status === 'leaving') {
      gone.add(w.id);
    }
  }

  if (gone.size > 0) {
    useGameStore.setState({ wanderers: wanderers.filter((w) => !gone.has(w.id)) });
  } else if (changed) {
    publish();
  }
};

export const declineWanderer = (id: string): void => {
  const w = useGameStore.getState().wanderers.find((item) => item.id === id);
  if (!w || w.status === 'leaving') return;
  sendAway(w);
  publish();
};

/** The stranger becomes a villager: a general labourer without a house yet. */
export const acceptWanderer = (id: string): { ok: boolean; reason?: string } => {
  const state = useGameStore.getState();
  const w = state.wanderers.find((item) => item.id === id);
  if (!w) return { ok: false, reason: 'ເຂົາໄປແລ້ວ' };
  if (state.villagers.length >= populationCap(state.buildings)) {
    return { ok: false, reason: 'ບໍ່ມີທີ່ພຽງພໍ! ສ້າງ ຫຼື ອັບເກດເຮືອນກ່ອນ.' };
  }

  const villager: VillagerEntity = {
    id: `v_${Date.now()}_${state.villagers.length}_${Math.floor(Math.random() * 1000)}`,
    name: w.name,
    job: 'laborer',
    x: w.x,
    z: w.z,
    rotationY: w.rotationY,
    hp: 100,
    maxHp: 100,
    hunger: 100,
    warmth: 100,
    state: 'IDLE',
    statusText: 'ຫາກໍຍ້າຍເຂົ້າມາໃໝ່',
    path: [],
    workTimer: 0,
    workDuration: 2,
    carryingAmount: 0,
    attackCooldown: 0,
  };
  useGameStore.setState({
    villagers: [...state.villagers, villager],
    wanderers: state.wanderers.filter((item) => item.id !== id),
    welcomed: state.welcomed + 1,
  });
  return { ok: true };
};
