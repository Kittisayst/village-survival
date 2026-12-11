import {
  consumeHouseNightFuel,
  firewoodCapacity,
  HOUSE_FIREWOOD_CAPACITY,
} from '../data/firewood';
import { resourceCapacity } from '../data/storage';
import {
  autoAssignHousing,
  homeCapacity,
  needsHouse,
  populationCap,
  residentsOf,
  sleepsAtWorkplace,
} from '../data/housing';
import { FIRST_VISIT_DAY } from '../data/visits';
import { isFighter } from '../data/jobsConfig';
import { create } from 'zustand';
import {
  ActiveExpedition,
  ActiveVillageEvent,
  BuildingEntity,
  BuildingType,
  ChronicleEntry,
  DeerEntity,
  DifficultyId,
  EnemyEntity,
  EnemyType,
  GameStatus,
  JobType,
  MapId,
  NatureNodeEntity,
  ProjectileEntity,
  Resources,
  ResourceType,
  RoadType,
  Season,
  SpecialNightType,
  VillagerEntity,
  WandererEntity,
  CarcassEntity,
  EquipmentId,
  EquipmentSlot,
  GearStock,
} from '../types/game.types';
import {
  canEquipItem,
  EMPTY_GEAR,
  EQUIPMENT_CONFIG,
  EQUIPMENT_LIST,
  gearCapacity,
  gearScoreForJob,
  isMineralResource,
  mineralCapacity,
  totalGearCount,
} from '../data/equipment';
import {
  BUILDINGS_CONFIG,
  CAMPFIRE_UPGRADE_COST,
  CAMPFIRE_UPGRADE_REQUIRES,
  foodStorageCapacity,
  generalStorageCapacity,
  isFounded,
  isBuildSite,
  isVillageCenter,
  missingBuildings,
} from '../data/buildingsConfig';
import { computeMaxHp, rollVillagerStats } from '../data/villagerStats';
import {
  depositNameLao,
  isNearMatchingDeposit,
  mineStockCapacity,
  MINING_PROXIMITY_RADIUS,
  REQUIRED_DEPOSIT_FOR_BUILDING,
} from '../data/deposits';
import { availableFor, workersAt, workplaceSlots } from '../data/workplaces';
import { makeDeer, MAX_DEER } from '../engine/Wildlife';
import { materialsComplete } from '../data/construction';
import { JOBS_CONFIG } from '../data/jobsConfig';
import { ENEMY_CONFIG } from '../data/wavesConfig';
import { gridManager } from '../engine/GridManager';
import { addCameraTrauma, markBuildingCompleted } from '../engine/gameFeel';
import { MAPS } from '../data/maps';
import { getDifficultyConfig } from '../data/difficulty';

export interface GameState {
  mapId: MapId;
  difficulty: DifficultyId;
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
  rallyPoint: [number, number] | null; // World coordinates [wx, wz] (Squad A)
  rallyPointB: [number, number] | null; // World coordinates [wx, wz] (Squad B)
  /** Alarm bell calling non-combatants indoors during raids. */
  alarmActive: boolean;
  /** When true, fighters fight to the death instead of retreating below 25% HP. */
  holdGround: boolean;
  /** Special night currently active (Blood Moon, Blizzard, Monsoon). */
  activeNightEvent: SpecialNightType;
  /** Special night announced 1 day in advance. */
  upcomingNightEvent: SpecialNightType;
  /** Absolute day float until Bonfire Overdrive expires. */
  bonfireOverdriveUntilDay: number;
  /** Absolute day float until Village Feast morale buff expires. */
  feastBuffUntilDay: number;
  /** Absolute day float until Village Feast can be triggered again. */
  feastCooldownUntilDay: number;
  /** Ancient Relics collected from expeditions & mini-bosses (3 needed for Sacred Altar). */
  relics: number;
  /** True once 3 relics have been placed into the Ancient Altar. */
  altarCharged: boolean;
  /** Active river expedition launched from the Pier. */
  activeExpedition: ActiveExpedition | null;
  /** Pending interactive random village dilemma awaiting player choice. */
  activeVillageEvent: ActiveVillageEvent | null;
  /** Next absolute day a random village event may trigger (starts Day 4). */
  nextEventDay: number;
  /** Recently triggered village event IDs so they don't repeat back-to-back. */
  recentEventIds: string[];
  /** Village Chronicle recording key historical milestones. */
  chronicle: ChronicleEntry[];
  buildings: BuildingEntity[];
  natureNodes: NatureNodeEntity[];
  villagers: VillagerEntity[];
  enemies: EnemyEntity[];
  deer: DeerEntity[];
  questsDone: string[];
  wanderers: WandererEntity[];
  /** The next day a stranger may turn up. */
  nextVisitDay: number;
  /** How many strangers have been taken in. */
  welcomed: number;
  /** Whether the lone wolf of the first night has turned up. */
  firstWolfCame: boolean;
  /** Whether the village fire had wood enough for the last night. */
  fireLit: boolean;
  carcasses: CarcassEntity[];
  gear: GearStock;
  roads: Record<string, RoadType>;
  projectiles: ProjectileEntity[];
  priorityNatureIds: string[];
  gridVersion: number;

