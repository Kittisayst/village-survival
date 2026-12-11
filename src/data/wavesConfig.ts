import { DifficultyId, EnemyType } from '../types/game.types';
import { getDifficultyConfig } from './difficulty';

export interface EnemyStatsConfig {
  type: EnemyType;
  nameLao: string;
  maxHp: number;
  damage: number;
  attackRange: number;
  /** Seconds between attacks (defaults to 1.55s in CombatSystem). */
  attackCooldown?: number;
  moveSpeed: number;
  color: string;
  scale: number;
  /** Multiplier against walls & buildings (Bandit Raider = 2×). */
  buildingDamageMultiplier?: number;
  /** True for ranged enemies (Bandit Archer) that shoot over walls. */
  isRanged?: boolean;
  /** Applies poison to villagers on hit (cured by Apothecary). */
  isPoisonous?: boolean;
  /** Steals from Village Center / Warehouse and flees if unblocked. */
  isThief?: boolean;
  rewardFood?: number;
  rewardIron?: number;
  rewardCoal?: number;
  rewardRelic?: number;
  isBoss?: boolean;
  isMiniBoss?: boolean;
}

/** A bandit wave arrives every this many days (on Normal difficulty). */
export const RAID_INTERVAL_DAYS = 7;
/** The first attack waits longer, because a village starts with nothing. It is a lone wolf. */
export const FIRST_RAID_DAY = 10;

export const isRaidDay = (day: number, difficulty: DifficultyId = 'normal'): boolean => {
  const cfg = getDifficultyConfig(difficulty);
  return day >= cfg.firstRaidDay && (day - cfg.firstRaidDay) % cfg.raidIntervalDays === 0;
};

/** Wild animals come out late at night; bandits still arrive as a day begins. */
export const ANIMAL_HOUR = 23;

/** One bear comes on this night, counted from the village's first day (Day 5 for balanced early defense). */
export const FIRST_BEAR_DAY = 5;

export const ENEMY_CONFIG: Record<EnemyType, EnemyStatsConfig> = {
  wolf: {
    type: 'wolf',
    nameLao: '🐺 ໝາປ່າຫິວໂຫຍ',
    maxHp: 140,
    damage: 10,
    attackRange: 1.4,
    attackCooldown: 2.2,
    moveSpeed: 3.8,
    color: '#64748b',
    scale: 0.9,
    rewardFood: 2,
  },
  bear: {
    type: 'bear',
    nameLao: '🐻 ໝີປ່າຍັກ',
    maxHp: 340,
    damage: 18,
    attackRange: 1.6,
    attackCooldown: 2.4,
    moveSpeed: 2.8,
    color: '#451a03',
    scale: 1.25,
    rewardFood: 4,
  },
  alpha_wolf: {
    type: 'alpha_wolf',
    nameLao: '🐺 ຈ່າຝູງໝາປ່າ',
    maxHp: 420,
    damage: 22,
    attackRange: 1.5,
    attackCooldown: 2.1,
    moveSpeed: 4.2,
    color: '#1e293b',
    scale: 1.2,
    rewardFood: 4,
  },
  shadow_wolf: {
    type: 'shadow_wolf',
    nameLao: '☠️ ໝາປ່າເງົາພິດ',
    maxHp: 220,
    damage: 14,
    attackRange: 1.45,
    attackCooldown: 2.1,
    moveSpeed: 4.3,
    color: '#581c87',
    scale: 1.05,
    isPoisonous: true,
    rewardFood: 3,
  },
  alpha_bear: {
    type: 'alpha_bear',
    nameLao: '🐻‍❄️ ໝີຍັກຈ່າຝູງ (ບອສຍ່ອຍ)',
    maxHp: 560,
    damage: 26,
    attackRange: 1.8,
    attackCooldown: 2.3,
    moveSpeed: 2.7,
    color: '#292524',
    scale: 1.52,
    buildingDamageMultiplier: 1.4,
    rewardFood: 6,
    rewardRelic: 1,
    isMiniBoss: true,
  },
  bandit: {
    type: 'bandit',
    nameLao: '🏴‍☠️ ໂຈນດາບ',
    maxHp: 120,
    damage: 12,
    attackRange: 1.5,
    moveSpeed: 3.2,
    color: '#991b1b',
    scale: 1.0,
    rewardIron: 6,
  },
  bandit_archer: {
    type: 'bandit_archer',
    nameLao: '🏹 ໂຈນທະນູ',
    maxHp: 90,
    damage: 14,
    attackRange: 6.0,
    moveSpeed: 3.3,
    color: '#7f1d1d',
    scale: 0.98,
    isRanged: true,
    rewardIron: 8,
  },
  bandit_raider: {
    type: 'bandit_raider',
    nameLao: '🪓 ໂຈນທຳລາຍກຳແພງ',
    maxHp: 240,
    damage: 20,
    attackRange: 1.6,
    moveSpeed: 2.7,
    color: '#450a0a',
    scale: 1.18,
    buildingDamageMultiplier: 2,
    rewardIron: 12,
  },
  bandit_thief: {
    type: 'bandit_thief',
    nameLao: '💰 ໂຈນລັກຊັບ',
    maxHp: 95,
    damage: 9,
    attackRange: 1.4,
    moveSpeed: 4.4,
    color: '#ca8a04',
    scale: 0.94,
    isThief: true,
    rewardIron: 5,
    rewardFood: 3,
  },
  bandit_captain: {
    type: 'bandit_captain',
    nameLao: '⚔️ ນາຍກອງໂຈນປ່າ (ບອສຍ່ອຍ)',
    maxHp: 480,
    damage: 26,
    attackRange: 1.7,
    moveSpeed: 3.0,
    color: '#7f1d1d',
    scale: 1.38,
    buildingDamageMultiplier: 1.4,
    rewardIron: 20,
    rewardCoal: 8,
    rewardRelic: 1,
    isMiniBoss: true,
  },
  bandit_boss: {
    type: 'bandit_boss',
    nameLao: '👑 ຫົວໜ້າໂຈນປ່າທັງໝົດ',
    maxHp: 750,
    damage: 32,
    attackRange: 1.9,
    moveSpeed: 2.9,
    color: '#7f1d1d',
    scale: 1.55,
    buildingDamageMultiplier: 1.5,
    rewardIron: 40,
    rewardCoal: 20,
    rewardFood: 10,
    isBoss: true,
  },
};
