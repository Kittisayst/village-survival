import {
  BuildingEntity,
  BuildingType,
  EquipmentId,
  EquipmentSlot,
  GearStock,
  JobType,
  ResourceType,
  Resources,
  VillagerEntity,
} from '../types/game.types';
import { HAUL_LOAD } from './construction';
import { isFighter } from './jobsConfig';

/*
 * Crafted gear stored in the Equipment Storehouse (gear_store) and manually
 * equipped onto individual villagers from the Inspector.
 * Tier 1: Leather & Iron (Workshop Lv.1)
 * Tier 2: Fur Coat & Steel (Workshop Lv.2, requires Town Hall + Coal Mine)
 */

export interface EquipmentConfig {
  id: EquipmentId;
  nameLao: string;
  slot: EquipmentSlot;
  craftedAt: Extract<BuildingType, 'tailor' | 'toolsmith'>;
  tier: 1 | 2;
  cost: Partial<Resources>;
  craftSeconds: number;
  summary: string;
  tunicColor?: string;
}

export const EMPTY_GEAR: GearStock = {
  leather_coat: 0,
  fur_coat: 0,
  iron_armor: 0,
  steel_armor: 0,
  iron_sword: 0,
  steel_sword: 0,
  iron_bow: 0,
  steel_bow: 0,
  iron_shield: 0,
  steel_shield: 0,
  iron_tool: 0,
  steel_tool: 0,
  wooden_cart: 0,
  steel_cart: 0,
};

