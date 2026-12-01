import { homeCapacity, residentsOf } from '../data/housing';
import { isFighter } from '../data/jobsConfig';
import { create } from 'zustand';
import {
  BuildingEntity,
  BuildingType,
  DeerEntity,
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
import {
  BUILDINGS_CONFIG,
  CAMPFIRE_UPGRADE_COST,
  isFounded,
  isBuildSite,
  isVillageCenter,
} from '../data/buildingsConfig';
import { availableFor, workersAt, workplaceSlots } from '../data/workplaces';
import { makeDeer, MAX_DEER } from '../engine/Wildlife';
import { materialsComplete } from '../data/construction';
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
  deer: DeerEntity[];
  questsDone: string[];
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
  toggleConstruction: (buildingId: string) => void;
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
  assignWorker: (
    buildingId: string,
    job: JobType,
    villagerId: string
  ) => { ok: boolean; reason?: string };
  releaseWorker: (villagerId: string) => void;
  assignResident: (buildingId: string, villagerId: string) => { ok: boolean; reason?: string };
  removeResident: (villagerId: string) => void;
  recruitVillager: (freeAutoGrowth?: boolean) => { ok: boolean; reason?: string; name?: string };
  removeDeadVillager: (villagerId: string) => void;
  spawnEnemy: (type: EnemyType, worldX: number, worldZ: number) => EnemyEntity;
  spawnBanditWave: (customCount?: number, includeBoss?: boolean) => string;
  checkVictoryOrDefeat: () => void;
}

