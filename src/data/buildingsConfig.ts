import { BuildingConfig, BuildingEntity, BuildingType, Resources } from '../types/game.types';

/** Wood the villagers must bring before the first campfire can be built. */
export const CAMPFIRE_BUILD_WOOD = 20;

export const CAMPFIRE_UPGRADE_COST: Partial<Resources> = { wood: 60, stone: 30 };
export const CAMPFIRE_UPGRADE_REQUIRES: BuildingType[] = ['workshop', 'gear_store'];

/** The heart of the village: the campfire, or the Town Hall it grows into. */
export const isVillageCenter = (b: BuildingEntity): boolean =>
  b.type === 'campfire' || b.type === 'town_hall';

/** The village exists once its first campfire is lit. */
export const isFounded = (buildings: BuildingEntity[]): boolean =>
  buildings.some((b) => isVillageCenter(b) && b.isConstructed);

/** A site villagers should work on now, i.e. not paused by the player. */
export const isActiveSite = (b: BuildingEntity): boolean =>
  isBuildSite(b) && !b.constructionPaused;

/** Something builders still have to work on. */
export const isBuildSite = (b: BuildingEntity): boolean =>
  !b.isConstructed || b.hallProgress !== undefined;

/** Returns Lao names of required buildings/levels that are not yet constructed. */
export function missingBuildings(
  required: BuildingType[] | undefined,
  buildings: BuildingEntity[],
  requiredLevel?: Partial<Record<BuildingType, number>>
): string[] {
  const missing: string[] = [];
  for (const req of required ?? []) {
    if (!buildings.some((b) => b.type === req && b.isConstructed)) {
      missing.push(BUILDINGS_CONFIG[req].nameLao);
    }
  }
  if (requiredLevel) {
    for (const [reqType, minLvl] of Object.entries(requiredLevel) as [BuildingType, number][]) {
      if (!buildings.some((b) => b.type === reqType && b.isConstructed && b.level >= minLvl)) {
        missing.push(`${BUILDINGS_CONFIG[reqType].nameLao} Lv.${minLvl}`);
      }
    }
  }
  return missing;
}

/** General resource storage capacity (wood, hide, herb) from Campfire / Town Hall. */
export function generalStorageCapacity(buildings: BuildingEntity[]): number {
  const hall = buildings.find((b) => b.type === 'town_hall' && b.isConstructed);
  if (hall) {
    return (
      BUILDINGS_CONFIG.town_hall.levels.find((l) => l.level === hall.level)?.storageBonus ?? 500
    );
  }
  return 250;
}

/** Food storage capacity: general storage + Forager Hut bonuses (+50 Lv.1 / +100 Lv.2). */
export function foodStorageCapacity(buildings: BuildingEntity[]): number {
  const bonus = buildings
    .filter((b) => b.type === 'forager_hut' && b.isConstructed)
    .reduce((sum, b) => sum + (b.level >= 2 ? 100 : 50), 0);
  return generalStorageCapacity(buildings) + bonus;
}

