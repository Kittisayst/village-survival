import { DifficultyId, Resources } from '../types/game.types';

export interface DifficultyConfig {
  id: DifficultyId;
  icon: string;
  nameLao: string;
  summaryLao: string;
  /** Bonus starter stockpile on Day 1 (Normal/Brutal start from scratch at 0). */
  starterResources: Partial<Resources>;
  /** Multiplier applied to enemy HP & damage. */
  enemyMultiplier: number;
  /** Multiplier applied to villager cold drain. */
  coldMultiplier: number;
  /** Multiplier applied to villager hunger drain & nightly firewood burn. */
  upkeepMultiplier: number;
  /** Day of the first wolf-pack / raid milestone. */
  firstRaidDay: number;
  /** Days between bandit raids. */
  raidIntervalDays: number;
}

export const DIFFICULTY_CONFIG: Record<DifficultyId, DifficultyConfig> = {
  relaxed: {
    id: 'relaxed',
    icon: '🌿',
    nameLao: 'ສະບາຍ',
    summaryLao: 'ມີສະບຽງເລີ່ມຕົ້ນ, ສັດຕູອ່ອນລົງ 20%, ໜາວຊ້າລົງ, ໂຈນມາຊ້າກວ່າ',
    starterResources: { wood: 25, food: 18, firewood: 10 },
    enemyMultiplier: 0.8,
    coldMultiplier: 0.78,
    upkeepMultiplier: 0.85,
    firstRaidDay: 12,
    raidIntervalDays: 8,
  },
  normal: {
    id: 'normal',
    icon: '⚔️',
    nameLao: 'ປົກກະຕິ',
    summaryLao: 'ສົມດຸນມາດຕະຖານ — ເໝາະກັບການເອົາຊີວິດລອດແບບຕົ້ນສະບັບ',
    starterResources: {},
    enemyMultiplier: 1.0,
    coldMultiplier: 1.0,
    upkeepMultiplier: 1.0,
    firstRaidDay: 10,
    raidIntervalDays: 7,
  },
  brutal: {
    id: 'brutal',
    icon: '💀',
    nameLao: 'ໂຫດສຸດຂີດ',
    summaryLao: 'ສັດຕູແຂງຂຶ້ນ +25%, ກິນອາຫານ/ຟືນ +20%, ໂຈນບຸກຖີ່ຂຶ້ນທຸກ 6 ມື້',
    starterResources: {},
    enemyMultiplier: 1.25,
    coldMultiplier: 1.2,
    upkeepMultiplier: 1.2,
    firstRaidDay: 8,
    raidIntervalDays: 6,
  },
};

export const DIFFICULTY_LIST: DifficultyConfig[] = [
  DIFFICULTY_CONFIG.relaxed,
  DIFFICULTY_CONFIG.normal,
  DIFFICULTY_CONFIG.brutal,
];

export const getDifficultyConfig = (id?: DifficultyId): DifficultyConfig =>
  DIFFICULTY_CONFIG[id ?? 'normal'] ?? DIFFICULTY_CONFIG.normal;