// Everything has to be gathered before it can be used
const INITIAL_RESOURCES: Resources = {
  wood: 0,
  stone: 0,
  food: 0,
  firewood: 0,
  iron: 0,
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
  deer: [],
  questsDone: [],
  projectiles: [],
  priorityNatureIds: [],
  gridVersion: 0,

  initNewGame: () => {
    gridManager.resetGrid();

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
      hunger: 100,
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
      makeVillager('v_2', 'ນາງ ບົວ', 'laborer', 0.5, 3.5),
      makeVillager('v_3', 'ທ້າວ ສົມ', 'laborer', 2.2, 2.8),
      makeVillager('v_4', 'ນາງ ແກ້ວ', 'laborer', -2.4, 1.8),
      makeVillager('v_5', 'ທ້າວ ບຸນ', 'laborer', 2.8, -0.5),
      makeVillager('v_6', 'ນາງ ມະລິ', 'laborer', -0.5, -2.5),
    ];

    set({
      resources: { ...INITIAL_RESOURCES },
      storageCapacity: 500,
      day: 1,
      year: 1,
      season: 'spring',
      timeOfDay: 0.28,
      temperature: 22,
      gameSpeed: 0,
      gameStatus: 'playing',
      gameOverReason: undefined,
      bossDefeated: false,
      wavesCleared: 0,
      enemiesKilled: 0,
      rallyPoint: null,
      buildings: [],
      natureNodes,
      villagers: initialVillagers,
      enemies: [],
      deer: makeDeer(MAX_DEER),
      questsDone: [],
      projectiles: [],
      priorityNatureIds: [],
      gridVersion: get().gridVersion + 1,
    });
  },

  setGameSpeed: (speed) => {
    // Time does not start before the village has a campfire
    if (!get().buildings.some(isVillageCenter)) return;
    set({ gameSpeed: speed });
  },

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

    const hasCentre = state.buildings.some(isVillageCenter);
    if (!isFounded(state.buildings) && type !== 'campfire') {
      return {
        ok: false,
        reason: hasCentre ? 'ລໍຖ້າກອງໄຟສ້າງສຳເລັດກ່ອນ!' : 'ຕ້ອງວາງກອງໄຟກ່ອນ!',
      };
    }
    if (type === 'town_hall') {
      return { ok: false, reason: 'ສາງກາງໝູ່ບ້ານໄດ້ຈາກການອັບເກດກອງໄຟ!' };
    }
    if (type === 'campfire' && hasCentre) {
      return { ok: false, reason: 'ກອງໄຟ/ສາງກາງ ມີໄດ້ພຽງ 1 ບ່ອນເທົ່ານັ້ນ!' };
    }

    const [w, d] = state.getEffectiveSize(type, rotation);
    if (!gridManager.canPlaceRect(gridX, gridZ, w, d)) {
      return { ok: false, reason: 'ພື້ນທີ່ນີ້ບໍ່ວ່າງ ຫຼື ຕິດສິ່ງກີດຂວາງ!' };
    }

    // Nothing is paid now: villagers carry the materials to the site
    const id = `building_${type}_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    const isCampfire = type === 'campfire';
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
      delivered: {},
    };

    gridManager.occupyBuilding(newBuilding);

    set({
      buildings: [...state.buildings, newBuilding],
      gridVersion: state.gridVersion + 1,
      ...(isCampfire ? { gameSpeed: 1 as const } : {}),
    });

    return { ok: true, buildingId: id };
  },

  toggleConstruction: (buildingId) =>
    set((s) => ({
      buildings: s.buildings.map((b) =>
        b.id === buildingId ? { ...b, constructionPaused: !b.constructionPaused } : b
      ),
    })),

  advanceBuildingConstruction: (buildingId, progressAmount) => {
    const state = get();
    const target = state.buildings.find((b) => b.id === buildingId);
    if (!target || !isBuildSite(target)) return false;

    const isHallUpgrade = target.hallProgress !== undefined;
    const current = isHallUpgrade ? target.hallProgress! : target.constructionProgress;
    const next = Math.min(100, current + progressAmount);
    const done = next >= 100;

    // Building cannot start until every material is on site
    if (!isHallUpgrade && !materialsComplete(target)) return false;

    let updated: BuildingEntity;
    if (!isHallUpgrade) {
      updated = {
        ...target,
        constructionProgress: next,
        isConstructed: done,
        hp: done ? target.maxHp : Math.max(target.hp, Math.floor((next / 100) * target.maxHp)),
      };
    } else if (!done) {
      updated = { ...target, hallProgress: next };
    } else {
      const hall = BUILDINGS_CONFIG.town_hall.levels[0];
      updated = {
        ...target,
        type: 'town_hall',
        level: 1,
        hp: hall.maxHp,
        maxHp: hall.maxHp,
        hallProgress: undefined,
      };
      gridManager.occupyBuilding(updated);
    }

    set({
      buildings: state.buildings.map((b) => (b.id === buildingId ? updated : b)),
      ...(isHallUpgrade && done ? { gridVersion: state.gridVersion + 1 } : {}),
    });
    return done;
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

    if (building.type === 'campfire') {
      if (building.hallProgress !== undefined) {
        return { ok: false, reason: 'ກຳລັງສ້າງສາງກາງຢູ່ແລ້ວ!' };
      }
      if (!state.canAfford(CAMPFIRE_UPGRADE_COST)) {
        return { ok: false, reason: 'ຊັບພະຍາກອນບໍ່ພຽງພໍສຳລັບການອັບເກດ!' };
      }
      const paid = { ...state.resources };
      for (const [key, val] of Object.entries(CAMPFIRE_UPGRADE_COST)) {
        paid[key as keyof Resources] -= val ?? 0;
      }
      set({
        resources: paid,
        buildings: state.buildings.map((b) =>
          b.id === buildingId ? { ...b, hallProgress: 0 } : b
        ),
      });
      return { ok: true };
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

    if (isVillageCenter(building)) {
      return { ok: false, reason: 'ບໍ່ສາມາດທຸບໃຈກາງໝູ່ບ້ານໄດ້!' };
    }

    // A site gives back everything delivered; a finished building half its cost
    const refund = building.isConstructed
      ? BUILDINGS_CONFIG[building.type].levels[0].cost
      : building.delivered ?? {};
    const refundRatio = building.isConstructed ? 0.5 : 1;
    const newResources = { ...state.resources };
    for (const [key, val] of Object.entries(refund)) {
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

    // A new job starts with empty hands: what was in the pouch goes to the store
    const villager = state.villagers.find((v) => v.id === villagerId);
    if (villager?.pouchResource && villager.pouchAmount) {
      state.depositResource(villager.pouchResource, villager.pouchAmount);
    }

    const isMilitary = isFighter(job);
    const toughness = job === 'guard' ? 120 : 140;
    set((s) => ({
      villagers: s.villagers.map((v) =>
        v.id === villagerId
          ? {
              ...v,
              job,
              workplaceId: undefined,
              haulSiteId: undefined,
              haulResource: undefined,
              haulAmount: undefined,
              pouchResource: undefined,
              pouchAmount: 0,
              maxHp: isMilitary ? toughness : 100,
              hp: isMilitary ? Math.max(v.hp, toughness - 15) : Math.min(v.hp, 100),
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

  assignResident: (buildingId, villagerId) => {
    const state = get();
    const building = state.buildings.find((b) => b.id === buildingId);
    if (!building) return { ok: false, reason: 'ບໍ່ພົບອາຄານນີ້' };
    if (residentsOf(state.villagers, buildingId).length >= homeCapacity(building)) {
      return { ok: false, reason: 'ເຮືອນນີ້ເຕັມແລ້ວ!' };
    }
    set((s) => ({
      villagers: s.villagers.map((v) =>
        v.id === villagerId
          ? // Someone asleep by the fire gets up and moves in
            v.state === 'GATHERING'
            ? { ...v, homeId: buildingId, state: 'IDLE', path: [], targetEntityId: undefined }
            : { ...v, homeId: buildingId }
          : v
      ),
    }));
    return { ok: true };
  },

  removeResident: (villagerId) => {
    set((s) => ({
      villagers: s.villagers.map((v) =>
        v.id === villagerId
          ? v.state === 'GATHERING'
            ? { ...v, homeId: undefined, state: 'IDLE', path: [], targetEntityId: undefined }
            : { ...v, homeId: undefined }
          : v
      ),
    }));
  },

  assignWorker: (buildingId, job, villagerId) => {
    const state = get();
    const building = state.buildings.find((b) => b.id === buildingId);
    if (!building?.isConstructed) return { ok: false, reason: 'ອາຄານຍັງສ້າງບໍ່ສຳເລັດ!' };

    const slots = workplaceSlots(building).find((s) => s.job === job)?.slots ?? 0;
    if (workersAt(state.villagers, buildingId, job).length >= slots) {
      return { ok: false, reason: 'ຕຳແໜ່ງໃນອາຄານນີ້ເຕັມແລ້ວ!' };
    }

    const candidate = availableFor(state.villagers, state.buildings, job).find(
      (v) => v.id === villagerId
    );
    if (!candidate) return { ok: false, reason: 'ຄົນນີ້ບໍ່ວ່າງແລ້ວ!' };

    if (candidate.job !== job) {
      const res = get().setVillagerJob(candidate.id, job);
      if (!res.ok) return res;
    }
    set((s) => ({
      villagers: s.villagers.map((v) =>
        v.id === candidate.id
          ? { ...v, workplaceId: buildingId, state: 'IDLE', path: [], targetEntityId: undefined }
          : v
      ),
    }));
    return { ok: true };
  },

  releaseWorker: (villagerId) => {
    get().setVillagerJob(villagerId, 'laborer');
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
    const count = customCount ?? 2 + state.wavesCleared;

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

    const center = state.buildings.find(isVillageCenter);
    if (center && center.hp <= 0) {
      set({
        gameStatus: 'gameover',
        gameSpeed: 0,
        gameOverReason: 'ໃຈກາງໝູ່ບ້ານຖືກທຳລາຍຈົນໝົດສິ້ນ!',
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
      center?.type === 'town_hall' &&
      center.level >= 3 &&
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
