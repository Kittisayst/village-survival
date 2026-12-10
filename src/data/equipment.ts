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
  craftedAt: Extract<BuildingType, 'workshop' | 'tailor' | 'toolsmith'>;
  tier: 1 | 2 | 3;
  cost: Partial<Resources>;
  craftSeconds: number;
  summary: string;
  tunicColor?: string;
}

export const EMPTY_GEAR: GearStock = {
  leather_coat: 0,
  fur_coat: 0,
  leather_pack: 0,
  iron_armor: 0,
  steel_armor: 0,
  wooden_spear: 0,
  iron_sword: 0,
  steel_sword: 0,
  flame_sword: 0,
  wooden_bow: 0,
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
  leather_pack: {
    id: 'leather_pack',
    nameLao: '🎒 ຖົງຂົນຂອງໜັງ',
    slot: 'body',
    craftedAt: 'tailor',
    tier: 1,
    cost: { hide: 3, wood: 2 },
    craftSeconds: 24,
    summary: 'ຂົນວັດສະດຸ +3/ຖ້ຽວ, ຂົນຊັບພະຍາກອນ +35%, ກັນໜາວ 25% (ຄົນງານ)',
    tunicColor: '#92400e',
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
  wooden_spear: {
    id: 'wooden_spear',
    nameLao: '🔱 ຫອກໄມ້',
    slot: 'hand',
    craftedAt: 'workshop',
    tier: 1,
    cost: { wood: 8 },
    craftSeconds: 18,
    summary: 'ໂຈມຕີປະຊິດ +20% (ຍາມ/ທະຫານດາບ — ສ້າງໄດ້ກ່ອນມີເຫຼັກ)',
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
  flame_sword: {
    id: 'flame_sword',
    nameLao: '🔥 ດາບໄຟບູຮານ',
    slot: 'hand',
    craftedAt: 'toolsmith',
    tier: 3,
    cost: { iron: 10, coal: 10 },
    craftSeconds: 60,
    summary: 'ອາວຸດຫາຍາກຈາກເຮືອພໍ່ຄ້າ & ການສຳຫຼວດ: ໂຈມຕີປະຊິດ +135% & ໂອກາດ Crit +25%',
  },
  wooden_bow: {
    id: 'wooden_bow',
    nameLao: '🏹 ທະນູໄມ້',
    slot: 'hand',
    craftedAt: 'workshop',
    tier: 1,
    cost: { wood: 8, hide: 1 },
    craftSeconds: 18,
    summary: 'ໂຈມຕີໄກ +20%, ນາຍພານໄດ້ຊີ້ນ +1 (ພົນທະນູ/ນາຍພານ)',
  },
  iron_bow: {
    id: 'iron_bow',
    nameLao: '🏹 ທະນູເຫຼັກ',
    slot: 'hand',
    craftedAt: 'toolsmith',
    tier: 1,
    cost: { wood: 4, hide: 2, iron: 2 },
    craftSeconds: 24,
    summary: 'ໂຈມຕີໄກ +40%, ນາຍພານໄດ້ຊີ້ນ +2 (ພົນທະນູ/ນາຍພານ)',
  },
  steel_bow: {
    id: 'steel_bow',
    nameLao: '🏹 ທະນູເຫຼັກກ້າ',
    slot: 'hand',
    craftedAt: 'toolsmith',
    tier: 2,
    cost: { wood: 4, hide: 2, iron: 5, coal: 3 },
    craftSeconds: 34,
    summary: 'ໂຈມຕີໄກ +85%, ນາຍພານໄດ້ຊີ້ນ +3 & ໜັງ +1 (ພົນທະນູ/ນາຍພານ)',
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
    summary: 'ເຮັດວຽກ/ປິ່ນປົວໄວ +35% & ຜົນຜະລິດ +25% (ສາຍຜະລິດ, ຊ່າງ & ໝໍຢາ)',
  },
  steel_tool: {
    id: 'steel_tool',
    nameLao: '🛠️ ເຄື່ອງມືເຫຼັກກ້າ',
    slot: 'hand',
    craftedAt: 'toolsmith',
    tier: 2,
    cost: { wood: 4, iron: 5, coal: 3 },
    craftSeconds: 30,
    summary: 'ເຮັດວຽກ/ປິ່ນປົວໄວ +70% & ຜົນຜະລິດ +50% (ສາຍຜະລິດ, ຊ່າງ & ໝໍຢາ)',
  },
  wooden_cart: {
    id: 'wooden_cart',
    nameLao: '🛒 ລໍ້ຍູ້ໄມ້',
    slot: 'hand',
    craftedAt: 'workshop',
    tier: 1,
    cost: { wood: 12 },
    craftSeconds: 24,
    summary: 'ຂົນວັດສະດຸກໍ່ສ້າງ 2× (16/ຖ້ຽວ), ຂົນໄມ້/ແຮ່ +50% (ແຮງງານ, ຊ່າງ, ຄົນເກັບແຮ່, ຄົນຕັດໄມ້)',
  },
  steel_cart: {
    id: 'steel_cart',
    nameLao: '🛒 ລໍ້ຍູ້ເຫຼັກກ້າ',
    slot: 'hand',
    craftedAt: 'toolsmith',
    tier: 2,
    cost: { wood: 10, iron: 4, coal: 2 },
    craftSeconds: 36,
    summary: 'ຂົນວັດສະດຸກໍ່ສ້າງ 3× (24/ຖ້ຽວ), ຂົນໄມ້/ແຮ່ +100%, ຍ່າງ +15%',
  },
};

export const EQUIPMENT_LIST: EquipmentConfig[] = Object.values(EQUIPMENT_CONFIG);

const CART_JOBS = new Set<JobType>([
  'laborer',
  'builder',
  'lumberjack',
  'mine_hauler',
]);

export const canEquipItem = (job: JobType, itemId: EquipmentId): boolean => {
  switch (itemId) {
    case 'leather_coat':
    case 'fur_coat':
      return true;
    case 'leather_pack':
      return !isFighter(job);
    case 'iron_armor':
    case 'steel_armor':
      return isFighter(job);
    case 'wooden_spear':
    case 'iron_sword':
    case 'steel_sword':
    case 'flame_sword':
      return job === 'soldier' || job === 'guard';
    case 'wooden_bow':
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
  if (v.equippedBody === 'leather_pack') return 0.75;
  return 1;
};

export const healingMultiplier = (v: VillagerEntity): number => {
  if (v.equippedBody === 'fur_coat') return 2.0;
  if (v.equippedBody === 'steel_armor') return 1.6;
  if (v.equippedBody === 'leather_coat' || v.equippedBody === 'iron_armor') return 1.5;
  if (v.equippedBody === 'leather_pack') return 1.15;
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
    case 'flame_sword':
      return 2.35;
    case 'steel_sword':
    case 'steel_bow':
      return 1.85;
    case 'iron_sword':
    case 'iron_bow':
    case 'steel_shield':
      return 1.4;
    case 'wooden_spear':
    case 'wooden_bow':
    case 'iron_shield':
      return 1.2;
    default:
      return 1;
  }
};

export const huntMeatBonus = (v: VillagerEntity): number => {
  if (v.equippedHand === 'steel_bow') return 3;
  if (v.equippedHand === 'iron_bow') return 2;
  if (v.equippedHand === 'wooden_bow') return 1;
  return 0;
};

export const huntHideBonus = (v: VillagerEntity): number =>
  v.equippedHand === 'steel_bow' ? 1 : 0;

export const workSpeedMultiplier = (v: VillagerEntity): number => {
  if (v.equippedHand === 'steel_tool') return 1.7;
  if (v.equippedHand === 'iron_tool') return 1.35;
  return 1;
};

export const hasCart = (v: VillagerEntity): boolean =>
  v.equippedHand === 'wooden_cart' || v.equippedHand === 'steel_cart';

export const haulLoadFor = (v: VillagerEntity): number => {
  let base = HAUL_LOAD;
  if (v.equippedHand === 'steel_cart') base = HAUL_LOAD * 3;
  else if (v.equippedHand === 'wooden_cart') base = HAUL_LOAD * 2;
  if (v.equippedBody === 'leather_pack') base += 3;
  // Active RPG Trait: Brawny (Beast of Burden) carries +2 extra per trip!
  if (v.trait === 'brawny') base += 2;
  return base;
};

export const gatherAmountMultiplier = (v: VillagerEntity): number => {
  let mult = 1.0;
  if (v.equippedHand === 'steel_cart') mult = 2.0;
  else if (v.equippedHand === 'wooden_cart') mult = 1.5;
  else if (v.equippedHand === 'steel_tool') mult = 1.5;
  else if (v.equippedHand === 'iron_tool') mult = 1.25;
  if (v.equippedBody === 'leather_pack') mult += 0.35;
  return mult;
};

export const cartMoveMultiplier = (v: VillagerEntity): number =>
  v.equippedHand === 'steel_cart' ? 1.15 : 1.0;

/** Priority score (0 = incompatible) used by one-click Auto-Equip to match each job to its best gear. */
export const gearScoreForJob = (job: JobType, itemId: EquipmentId): number => {
  if (!canEquipItem(job, itemId)) return 0;
  switch (itemId) {
    // Hand: Military & Hunting
    case 'flame_sword':
      return 100;
    case 'steel_sword':
      return 80;
    case 'iron_sword':
      return 55;
    case 'wooden_spear':
      return 30;
    case 'steel_shield':
      return job === 'shieldbearer' ? 85 : 75;
    case 'iron_shield':
      return job === 'shieldbearer' ? 55 : 50;
    case 'steel_bow':
      return 85;
    case 'iron_bow':
      return 55;
    case 'wooden_bow':
      return 30;
    // Hand: Haulers prefer Carts, Producers/Crafters/Healers prefer Tools
    case 'steel_cart':
      return job === 'mine_hauler' || job === 'laborer' ? 90 : 82;
    case 'wooden_cart':
      return job === 'mine_hauler' || job === 'laborer' ? 65 : 55;
    case 'steel_tool':
      return job === 'mine_hauler' || job === 'laborer' ? 50 : 85;
    case 'iron_tool':
      return job === 'mine_hauler' || job === 'laborer' ? 35 : 55;
    // Body: Fighters prefer Armor, Workers prefer Fur Coat > Leather Pack > Leather Coat
    case 'steel_armor':
      return 90;
    case 'iron_armor':
      return 70;
    case 'fur_coat':
      return isFighter(job) ? 55 : 75;
    case 'leather_pack':
      return job === 'tailor' || job === 'toolsmith' || job === 'healer' || job === 'hunter'
        ? 30
        : 60;
    case 'leather_coat':
      return isFighter(job) ? 35 : 45;
  }
};

export const bodyTunicColor = (v: VillagerEntity): string | undefined =>
  v.equippedBody ? EQUIPMENT_CONFIG[v.equippedBody]?.tunicColor : undefined;
