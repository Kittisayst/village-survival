/*
 * Headless balance simulation using the real engine and store.
 *
 *   node tools/simulate.mjs            run every strategy over several seeds
 *
 * A simple bot follows a build order, hires idle villagers and lets 40 days pass.
 * It measures survival and stock levels, not whether the game is fun.
 */
import { isVillageCenter } from '../src/data/buildingsConfig';
import { homeCapacity, homeOf, residentsOf } from '../src/data/housing';
import { combatSystem } from '../src/engine/CombatSystem';
import { seasonManager } from '../src/engine/SeasonManager';
import { villagerAI } from '../src/engine/VillagerAI';
import { updateDeer } from '../src/engine/Wildlife';
import { acceptWanderer, updateWanderers } from '../src/engine/Wanderers';
import { availableFor, workersAt, workplaceSlots } from '../src/data/workplaces';
import { gridManager } from '../src/engine/GridManager';
import { useGameStore } from '../src/store/useGameStore';
import { BuildingType, JobType, VillagerEntity } from '../src/types/game.types';

const STEP = 0.1;
const DAYS = Number(process.env.DAYS ?? 40);

// PROFILE=1 times each engine system per 0.1s step and counts grid queries (see tools/profile.mjs)
const PROFILE = process.env.PROFILE === '1';
const perf = {
  steps: [] as number[],
  slow: [] as string[],
  systems: { season: 0, villagers: 0, combat: 0, deer: 0, wanderers: 0 },
  calls: { getReachable: 0, findPathWorld: 0, findStepWorld: 0, findWallOnLine: 0 },
};
const timed = <T>(key: keyof typeof perf.systems, fn: () => T): T => {
  if (!PROFILE) return fn();
  const t0 = performance.now();
  const r = fn();
  perf.systems[key] += performance.now() - t0;
  return r;
};
if (PROFILE) {
  for (const name of Object.keys(perf.calls) as (keyof typeof perf.calls)[]) {
    const original = (gridManager as any)[name].bind(gridManager);
    (gridManager as any)[name] = (...args: unknown[]) => {
      perf.calls[name]++;
      return original(...args);
    };
  }
}

interface Strategy {
  build: BuildingType[];
  jobs: JobType[]; // wanted jobs, in hiring order
  upgrade?: boolean;
}

const STRATEGIES: Record<string, Strategy> = {
  // Never touches anything after placing the campfire
  idle: { build: [], jobs: [] },
  economy: {
    build: ['hunting_lodge', 'house', 'workshop', 'farm', 'woodcutter', 'quarry', 'house', 'farm', 'house', 'farm', 'watchtower'],
    jobs: ['farmer', 'farmer', 'lumberjack', 'builder', 'miner', 'farmer', 'lumberjack', 'farmer'],
    upgrade: true,
  },
  defense: {
    build: ['hunting_lodge', 'house', 'workshop', 'quarry', 'barracks', 'woodcutter', 'watchtower', 'house', 'farm', 'watchtower'],
    jobs: ['farmer', 'lumberjack', 'builder', 'miner', 'soldier', 'soldier', 'farmer', 'soldier'],
    upgrade: true,
  },
  // A player who knows the game: many soldiers and towers, upgraded defences
  fortress: {
    build: ['hunting_lodge', 'house', 'workshop', 'quarry', 'barracks', 'farm', 'watchtower', 'house', 'watchtower', 'woodcutter', 'house', 'watchtower', 'farm', 'house', 'watchtower'],
    jobs: ['farmer', 'builder', 'soldier', 'soldier', 'lumberjack', 'soldier', 'miner', 'soldier', 'farmer', 'soldier', 'soldier', 'soldier', 'soldier', 'soldier'],
    upgrade: true,
  },
};

const game = () => useGameStore.getState();

function seedRandom(seed: number) {
  let state = seed;
  Math.random = () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
}

/** Rings outwards from the campfire until the building fits. */
function placeNearCentre(type: BuildingType): boolean {
  for (let radius = 3; radius < 18; radius++) {
    for (let dx = -radius; dx <= radius; dx++) {
      for (let dz = -radius; dz <= radius; dz++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== radius) continue;
        if (game().placeBuilding(type, 23 + dx, 23 + dz).ok) return true;
      }
    }
  }
  return false;
}

