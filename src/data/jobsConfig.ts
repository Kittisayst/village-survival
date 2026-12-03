import { JobType, ResourceType } from '../types/game.types';

export interface JobConfig {
  job: JobType;
  nameLao: string;
  nameEn: string;
  color: string;
  description: string;
  moveSpeed: number; // World units per second
  workDuration: number; // Seconds per work cycle
  harvestAmount: number;
  primaryResource?: ResourceType;
  attackDamage?: number;
  attackRange?: number;
  requiresBarracksLevel?: number;
}

export const JOBS_CONFIG: Record<JobType, JobConfig> = {
  laborer: {
    job: 'laborer',
    nameLao: 'ແຮງງານທົ່ວໄປ',
    nameEn: 'Laborer',
    color: '#38bdf8',
    description: 'ເກັບໝາກໄມ້ປ່າ, ຕັດໄມ້ ຫຼື ຂຸດຫີນຊ່ວຍໝູ່ບ້ານ',
    moveSpeed: 3.2,
    workDuration: 2.5,
    harvestAmount: 10,
    primaryResource: 'food',
    attackDamage: 5,
    attackRange: 1.2,
  },
  builder: {
    job: 'builder',
    nameLao: 'ຊ່າງກໍ່ສ້າງ',
    nameEn: 'Builder',
    color: '#f59e0b',
    description: 'ກໍ່ສ້າງອາຄານໃໝ່ໃຫ້ສຳເລັດ ແລະ ສ້ອມແປງອາຄານທີ່ເສຍຫາຍຈາກສັດຕູ',
    moveSpeed: 3.5,
    workDuration: 1.0,
    harvestAmount: 25,
    attackDamage: 6,
    attackRange: 1.2,
  },
  lumberjack: {
    job: 'lumberjack',
    nameLao: 'ຄົນຕັດໄມ້ / ຕັດຟືນ',
    nameEn: 'Lumberjack',
    color: '#16a34a',
    description: 'ຕັດຕົ້ນໄມ້ໃນປ່າ ແລະ ຜະລິດຟືນຢູ່ໂຮງຕັດຟືນ',
    moveSpeed: 3.3,
    workDuration: 2.2,
    harvestAmount: 15,
    primaryResource: 'wood',
    attackDamage: 8,
    attackRange: 1.2,
  },
  farmer: {
    job: 'farmer',
    nameLao: 'ຊາວນາ',
    nameEn: 'Farmer',
    color: '#84cc16',
    description: 'ປູກຝັງ ແລະ ເກັບກ່ຽວອາຫານຈາກໄຮ່ນາ (ຫຼື ເກັບໝາກໄມ້ປ່າ)',
    moveSpeed: 3.1,
    workDuration: 2.5,
    harvestAmount: 2,
    primaryResource: 'food',
    attackDamage: 5,
    attackRange: 1.2,
  },
  miner: {
    job: 'miner',
    nameLao: 'ຄົນຂຸດຫີນ / ແຮ່',
    nameEn: 'Miner',
    color: '#a855f7',
    description: 'ຂຸດກ້ອນຫີນ ແລະ ແຮ່ເຫຼັກເຂົ້າສາງກາງ',
    moveSpeed: 3.0,
    workDuration: 2.6,
    harvestAmount: 14,
    primaryResource: 'stone',
    attackDamage: 7,
    attackRange: 1.2,
  },
  forager: {
    job: 'forager',
    nameLao: 'ຄົນເກັບຂອງປ່າ',
    nameEn: 'Forager',
    color: '#22c55e',
    description: 'ເກັບເບີຣີ ແລະ ຂອງປ່າໄດ້ໄວ ແລະ ຫຼາຍກວ່າແຮງງານທົ່ວໄປ (ຈ້າງຜ່ານໂຮງເກັບຂອງປ່າ)',
    moveSpeed: 3.3,
    workDuration: 8,
    harvestAmount: 2,
    primaryResource: 'food',
    attackDamage: 5,
    attackRange: 1.2,
  },
  hunter: {
    job: 'hunter',
    nameLao: 'ນາຍພານ',
    nameEn: 'Hunter',
    color: '#14b8a6',
    description: 'ລ່າກວາງມາເປັນອາຫານ (ຈ້າງຜ່ານໂຮງລ່າສັດ)',
    moveSpeed: 3.4,
    workDuration: 1.5,
    harvestAmount: 25,
    primaryResource: 'food',
    attackDamage: 8,
    attackRange: 1.2,
  },
  guard: {
    job: 'guard',
    nameLao: 'ຍາມ',
    nameEn: 'Guard',
    color: '#f97316',
    description: 'ຖືຄົບໄຟລາດຕະເວນໝູ່ບ້ານຕອນກາງຄືນ ແລະ ນອນຕອນກາງເວັນ (ຈ້າງທີ່ກອງໄຟ)',
    moveSpeed: 3.4,
    workDuration: 1.0,
    harvestAmount: 0,
    attackDamage: 14,
    attackRange: 1.5,
  },
  tailor: {
    job: 'tailor',
    nameLao: 'ຊ່າງຫຍິບ',
    nameEn: 'Tailor',
    color: '#a855f7',
    description: 'ຕັດເສື້ອໜັງຕາມຄິວເຂົ້າສາງເກັບເຄື່ອງ (ເຮັດວຽກຢູ່ໂຮງຫຍິບ)',
    moveSpeed: 3.0,
    workDuration: 1.0,
    harvestAmount: 0,
  },
  toolsmith: {
    job: 'toolsmith',
    nameLao: 'ຊ່າງເຄື່ອງມື',
    nameEn: 'Toolsmith',
    color: '#64748b',
    description: 'ຜະລິດຊຸດເກາະ, ອາວຸດ ແລະ ເຄື່ອງມືເຫຼັກຕາມຄິວ (ເຮັດວຽກຢູ່ໂຮງສ້າງເຄື່ອງມື)',
    moveSpeed: 3.0,
    workDuration: 1.0,
    harvestAmount: 0,
  },
  healer: {
    job: 'healer',
    nameLao: 'ໝໍຢາ',
    nameEn: 'Healer',
    color: '#10b981',
    description: 'ປິ່ນປົວຊາວບ້ານ ແລະ ທະຫານທີ່ບາດເຈັບດ້ວຍ 🌿 ສະໝຸນໄພ (ປະຈຳໂຮງຢາ)',
    moveSpeed: 3.2,
    workDuration: 6.0,
    harvestAmount: 0,
  },
  soldier: {
    job: 'soldier',
    nameLao: 'ທະຫານດາບ',
    nameEn: 'Swordsman',
    color: '#ef4444',
    description: 'ທະຫານໄລຍະປະຊິດ HP ສູງ ປ້ອງກັນໝູ່ບ້ານຈາກສັດປ່າ ແລະ ໂຈນປ່າ (ຕ້ອງມີຄ້າຍທະຫານ Lv.1)',
    moveSpeed: 3.7,
    workDuration: 1.0,
    harvestAmount: 0,
    attackDamage: 22,
    attackRange: 1.6,
    requiresBarracksLevel: 1,
  },
  shieldbearer: {
    job: 'shieldbearer',
    nameLao: 'ທະຫານໂລ່',
    nameEn: 'Shieldbearer',
    color: '#3b82f6',
    description: 'ທະຫານແນວໜ້າ HP ສູງຫຼາຍ & ກັນດາເມຈຕິດຕົວ 30% ຮັບມືບອສ (ຄ້າຍທະຫານ Lv.2)',
    moveSpeed: 3.1,
    workDuration: 1.0,
    harvestAmount: 0,
    attackDamage: 15,
    attackRange: 1.5,
    requiresBarracksLevel: 2,
  },
  archer: {
    job: 'archer',
    nameLao: 'ພົນທະນູ',
    nameEn: 'Archer',
    color: '#ec4899',
    description: 'ທະຫານຍິງທະນູໄລຍະໄກ ໂຈມຕີສັດຕູກ່ອນເຂົ້າເຖິງຕົວ (ຕ້ອງມີຄ້າຍທະຫານ Lv.2)',
    moveSpeed: 3.6,
    workDuration: 1.1,
    harvestAmount: 0,
    attackDamage: 18,
    attackRange: 7.5,
    requiresBarracksLevel: 2,
  },
};

/** Jobs that fight: they are up at night and sleep through the day. */
export const isFighter = (job: JobType): boolean =>
  job === 'guard' || job === 'soldier' || job === 'shieldbearer' || job === 'archer';

export const JOB_LIST: JobConfig[] = Object.values(JOBS_CONFIG);