export const EQUIPMENT_CONFIG: Record<EquipmentId, EquipmentConfig> = {
  leather_coat: {
    id: 'leather_coat',
    nameLao: '🧥 ເສື້ອໜັງ',
    slot: 'body',
    craftedAt: 'tailor',
    tier: 1,
    cost: { hide: 3 },
    craftSeconds: 28,
    summary: 'ກັນໜາວ 50%, ຟື້ນ HP 1.5×, ຫຼຸດດາເມຈ 25% (ທຸກຄົນ)',
    tunicColor: '#6b4423',
  },
  fur_coat: {
    id: 'fur_coat',
    nameLao: '🧥 ເສື້ອຂົນສັດໜາ',
    slot: 'body',
    craftedAt: 'tailor',
    tier: 2,
    cost: { hide: 5 },
    craftSeconds: 36,
    summary: 'ກັນໜາວ 80%, ຟື້ນ HP 2.0×, ຫຼຸດດາເມຈ 35% (ທຸກຄົນ)',
    tunicColor: '#451a03',
  },
  iron_armor: {
    id: 'iron_armor',
    nameLao: '🦺 ຊຸດເກາະເຫຼັກ',
    slot: 'body',
    craftedAt: 'toolsmith',
    tier: 1,
    cost: { iron: 4, hide: 2 },
    craftSeconds: 34,
    summary: 'ຫຼຸດດາເມຈ 45%, ກັນໜາວ 50%, ຟື້ນ HP 1.5× (ທະຫານ/ຍາມ)',
    tunicColor: '#475569',
  },
  steel_armor: {
    id: 'steel_armor',
    nameLao: '🦺 ຊຸດເກາະເຫຼັກກ້າ',
    slot: 'body',
    craftedAt: 'toolsmith',
    tier: 2,
    cost: { iron: 6, coal: 4, hide: 2 },
    craftSeconds: 44,
    summary: 'ຫຼຸດດາເມຈ 65%, ກັນໜາວ 60%, ຟື້ນ HP 1.6× (ທະຫານ/ຍາມ)',
    tunicColor: '#1e293b',
  },
  iron_sword: {
    id: 'iron_sword',
    nameLao: '⚔️ ດາບເຫຼັກ',
    slot: 'hand',
    craftedAt: 'toolsmith',
    tier: 1,
    cost: { wood: 4, iron: 3 },
    craftSeconds: 24,
    summary: 'ໂຈມຕີປະຊິດ +40% (ທະຫານດາບ/ຍາມ)',
  },
  steel_sword: {
    id: 'steel_sword',
    nameLao: '⚔️ ດາບເຫຼັກກ້າ',
    slot: 'hand',
    craftedAt: 'toolsmith',
    tier: 2,
    cost: { wood: 4, iron: 6, coal: 4 },
    craftSeconds: 34,
    summary: 'ໂຈມຕີປະຊິດ +85% (ທະຫານດາບ/ຍາມ)',
  },
  iron_bow: {
    id: 'iron_bow',
    nameLao: '🏹 ທະນູເຫຼັກ',
    slot: 'hand',
    craftedAt: 'toolsmith',
    tier: 1,
    cost: { wood: 4, hide: 2, iron: 2 },
    craftSeconds: 24,
    summary: 'ໂຈມຕີໄກ +40%, ນາຍພານໄດ້ຊີ້ນ +1 (ພົນທະນູ/ນາຍພານ)',
  },
  steel_bow: {
    id: 'steel_bow',
    nameLao: '🏹 ທະນູເຫຼັກກ້າ',
    slot: 'hand',
    craftedAt: 'toolsmith',
    tier: 2,
    cost: { wood: 4, hide: 2, iron: 5, coal: 3 },
    craftSeconds: 34,
    summary: 'ໂຈມຕີໄກ +85%, ນາຍພານໄດ້ຊີ້ນ +2 (ພົນທະນູ/ນາຍພານ)',
  },
  iron_shield: {
    id: 'iron_shield',
    nameLao: '🛡️ ໂລ່ເຫຼັກ',
    slot: 'hand',
    craftedAt: 'toolsmith',
    tier: 1,
    cost: { wood: 3, iron: 4 },
    craftSeconds: 26,
    summary: 'ຫຼຸດດາເມຈເພີ່ມ 25%, ໂຈມຕີ +20% (ທະຫານໂລ່/ຍາມ)',
  },
  steel_shield: {
    id: 'steel_shield',
    nameLao: '🛡️ ໂລ່ເຫຼັກກ້າ',
    slot: 'hand',
    craftedAt: 'toolsmith',
    tier: 2,
    cost: { wood: 3, iron: 6, coal: 4 },
    craftSeconds: 36,
    summary: 'ຫຼຸດດາເມຈເພີ່ມ 40%, ໂຈມຕີ +40% (ທະຫານໂລ່/ຍາມ)',
  },
  iron_tool: {
    id: 'iron_tool',
    nameLao: '🛠️ ເຄື່ອງມືເຫຼັກ',
    slot: 'hand',
    craftedAt: 'toolsmith',
    tier: 1,
    cost: { wood: 4, iron: 2 },
    craftSeconds: 20,
    summary: 'ເຮັດວຽກໄວຂຶ້ນ +35% (ຄົນງານ & ໝໍຢາ)',
  },
  steel_tool: {
    id: 'steel_tool',
    nameLao: '🛠️ ເຄື່ອງມືເຫຼັກກ້າ',
    slot: 'hand',
    craftedAt: 'toolsmith',
    tier: 2,
    cost: { wood: 4, iron: 5, coal: 3 },
    craftSeconds: 30,
    summary: 'ເຮັດວຽກໄວຂຶ້ນ +70% (ຄົນງານ & ໝໍຢາ)',
  },
  wooden_cart: {
    id: 'wooden_cart',
    nameLao: '🛒 ລໍ້ຍູ້ໄມ້',
    slot: 'hand',
    craftedAt: 'toolsmith',
    tier: 1,
    cost: { wood: 10, iron: 2 },
    craftSeconds: 26,
    summary: 'ຂົນວັດສະດຸກໍ່ສ້າງ 2× (10/ຖ້ຽວ), ຂົນຊັບພະຍາກອນ +60%',
  },
  steel_cart: {
    id: 'steel_cart',
    nameLao: '🛒 ລໍ້ຍູ້ເຫຼັກກ້າ',
    slot: 'hand',
    craftedAt: 'toolsmith',
    tier: 2,
    cost: { wood: 10, iron: 4, coal: 2 },
    craftSeconds: 36,
    summary: 'ຂົນວັດສະດຸກໍ່ສ້າງ 3× (15/ຖ້ຽວ), ຂົນຊັບພະຍາກອນ +100%, ຍ່າງ +10%',
  },
};

export const EQUIPMENT_LIST: EquipmentConfig[] = Object.values(EQUIPMENT_CONFIG);

const CART_JOBS = new Set<JobType>([
  'laborer',
  'builder',
  'lumberjack',
  'miner',
  'mine_hauler',
  'farmer',
  'forager',
]);

export const canEquipItem = (job: JobType, itemId: EquipmentId): boolean => {
  switch (itemId) {
    case 'leather_coat':
    case 'fur_coat':
      return true;
    case 'iron_armor':
    case 'steel_armor':
      return isFighter(job);
    case 'iron_sword':
    case 'steel_sword':
      return job === 'soldier' || job === 'guard';
    case 'iron_bow':
    case 'steel_bow':
      return job === 'archer' || job === 'hunter';
    case 'iron_shield':
    case 'steel_shield':
      return job === 'shieldbearer' || job === 'guard';
    case 'iron_tool':
    case 'steel_tool':
      return !isFighter(job) && job !== 'hunter';
    case 'wooden_cart':
    case 'steel_cart':
      return CART_JOBS.has(job);
  }
};

export const itemsForBuilding = (type: BuildingType, level = 1): EquipmentConfig[] =>
  EQUIPMENT_LIST.filter((item) => item.craftedAt === type && item.tier <= level);