function act(strategy: Strategy, queue: BuildingType[]) {
  const unfinished = game().buildings.filter((b) => !b.isConstructed).length;
  const next = queue[0];
  if (next && unfinished < 2) {
    if (placeNearCentre(next)) queue.shift();
  }

  // Take in anyone who is waiting at the fire
  for (const w of game().wanderers.filter((x) => x.status === 'waiting')) acceptWanderer(w.id);

  // Move people into houses, and post the two guards the quest asks for
  for (const home of game().buildings.filter((b) => homeCapacity(b) > 0)) {
    const homeless = game().villagers.filter((v) => !homeOf(v, game().buildings));
    const room = homeCapacity(home) - residentsOf(game().villagers, home.id).length;
    homeless.slice(0, room).forEach((v) => game().assignResident(home.id, v.id));
  }
  const center = game().buildings.find((b) => isVillageCenter(b) && b.isConstructed);
  const guards = game().welcomed > 0 ? 2 : 1;
  if (center && workersAt(game().villagers, center.id, 'guard').length < guards) {
    const free = availableFor(game().villagers, game().buildings, 'guard')[0];
    if (free) game().assignWorker(center.id, 'guard', free.id);
  }

  // Fill the hunting lodge first: it is the early food supply
  for (const lodge of game().buildings.filter((b) => b.type === 'hunting_lodge' && b.isConstructed)) {
    const { job, slots } = workplaceSlots(lodge)[0];
    if (workersAt(game().villagers, lodge.id, job).length >= slots) continue;
    const free = availableFor(game().villagers, game().buildings, job)[0];
    if (free) game().assignWorker(lodge.id, job, free.id);
  }

  // Hire towards the wanted mix, at the buildings that give each job
  const want: Partial<Record<JobType, number>> = {};
  for (const job of strategy.jobs) {
    want[job] = (want[job] ?? 0) + 1;
    if (game().villagers.filter((v) => v.job === job).length >= want[job]!) continue;
    const place = game().buildings.find(
      (b) =>
        b.isConstructed &&
        workplaceSlots(b).some(
          (s) => s.job === job && workersAt(game().villagers, b.id, job).length < s.slots
        )
    );
    const free = availableFor(game().villagers, game().buildings, job)[0];
    if (place && free) game().assignWorker(place.id, job, free.id);
  }

  if (strategy === STRATEGIES.fortress && queue.length === 0) {
    for (const b of game().buildings) {
      if ((b.type === 'barracks' || b.type === 'watchtower') && b.isConstructed && b.level < 2) {
        game().upgradeBuilding(b.id);
      }
    }
  }

  if (strategy.upgrade && queue.length === 0) {
    const house = game().buildings.find((b) => b.type === 'house' && b.isConstructed && b.level < 3);
    if (house) game().upgradeBuilding(house.id);
  }
}

function run(name: string, seed: number) {
  const strategy = STRATEGIES[name];
  seedRandom(seed);
  game().initNewGame();
  game().placeBuilding('campfire', 23, 23);
  useGameStore.setState({ gameSpeed: 1 });

  const queue = [...strategy.build];
  const deaths = { starve: 0, cold: 0, combat: 0 };
  let seen = new Map<string, VillagerEntity>();
  const remember = () => (seen = new Map(game().villagers.map((v) => [v.id, { ...v }])));
  remember();

  const log: string[] = [];
  const deathDays: Record<number, number> = {};
  let elapsed = 1;
  let lastDay = game().day;
  let step = 0;

  while (elapsed <= DAYS && game().gameStatus !== 'gameover') {
    if (step % 10 === 0 && name !== 'idle') act(strategy, queue);
    if (game().gameStatus === 'victory') useGameStore.setState({ gameStatus: 'endless' });
    if (game().gameSpeed === 0) useGameStore.setState({ gameSpeed: 1 });

    const stepStart = PROFILE ? performance.now() : 0;
    const before = PROFILE ? { ...perf.systems } : null;
    timed('season', () => seasonManager.update(STEP));
    timed('villagers', () => villagerAI.update(STEP));
    timed('combat', () => combatSystem.update(STEP));
    timed('deer', () => updateDeer(STEP));
    timed('wanderers', () => updateWanderers(STEP));
    if (PROFILE) {
      const ms = performance.now() - stepStart;
      perf.steps.push(ms);
      if (ms > 3 && perf.slow.length < 12) {
        const parts = Object.entries(perf.systems)
          .map(([k, v]) => `${k}=${(v - before![k as keyof typeof perf.systems]).toFixed(1)}`)
          .join(' ');
        perf.slow.push(`day ${elapsed} t=${game().timeOfDay.toFixed(3)} ${ms.toFixed(1)}ms (${parts})`);
      }
    }
    step++;

    const alive = new Set(game().villagers.map((v) => v.id));
    for (const [id, v] of seen) {
      if (alive.has(id)) continue;
      deathDays[elapsed] = (deathDays[elapsed] ?? 0) + 1;
      if (v.hunger <= 1) deaths.starve++;
      else if (v.warmth <= 1) deaths.cold++;
      else deaths.combat++;
    }
    remember();

    if (game().day !== lastDay) {
      lastDay = game().day;
      elapsed++;
      const s = game();
      if (elapsed % 5 === 1) {
        log.push(
          `d${elapsed}: pop ${s.villagers.length} food ${s.resources.food} fw ${s.resources.firewood} ` +
            `wood ${s.resources.wood} stone ${s.resources.stone} bld ${s.buildings.length} foes ${s.enemies.length}`
        );
      }
    }
  }

  const s = game();
  return {
    name,
    seed,
    survivedDays: Math.min(elapsed, DAYS),
    result: s.gameStatus === 'gameover' ? `lost (${s.gameOverReason})` : 'alive',
    population: s.villagers.length,
    deaths,
    food: s.resources.food,
    firewood: s.resources.firewood,
    buildings: s.buildings.filter((b) => !isVillageCenter(b)).length,
    unbuilt: queue.length,
    kills: s.enemiesKilled,
    log,
    deathDays,
  };
}

const [, , name, seed] = process.argv;
const result = run(name, Number(seed));
if (PROFILE) {
  const sorted = [...perf.steps].sort((a, b) => a - b);
  const at = (p: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))];
  const total = sorted.reduce((a, b) => a + b, 0);
  (result as any).perf = {
    steps: sorted.length,
    avgMs: +(total / sorted.length).toFixed(3),
    p95Ms: +at(0.95).toFixed(3),
    p99Ms: +at(0.99).toFixed(3),
    maxMs: +sorted[sorted.length - 1].toFixed(3),
    systemsMs: Object.fromEntries(
      Object.entries(perf.systems).map(([k, v]) => [k, +v.toFixed(0)])
    ),
    calls: perf.calls,
    slow: perf.slow,
  };
}
console.log(JSON.stringify(result));
process.exit(0);
