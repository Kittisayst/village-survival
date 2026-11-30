import { create } from 'zustand';
import {
  BuildingEntity,
  BuildingType,
  EnemyEntity,
  EnemyType,
  GameStatus,
  JobType,
  NatureNodeEntity,
  ProjectileEntity,
  Resources,
  ResourceType,
  Season,
  VillagerEntity,
} from '../types/game.types';
import { BUILDINGS_CONFIG } from '../data/buildingsConfig';
import { JOBS_CONFIG } from '../data/jobsConfig';
import { ENEMY_CONFIG } from '../data/wavesConfig';
import { gridManager } from '../engine/GridManager';

export interface GameState {
  resources: Resources;
  storageCapacity: number;
  day: number; // 1..20 within a year
  year: number;
  season: Season;
  timeOfDay: number; // 0.0 to 1.0
  temperature: number; // Celsius
  gameSpeed: 0 | 1 | 2;
  gameStatus: GameStatus;
  gameOverReason?: string;
  bossDefeated: boolean;
  wavesCleared: number;
  enemiesKilled: number;
  rallyPoint: [number, number] | null; // World coordinates [wx, wz]
  buildings: BuildingEntity[];
  natureNodes: NatureNodeEntity[];
  villagers: VillagerEntity[];
  enemies: EnemyEntity[];
  projectiles: ProjectileEntity[];
  priorityNatureIds: string[];
  gridVersion: number;

  initNewGame: () => void;
  setGameSpeed: (speed: 0 | 1 | 2) => void;
  continueEndlessMode: () => void;
  setRallyPoint: (point: [number, number] | null) => void;
  canAfford: (cost: Partial<Resources>) => boolean;
  getMaxPopulation: () => number;
  getHighestBarracksLevel: () => number;
  getEffectiveSize: (type: BuildingType, rotation: number) => [number, number];
  canPlaceBuilding: (type: BuildingType, gridX: number, gridZ: number, rotation?: number) => boolean;
  placeBuilding: (
    type: BuildingType,
    gridX: number,
    gridZ: number,
    rotation?: number
  ) => { ok: boolean; reason?: string; buildingId?: string };
  advanceBuildingConstruction: (buildingId: string, progressAmount: number) => boolean;
  repairBuilding: (buildingId: string, amount: number) => void;
  upgradeBuilding: (buildingId: string) => { ok: boolean; reason?: string };
  demolishBuilding: (buildingId: string) => { ok: boolean; reason?: string };
  harvestNatureNode: (nodeId: string) => void;
  extractFromNatureNode: (
    nodeId: string,
    amount: number
  ) => { resource: ResourceType; extracted: number } | null;
  depositResource: (resource: ResourceType, amount: number) => void;
  consumeResource: (resource: ResourceType, amount: number) => number;
  markNaturePriority: (nodeId: string) => void;
  changeJobCount: (targetJob: JobType, delta: 1 | -1) => { ok: boolean; reason?: string };
  setVillagerJob: (villagerId: string, job: JobType) => { ok: boolean; reason?: string };
  recruitVillager: (freeAutoGrowth?: boolean) => { ok: boolean; reason?: string; name?: string };
  removeDeadVillager: (villagerId: string) => void;
  spawnEnemy: (type: EnemyType, worldX: number, worldZ: number) => EnemyEntity;
  spawnBanditWave: (customCount?: number, includeBoss?: boolean) => string;
  checkVictoryOrDefeat: () => void;
}

const INITIAL_RESOURCES: Resources = {
  wood: 180,
  stone: 100,
  food: 150,
  firewood: 80,
  iron: 25,
};

const LAO_NAMES = [
  'ທ້າວ ຄຳ',
  'ນາງ ບົວ',
  'ທ້າວ ສົມ',
  'ນາງ ແກ້ວ',
  'ທ້າວ ບຸນ',
  'ນາງ ມະລິ',
  'ທ້າວ ວິໄລ',
  'ນາງ ຈັນ',
  'ທ້າວ ພອນ',
  'ນາງ ດາວ',
  'ທ້າວ ສັກ',
  'ນາງ ນ້ອຍ',
  'ທ້າວ ສີ',
  'ນາງ ລາ',
  'ທ້າວ ໝັ້ນ',
  'ນາງ ຫອມ',
];