  initNewGame: (mapId?: MapId, difficulty?: DifficultyId) => void;
  setGameSpeed: (speed: 0 | 1 | 2) => void;
  continueEndlessMode: () => void;
  setRallyPoint: (point: [number, number] | null, slot?: 'A' | 'B') => void;
  toggleAlarm: () => void;
  setAlarm: (active: boolean) => void;
  toggleHoldGround: () => void;
  triggerBonfireOverdrive: () => { ok: boolean; reason?: string };
  triggerVillageFeast: () => { ok: boolean; reason?: string };
  addChronicle: (icon: string, text: string) => void;
  addRelics: (amount: number) => void;
  chargeAncientAltar: () => { ok: boolean; reason?: string };
  summonFinalBossFromAltar: () => { ok: boolean; reason?: string };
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
  toggleConstructionPriority: (buildingId: string) => void;
  upgradeBuilding: (buildingId: string) => { ok: boolean; reason?: string };
  demolishBuilding: (buildingId: string) => { ok: boolean; reason?: string };
  paintRoad: (gx: number, gz: number, mode: RoadType | 'erase') => { ok: boolean; reason?: string };
  harvestNatureNode: (nodeId: string) => void;
  extractFromNatureNode: (
    nodeId: string,
    amount: number
  ) => { resource: ResourceType; extracted: number } | null;
  depositResource: (resource: ResourceType, amount: number) => void;
  consumeResource: (resource: ResourceType, amount: number) => number;
  depositMineStock: (buildingId: string, amount: number) => number;
  takeMineStock: (buildingId: string, amount: number) => number;
  depositHouseFirewood: (buildingId: string, amount: number) => number;
  burnHouseFirewoodForNight: (season: Season, blizzard: boolean, overdriveActive: boolean) => number;
  clearHouseNightHeat: () => void;
  markNaturePriority: (nodeId: string) => void;
  setVillagerJob: (villagerId: string, job: JobType) => { ok: boolean; reason?: string };
  assignWorker: (
    buildingId: string,
    job: JobType,
    villagerId: string
  ) => { ok: boolean; reason?: string };
  releaseWorker: (villagerId: string) => void;
  assignResident: (buildingId: string, villagerId: string) => { ok: boolean; reason?: string };
  removeResident: (villagerId: string) => void;
  /** A villager name nobody in `used` has. */
  freeName: (used: string[]) => string;
  removeDeadVillager: (villagerId: string) => void;
  queueCraft: (buildingId: string, itemId: EquipmentId, delta: 1 | -1) => void;
  completeCraft: (buildingId: string, itemId: EquipmentId) => boolean;
  equipItem: (villagerId: string, itemId: EquipmentId) => { ok: boolean; reason?: string };
  unequipSlot: (villagerId: string, slot: EquipmentSlot) => void;
  autoEquipFromStore: () => { equipped: number };
  renameVillager: (villagerId: string, name: string) => void;
  sayVillager: (villagerId: string, text: string) => void;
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
  hide: 0,
  herb: 0,
  coal: 0,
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
  mapId: 'twin_banks',
  difficulty: 'normal',
  resources: { ...INITIAL_RESOURCES },
  storageCapacity: 100,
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
  rallyPointB: null,
  alarmActive: false,
  holdGround: false,
  activeNightEvent: 'none',
  upcomingNightEvent: 'none',
  bonfireOverdriveUntilDay: 0,
  feastBuffUntilDay: 0,
  feastCooldownUntilDay: 0,
  relics: 0,
  altarCharged: false,
  activeExpedition: null,
  activeVillageEvent: null,
  nextEventDay: 4,
  recentEventIds: [],
  chronicle: [],
  buildings: [],
  natureNodes: [],
  villagers: [],
  enemies: [],
  deer: [],
  questsDone: [],
  wanderers: [],
  nextVisitDay: FIRST_VISIT_DAY,
  welcomed: 0,
  firstWolfCame: false,
  fireLit: true,
  carcasses: [],
  gear: { ...EMPTY_GEAR },
  roads: {},
  projectiles: [],
  priorityNatureIds: [],
  gridVersion: 0,

