/*
 * Headless balance simulation using the real engine and store.
 *
 *   node tools/simulate.mjs            run every strategy over several seeds
 *
 * A simple bot follows a build order, hires idle villagers and lets 40 days pass.
 * It measures survival and stock levels, not whether the game is fun.
 */
import { BUILDINGS_CONFIG, isVillageCenter } from '../src/data/buildingsConfig';
import { combatSystem } from '../src/engine/CombatSystem';
import { seasonManager } from '../src/engine/SeasonManager';
import { villagerAI } from '../src/engine/VillagerAI';
import { useGameStore } from '../src/store/useGameStore';
import { BuildingType, JobType, VillagerEntity } from '../src/types/game.types';

const STEP = 0.1;
const DAYS = 40;

interface Strategy {
  build: BuildingType[];
  jobs: JobType[]; // wanted jobs, in hiring order
  upgrade?: boolean;
}

const STRATEGIES: Record<string, Strategy> = {
  // Never touches anything after placing the campfire
  idle: { build: [], jobs: [] },
  economy: {
    build: ['house', 'farm', 'woodcutter', 'house', 'farm', 'house', 'farm', 'watchtower'],
    jobs: ['farmer', 'farmer', 'lumberjack', 'builder', 'miner', 'farmer', 'lumberjack', 'farmer'],
    upgrade: true,
  },
  defense: {
    build: ['farm', 'house', 'barracks', 'woodcutter', 'watchtower', 'house', 'farm', 'watchtower'],
    jobs: ['farmer', 'lumberjack', 'builder', 'miner', 'soldier', 'soldier', 'farmer', 'soldier'],
    upgrade: true,
  },
  // A player who knows the game: many soldiers and towers, upgraded defences
  fortress: {
    build: ['farm', 'house', 'barracks', 'watchtower', 'house', 'watchtower', 'woodcutter', 'house', 'watchtower', 'farm', 'house', 'watchtower'],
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
  if (next && unfinished < 2 && game().canAfford(BUILDINGS_CONFIG[next].levels[0].cost)) {
    if (placeNearCentre(next)) queue.shift();
  }

  // Hire towards the wanted mix as villagers become available
  const have: Partial<Record<JobType, number>> = {};
  game().villagers.forEach((v) => (have[v.job] = (have[v.job] ?? 0) + 1));
  const want: Partial<Record<JobType, number>> = {};
  for (const job of strategy.jobs) {
    want[job] = (want[job] ?? 0) + 1;
    if ((have[job] ?? 0) >= want[job]!) continue;
    const spare = game().villagers.find((v) => v.job === 'laborer');
    if (!spare) break;
    if (game().setVillagerJob(spare.id, job).ok) have[job] = (have[job] ?? 0) + 1;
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

    seasonManager.update(STEP);
    villagerAI.update(STEP);
    combatSystem.update(STEP);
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
console.log(JSON.stringify(run(name, Number(seed))));
process.exit(0);