const GEAR_STORE_CAPACITY = [20, 45];
const MINERAL_STORE_CAPACITY = [120, 260];

/** Resources that require a Gear Store (ສາງເກັບເຄື່ອງ) to be stockpiled. */
export const MINERAL_RESOURCES: ResourceType[] = ['stone', 'iron', 'coal'];

export const isMineralResource = (r: ResourceType): boolean =>
  MINERAL_RESOURCES.includes(r);

export const hasGearStore = (buildings: BuildingEntity[]): boolean =>
  buildings.some((b) => b.type === 'gear_store' && b.isConstructed);

export const gearCapacity = (buildings: BuildingEntity[]): number =>
  buildings
    .filter((b) => b.type === 'gear_store' && b.isConstructed)
    .reduce((sum, b) => sum + (GEAR_STORE_CAPACITY[b.level - 1] ?? GEAR_STORE_CAPACITY[0]), 0);

/** Maximum amount of each mineral (stone, iron, coal) that can be stored. 0 without a Gear Store. */
export const mineralCapacity = (buildings: BuildingEntity[]): number =>
  buildings
    .filter((b) => b.type === 'gear_store' && b.isConstructed)
    .reduce(
      (sum, b) => sum + (MINERAL_STORE_CAPACITY[b.level - 1] ?? MINERAL_STORE_CAPACITY[0]),
      0
    );

export const totalGearCount = (gear: GearStock): number =>
  Object.values(gear).reduce((sum, n) => sum + (n ?? 0), 0);

// --- Stat effect helpers ---

export const coldMultiplier = (v: VillagerEntity): number => {
  if (v.equippedBody === 'fur_coat') return 0.2;
  if (v.equippedBody === 'steel_armor') return 0.4;
  if (v.equippedBody === 'leather_coat' || v.equippedBody === 'iron_armor') return 0.5;
  return 1;
};

export const healingMultiplier = (v: VillagerEntity): number => {
  if (v.equippedBody === 'fur_coat') return 2.0;
  if (v.equippedBody === 'steel_armor') return 1.6;
  if (v.equippedBody === 'leather_coat' || v.equippedBody === 'iron_armor') return 1.5;
  return 1;
};

export const damageTakenMultiplier = (v: VillagerEntity): number => {
  let mult = 1;
  if (v.job === 'shieldbearer') mult *= 0.7; // Innate -30% tank armor
  if (v.equippedBody === 'steel_armor') mult *= 0.35;
  else if (v.equippedBody === 'iron_armor') mult *= 0.55;
  else if (v.equippedBody === 'fur_coat') mult *= 0.65;
  else if (v.equippedBody === 'leather_coat') mult *= 0.75;

  if (v.equippedHand === 'steel_shield') mult *= 0.6;
  else if (v.equippedHand === 'iron_shield') mult *= 0.75;
  return Math.max(0.15, mult);
};

export const attackDamageMultiplier = (v: VillagerEntity): number => {
  switch (v.equippedHand) {
    case 'steel_sword':
    case 'steel_bow':
      return 1.85;
    case 'iron_sword':
    case 'iron_bow':
    case 'steel_shield':
      return 1.4;
    case 'iron_shield':
      return 1.2;
    default:
      return 1;
  }
};

export const huntMeatBonus = (v: VillagerEntity): number => {
  if (v.equippedHand === 'steel_bow') return 2;
  if (v.equippedHand === 'iron_bow') return 1;
  return 0;
};

export const workSpeedMultiplier = (v: VillagerEntity): number => {
  if (v.equippedHand === 'steel_tool') return 1.7;
  if (v.equippedHand === 'iron_tool') return 1.35;
  return 1;
};

export const hasCart = (v: VillagerEntity): boolean =>
  v.equippedHand === 'wooden_cart' || v.equippedHand === 'steel_cart';

export const haulLoadFor = (v: VillagerEntity): number => {
  if (v.equippedHand === 'steel_cart') return HAUL_LOAD * 3;
  if (v.equippedHand === 'wooden_cart') return HAUL_LOAD * 2;
  return HAUL_LOAD;
};

export const gatherAmountMultiplier = (v: VillagerEntity): number => {
  if (v.equippedHand === 'steel_cart') return 2.0;
  if (v.equippedHand === 'wooden_cart') return 1.6;
  return 1.0;
};

export const cartMoveMultiplier = (v: VillagerEntity): number =>
  v.equippedHand === 'steel_cart' ? 1.1 : 1.0;

export const bodyTunicColor = (v: VillagerEntity): string | undefined =>
  v.equippedBody ? EQUIPMENT_CONFIG[v.equippedBody]?.tunicColor : undefined;
