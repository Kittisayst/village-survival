import { BuildingConfig, BuildingEntity, BuildingType, Resources } from '../types/game.types';

/** Wood the villagers must bring before the first campfire can be built. */
export const CAMPFIRE_BUILD_WOOD = 20;

export const CAMPFIRE_UPGRADE_COST: Partial<Resources> = { wood: 60, stone: 30 };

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
        cost: { wood: 120, stone: 80 },
        description: 'ເພີ່ມຄວາມຈຸສາງເປັນ 1,000 ແລະ ປົດລັອກອາຄານຂັ້ນສູງ',
        storageBonus: 1000,
        housingCapacity: 6,
      },
      {
        level: 3,
        maxHp: 1500,
        cost: { wood: 250, stone: 200, iron: 50 },
        description: 'ປ້ອມສາງກາງລະດັບສູງສຸດ (ຄວາມຈຸ 2,000)',
        storageBonus: 2000,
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
    levels: [
      {
        level: 1,
        maxHp: 120,
        cost: { wood: 25 },
        description: 'ຜະລິດອາຫານໃນລະດູໃບໄມ້ປົ່ງ, ຮ້ອນ ແລະ ໃບໄມ້ຫຼົ່ນ',
        productionBonus: 1,
      },
      {
        level: 2,
        maxHp: 200,
        cost: { wood: 40, stone: 20 },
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
    levels: [
      {
        level: 1,
        maxHp: 160,
        cost: { wood: 35, stone: 10 },
        description: 'ຜ່າໄມ້ 1 ເປັນຟືນ 2 ແລະ ເກັບໄວ້ໄດ້ 50',
        productionBonus: 1,
      },
      {
        level: 2,
        maxHp: 280,
        cost: { wood: 60, stone: 35 },
        description: 'ເພີ່ມອັດຕາການຜະລິດຟືນ +40%',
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
    levels: [
      {
        level: 1,
        maxHp: 150,
        cost: { wood: 25 },
        description: 'ນາຍພານ 2 ຄົນ ລ່າກວາງມາເປັນອາຫານ ໄດ້ຕະຫຼອດປີ ແລະ ນອນທີ່ນີ້',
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
    levels: [
      {
        level: 1,
        maxHp: 200,
        cost: { wood: 40 },
        description: 'ຄົນຂຸດ 2 ຄົນ ຂຸດຫີນ ແລະ ແຮ່ເຫຼັກໃກ້ໆ ເຂົ້າສາງ',
      },
      {
        level: 2,
        maxHp: 320,
        cost: { wood: 60, stone: 30 },
        description: 'ຄົນຂຸດ 3 ຄົນ',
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
    levels: [
      {
        level: 1,
        maxHp: 160,
        cost: { wood: 30 },
        description: 'ຊ່າງຫຍິບ 1 ຄົນ ຕັດເສື້ອຈາກໜັງ 3: ທົນໜາວ, ເລືອດຟື້ນໄວ, ກັນການໂຈມຕີ',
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
        description: 'ປົດລັອກພົນທະນູ ແລະ ເພີ່ມພະລັງໂຈມຕີທະຫານ',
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
      },
    ],
  },
};

export const BUILDING_LIST: BuildingConfig[] = Object.values(BUILDINGS_CONFIG);