export const useGameStore = create<GameState>((set, get) => ({
  resources: { ...INITIAL_RESOURCES },
  storageCapacity: 500,
  day: 1,
  year: 1,
  season: 'spring',
  timeOfDay: 0.28,
  temperature: 22,
  gameSpeed: 1,
  gameStatus: 'playing',
  gameOverReason: undefined,
  bossDefeated: false,
  wavesCleared: 0,
  enemiesKilled: 0,
  rallyPoint: null,
  buildings: [],
  natureNodes: [],
  villagers: [],
  enemies: [],
  projectiles: [],
  priorityNatureIds: [],
  gridVersion: 0,

  initNewGame: () => {
    gridManager.resetGrid();

    const thConfig = BUILDINGS_CONFIG.town_hall;
    const thX = 24;
    const thZ = 24;
    const townHall: BuildingEntity = {
      id: 'building_town_hall_main',
      type: 'town_hall',
      gridX: thX,
      gridZ: thZ,
      size: thConfig.size,
      rotation: 0,
      level: 1,
      hp: thConfig.levels[0].maxHp,
      maxHp: thConfig.levels[0].maxHp,
      isConstructed: true,
      constructionProgress: 100,
    };

    gridManager.occupyRect(
      thX,
      thZ,
      thConfig.size[0],
      thConfig.size[1],
      'building',
      townHall.id,
      false
    );

    const houseConfig = BUILDINGS_CONFIG.house;
    const starterHouse: BuildingEntity = {
      id: 'building_house_starter',
      type: 'house',
      gridX: 21,
      gridZ: 24,
      size: houseConfig.size,
      rotation: 0,
      level: 1,
      hp: houseConfig.levels[0].maxHp,
      maxHp: houseConfig.levels[0].maxHp,
      isConstructed: true,
      constructionProgress: 100,
    };
    gridManager.occupyRect(
      starterHouse.gridX,
      starterHouse.gridZ,
      starterHouse.size[0],
      starterHouse.size[1],
      'building',
      starterHouse.id,
      false
    );

    const natureNodes = gridManager.generateNatureNodes();

    const makeVillager = (
      id: string,
      name: string,
      job: JobType,
      x: number,
      z: number
    ): VillagerEntity => ({
      id,
      name,
      job,
      x,
      z,
      rotationY: 0,
      hp: 100,
      maxHp: 100,
      hunger: 95,
      warmth: 95,
      state: 'IDLE',
      statusText: 'ລໍຖ້າຄຳສັ່ງ',
      path: [],
      workTimer: 0,
      workDuration: 2,
      carryingAmount: 0,
      attackCooldown: 0,
    });

    const initialVillagers: VillagerEntity[] = [
      makeVillager('v_1', 'ທ້າວ ຄຳ', 'laborer', -1.5, 3.2),
      makeVillager('v_2', 'ນາງ ບົວ', 'builder', 0.5, 3.5),
      makeVillager('v_3', 'ທ້າວ ສົມ', 'lumberjack', 2.2, 2.8),
      makeVillager('v_4', 'ນາງ ແກ້ວ', 'farmer', -2.4, 1.8),
      makeVillager('v_5', 'ທ້າວ ບຸນ', 'miner', 2.8, -0.5),
      makeVillager('v_6', 'ນາງ ມະລິ', 'builder', -0.5, -2.5),
    ];

    set({
      resources: { ...INITIAL_RESOURCES },
      storageCapacity: 500,
      day: 1,
      year: 1,
      season: 'spring',
      timeOfDay: 0.28,
      temperature: 22,
      gameSpeed: 1,
      gameStatus: 'playing',
      gameOverReason: undefined,
      bossDefeated: false,
      wavesCleared: 0,
      enemiesKilled: 0,
      rallyPoint: null,
      buildings: [townHall, starterHouse],
      natureNodes,
      villagers: initialVillagers,
      enemies: [],
      projectiles: [],
      priorityNatureIds: [],
      gridVersion: get().gridVersion + 1,
    });
  },

  setGameSpeed: (speed) => set({ gameSpeed: speed }),

  continueEndlessMode: () => set({ gameStatus: 'endless', gameSpeed: 1 }),

  setRallyPoint: (point) => set({ rallyPoint: point }),

  canAfford: (cost) => {
    const res = get().resources;
    for (const [key, val] of Object.entries(cost)) {
      if ((res[key as keyof Resources] ?? 0) < (val ?? 0)) {
        return false;
      }
    }
    return true;
  },

  getMaxPopulation: () => {
    const state = get();
    return state.buildings.reduce((acc, b) => {
      if (!b.isConstructed) return acc;
      const cfg = BUILDINGS_CONFIG[b.type];
      const lvl = cfg.levels.find((l) => l.level === b.level);
      return acc + (lvl?.housingCapacity ?? 0);
    }, 0);
  },

  getHighestBarracksLevel: () => {
    const state = get();
    return state.buildings.reduce((maxLvl, b) => {
      if (b.type === 'barracks' && b.isConstructed) {
        return Math.max(maxLvl, b.level);
      }
      return maxLvl;
    }, 0);
  },

  getEffectiveSize: (type, rotation) => {
    const [w, d] = BUILDINGS_CONFIG[type].size;
    return rotation === 90 || rotation === 270 ? [d, w] : [w, d];
  },

  canPlaceBuilding: (type, gridX, gridZ, rotation = 0) => {
    const [w, d] = get().getEffectiveSize(type, rotation);
    return gridManager.canPlaceRect(gridX, gridZ, w, d);
  },

  placeBuilding: (type, gridX, gridZ, rotation = 0) => {
    const state = get();
    const config = BUILDINGS_CONFIG[type];
    const level1 = config.levels[0];

    if (type === 'town_hall' && state.buildings.some((b) => b.type === 'town_hall')) {
      return {
        ok: false,
        reason: 'ສາງກາງໝູ່ບ້ານ (Town Hall) ສາມາດມີໄດ້ພຽງ 1 ຫຼັງເທົ່ານັ້ນ!',
      };
    }

    if (!state.canAfford(level1.cost)) {
      return { ok: false, reason: 'ຊັບພະຍາກອນບໍ່ພຽງພໍສຳລັບການກໍ່ສ້າງ!' };
    }

    const [w, d] = state.getEffectiveSize(type, rotation);
    if (!gridManager.canPlaceRect(gridX, gridZ, w, d)) {
      return { ok: false, reason: 'ພື້ນທີ່ນີ້ບໍ່ວ່າງ ຫຼື ຕິດສິ່ງກີດຂວາງ!' };
    }

    const newResources = { ...state.resources };
    for (const [key, val] of Object.entries(level1.cost)) {
      newResources[key as keyof Resources] -= val ?? 0;
    }

    const id = `building_${type}_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    const newBuilding: BuildingEntity = {
      id,
      type,
      gridX,
      gridZ,
      size: [w, d],
      rotation,
      level: 1,
      hp: Math.floor(level1.maxHp * 0.25),
      maxHp: level1.maxHp,
      isConstructed: false,
      constructionProgress: 0,
      attackCooldown: 0,
    };

    const walkable = type === 'farm';
    gridManager.occupyRect(gridX, gridZ, w, d, 'building', id, walkable);

    set({
      resources: newResources,
      buildings: [...state.buildings, newBuilding],
      gridVersion: state.gridVersion + 1,
    });

    return { ok: true, buildingId: id };
  },

  advanceBuildingConstruction: (buildingId, progressAmount) => {
    const state = get();
    let completedNow = false;
    const updated = state.buildings.map((b) => {
      if (b.id !== buildingId || b.isConstructed) return b;
      const nextProgress = Math.min(100, b.constructionProgress + progressAmount);
      const isDone = nextProgress >= 100;
      if (isDone) completedNow = true;
      return {
        ...b,
        constructionProgress: nextProgress,
        isConstructed: isDone,
        hp: isDone ? b.maxHp : Math.max(b.hp, Math.floor((nextProgress / 100) * b.maxHp)),
      };
    });

    set({ buildings: updated });
    return completedNow;
  },

  repairBuilding: (buildingId, amount) => {
    const state = get();
    set({
      buildings: state.buildings.map((b) =>
        b.id === buildingId ? { ...b, hp: Math.min(b.maxHp, b.hp + amount) } : b
      ),
    });
  },

  upgradeBuilding: (buildingId) => {
    const state = get();
    const building = state.buildings.find((b) => b.id === buildingId);
    if (!building) return { ok: false, reason: 'ບໍ່ພົບອາຄານນີ້' };

    if (!building.isConstructed) {
      return { ok: false, reason: 'ຕ້ອງລໍຖ້າໃຫ້ຊ່າງກໍ່ສ້າງອາຄານນີ້ໃຫ້ສຳເລັດກ່ອນ!' };
    }

    const config = BUILDINGS_CONFIG[building.type];
    const nextLevelConfig = config.levels.find((l) => l.level === building.level + 1);
    if (!nextLevelConfig) {
      return { ok: false, reason: 'ອາຄານນີ້ຢູ່ໃນລະດັບສູງສຸດແລ້ວ!' };
    }

    if (!state.canAfford(nextLevelConfig.cost)) {
      return { ok: false, reason: 'ຊັບພະຍາກອນບໍ່ພຽງພໍສຳລັບການອັບເກດ!' };
    }

    const newResources = { ...state.resources };
    for (const [key, val] of Object.entries(nextLevelConfig.cost)) {
      newResources[key as keyof Resources] -= val ?? 0;
    }

    const updatedBuildings = state.buildings.map((b) =>
      b.id === buildingId
        ? {
            ...b,
            level: nextLevelConfig.level,
            maxHp: nextLevelConfig.maxHp,
            hp: nextLevelConfig.maxHp,
          }
        : b
    );

    const newStorage =
      building.type === 'town_hall' && nextLevelConfig.storageBonus
        ? nextLevelConfig.storageBonus
        : state.storageCapacity;

    set({
      resources: newResources,
      storageCapacity: newStorage,
      buildings: updatedBuildings,
    });

    get().checkVictoryOrDefeat();
    return { ok: true };
  },

  demolishBuilding: (buildingId) => {
    const state = get();
    const building = state.buildings.find((b) => b.id === buildingId);
    if (!building) return { ok: false, reason: 'ບໍ່ພົບອາຄານ' };

    if (building.type === 'town_hall') {
      return { ok: false, reason: 'ບໍ່ສາມາດທຸບສາງກາງໝູ່ບ້ານ (Town Hall) ໄດ້!' };
    }

    const config = BUILDINGS_CONFIG[building.type];
    const baseCost = config.levels[0].cost;
    const refundRatio = building.isConstructed ? 0.5 : 0.8;
    const newResources = { ...state.resources };
    for (const [key, val] of Object.entries(baseCost)) {
      newResources[key as keyof Resources] = Math.min(
        state.storageCapacity,
        newResources[key as keyof Resources] + Math.floor((val ?? 0) * refundRatio)
      );
    }

    gridManager.clearRect(building.gridX, building.gridZ, building.size[0], building.size[1]);

    set({
      resources: newResources,
      buildings: state.buildings.filter((b) => b.id !== buildingId),
      gridVersion: state.gridVersion + 1,
    });

    return { ok: true };
  },

  harvestNatureNode: (nodeId) => {
    const state = get();
    const node = state.natureNodes.find((n) => n.id === nodeId);
    if (!node) return;

    const newResources = { ...state.resources };
    if (node.type === 'tree') {
      newResources.wood = Math.min(state.storageCapacity, newResources.wood + 20);
    } else if (node.type === 'rock') {
      newResources.stone = Math.min(state.storageCapacity, newResources.stone + 20);
    } else if (node.type === 'iron_ore') {
      newResources.iron = Math.min(state.storageCapacity, newResources.iron + 15);
    } else if (node.type === 'berry') {
      newResources.food = Math.min(state.storageCapacity, newResources.food + 15);
    }

    gridManager.clearRect(node.gridX, node.gridZ, 1, 1);

    set({
      resources: newResources,
      natureNodes: state.natureNodes.filter((n) => n.id !== nodeId),
      priorityNatureIds: state.priorityNatureIds.filter((id) => id !== nodeId),
      gridVersion: state.gridVersion + 1,
    });
  },

  extractFromNatureNode: (nodeId, amount) => {
    const state = get();
    const node = state.natureNodes.find((n) => n.id === nodeId);
    if (!node) return null;

    const resourceMap: Record<NatureNodeEntity['type'], ResourceType> = {
      tree: 'wood',
      rock: 'stone',
      iron_ore: 'iron',
      berry: 'food',
    };

    const extracted = Math.min(node.amount, amount);
    const remaining = node.amount - extracted;

    if (remaining <= 0) {
      gridManager.clearRect(node.gridX, node.gridZ, 1, 1);
      set({
        natureNodes: state.natureNodes.filter((n) => n.id !== nodeId),
        priorityNatureIds: state.priorityNatureIds.filter((id) => id !== nodeId),
        gridVersion: state.gridVersion + 1,
      });
    } else {
      set({
        natureNodes: state.natureNodes.map((n) =>
          n.id === nodeId ? { ...n, amount: remaining } : n
        ),
      });
    }

    return { resource: resourceMap[node.type], extracted };
  },

  depositResource: (resource, amount) => {
    if (amount <= 0) return;
    const state = get();
    const current = state.resources[resource] ?? 0;
    set({
      resources: {
        ...state.resources,
        [resource]: Math.min(state.storageCapacity, current + amount),
      },
    });
  },

  consumeResource: (resource, amount) => {
    if (amount <= 0) return 0;
    const state = get();
    const available = state.resources[resource] ?? 0;
    const taken = Math.min(available, amount);
    if (taken > 0) {
      set({
        resources: {
          ...state.resources,
          [resource]: available - taken,
        },
      });
    }
    return taken;
  },

  markNaturePriority: (nodeId) => {
    const state = get();
    if (state.priorityNatureIds.includes(nodeId)) return;
    set({ priorityNatureIds: [...state.priorityNatureIds, nodeId] });
  },

  changeJobCount: (targetJob, delta) => {
    const state = get();
    if (delta === 1) {
      if (targetJob === 'laborer') return { ok: true };
      const reqLvl = JOBS_CONFIG[targetJob].requiresBarracksLevel;
      if (reqLvl && state.getHighestBarracksLevel() < reqLvl) {
        return {
          ok: false,
          reason: `ຕ້ອງສ້າງ/ອັບເກດ ຄ້າຍທະຫານ (Barracks) ເປັນ Lv.${reqLvl} ກ່ອນ ເພື່ອຝຶກ ${JOBS_CONFIG[targetJob].nameLao}!`,
        };
      }

      const laborer = state.villagers.find((v) => v.job === 'laborer');
      if (!laborer) {
        return {
          ok: false,
          reason: 'ບໍ່ມີແຮງງານທົ່ວໄປ (Laborer) ວ່າງ! ກະລຸນາຫຼຸດຈຳນວນອາຊີບອື່ນລົງກ່ອນ.',
        };
      }
      return get().setVillagerJob(laborer.id, targetJob);
    } else {
      if (targetJob === 'laborer') return { ok: false };
      const worker = state.villagers.find((v) => v.job === targetJob);
      if (!worker) return { ok: false };
      return get().setVillagerJob(worker.id, 'laborer');
    }
  },

  setVillagerJob: (villagerId, job) => {
    const state = get();
    const reqLvl = JOBS_CONFIG[job].requiresBarracksLevel;
    if (reqLvl && state.getHighestBarracksLevel() < reqLvl) {
      return {
        ok: false,
        reason: `ຕ້ອງມີຄ້າຍທະຫານ (Barracks) Lv.${reqLvl} ກ່ອນ!`,
      };
    }

    const isMilitary = job === 'soldier' || job === 'archer';
    set((s) => ({
      villagers: s.villagers.map((v) =>
        v.id === villagerId
          ? {
              ...v,
              job,
              maxHp: isMilitary ? 140 : 100,
              hp: isMilitary ? Math.max(v.hp, 125) : Math.min(v.hp, 100),
              state: 'IDLE',
              path: [],
              targetEntityId: undefined,
              targetType: undefined,
              workTimer: 0,
              statusText: 'ປ່ຽນໜ້າທີ່ໃໝ່...',
            }
          : v
      ),
    }));
    return { ok: true };
  },

  recruitVillager: (freeAutoGrowth = false) => {
    const state = get();
    const maxPopulation = state.getMaxPopulation();

    if (state.villagers.length >= maxPopulation) {
      return {
        ok: false,
        reason: 'ບ່ອນພັກເຕັມແລ້ວ! ກະລຸນາສ້າງ ຫຼື ອັບເກດເຮືອນພັກ (House) ເພີ່ມ.',
      };
    }

    const foodCost = freeAutoGrowth ? 15 : 30;
    if (state.resources.food < foodCost) {
      return {
        ok: false,
        reason: `ຕ້ອງການອາຫານ ${foodCost} ໜ່ວຍ ເພື່ອຮັບຊາວບ້ານໃໝ່!`,
      };
    }

    const idx = state.villagers.length;
    const name = LAO_NAMES[idx % LAO_NAMES.length];
    const angle = Math.random() * Math.PI * 2;
    const newVillager: VillagerEntity = {
      id: `v_${Date.now()}_${idx}`,
      name,
      job: 'laborer',
      x: Math.cos(angle) * 2.5,
      z: Math.sin(angle) * 2.5,
      rotationY: 0,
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

    set({
      resources: {
        ...state.resources,
        food: state.resources.food - foodCost,
      },
      villagers: [...state.villagers, newVillager],
    });

    return { ok: true, name };
  },

  removeDeadVillager: (villagerId) => {
    set((state) => ({
      villagers: state.villagers.filter((v) => v.id !== villagerId),
    }));
    get().checkVictoryOrDefeat();
  },

  spawnEnemy: (type, worldX, worldZ) => {
    const cfg = ENEMY_CONFIG[type];
    const state = get();
    // Scale bandit HP slightly with year
    const yearScale = 1 + (state.year - 1) * 0.2;
    const maxHp = Math.round(cfg.maxHp * yearScale);
    const enemy: EnemyEntity = {
      id: `enemy_${type}_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
      type,
      nameLao: cfg.nameLao,
      x: worldX,
      z: worldZ,
      rotationY: 0,
      hp: maxHp,
      maxHp,
      damage: cfg.damage,
      attackRange: cfg.attackRange,
      moveSpeed: cfg.moveSpeed,
      attackCooldown: 0,
      rewardFood: cfg.rewardFood,
      rewardIron: cfg.rewardIron,
      isBoss: cfg.isBoss,
    };

    set((s) => ({ enemies: [...s.enemies, enemy] }));
    return enemy;
  },

  spawnBanditWave: (customCount, includeBoss = false) => {
    const state = get();
    const sides = [
      { dirName: 'ທິດເໜືອ (North)', x: 0, z: -22 },
      { dirName: 'ທິດໃຕ້ (South)', x: 0, z: 22 },
      { dirName: 'ທິດຕາເວັນອອກ (East)', x: 22, z: 0 },
      { dirName: 'ທິດຕາເວັນຕົກ (West)', x: -22, z: 0 },
    ];
    const side = sides[Math.floor(Math.random() * sides.length)];
    const count = customCount ?? 2 + state.year + Math.floor(state.wavesCleared * 0.7);

    for (let i = 0; i < count; i++) {
      const offsetX = (Math.random() - 0.5) * 6;
      const offsetZ = (Math.random() - 0.5) * 6;
      get().spawnEnemy('bandit', side.x + offsetX, side.z + offsetZ);
    }

    if (includeBoss) {
      get().spawnEnemy('bandit_boss', side.x, side.z);
    }

    set((s) => ({ wavesCleared: s.wavesCleared + 1 }));
    return side.dirName;
  },

  checkVictoryOrDefeat: () => {
    const state = get();
    if (state.gameStatus === 'gameover') return;

    const townHall = state.buildings.find((b) => b.type === 'town_hall');
    if (!townHall || townHall.hp <= 0) {
      set({
        gameStatus: 'gameover',
        gameSpeed: 0,
        gameOverReason: 'ສາງກາງໝູ່ບ້ານ (Town Hall) ຖືກໂຈນປ່າທຳລາຍຈົນໝົດສິ້ນ!',
      });
      return;
    }

    if (state.villagers.length === 0) {
      set({
        gameStatus: 'gameover',
        gameSpeed: 0,
        gameOverReason: 'ຊາວບ້ານທຸກຄົນໃນໝູ່ບ້ານໄດ້ເສຍຊີວິດໝົດແລ້ວ!',
      });
      return;
    }

    // GDD Section 8 Victory: Survive 3 years (or reach Year 3+), Town Hall Lv.3, and defeat Bandit Boss
    if (
      state.gameStatus === 'playing' &&
      townHall.level >= 3 &&
      state.bossDefeated &&
      state.year >= 3
    ) {
      set({
        gameStatus: 'victory',
        gameSpeed: 0,
      });
    }
  },
}));
