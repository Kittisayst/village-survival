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
    // Skip duplicate plain name when requiredLevel already enforces a higher level of the same building
    if (requiredLevel && requiredLevel[req] !== undefined) continue;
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

/** General wood storage capacity from Campfire (100) / Town Hall (250 / 500 / 900). */
export function generalStorageCapacity(buildings: BuildingEntity[]): number {
  const hall = buildings.find((b) => b.type === 'town_hall' && b.isConstructed);
  if (hall) {
    return (
      BUILDINGS_CONFIG.town_hall.levels.find((l) => l.level === hall.level)?.storageBonus ?? 250
    );
  }
  return 100;
}

/** Food storage capacity: Town Hall / Campfire base + food buildings (+40 Lv.1 / +80 Lv.2). */
export function foodStorageCapacity(buildings: BuildingEntity[]): number {
  const hall = buildings.find((b) => b.type === 'town_hall' && b.isConstructed);
  const base = hall ? ([200, 450, 800][hall.level - 1] ?? 200) : 80;
  const bonus = buildings
    .filter(
      (b) =>
        b.isConstructed &&
        (b.type === 'forager_hut' ||
          b.type === 'hunting_lodge' ||
          b.type === 'farm' ||
          b.type === 'fishing_hut')
    )
    .reduce((sum, b) => sum + (b.level >= 2 ? 80 : 40), 0);
  return base + bonus;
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
        description: 'ສາງກາງໝູ່ບ້ານ: ໄມ້ 250, ອາຫານ 200, ໜັງ 60, ສະໝຸນໄພ 50',
        storageBonus: 250,
        housingCapacity: 4,
      },
      {
        level: 2,
        maxHp: 900,
        cost: { wood: 120, stone: 80, iron: 30 },
        description: 'ຂະຫຍາຍສາງ: ໄມ້ 500, ອາຫານ 450, ໜັງ 120, ສະໝຸນໄພ 100 ແລະ ປົດລັອກອາຄານຂັ້ນສູງ',
        storageBonus: 500,
        housingCapacity: 6,
      },
      {
        level: 3,
        maxHp: 1500,
        cost: { wood: 200, stone: 120, iron: 60, coal: 30 },
        description: 'ປ້ອມສາງກາງສູງສຸດ: ໄມ້ 900, ອາຫານ 800, ໜັງ 200, ສະໝຸນໄພ 180',
        requiresBuildings: ['coal_mine'],
        requiresLevel: { barracks: 2 },
        storageBonus: 900,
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
        description: 'ເພີ່ມຜົນຜະລິດອາຫານ +35% (ແຫຼ່ງອາຫານຫຼັກ 3 ລະດູ)',
        productionBonus: 1.35,
      },
    ],
  },
  fishing_hut: {
    type: 'fishing_hut',
    nameLao: 'ໂຮງຫາປາ',
    nameEn: 'Fishing Hut',
    category: 'economy',
    size: [2, 2],
    color: '#0e7490',
    accentColor: '#06b6d4',
    height: 1.45,
    maxCount: 2,
    levels: [
      {
        level: 1,
        maxHp: 150,
        cost: { wood: 25 },
        description: 'ວາງຕິດແຄມແມ່ນ້ຳ (ໃຕ້ ຫຼື ແມ່ນ້ຳກາງ) • ຄົນຫາປາ 2 ຄົນ ຫາປາໄດ້ຕະຫຼອດປີ (+40 ຄວາມຈຸອາຫານ)',
        productionBonus: 1,
      },
      {
        level: 2,
        maxHp: 260,
        cost: { wood: 45, stone: 20 },
        description: 'ຄົນຫາປາ 3 ຄົນ, ຈັບປາໄວຂຶ້ນ +40% (+80 ຄວາມຈຸອາຫານ)',
        productionBonus: 1.4,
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
        description: 'ຈຸດສົ່ງໄມ້ (+50), ຜ່າໄມ້ 1 ເປັນຟືນ 2 (+60 ຄວາມຈຸຟືນ)',
        productionBonus: 1,
      },
      {
        level: 2,
        maxHp: 280,
        cost: { wood: 60, stone: 35 },
        description: 'ຜະລິດຟືນ +40%, ປູກຕົ້ນກ້າທົດແທນອັດຕະໂນມັດ (+100 ໄມ້, +120 ຟືນ)',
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
        description: 'ຄົນເກັບຂອງປ່າ 2 ຄົນ, ຈຸດສົ່ງອາຫານ & ສະໝຸນໄພ (+40 ຄວາມຈຸອາຫານ)',
        productionBonus: 1,
      },
      {
        level: 2,
        maxHp: 220,
        cost: { wood: 30, stone: 15 },
        description: 'ຄົນເກັບຂອງປ່າ 3 ຄົນ, +40% ຜົນຜະລິດ (+80 ຄວາມຈຸອາຫານ)',
        productionBonus: 1.4,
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
        description: 'ຊ່າງກໍ່ສ້າງ 2 ຄົນ (ສ້າງ/ສ້ອມໄວ 2×) + ຜະລິດ ລໍ້ຍູ້ໄມ້, ຫອກໄມ້, ທະນູໄມ້',
      },
      {
        level: 2,
        maxHp: 300,
        cost: { wood: 45, stone: 25 },
        description: 'ຊ່າງກໍ່ສ້າງ 3 ຄົນ + ຜະລິດສາຍໄມ້ໄວຂຶ້ນ +25%',
        productionBonus: 1.25,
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
        description: 'ຕ້ອງວາງໃກ້ແຫຼ່ງຫີນໃຫຍ່ • ຄົນຂຸດ 2 + ຄົນເກັບ 1 (ກອງຫີນໄດ້ 40)',
      },
      {
        level: 2,
        maxHp: 320,
        cost: { wood: 60, stone: 30 },
        description: 'ຄົນຂຸດ 3 + ຄົນເກັບ 2 (ກອງຫີນໄດ້ 80)',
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
    maxCount: 1,
    requiresBuildings: ['gear_store'],
    levels: [
      {
        level: 1,
        maxHp: 220,
        cost: { wood: 40, stone: 15 },
        description: 'ຕ້ອງວາງໃກ້ແຫຼ່ງແຮ່ເຫຼັກ • ຄົນຂຸດ 2 + ຄົນເກັບ 1 (ກອງແຮ່ໄດ້ 40)',
      },
      {
        level: 2,
        maxHp: 340,
        cost: { wood: 60, stone: 35 },
        description: 'ຄົນຂຸດ 3 + ຄົນເກັບ 2 (ກອງແຮ່ໄດ້ 80)',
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
    maxCount: 1,
    requiresBuildings: ['town_hall', 'gear_store'],
    levels: [
      {
        level: 1,
        maxHp: 240,
        cost: { wood: 45, stone: 25, iron: 10 },
        description: 'ຕ້ອງວາງໃກ້ແຫຼ່ງຖ່ານຫີນ • ຄົນຂຸດ 2 + ຄົນເກັບ 1 (ກອງຖ່ານຫີນໄດ້ 40)',
      },
      {
        level: 2,
        maxHp: 380,
        cost: { wood: 65, stone: 40, iron: 20 },
        description: 'ຄົນຂຸດ 3 + ຄົນເກັບ 2 (ກອງຖ່ານຫີນໄດ້ 80)',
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
        description: 'ໝໍຢາ 1 ຄົນ ປິ່ນປົວບາດເຈັບ (+50 HP) ແລະ ແກ້ ☠️ ພິດ / 🥶 ໄຂ້ໜາວ ດ້ວຍ 🌿 ສະໝຸນໄພ',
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
    nameLao: 'ສາງເກັບຂອງ',
    nameEn: 'Warehouse',
    category: 'economy',
    size: [3, 2],
    color: '#92400e',
    accentColor: '#78350f',
    height: 1.85,
    maxCount: 3,
    levels: [
      {
        level: 1,
        maxHp: 200,
        cost: { wood: 25, stone: 10 },
        description: 'ສາງຍ່ອຍຮັບສົ່ງທຸກຊັບພະຍາກອນ (ວາງ Map 1/2 ໄດ້): ແຮ່ທາດ +120, ອຸປະກອນ +20, ໄມ້/ອາຫານ +50',
      },
      {
        level: 2,
        maxHp: 350,
        cost: { wood: 45, stone: 30 },
        description: 'ຂະຫຍາຍສາງຍ່ອຍ: ແຮ່ທາດ +260, ອຸປະກອນ +45, ໄມ້/ອາຫານ +100',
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
        description: 'ຊ່າງຫຍິບ 1 ຄົນ ຕັດເສື້ອໜັງ & ຖົງຂົນຂອງໜັງເຂົ້າສາງເກັບຂອງ (+25 ຄວາມຈຸໜັງ)',
      },
      {
        level: 2,
        maxHp: 260,
        cost: { wood: 45, stone: 20 },
        description: 'ຊ່າງຫຍິບ 2 ຄົນ, ຕັດໄວ +25% & ປົດລັອກເສື້ອຂົນສັດໜາ (+50 ຄວາມຈຸໜັງ)',
        requiresBuildings: ['town_hall'],
        productionBonus: 1.25,
      },
    ],
  },
  toolsmith: {
    type: 'toolsmith',
    nameLao: 'ໂຮງຕີເຫຼັກ',
    nameEn: 'Blacksmith',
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
        description: 'ຊ່າງຕີເຫຼັກ 1 ຄົນ ຕີອາວຸດເຫຼັກ, ໂລ່, ເກາະ ແລະ ເຄື່ອງມືເຫຼັກເຂົ້າສາງ',
        productionBonus: 1,
      },
      {
        level: 2,
        maxHp: 320,
        cost: { wood: 55, stone: 35, iron: 15 },
        description: 'ຊ່າງຕີເຫຼັກ 2 ຄົນ (+30% ໄວຂຶ້ນ) ປົດລັອກອາວຸດ/ເກາະ/ເຄື່ອງມື & ລໍ້ຍູ້ເຫຼັກກ້າ',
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
        description: 'ຝຶກທະຫານດາບ (3) & ພົນທະນູ (2) ເພື່ອປ້ອງກັນໝູ່ບ້ານ ແລະ ປະຈຳຫໍຄອຍ',
      },
      {
        level: 2,
        maxHp: 600,
        cost: { wood: 100, stone: 90, iron: 25 },
        description: 'ປົດລັອກທະຫານໂລ່ (2), ເພີ່ມຊ່ອງທະຫານ & ຝຶກ XP ອັດຕະໂນມັດໃຫ້ທະຫານທີ່ວ່າງ',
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
        description: 'ຕ້ອງໃສ່ທະຫານທະນູປະຈຳ 1 ຄົນ (ໄລຍະ 9 ຊ່ອງ, +4 ດາເມຈ, ປອດໄພຈາກການຕີໃກ້)',
        attackDamage: 4,
        attackRange: 9,
      },
      {
        level: 2,
        maxHp: 420,
        cost: { wood: 60, stone: 60, iron: 15 },
        description: 'ຮັບທະຫານທະນູໄດ້ 2 ຄົນ, ເພີ່ມໄລຍະຍິງ 12 ຊ່ອງ ແລະ +10 ດາເມຈ',
        requiresBuildings: ['town_hall'],
        attackDamage: 10,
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
  gate: {
    type: 'gate',
    nameLao: 'ປະຕູກຳແພງ',
    nameEn: 'Gate',
    category: 'defense',
    size: [1, 1],
    color: '#92400e',
    accentColor: '#451a03',
    height: 1.7,
    maxCount: 12,
    levels: [
      {
        level: 1,
        maxHp: 220,
        cost: { wood: 18 },
        description: 'ປະຕູໄມ້ສຳລັບກຳແພງ ຊາວບ້ານຍ່າງຜ່ານໄດ້ ແຕ່ກັ້ນສັດຮ້າຍ ແລະ ໂຈນປ່າ',
      },
      {
        level: 2,
        maxHp: 620,
        cost: { stone: 24, iron: 6 },
        description: 'ປະຕູຫີນເສີມເຫຼັກແຂງແກ່ນ ກັ້ນສັດຕູໄດ້ດົນຂຶ້ນ',
        requiresBuildings: ['town_hall'],
      },
    ],
  },
  pier: {
    type: 'pier',
    nameLao: 'ທ່າເຮືອ',
    nameEn: 'River Pier',
    category: 'economy',
    size: [2, 2],
    color: '#92400e',
    accentColor: '#f59e0b',
    height: 2.0,
    maxCount: 1,
    requiresBuildings: ['gear_store'],
    levels: [
      {
        level: 1,
        maxHp: 220,
        cost: { wood: 45, stone: 15 },
        description: 'ວາງລຽບແຄມແມ່ນ້ຳທິດໃຕ້ — ຮັບເຮືອພໍ່ຄ້າແລກປ່ຽນ (ທຸກ 3 ມື້) & ⛵ ສົ່ງທີມອອກສຳຫຼວດທາງເຮືອ',
      },
      {
        level: 2,
        maxHp: 380,
        cost: { wood: 65, stone: 40, iron: 10 },
        description: 'ທ່າເຮືອຫີນມີສາລາຕະຫຼາດ: ເຮືອພໍ່ຄ້າມາໄວຂຶ້ນ (ທຸກ 2 ມື້, 6 ລາຍການ + ເຫຼັກກ້າ) & ⛵ ອອກສຳຫຼວດທາງເຮືອ',
        requiresBuildings: ['town_hall'],
      },
    ],
  },
  bridge: {
    type: 'bridge',
    nameLao: 'ຂົວ',
    nameEn: 'Bridge',
    category: 'economy',
    size: [1, 1],
    color: '#a16207',
    accentColor: '#78716c',
    height: 0.45,
    maxCount: 48,
    levels: [
      {
        level: 1,
        maxHp: 300,
        cost: { wood: 6 },
        description: 'ຂົວໄມ້ (1×1 ຕໍ່ຊ່ອງນ້ຳ) — ວາງຕິດຝັ່ງ ຫຼື ຕິດກັບຊ່ອງຂົວເພື່ອຂ້າມແມ່ນ້ຳ (1.0× ຄວາມໄວຍ່າງ)',
      },
      {
        level: 2,
        maxHp: 750,
        cost: { stone: 6, wood: 2 },
        description: 'ຂົວຫີນແຂງແກ່ນ — ເພີ່ມຄວາມໄວຍ່າງຂ້າມນ້ຳ +35% ຊ່ວຍຂົນແຮ່ຈາກອີກຝັ່ງໄດ້ໄວຂຶ້ນ',
        requiresBuildings: ['town_hall'],
      },
    ],
  },
  ancient_altar: {
    type: 'ancient_altar',
    nameLao: 'ທາດສັກສິດບູຮານ',
    nameEn: 'Sacred Monument',
    category: 'defense',
    size: [3, 3],
    color: '#d97706',
    accentColor: '#fde047',
    height: 3.4,
    maxCount: 1,
    requiresBuildings: ['town_hall'],
    levels: [
      {
        level: 1,
        maxHp: 900,
        cost: { stone: 70, iron: 25, coal: 15 },
        requiresLevel: { town_hall: 2 },
        description:
          'ທາດທອງຄຳສັກສິດ (3×3) — ບັນຈຸ 💎 ຫີນສັກສິດ 3 ກ້ອນ ເພື່ອຈູດແສງທ້າທາຍບອສສຸດທ້າຍ ແລະ ຄວ້າໄຊຊະນະ!',
      },
    ],
  },
};

export const BUILDING_LIST: BuildingConfig[] = Object.values(BUILDINGS_CONFIG);