export const BUILDINGS_CONFIG: Record<BuildingType, BuildingConfig> = {
  campfire: {
    type: 'campfire',
    nameLao: 'ກອງໄຟ',
    nameEn: 'Campfire',
    category: 'housing',
    size: [3, 3],
    color: '#ea580c',
    accentColor: '#78350f',
    height: 1.0,
    levels: [
      {
        level: 1,
        maxHp: 300,
        cost: {},
        description: 'ໃຈກາງໝູ່ບ້ານຊົ່ວຄາວ: ເກັບຊັບພະຍາກອນ ແລະ ໃຫ້ຄົນບໍ່ມີເຮືອນຜີງໄຟ',
      },
    ],
  },
  town_hall: {
    type: 'town_hall',
    nameLao: 'ສາງກາງໝູ່ບ້ານ',
    nameEn: 'Town Hall',
    category: 'housing',
    size: [3, 3],
    color: '#d97706',
    accentColor: '#92400e',
    height: 2.4,
    levels: [
      {
        level: 1,
        maxHp: 500,
        cost: { wood: 0, stone: 0 },
        description: 'ຈຸດໃຈກາງໝູ່ບ້ານ ແລະ ສາງເກັບຊັບພະຍາກອນຫຼັກ (ຄວາມຈຸ 500)',
        storageBonus: 500,
        housingCapacity: 4,
      },
      {
        level: 2,
        maxHp: 900,
        cost: { wood: 120, stone: 80, iron: 30 },
        description: 'ເພີ່ມຄວາມຈຸສາງເປັນ 900 ແລະ ປົດລັອກອາຄານຂັ້ນສູງ',
        storageBonus: 900,
        housingCapacity: 6,
      },
      {
        level: 3,
        maxHp: 1500,
        cost: { wood: 200, stone: 140, iron: 60, coal: 30 },
        description: 'ປ້ອມສາງກາງລະດັບສູງສຸດ (ຄວາມຈຸ 1,500)',
        requiresBuildings: ['coal_mine'],
        requiresLevel: { barracks: 2 },
        storageBonus: 1500,
        housingCapacity: 8,
      },
    ],
  },
  house: {
    type: 'house',
    nameLao: 'ເຮືອນພັກ',
    nameEn: 'House',
    category: 'housing',
    size: [2, 2],
    color: '#b45309',
    accentColor: '#78350f',
    height: 1.6,
    maxCount: 5,
    levels: [
      {
        level: 1,
        maxHp: 180,
        cost: { wood: 30 },
        description: 'ຢູ່ໄດ້ 2 ຄົນ ແລະ ໃຫ້ຄວາມອົບອຸ່ນໃນລະດູໜາວ',
        housingCapacity: 2,
      },
      {
        level: 2,
        maxHp: 320,
        cost: { wood: 45, stone: 25 },
        description: 'ຢູ່ໄດ້ 4 ຄົນ, ປະຢັດຟືນ 20%',
        housingCapacity: 4,
        firewoodSaving: 0.2,
      },
      {
        level: 3,
        maxHp: 500,
        cost: { wood: 70, stone: 60 },
        description: 'ຮອງຮັບຊາວບ້ານ 6 ຄົນ, ປະຢັດຟືນ 40%',
        requiresBuildings: ['town_hall'],
        housingCapacity: 6,
        firewoodSaving: 0.4,
      },
    ],
  },
  farm: {
    type: 'farm',
    nameLao: 'ໄຮ່ນາ',
    nameEn: 'Farm',
    category: 'economy',
    size: [3, 3],
    color: '#65a30d',
    accentColor: '#3f6212',
    height: 0.35,
    maxCount: 3,
    requiresBuildings: ['forager_hut'],
    levels: [
      {
        level: 1,
        maxHp: 120,
        cost: { wood: 40, stone: 15 },
        description: 'ຜະລິດອາຫານໃນລະດູໃບໄມ້ປົ່ງ, ຮ້ອນ ແລະ ໃບໄມ້ຫຼົ່ນ',
        productionBonus: 1,
      },
      {
        level: 2,
        maxHp: 200,
        cost: { wood: 60, stone: 30 },
        description: 'ເພີ່ມຜົນຜະລິດອາຫານ +30%',
        productionBonus: 1.3,
      },
    ],
  },
  woodcutter: {
    type: 'woodcutter',
    nameLao: 'ໂຮງຕັດຟືນ',
    nameEn: 'Woodcutter Hut',
    category: 'economy',
    size: [2, 2],
    color: '#854d0e',
    accentColor: '#422006',
    height: 1.5,
    maxCount: 2,
    levels: [
      {
        level: 1,
        maxHp: 160,
        cost: { wood: 35, stone: 10 },
        description: 'ຈຸດສົ່ງໄມ້, ຜ່າໄມ້ 1 ເປັນຟືນ 2 ແລະ ເກັບໄວ້ໄດ້ 50',
        productionBonus: 1,
      },
      {
        level: 2,
        maxHp: 280,
        cost: { wood: 60, stone: 35 },
        description: 'ເພີ່ມອັດຕາການຜະລິດຟືນ +40% ແລະ ເກັບໄດ້ 100',
        productionBonus: 1.4,
      },
    ],
  },
  forager_hut: {
    type: 'forager_hut',
    nameLao: 'ໂຮງເກັບຂອງປ່າ',
    nameEn: 'Forager Hut',
    category: 'economy',
    size: [2, 2],
    color: '#4d7c0f',
    accentColor: '#365314',
    height: 1.35,
    maxCount: 2,
    levels: [
      {
        level: 1,
        maxHp: 130,
        cost: { wood: 15 },
        description: 'ຄົນເກັບຂອງປ່າ 2 ຄົນ, ຈຸດສົ່ງອາຫານ (+50 ຄວາມຈຸອາຫານ)',
        productionBonus: 1,
      },
      {
        level: 2,
        maxHp: 220,
        cost: { wood: 30, stone: 15 },
        description: 'ຄົນເກັບຂອງປ່າ 3 ຄົນ, +50% ຜົນຜະລິດ (+100 ຄວາມຈຸອາຫານ)',
        productionBonus: 1.5,
      },
    ],
  },
  hunting_lodge: {
    type: 'hunting_lodge',
    nameLao: 'ໂຮງລ່າສັດ',
    nameEn: 'Hunting Lodge',
    category: 'economy',
    size: [2, 2],
    color: '#7a5a34',
    accentColor: '#5d4426',
    height: 1.4,
    maxCount: 2,
    levels: [
      {
        level: 1,
        maxHp: 150,
        cost: { wood: 25 },
        description: 'ນາຍພານ 2 ຄົນ ລ່າກວາງເອົາຊີ້ນ+ໜັງ ໄດ້ຕະຫຼອດປີ, ນອນທີ່ນີ້ ແລະ ປົດລັອກການເກັບໜັງສັດຮ້າຍ',
        productionBonus: 1,
      },
      {
        level: 2,
        maxHp: 250,
        cost: { wood: 40, stone: 20 },
        description: 'ນາຍພານ 3 ຄົນ ແລະ ໄດ້ຊີ້ນເພີ່ມ 30%',
        productionBonus: 1.3,
      },
    ],
  },
  workshop: {
    type: 'workshop',
    nameLao: 'ໂຮງຊ່າງ',
    nameEn: 'Workshop',
    category: 'economy',
    size: [2, 2],
    color: '#d9a21b',
    accentColor: '#b8860b',
    height: 1.4,
    maxCount: 1,
    levels: [
      {
        level: 1,
        maxHp: 180,
        cost: { wood: 30 },
        description: 'ຊ່າງກໍ່ສ້າງ 2 ຄົນ ສ້າງ ແລະ ສ້ອມແປງອາຄານທົ່ວໝູ່ບ້ານ',
      },
      {
        level: 2,
        maxHp: 300,
        cost: { wood: 45, stone: 25 },
        description: 'ຊ່າງກໍ່ສ້າງ 3 ຄົນ',
      },
    ],
  },
  quarry: {
    type: 'quarry',
    nameLao: 'ໂຮງຂຸດຫີນ',
    nameEn: 'Quarry',
    category: 'economy',
    size: [2, 2],
    color: '#6f7782',
    accentColor: '#4d5662',
    height: 1.4,
    maxCount: 2,
    requiresBuildings: ['gear_store'],
    levels: [
      {
        level: 1,
        maxHp: 200,
        cost: { wood: 40 },
        description: 'ຕ້ອງວາງໃກ້ແຫຼ່ງຫີນໃຫຍ່ • ຄົນຂຸດ 2 ຄົນ ຂຸດຫີນເຂົ້າສາງເກັບເຄື່ອງ',
      },
      {
        level: 2,
        maxHp: 320,
        cost: { wood: 60, stone: 30 },
        description: 'ຄົນຂຸດ 3 ຄົນ',
      },
    ],
  },
  iron_mine: {
    type: 'iron_mine',
    nameLao: 'ເໝືອງເຫຼັກ',
    nameEn: 'Iron Mine',
    category: 'economy',
    size: [2, 2],
    color: '#475569',
    accentColor: '#38bdf8',
    height: 1.6,
    maxCount: 2,
    requiresBuildings: ['gear_store'],
    levels: [
      {
        level: 1,
        maxHp: 220,
        cost: { wood: 40, stone: 15 },
        description: 'ຕ້ອງວາງໃກ້ແຫຼ່ງແຮ່ເຫຼັກ • ຄົນຂຸດ 2 ຄົນ ຂຸດແຮ່ເຫຼັກເຂົ້າສາງເກັບເຄື່ອງ',
      },
      {
        level: 2,
        maxHp: 340,
        cost: { wood: 60, stone: 35 },
        description: 'ຄົນຂຸດ 3 ຄົນ',
      },
    ],
  },
  coal_mine: {
    type: 'coal_mine',
    nameLao: 'ເໝືອງຖ່ານຫີນ',
    nameEn: 'Coal Mine',
    category: 'economy',
    size: [2, 2],
    color: '#1e293b',
    accentColor: '#f97316',
    height: 1.7,
    maxCount: 2,
    requiresBuildings: ['town_hall', 'gear_store'],
    levels: [
      {
        level: 1,
        maxHp: 240,
        cost: { wood: 45, stone: 25, iron: 10 },
        description: 'ຕ້ອງວາງໃກ້ແຫຼ່ງຖ່ານຫີນ • ຄົນຂຸດ 2 ຄົນ ຂຸດຖ່ານຫີນ (ຫຼອມເຫຼັກກ້າ & ເຊື້ອໄຟໜາວ)',
      },
      {
        level: 2,
        maxHp: 380,
        cost: { wood: 65, stone: 40, iron: 20 },
        description: 'ຄົນຂຸດ 3 ຄົນ',
      },
    ],
  },
  apothecary: {
    type: 'apothecary',
    nameLao: 'ໂຮງຢາສະໝຸນໄພ',
    nameEn: 'Apothecary',
    category: 'economy',
    size: [2, 2],
    color: '#0f766e',
    accentColor: '#34d399',
    height: 1.5,
    maxCount: 1,
    requiresBuildings: ['forager_hut'],
    levels: [
      {
        level: 1,
        maxHp: 170,
        cost: { wood: 30, stone: 10 },
        description: 'ໝໍຢາ 1 ຄົນ ປິ່ນປົວຊາວບ້ານບາດເຈັບດ້ວຍ 🌿 ສະໝຸນໄພ (+50 HP)',
        productionBonus: 1,
      },
      {
        level: 2,
        maxHp: 280,
        cost: { wood: 50, stone: 25 },
        description: 'ໝໍຢາ 2 ຄົນ ປິ່ນປົວໄວຂຶ້ນ +40% (+75 HP ຕໍ່ສະໝຸນໄພ 1)',
        requiresBuildings: ['town_hall'],
        productionBonus: 1.4,
      },
    ],
  },
  gear_store: {
    type: 'gear_store',
    nameLao: 'ສາງເກັບເຄື່ອງ',
    nameEn: 'Gear Store',
    category: 'economy',
    size: [3, 2],
    color: '#92400e',
    accentColor: '#78350f',
    height: 1.85,
    maxCount: 2,
    levels: [
      {
        level: 1,
        maxHp: 200,
        cost: { wood: 25, stone: 10 },
        description: 'ເກັບອຸປະກອນ (20) ແລະ ຫີນ/ເຫຼັກ/ແຮ່ທາດ (100) — ຕ້ອງສ້າງກ່ອນໂຮງຂຸດຫີນ, ໂຮງຫຍິບ ແລະ ໂຮງສ້າງເຄື່ອງມື',
      },
      {
        level: 2,
        maxHp: 350,
        cost: { wood: 45, stone: 30 },
        description: 'ເພີ່ມຄວາມຈຸອຸປະກອນເປັນ 45 ຊິ້ນ ແລະ ຫີນ/ເຫຼັກ/ແຮ່ທາດ 250',
      },
    ],
  },
  tailor: {
    type: 'tailor',
    nameLao: 'ໂຮງຫຍິບ',
    nameEn: 'Tailor',
    category: 'economy',
    size: [2, 2],
    color: '#4f7a4a',
    accentColor: '#3b5c37',
    height: 1.4,
    maxCount: 1,
    requiresBuildings: ['gear_store', 'hunting_lodge'],
    levels: [
      {
        level: 1,
        maxHp: 160,
        cost: { wood: 30 },
        description: 'ຊ່າງຫຍິບ 1 ຄົນ ຕັດເສື້ອໜັງຕາມຄິວເຂົ້າສາງເກັບເຄື່ອງ (ໃຊ້ໜັງ 3)',
      },
      {
        level: 2,
        maxHp: 260,
        cost: { wood: 45, stone: 20 },
        description: 'ຊ່າງຫຍິບ 2 ຄົນ ແລະ ປົດລັອກເສື້ອຂົນສັດໜາ',
        requiresBuildings: ['town_hall'],
        productionBonus: 1.25,
      },
    ],
  },
  toolsmith: {
    type: 'toolsmith',
    nameLao: 'ໂຮງສ້າງເຄື່ອງມື',
    nameEn: 'Toolsmith',
    category: 'economy',
    size: [2, 2],
    color: '#52525b',
    accentColor: '#3f3f46',
    height: 1.55,
    maxCount: 1,
    requiresBuildings: ['gear_store', 'iron_mine'],
    levels: [
      {
        level: 1,
        maxHp: 200,
        cost: { wood: 35, stone: 20 },
        description: 'ຊ່າງເຄື່ອງມື 1 ຄົນ ຜະລິດຊຸດເກາະ, ອາວຸດ ແລະ ເຄື່ອງມືເຫຼັກເຂົ້າສາງເກັບເຄື່ອງ',
        productionBonus: 1,
      },
      {
        level: 2,
        maxHp: 320,
        cost: { wood: 55, stone: 35, iron: 15 },
        description: 'ຊ່າງເຄື່ອງມື 2 ຄົນ, ຜະລິດໄວຂຶ້ນ +30% ແລະ ປົດລັອກອຸປະກອນເຫຼັກກ້າ',
        requiresBuildings: ['town_hall', 'coal_mine'],
        productionBonus: 1.3,
      },
    ],
  },
  barracks: {
    type: 'barracks',
    nameLao: 'ຄ້າຍທະຫານ',
    nameEn: 'Barracks',
    category: 'defense',
    size: [3, 2],
    color: '#475569',
    accentColor: '#1e293b',
    height: 1.9,
    maxCount: 2,
    requiresBuildings: ['gear_store'],
    levels: [
      {
        level: 1,
        maxHp: 350,
        cost: { wood: 60, stone: 40 },
        description: 'ຝຶກຊາວບ້ານໃຫ້ເປັນທະຫານປ້ອງກັນໝູ່ບ້ານ',
      },
      {
        level: 2,
        maxHp: 600,
        cost: { wood: 100, stone: 90, iron: 25 },
        description: 'ປົດລັອກທະຫານໂລ່ & ພົນທະນູ ແລະ ເພີ່ມພະລັງໂຈມຕີທະຫານ',
        requiresBuildings: ['town_hall'],
      },
    ],
  },
  watchtower: {
    type: 'watchtower',
    nameLao: 'ຫໍຄອຍຍິງທະນູ',
    nameEn: 'Watchtower',
    category: 'defense',
    size: [1, 1],
    color: '#64748b',
    accentColor: '#334155',
    height: 3.4,
    maxCount: 6,
    requiresBuildings: ['barracks'],
    levels: [
      {
        level: 1,
        maxHp: 240,
        cost: { wood: 40, stone: 20 },
        description: 'ຍິງທະນູໂຈມຕີສັດປ່າ ແລະ ໂຈນປ່າອັດຕະໂນມັດ (ໄລຍະ 9 ຊ່ອງ, ດາເມຈ 16)',
        attackDamage: 16,
        attackRange: 9,
      },
      {
        level: 2,
        maxHp: 420,
        cost: { wood: 60, stone: 60, iron: 15 },
        description: 'ເພີ່ມໄລຍະຍິງເປັນ 12 ຊ່ອງ ແລະ ຄວາມແຮງ 28',
        requiresBuildings: ['town_hall'],
        attackDamage: 28,
        attackRange: 12,
      },
    ],
  },
  wall: {
    type: 'wall',
    nameLao: 'ກຳແພງກັ້ນ',
    nameEn: 'Wall',
    category: 'defense',
    size: [1, 1],
    color: '#78716c',
    accentColor: '#44403c',
    height: 1.3,
    maxCount: 60,
    levels: [
      {
        level: 1,
        maxHp: 250,
        cost: { wood: 10 },
        description: 'ຮົ້ວໄມ້ກັ້ນທາງສັດປ່າ ແລະ ໂຈນປ່າ',
      },
      {
        level: 2,
        maxHp: 750,
        cost: { stone: 20 },
        description: 'ກຳແພງຫີນແຂງແກ່ນ ທົນທານຂຶ້ນ 3 ເທົ່າ',
        requiresBuildings: ['town_hall'],
      },
    ],
  },
};

export const BUILDING_LIST: BuildingConfig[] = Object.values(BUILDINGS_CONFIG);
