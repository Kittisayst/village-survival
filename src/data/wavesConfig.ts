import { EnemyType } from '../types/game.types';

export interface EnemyStatsConfig {
  type: EnemyType;
  nameLao: string;
  maxHp: number;
  damage: number;
  attackRange: number;
  moveSpeed: number;
  color: string;
  scale: number;
  rewardFood?: number;
  rewardIron?: number;
  isBoss?: boolean;
}

/** A bandit wave arrives every this many days. */
export const RAID_INTERVAL_DAYS = 7;
/** The first attack waits longer, because a village starts with nothing. It is a lone wolf. */
export const FIRST_RAID_DAY = 10;

export const isRaidDay = (day: number): boolean =>
  day >= FIRST_RAID_DAY && (day - FIRST_RAID_DAY) % RAID_INTERVAL_DAYS === 0;

/** Wild animals come out late at night; bandits still arrive as a day begins. */
export const ANIMAL_HOUR = 23;

/** One bear comes on this night, counted from the village's first day. */
export const FIRST_BEAR_DAY = 3;

export const ENEMY_CONFIG: Record<EnemyType, EnemyStatsConfig> = {
  wolf: {
    type: 'wolf',
    nameLao: '🐺 ໝາປ່າຫິວໂຫຍ',
    maxHp: 75,
    damage: 10,
    attackRange: 1.4,
    moveSpeed: 3.8,
    color: '#64748b',
    scale: 0.9,
    rewardFood: 2, // GDD 6.1: Wild animal drops meat (Food)
  },
  bear: {
    type: 'bear',
    nameLao: '🐻 ໝີປ່າຍັກ',
    maxHp: 180,
    damage: 18,
    attackRange: 1.6,
    moveSpeed: 2.8,
    color: '#451a03',
    scale: 1.25,
    rewardFood: 4,
  },
  bandit: {
    type: 'bandit',
    nameLao: '🏴‍☠️ ໂຈນປ່າ',
    maxHp: 120,
    damage: 12,
    attackRange: 1.5,
    moveSpeed: 3.2,
    color: '#991b1b',
    scale: 1.0,
    rewardIron: 8,
  },
  bandit_boss: {
    type: 'bandit_boss',
    nameLao: '👑 ຫົວໜ້າໂຈນປ່າທັງໝົດ',
    maxHp: 550,
    damage: 32,
    attackRange: 1.9,
    moveSpeed: 2.9,
    color: '#7f1d1d',
    scale: 1.55,
    rewardIron: 40,
    rewardFood: 5,
    isBoss: true,
  },
};