  initNewGame: (mapId = 'twin_banks', difficulty = 'normal') => {
    gridManager.resetGrid(mapId);
    const diffCfg = getDifficultyConfig(difficulty);

    const natureNodes = gridManager.generateNatureNodes(mapId);
    const [startGX, startGZ] = MAPS[mapId].startGrid;
    const [originX, originZ] = gridManager.gridToWorldCenter(startGX, startGZ);

    const makeVillager = (
      id: string,
      name: string,
      job: JobType,
      x: number,
      z: number
    ): VillagerEntity => {
      const stats = rollVillagerStats(id);
      const maxHp = computeMaxHp(job, stats.level, stats.str, stats.trait);
      return {
        id,
        name,
        gender: name.startsWith('ນາງ') ? ('female' as const) : ('male' as const),
        job,
        x,
        z,
        rotationY: 0,
        hp: maxHp,
        maxHp,
        hunger: 100,
        warmth: 95,
        state: 'IDLE',
        statusText: 'ລໍຖ້າຄຳສັ່ງ',
        path: [],
        workTimer: 0,
        workDuration: 2,
        carryingAmount: 0,
        attackCooldown: 0,
        ...stats,
      };
    };

    const initialVillagers: VillagerEntity[] = [
      makeVillager('v_1', 'ທ້າວ ຄຳ', 'laborer', originX - 1.5, originZ + 3.2),
      makeVillager('v_2', 'ນາງ ບົວ', 'laborer', originX + 0.5, originZ + 3.5),
      makeVillager('v_3', 'ທ້າວ ສົມ', 'laborer', originX + 2.2, originZ + 2.8),
      makeVillager('v_4', 'ນາງ ແກ້ວ', 'laborer', originX - 2.4, originZ + 1.8),
      makeVillager('v_5', 'ທ້າວ ບຸນ', 'laborer', originX + 2.8, originZ - 0.5),
      makeVillager('v_6', 'ນາງ ມະລິ', 'laborer', originX - 0.5, originZ - 2.5),
    ];

    set({
      mapId,
      difficulty,
      resources: { ...INITIAL_RESOURCES, ...diffCfg.starterResources },
      storageCapacity: 100,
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
      rallyPointB: null,
      alarmActive: false,
      holdGround: false,
      activeNightEvent: 'none',
      upcomingNightEvent: 'none',
      bonfireOverdriveUntilDay: 0,
      feastBuffUntilDay: 0,
      feastCooldownUntilDay: 0,
      relics: 0,
      altarCharged: false,
      activeExpedition: null,
      activeVillageEvent: null,
      nextEventDay: 4,
      recentEventIds: [],
      chronicle: [
        {
          id: `chr_start_${Date.now()}`,
          day: 1,
          year: 1,
          icon: '🔥',
          text: 'ກຸ່ມຜູ້ລອດຊີວິດເດີນທາງມາຮອດດິນແດນໃໝ່ — ພ້ອມຈູດກອງໄຟແຫ່ງຄວາມຫວັງ.',
        },
      ],
      buildings: [],
      natureNodes,
      villagers: initialVillagers,
      enemies: [],
      deer: makeDeer(MAX_DEER),
      questsDone: [],
      wanderers: [],
      nextVisitDay: FIRST_VISIT_DAY,
      welcomed: 0,
      firstWolfCame: false,
      fireLit: true,
      carcasses: [],
      gear: { ...EMPTY_GEAR },
      roads: {},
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

  setRallyPoint: (point, slot = 'A') =>
    set(slot === 'B' ? { rallyPointB: point } : { rallyPoint: point }),

  toggleAlarm: () => set((s) => ({ alarmActive: !s.alarmActive })),
  setAlarm: (active) => set({ alarmActive: active }),
  toggleHoldGround: () => set((s) => ({ holdGround: !s.holdGround })),

  addChronicle: (icon, text) =>
    set((s) => ({
      chronicle: [
        {
          id: `chr_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
          day: s.day,
          year: s.year,
          icon,
          text,
        },
        ...s.chronicle,
      ].slice(0, 60),
    })),

  addRelics: (amount) => {
    if (amount <= 0) return;
    set((s) => ({ relics: s.relics + amount }));
  },

  triggerBonfireOverdrive: () => {
    const state = get();
    const now = (state.year - 1) * 25 + state.day + state.timeOfDay;
    if (!isFounded(state.buildings)) {
      return { ok: false, reason: 'ຕ້ອງສ້າງກອງໄຟໃຫ້ສຳເລັດກ່ອນ!' };
    }
    if (state.bonfireOverdriveUntilDay > now) {
      return { ok: false, reason: 'ກອງໄຟກຳລັງລຸກແຮງ (Overdrive) ຢູ່ແລ້ວ!' };
    }
    if (state.resources.firewood >= 8) {
      state.consumeResource('firewood', 8);
    } else if (state.resources.coal >= 3) {
      state.consumeResource('coal', 3);
    } else {
      return { ok: false, reason: 'ຕ້ອງການ ຟືນ 8 ຫຼື ຖ່ານຫີນ 3 ເພື່ອເລັ່ງກອງໄຟ!' };
    }
    set({ fireLit: true, bonfireOverdriveUntilDay: now + 0.85 });
    get().addChronicle('🔥', 'ເລັ່ງກອງໄຟໃຫ້ລຸກໂຊນ — ກັນໜາວ & ເພີ່ມພະລັງທະຫານ +20% ຕະຫຼອດຄືນ!');
    return { ok: true };
  },

  triggerVillageFeast: () => {
    const state = get();
    const now = (state.year - 1) * 25 + state.day + state.timeOfDay;
    if (!isFounded(state.buildings)) {
      return { ok: false, reason: 'ຕ້ອງສ້າງກອງໄຟໃຫ້ສຳເລັດກ່ອນ!' };
    }
    if (state.feastCooldownUntilDay > now) {
      const waitDays = Math.ceil(state.feastCooldownUntilDay - now);
      return { ok: false, reason: `ຕ້ອງລໍອີກ ${waitDays} ມື້ ຈຶ່ງຈັດງານບຸນໃໝ່ໄດ້!` };
    }
    if (state.resources.food < 15 || state.resources.firewood < 6) {
      return { ok: false, reason: 'ຕ້ອງການ ອາຫານ 15 ແລະ ຟືນ 6 ເພື່ອຈັດງານບຸນ!' };
    }
    state.consumeResource('food', 15);
    state.consumeResource('firewood', 6);
    set((s) => ({
      feastBuffUntilDay: now + 2.0,
      feastCooldownUntilDay: now + 4.0,
      villagers: s.villagers.map((v) => ({
        ...v,
        hp: Math.min(v.maxHp, v.hp + 35),
        hunger: Math.min(100, v.hunger + 35),
        warmth: Math.min(100, v.warmth + 30),
        illness: v.illness === 'frostbite' ? undefined : v.illness,
      })),
    }));
    get().addChronicle('🎉', 'ຈັດງານບຸນອ້ອມກອງໄຟ! ຊາວບ້ານທຸກຄົນຟື້ນພະລັງ +35 HP & ຂວັນກຳລັງໃຈພຸ່ງສູງ!');
    return { ok: true };
  },

  chargeAncientAltar: () => {
    const state = get();
    const hasAltar = state.buildings.some((b) => b.type === 'ancient_altar' && b.isConstructed);
    if (!hasAltar) return { ok: false, reason: 'ຕ້ອງສ້າງທາດສັກສິດບູຮານໃຫ້ສຳເລັດກ່ອນ!' };
    if (state.altarCharged) return { ok: false, reason: 'ທາດສັກສິດບັນຈຸຫີນສັກສິດຄົບແລ້ວ!' };
    if (state.relics < 3) {
      return { ok: false, reason: `ຕ້ອງການ 💎 ຫີນສັກສິດ 3 ກ້ອນ (ຕອນນີ້ມີ ${state.relics}/3)!` };
    }
    set({ relics: state.relics - 3, altarCharged: true });
    get().addChronicle('⛩️', 'ບັນຈຸ 💎 ຫີນສັກສິດ 3 ກ້ອນລົງທາດສັກສິດບູຮານສຳເລັດ! ພ້ອມທ້າທາຍບອສສຸດທ້າຍ.');
    return { ok: true };
  },

  summonFinalBossFromAltar: () => {
    const state = get();
    if (!state.altarCharged) return { ok: false, reason: 'ຕ້ອງບັນຈຸຫີນສັກສິດ 3 ກ້ອນກ່ອນ!' };
    if (state.enemies.some((e) => e.isBoss)) {
      return { ok: false, reason: 'ຫົວໜ້າໂຈນປ່າກຳລັງບຸກຢູ່ແລ້ວ!' };
    }
    const dir = state.spawnBanditWave(4, true);
    addCameraTrauma(0.55);
    get().addChronicle('👑', `ຈູດແສງທາດສັກສິດ! ຫົວໜ້າໂຈນປ່າ ແລະ ກອງທັບບຸກມາຈາກ ${dir}!`);
    return { ok: true };
  },

  canAfford: (cost) => {
    const res = get().resources;
    for (const [key, val] of Object.entries(cost)) {
      if ((res[key as keyof Resources] ?? 0) < (val ?? 0)) {
        return false;
      }
    }
    return true;
  },

  getMaxPopulation: () => populationCap(get().buildings),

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
    const state = get();
    if (type === 'bridge') {
      return gridManager.canPlaceBridge(gridX, gridZ);
    }
    const [w, d] = state.getEffectiveSize(type, rotation);
    if (!gridManager.canPlaceRect(gridX, gridZ, w, d)) return false;
    if (type === 'pier' && gridZ + d < gridManager.height - 3) {
      return false;
    }
    if (type === 'fishing_hut' && !gridManager.isNearRiver(gridX, gridZ, w, d)) {
      return false;
    }
    return isNearMatchingDeposit(type, gridX, gridZ, w, d, state.natureNodes);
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
    if (config.maxCount !== undefined) {
      const currentCount = state.buildings.filter((b) => b.type === type).length;
      if (currentCount >= config.maxCount) {
        return {
          ok: false,
          reason: `ສ້າງ ${config.nameLao} ໄດ້ສູງສຸດ ${config.maxCount} ຫຼັງເທົ່ານັ້ນ!`,
        };
      }
    }
    const reqList = config.requiresBuildings ?? (config.requiresBuilding ? [config.requiresBuilding] : []);
    const missing = missingBuildings(reqList, state.buildings, level1.requiresLevel);
    if (missing.length > 0) {
      return {
        ok: false,
        reason: `ຕ້ອງສ້າງ ${missing.join(' + ')} ໃຫ້ສຳເລັດກ່ອນ!`,
      };
    }

    let placeX = gridX;
    let placeZ = gridZ;
    let [w, d] = state.getEffectiveSize(type, rotation);
    if (type === 'bridge') {
      const span = gridManager.getBridgeSpan(gridX, gridZ);
      if (!span) {
        return { ok: false, reason: 'ຕ້ອງວາງຂົວໃສ່ແມ່ນ້ຳທີ່ມີຝັ່ງດິນທັງ 2 ດ້ານ!' };
      }
      placeX = span.gridX;
      placeZ = span.gridZ;
      w = span.length;
      d = 1;
    } else if (!gridManager.canPlaceRect(gridX, gridZ, w, d)) {
      return { ok: false, reason: 'ພື້ນທີ່ນີ້ບໍ່ວ່າງ ຫຼື ຕິດສິ່ງກີດຂວາງ!' };
    }
    const reqDeposit = REQUIRED_DEPOSIT_FOR_BUILDING[type];
    if (reqDeposit && !isNearMatchingDeposit(type, gridX, gridZ, w, d, state.natureNodes)) {
      return {
        ok: false,
        reason: `ຕ້ອງວາງໃກ້ ${depositNameLao(reqDeposit)} (ພາຍໃນ ${MINING_PROXIMITY_RADIUS} ຊ່ອງ)!`,
      };
    }
    if (type === 'pier' && gridZ + d < gridManager.height - 3) {
      return {
        ok: false,
        reason: 'ຕ້ອງວາງທ່າເຮືອລຽບແຄມແມ່ນ້ຳທິດໃຕ້!',
      };
    }
    if (type === 'fishing_hut' && !gridManager.isNearRiver(gridX, gridZ, w, d)) {
      return {
        ok: false,
        reason: 'ຕ້ອງວາງໂຮງຫາປາຕິດແຄມແມ່ນ້ຳ (ທິດໃຕ້ ຫຼື ແມ່ນ້ຳກາງ)!',
      };
    }

    // Fishing Huts automatically face their overhanging jetty straight out over the adjacent river
    const effectiveRotation =
      type === 'bridge'
        ? 0
        : type === 'fishing_hut'
        ? gridManager.waterFacingRotation(placeX, placeZ, w, d)
        : rotation;

    // Nothing is paid now: villagers carry the materials to the site
    const id = `building_${type}_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    const isCampfire = type === 'campfire';
    const newBuilding: BuildingEntity = {
      id,
      type,
      gridX: placeX,
      gridZ: placeZ,
      size: [w, d],
      rotation: effectiveRotation,
      level: 1,
      hp: Math.floor(level1.maxHp * 0.25),
      maxHp: level1.maxHp,
      isConstructed: false,
      constructionProgress: 0,
      attackCooldown: 0,
      delivered: {},
    };

    gridManager.occupyBuilding(newBuilding);
    const nextNatureNodes =
      type === 'bridge'
        ? gridManager.clearBridgeheadTrees([newBuilding], state.natureNodes)
        : state.natureNodes;
    // Auto-clear any roads underneath the newly placed building footprint
    let nextRoads = state.roads;
    let roadsChanged = false;
    for (let dz = 0; dz < newBuilding.size[1]; dz++) {
      for (let dx = 0; dx < newBuilding.size[0]; dx++) {
        const key = `${gridX + dx},${gridZ + dz}`;
        if (nextRoads[key]) {
          if (!roadsChanged) {
            nextRoads = { ...nextRoads };
            roadsChanged = true;
          }
          delete nextRoads[key];
          gridManager.setRoad(gridX + dx, gridZ + dz, null);
        }
      }
    }

    set({
      buildings: [...state.buildings, newBuilding],
      ...(nextNatureNodes !== state.natureNodes ? { natureNodes: nextNatureNodes } : {}),
      ...(roadsChanged ? { roads: nextRoads } : {}),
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

  toggleConstructionPriority: (buildingId) =>
    set((s) => ({
      buildings: s.buildings.map((b) =>
        b.id === buildingId ? { ...b, constructionPriority: !b.constructionPriority } : b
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
    let nextNatureNodes = state.natureNodes;
    if (!isHallUpgrade) {
      updated = {
        ...target,
        constructionProgress: next,
        isConstructed: done,
        hp: done ? target.maxHp : Math.max(target.hp, Math.floor((next / 100) * target.maxHp)),
      };
      if (done && updated.type === 'bridge') {
        gridManager.occupyBuilding(updated);
        nextNatureNodes = gridManager.clearBridgeheadTrees([updated], state.natureNodes);
      }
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

    const nextBuildings = state.buildings.map((b) => (b.id === buildingId ? updated : b));
    const nextVillagers = done ? autoAssignHousing(state.villagers, nextBuildings) : state.villagers;

    set({
      buildings: nextBuildings,
      ...(nextVillagers !== state.villagers ? { villagers: nextVillagers } : {}),
      ...(nextNatureNodes !== state.natureNodes ? { natureNodes: nextNatureNodes } : {}),
      ...((isHallUpgrade || updated.type === 'bridge') && done
        ? { gridVersion: state.gridVersion + 1 }
        : {}),
    });
    if (done) {
      markBuildingCompleted(buildingId);
      addCameraTrauma(0.14);
    }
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
      const missingHall = missingBuildings(CAMPFIRE_UPGRADE_REQUIRES, state.buildings);
      if (missingHall.length > 0) {
        return { ok: false, reason: `ຕ້ອງສ້າງ ${missingHall.join(' + ')} ກ່ອນ!` };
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
    const missingUp = missingBuildings(
      nextLevelConfig.requiresBuildings,
      state.buildings,
      nextLevelConfig.requiresLevel
    );
    if (missingUp.length > 0) {
      return { ok: false, reason: `ຕ້ອງມີ ${missingUp.join(' + ')} ກ່ອນຈຶ່ງອັບເກດໄດ້!` };
    }

    const bridgeSpan =
      building.type === 'bridge' ? Math.max(1, building.size[0] * building.size[1]) : 1;
    const upgradeCost: Partial<Resources> =
      bridgeSpan > 1
        ? Object.fromEntries(
            Object.entries(nextLevelConfig.cost).map(([k, v]) => [k, (v ?? 0) * bridgeSpan])
          )
        : nextLevelConfig.cost;

    if (!state.canAfford(upgradeCost)) {
      return { ok: false, reason: 'ຊັບພະຍາກອນບໍ່ພຽງພໍສຳລັບການອັບເກດ!' };
    }

    const newResources = { ...state.resources };
    for (const [key, val] of Object.entries(upgradeCost)) {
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

    const upgradedBuilding = updatedBuildings.find((b) => b.id === buildingId);
    if (upgradedBuilding && upgradedBuilding.type === 'bridge') {
      gridManager.occupyBuilding(upgradedBuilding);
    }

    const newStorage =
      building.type === 'town_hall' && nextLevelConfig.storageBonus
        ? nextLevelConfig.storageBonus
        : state.storageCapacity;

    const nextVillagers = autoAssignHousing(state.villagers, updatedBuildings);
    set({
      resources: newResources,
      storageCapacity: newStorage,
      buildings: updatedBuildings,
      ...(nextVillagers !== state.villagers ? { villagers: nextVillagers } : {}),
      ...(building.type === 'bridge' ? { gridVersion: state.gridVersion + 1 } : {}),
    });

    get().checkVictoryOrDefeat();
    markBuildingCompleted(buildingId);
    addCameraTrauma(0.12);
    return { ok: true };
  },

  paintRoad: (gx, gz, mode) => {
    const state = get();
    if (!gridManager.isInBounds(gx, gz)) return { ok: false };
    const key = `${gx},${gz}`;
    const current = state.roads[key];

    if (mode === 'erase') {
      if (!current) return { ok: false };
      const next = { ...state.roads };
      delete next[key];
      gridManager.setRoad(gx, gz, null);
      set({ roads: next, gridVersion: state.gridVersion + 1 });
      return { ok: true };
    }

    const cell = gridManager.getCell(gx, gz);
    if (!cell || !cell.walkable || cell.occupantType !== 'empty') {
      return { ok: false };
    }
    if (current === mode) return { ok: false };

    if (mode === 'stone') {
      const hasQuarry = state.buildings.some((b) => b.type === 'quarry' && b.isConstructed);
      if (!hasQuarry) return { ok: false, reason: 'ຕ້ອງສ້າງໂຮງຂຸດຫີນກ່ອນ ຈຶ່ງປູທາງຫີນໄດ້!' };
      if (state.resources.stone < 1) {
        return { ok: false, reason: 'ຫີນບໍ່ພໍ (ຕ້ອງການ 1 ຫີນ/ຊ່ອງ)!' };
      }
      gridManager.setRoad(gx, gz, 'stone');
      set({
        roads: { ...state.roads, [key]: 'stone' },
        resources: { ...state.resources, stone: state.resources.stone - 1 },
        gridVersion: state.gridVersion + 1,
      });
      return { ok: true };
    }

    gridManager.setRoad(gx, gz, 'dirt');
    set({
      roads: { ...state.roads, [key]: 'dirt' },
      gridVersion: state.gridVersion + 1,
    });
    return { ok: true };
  },


  demolishBuilding: (buildingId) => {
    const state = get();
    const building = state.buildings.find((b) => b.id === buildingId);
    if (!building) return { ok: false, reason: 'ບໍ່ພົບອາຄານ' };

    if (isVillageCenter(building)) {
      return { ok: false, reason: 'ບໍ່ສາມາດທຸບໃຈກາງໝູ່ບ້ານໄດ້!' };
    }
    if (building.type === 'bridge') {
      const someoneOnTile = state.villagers.some((v) => {
        const [vx, vz] = gridManager.worldToGrid(v.x, v.z);
        return (
          vx >= building.gridX &&
          vx < building.gridX + building.size[0] &&
          vz >= building.gridZ &&
          vz < building.gridZ + building.size[1]
        );
      });
      if (someoneOnTile) {
        return { ok: false, reason: 'ບໍ່ສາມາດຮື້ຂົວໄດ້ຂະນະທີ່ມີຊາວບ້ານຢືນຢູ່ເທິງ!' };
      }
    }

    // A site gives back everything delivered; a finished building half its cost
    const spanMult =
      building.type === 'bridge' ? Math.max(1, building.size[0] * building.size[1]) : 1;
    const baseRefund = building.isConstructed
      ? BUILDINGS_CONFIG[building.type].levels[0].cost
      : building.delivered ?? {};
    const refundRatio = building.isConstructed ? 0.5 * spanMult : 1;
    const newResources = { ...state.resources };
    for (const [key, val] of Object.entries(baseRefund)) {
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
      const cap = resourceCapacity('wood', state.buildings);
      newResources.wood = Math.min(Math.max(newResources.wood, cap), newResources.wood + 20);
    } else if (node.type === 'rock') {
      const cap = resourceCapacity('stone', state.buildings);
      newResources.stone = Math.min(Math.max(newResources.stone, cap), newResources.stone + 20);
    } else if (node.type === 'iron_ore') {
      const cap = resourceCapacity('iron', state.buildings);
      newResources.iron = Math.min(Math.max(newResources.iron, cap), newResources.iron + 15);
    } else if (node.type === 'berry') {
      const cap = resourceCapacity('food', state.buildings);
      newResources.food = Math.min(Math.max(newResources.food, cap), newResources.food + 15);
    }

    if (node.infinite) {
      set({ resources: newResources });
      return;
    }

    const [nw, nd] = node.size ?? [1, 1];
    gridManager.clearRect(node.gridX, node.gridZ, nw, nd);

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
      coal_ore: 'coal',
      berry: 'food',
      mushroom: 'food',
      herb: 'herb',
    };

    if (node.infinite) {
      return { resource: resourceMap[node.type], extracted: amount };
    }

    const extracted = Math.min(node.amount, amount);
    const remaining = node.amount - extracted;

    if (remaining <= 0) {
      const [nw, nd] = node.size ?? [1, 1];
      gridManager.clearRect(node.gridX, node.gridZ, nw, nd);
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
    const cap = resourceCapacity(resource, state.buildings);
    set({
      resources: {
        ...state.resources,
        [resource]: Math.min(Math.max(current, cap), current + amount),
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

  depositMineStock: (buildingId, amount) => {
    if (amount <= 0) return 0;
    const state = get();
    const b = state.buildings.find((item) => item.id === buildingId && item.isConstructed);
    if (!b) return 0;
    const current = b.oreStock ?? 0;
    const cap = mineStockCapacity(b);
    const added = Math.max(0, Math.min(amount, cap - current));
    if (added > 0) {
      set({
        buildings: state.buildings.map((item) =>
          item.id === buildingId ? { ...item, oreStock: current + added } : item
        ),
      });
    }
    return added;
  },

  takeMineStock: (buildingId, amount) => {
    if (amount <= 0) return 0;
    const state = get();
    const b = state.buildings.find((item) => item.id === buildingId && item.isConstructed);
    if (!b) return 0;
    const current = b.oreStock ?? 0;
    const taken = Math.min(current, amount);
    if (taken > 0) {
      set({
        buildings: state.buildings.map((item) =>
          item.id === buildingId ? { ...item, oreStock: current - taken } : item
        ),
      });
    }
    return taken;
  },

  depositHouseFirewood: (buildingId, amount) => {
    if (amount <= 0) return 0;
    const state = get();
    const b = state.buildings.find(
      (item) => item.id === buildingId && item.type === 'house' && item.isConstructed
    );
    if (!b) return 0;
    const current = b.firewoodStock ?? 0;
    const added = Math.max(0, Math.min(amount, HOUSE_FIREWOOD_CAPACITY - current));
    if (added <= 0) return 0;

    const nowDay = (state.year - 1) * 25 + state.day + state.timeOfDay;
    const overdrive = state.bonfireOverdriveUntilDay > nowDay;
    const isNightNow = state.timeOfDay >= 19 / 24 || state.timeOfDay < 6 / 24;
    const stockedHouse: BuildingEntity = { ...b, firewoodStock: current + added };

    // If brought home after nightfall and the hearth isn't lit yet, light it right away!
    const updated =
      isNightNow && !b.heatedTonight
        ? {
            ...stockedHouse,
            ...consumeHouseNightFuel(
              stockedHouse,
              state.season,
              state.activeNightEvent === 'blizzard',
              overdrive
            ),
          }
        : stockedHouse;

    set({
      buildings: state.buildings.map((item) => (item.id === buildingId ? updated : item)),
    });
    return added;
  },

  burnHouseFirewoodForNight: (season, blizzard, overdriveActive) => {
    const state = get();
    let coldOccupiedHouses = 0;
    let changed = false;
    const nextBuildings = state.buildings.map((b) => {
      if (b.type !== 'house' || !b.isConstructed) return b;
      const hasResidents = residentsOf(state.villagers, b.id).length > 0;
      if (!hasResidents) {
        if (b.heatedTonight) {
          changed = true;
          return { ...b, heatedTonight: false };
        }
        return b;
      }
      changed = true;
      const next = consumeHouseNightFuel(b, season, blizzard, overdriveActive);
      if (!next.heatedTonight) coldOccupiedHouses += 1;
      return { ...b, ...next };
    });
    if (changed) {
      set({ buildings: nextBuildings });
    }
    return coldOccupiedHouses;
  },

  clearHouseNightHeat: () => {
    const state = get();
    if (!state.buildings.some((b) => b.heatedTonight)) return;
    set({
      buildings: state.buildings.map((b) =>
        b.heatedTonight ? { ...b, heatedTonight: false } : b
      ),
    });
  },

  markNaturePriority: (nodeId) => {
    const state = get();
    if (state.priorityNatureIds.includes(nodeId)) return;
    set({ priorityNatureIds: [...state.priorityNatureIds, nodeId] });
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

    // Return any equipped gear that the new job cannot wear back to the gear store
    const returned: Partial<GearStock> = {};
    let nextBody = villager?.equippedBody;
    let nextHand = villager?.equippedHand;
    if (nextBody && !canEquipItem(job, nextBody)) {
      returned[nextBody] = (returned[nextBody] ?? 0) + 1;
      nextBody = undefined;
    }
    if (nextHand && !canEquipItem(job, nextHand)) {
      returned[nextHand] = (returned[nextHand] ?? 0) + 1;
      nextHand = undefined;
    }

    set((s) => {
      const nextGear = { ...s.gear };
      for (const [id, count] of Object.entries(returned)) {
        nextGear[id as EquipmentId] = (nextGear[id as EquipmentId] ?? 0) + (count ?? 0);
      }
      return {
        gear: nextGear,
        villagers: s.villagers.map((v) =>
          v.id === villagerId
            ? {
                ...v,
                job,
                // Workshop workers sleep in their own building, freeing their house bed
                homeId: sleepsAtWorkplace(job) ? undefined : v.homeId,
                equippedBody: nextBody,
                equippedHand: nextHand,
                craftingItemId: undefined,
                workplaceId: undefined,
                haulSiteId: undefined,
                haulResource: undefined,
                haulAmount: undefined,
                pouchResource: undefined,
                pouchAmount: 0,
                maxHp: computeMaxHp(job, v.level, v.str, v.trait),
                hp: Math.min(
                  computeMaxHp(job, v.level, v.str, v.trait),
                  isMilitary
                    ? Math.max(v.hp, computeMaxHp(job, v.level, v.str, v.trait) - 15)
                    : v.hp
                ),
                state: 'IDLE',
                path: [],
                targetEntityId: undefined,
                targetType: undefined,
                workTimer: 0,
                statusText: 'ປ່ຽນໜ້າທີ່ໃໝ່...',
              }
            : v
        ),
      };
    });
    return { ok: true };
  },


  assignResident: (buildingId, villagerId) => {
    const state = get();
    const building = state.buildings.find((b) => b.id === buildingId);
    if (!building) return { ok: false, reason: 'ບໍ່ພົບອາຄານນີ້' };
    const villager = state.villagers.find((v) => v.id === villagerId);
    if (villager && !needsHouse(villager.job)) {
      return { ok: false, reason: 'ອາຊີບນີ້ມີບ່ອນນອນໃນອາຄານເຮັດວຽກຂອງຕົວເອງແລ້ວ!' };
    }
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

  freeName: (used) =>
    LAO_NAMES.find((name) => !used.includes(name)) ??
    `${LAO_NAMES[used.length % LAO_NAMES.length]} ${used.length}`,

  removeDeadVillager: (villagerId) => {
    set((state) => ({
      villagers: state.villagers.filter((v) => v.id !== villagerId),
    }));
    get().checkVictoryOrDefeat();
  },

  queueCraft: (buildingId, itemId, delta) => {
    set((s) => ({
      buildings: s.buildings.map((b) => {
        if (b.id !== buildingId) return b;
        const current = b.craftQueue?.[itemId] ?? 0;
        const next = Math.max(0, current + delta);
        return {
          ...b,
          craftQueue: {
            ...(b.craftQueue ?? {}),
            [itemId]: next,
          },
        };
      }),
    }));
  },

  completeCraft: (buildingId, itemId) => {
    const state = get();
    const building = state.buildings.find((b) => b.id === buildingId);
    if (!building) return false;
    const queued = building.craftQueue?.[itemId] ?? 0;
    if (queued <= 0) return false;

    const cfg = EQUIPMENT_CONFIG[itemId];
    if (!state.canAfford(cfg.cost)) return false;

    const cap = gearCapacity(state.buildings);
    if (totalGearCount(state.gear) >= cap) return false;

    const nextResources = { ...state.resources };
    for (const [res, amt] of Object.entries(cfg.cost)) {
      nextResources[res as ResourceType] = Math.max(
        0,
        (nextResources[res as ResourceType] ?? 0) - (amt ?? 0)
      );
    }

    set((s) => ({
      resources: nextResources,
      gear: {
        ...s.gear,
        [itemId]: (s.gear[itemId] ?? 0) + 1,
      },
      buildings: s.buildings.map((b) =>
        b.id === buildingId
          ? {
              ...b,
              craftQueue: {
                ...(b.craftQueue ?? {}),
                [itemId]: Math.max(0, (b.craftQueue?.[itemId] ?? 1) - 1),
              },
            }
          : b
      ),
    }));
    return true;
  },

  equipItem: (villagerId, itemId) => {
    const state = get();
    const villager = state.villagers.find((v) => v.id === villagerId);
    if (!villager) return { ok: false, reason: 'ບໍ່ພົບຊາວບ້ານ' };
    if (!canEquipItem(villager.job, itemId)) {
      return { ok: false, reason: 'ອາຊີບນີ້ບໍ່ສາມາດໃສ່ອຸປະກອນຊະນິດນີ້ໄດ້!' };
    }
    if ((state.gear[itemId] ?? 0) <= 0) {
      return { ok: false, reason: 'ບໍ່ມີອຸປະກອນນີ້ໃນສາງເກັບເຄື່ອງ!' };
    }

    const slot = EQUIPMENT_CONFIG[itemId].slot;
    const prev = slot === 'body' ? villager.equippedBody : villager.equippedHand;
    if (prev === itemId) return { ok: true };

    set((s) => {
      const nextGear = { ...s.gear, [itemId]: s.gear[itemId] - 1 };
      if (prev) nextGear[prev] = (nextGear[prev] ?? 0) + 1;
      return {
        gear: nextGear,
        villagers: s.villagers.map((v) =>
          v.id === villagerId
            ? slot === 'body'
              ? { ...v, equippedBody: itemId }
              : { ...v, equippedHand: itemId }
            : v
        ),
      };
    });
    return { ok: true };
  },


  unequipSlot: (villagerId, slot) => {
    const state = get();
    const villager = state.villagers.find((v) => v.id === villagerId);
    if (!villager) return;
    const current = slot === 'body' ? villager.equippedBody : villager.equippedHand;
    if (!current) return;

    set((s) => ({
      gear: {
        ...s.gear,
        [current]: (s.gear[current] ?? 0) + 1,
      },
      villagers: s.villagers.map((v) =>
        v.id === villagerId
          ? slot === 'body'
            ? { ...v, equippedBody: undefined }
            : { ...v, equippedHand: undefined }
          : v
      ),
    }));
  },

  autoEquipFromStore: () => {
    const state = get();
    const nextGear: GearStock = { ...state.gear };
    const nextVillagers = state.villagers.map((v) => ({ ...v }));

    const rolePriority = (job: JobType): number => {
      if (job === 'soldier' || job === 'shieldbearer' || job === 'archer') return 0;
      if (job === 'guard') return 1;
      if (job === 'hunter') return 2;
      if (job !== 'laborer') return 3;
      return 4;
    };

    const ordered = nextVillagers
      .filter((v) => !v.onExpeditionId)
      .sort((a, b) => rolePriority(a.job) - rolePriority(b.job) || b.level - a.level);

    let equipped = 0;
    // 2 passes so lower-tier items swapped off one villager can immediately equip another
    for (let pass = 0; pass < 2; pass++) {
      let changedInPass = false;
      for (const slot of ['hand', 'body'] as EquipmentSlot[]) {
        const slotItems = EQUIPMENT_LIST.filter((it) => it.slot === slot);
        for (const v of ordered) {
          const current = slot === 'body' ? v.equippedBody : v.equippedHand;
          const currentScore = current ? gearScoreForJob(v.job, current) : 0;
          let bestId: EquipmentId | null = null;
          let bestScore = currentScore;

          for (const item of slotItems) {
            if ((nextGear[item.id] ?? 0) <= 0) continue;
            const score = gearScoreForJob(v.job, item.id);
            if (score > bestScore) {
              bestScore = score;
              bestId = item.id;
            }
          }

          if (bestId) {
            nextGear[bestId] = (nextGear[bestId] ?? 1) - 1;
            if (current) {
              nextGear[current] = (nextGear[current] ?? 0) + 1;
            }
            if (slot === 'body') v.equippedBody = bestId;
            else v.equippedHand = bestId;
            equipped++;
            changedInPass = true;
          }
        }
      }
      if (!changedInPass) break;
    }

    if (equipped > 0) {
      set({ gear: nextGear, villagers: nextVillagers });
    }
    return { equipped };
  },

  renameVillager: (villagerId, name) => {
    const clean = name.trim().slice(0, 24);
    if (!clean) return;
    set((s) => ({
      villagers: s.villagers.map((v) => (v.id === villagerId ? { ...v, name: clean } : v)),
    }));
  },

  sayVillager: (villagerId, text) => {
    const now = Date.now();
    const state = get();
    // Cap simultaneous speech bubbles to 2 so the screen stays readable
    const activeOthers = state.villagers.filter(
      (v) => v.id !== villagerId && v.speech && v.speech.until > now
    ).length;
    if (activeOthers >= 2) return;
    const target = state.villagers.find((v) => v.id === villagerId);
    if (target) {
      target.speech = { text, until: now + 3500 };
    }
  },

  spawnEnemy: (type, worldX, worldZ) => {
    const cfg = ENEMY_CONFIG[type];
    const state = get();
    const diffCfg = getDifficultyConfig(state.difficulty);
    // Scale enemy HP slightly with year & difficulty; Blood Moon boosts damage +30%
    const yearScale = 1 + (state.year - 1) * 0.2;
    const bloodMoonMult = state.activeNightEvent === 'blood_moon' ? 1.3 : 1.0;
    const maxHp = Math.round(cfg.maxHp * yearScale * diffCfg.enemyMultiplier);
    const enemy: EnemyEntity = {
      id: `enemy_${type}_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
      type,
      nameLao: cfg.nameLao,
      x: worldX,
      z: worldZ,
      rotationY: 0,
      hp: maxHp,
      maxHp,
      damage: Math.max(1, Math.round(cfg.damage * bloodMoonMult * diffCfg.enemyMultiplier)),
      attackRange: cfg.attackRange,
      moveSpeed: cfg.moveSpeed,
      attackCooldown: 0,
      rewardFood: cfg.rewardFood,
      rewardIron: cfg.rewardIron,
      rewardCoal: cfg.rewardCoal,
      rewardRelic: cfg.rewardRelic,
      isBoss: cfg.isBoss,
      isMiniBoss: cfg.isMiniBoss,
    };

    set((s) => ({ enemies: [...s.enemies, enemy] }));
    return enemy;
  },

  spawnBanditWave: (customCount, includeBoss = false) => {
    const state = get();
    const center = state.buildings.find(isVillageCenter);
    const [anchorX, anchorZ] = center
      ? gridManager.gridToWorldCenter(center.gridX, center.gridZ, center.size[0], center.size[1])
      : state.villagers[0]
        ? [state.villagers[0].x, state.villagers[0].z]
        : [0, 0];
    const eastReachable = gridManager.isEastBankReachable(anchorX, anchorZ);

    const edgeX = gridManager.width / 2 - 3;
    const edgeZ = gridManager.height / 2 - 3;
    const westMid = -Math.round(gridManager.width * 0.25);
    const eastMid = Math.round(gridManager.width * 0.25);
    const sides =
      state.mapId === 'twin_banks'
        ? [
            { dirName: 'ທິດເໜືອ–ຕາເວັນຕົກ (NW)', x: westMid, z: -edgeZ },
            { dirName: 'ທິດໃຕ້–ຕາເວັນຕົກ (SW)', x: westMid, z: edgeZ },
            { dirName: 'ທິດຕາເວັນຕົກ (West)', x: -edgeX, z: 0 },
            ...(eastReachable
              ? [
                  { dirName: 'ທິດຕາເວັນອອກ (East)', x: edgeX, z: 0 },
                  { dirName: 'ທິດເໜືອ–ຕາເວັນອອກ (NE)', x: eastMid, z: -edgeZ },
                ]
              : []),
          ]
        : [
            { dirName: 'ທິດເໜືອ (North)', x: 0, z: -edgeZ },
            { dirName: 'ທິດໃຕ້ (South)', x: 0, z: edgeZ },
            { dirName: 'ທິດຕາເວັນອອກ (East)', x: edgeX, z: 0 },
            { dirName: 'ທິດຕາເວັນຕົກ (West)', x: -edgeX, z: 0 },
          ];
    const side = sides[Math.floor(Math.random() * sides.length)];
    const count = customCount ?? 2 + state.wavesCleared;

    const boundX = gridManager.width / 2 - 2;
    const boundZ = gridManager.height / 2 - 2;
    const safeSpawn = (bx: number, bz: number): [number, number] => {
      for (let attempt = 0; attempt < 12; attempt++) {
        const sx = Math.max(-boundX, Math.min(boundX, bx + (Math.random() - 0.5) * 6));
        const sz = Math.max(-boundZ, Math.min(boundZ, bz + (Math.random() - 0.5) * 6));
        if (!gridManager.isWaterWorld(sx, sz)) return [sx, sz];
      }
      return [bx, bz];
    };

    for (let i = 0; i < count; i++) {
      const [sx, sz] = safeSpawn(side.x, side.z);
      let kind: EnemyType = 'bandit';
      if (i === count - 1 && count >= 3) {
        kind = 'bandit_thief';
      } else if (state.year >= 2) {
        const roll = Math.random();
        if (roll < 0.3) kind = 'bandit_archer';
        else if (roll < 0.55) kind = 'bandit_raider';
      }
      get().spawnEnemy(kind, sx, sz);
    }

    if (includeBoss) {
      const [bx, bz] = safeSpawn(side.x, side.z);
      get().spawnEnemy('bandit_boss', bx, bz);
    } else if (state.wavesCleared >= 1 && state.wavesCleared % 2 === 1) {
      // Milestone Bandit Captain mini-boss drops an Ancient Relic!
      const [cx, cz] = safeSpawn(side.x, side.z);
      get().spawnEnemy('bandit_captain', cx, cz);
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

    // Dual-Path Victory: (A) Sacred Altar charged + Boss defeated, OR (B) Year 3 + Town Hall Lv.3 + Boss defeated
    const altarWin = state.altarCharged && state.bossDefeated;
    const classicWin =
      center?.type === 'town_hall' && center.level >= 3 && state.bossDefeated && state.year >= 3;
    if (state.gameStatus === 'playing' && (altarWin || classicWin)) {
      set({
        gameStatus: 'victory',
        gameSpeed: 0,
      });
    }
  },
}));
