import { JobType, VillagerEntity, VillagerTrait } from '../types/game.types';

/*
 * Villager RPG stats (Level, XP, Strength, Agility, Intelligence) and Traits.
 * Each stat meaningfully affects combat, movement, gathering, or crafting.
 */

export const MAX_VILLAGER_LEVEL = 10;

export interface TraitConfig {
  id: VillagerTrait;
  icon: string;
  nameLao: string;
  description: string;
}

export const TRAITS_CONFIG: Record<VillagerTrait, TraitConfig> = {
  brave: {
    id: 'brave',
    icon: '🦁',
    nameLao: 'ກ້າຫານ',
    description: 'ໂຈມຕີແຮງຂຶ້ນ +15% & ຕອນ HP < 50% ຕີແຮງຂຶ້ນອີກ +35% (Heroic)',
  },
  diligent: {
    id: 'diligent',
    icon: '⚡',
    nameLao: 'ຂະຫຍັນ',
    description: 'ເຮັດວຽກທຸກຊະນິດໄວຂຶ້ນ +15%',
  },
  hardy: {
    id: 'hardy',
    icon: '❄️',
    nameLao: 'ທົນໜາວ',
    description: 'ຄວາມອົບອຸ່ນຫຼຸດຊ້າລົງ 25%',
  },
  swift: {
    id: 'swift',
    icon: '🦌',
    nameLao: 'ຕາໄວ',
    description: 'ຍ່າງໄວຂຶ້ນ +15%',
  },
  crafty: {
    id: 'crafty',
    icon: '🛠️',
    nameLao: 'ມືທອງ',
    description: 'ກໍ່ສ້າງ ແລະ ຜະລິດອຸປະກອນໄວຂຶ້ນ +20%',
  },
  sturdy: {
    id: 'sturdy',
    icon: '❤️',
    nameLao: 'ແຂງແຮງ',
    description: 'ພະລັງຊີວິດສູງສຸດ +20 HP',
  },
  keen: {
    id: 'keen',
    icon: '🎯',
    nameLao: 'ແມ່ນຍຳ',
    description: 'ໂຈມຕີໄກແຮງຂຶ້ນ +20% & ໂອກາດຕິດ Crit ×1.75 (22%)',
  },
  brawny: {
    id: 'brawny',
    icon: '⛏️',
    nameLao: 'ມືໜັກ',
    description: 'ຂຸດແຮ່/ຕັດໄມ້ +20% & ແບກວັດສະດຸເພີ່ມ +2/ຖ້ຽວ (Beast of Burden)',
  },
  gentle: {
    id: 'gentle',
    icon: '🌿',
    nameLao: 'ໃຈເມດຕາ',
    description: 'ປິ່ນປົວ ແລະ ປູກພືດໄວຂຶ້ນ +20%',
  },
  clever: {
    id: 'clever',
    icon: '🧠',
    nameLao: 'ຮຽນໄວ',
    description: 'ໄດ້ຮັບ XP ໄວຂຶ້ນ +25%',
  },
};

const TRAIT_IDS = Object.keys(TRAITS_CONFIG) as VillagerTrait[];

const hashStr = (s: string): number => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
};

/** Deterministic starting RPG stats from villager id (also used to migrate old saves). */
export const rollVillagerStats = (
  seedKey: string
): Pick<VillagerEntity, 'level' | 'xp' | 'str' | 'agi' | 'int' | 'trait'> => {
  const h = hashStr(seedKey);
  return {
    level: 1,
    xp: 0,
    str: 1 + (h % 3),
    agi: 1 + ((h >>> 3) % 3),
    int: 1 + ((h >>> 6) % 3),
    trait: TRAIT_IDS[(h >>> 9) % TRAIT_IDS.length],
  };
};

/**
 * XP curve tuned for a 20-day year (~50 XP/day per active villager):
 * Lv.1→2: 40 (~1 day), Lv.5: ~Day 9, Lv.8: ~Day 20 (end of Year 1), Lv.10: ~Day 31 (Year 2).
 */
export const xpToNextLevel = (level: number): number => 40 + (level - 1) * 35;

/** Time-scaled work XP so short and long work cycles level villagers at a balanced ~50 XP/day. */
export const xpForWorkSeconds = (workSeconds: number): number =>
  Math.max(4, Math.min(25, Math.round(workSeconds * 0.45)));

export const xpForBuildSeconds = (buildSeconds: number): number =>
  Math.max(12, Math.min(30, Math.round(buildSeconds * 0.5)));

export const PATROL_STOP_XP = 2;
export const COMBAT_HIT_XP = 3;
export const COMBAT_KILL_XP = 12;

export const computeMaxHp = (
  job: JobType,
  level: number,
  str: number,
  trait: VillagerTrait
): number => {
  const base =
    job === 'shieldbearer'
      ? 220
      : job === 'soldier'
      ? 140
      : job === 'guard'
      ? 120
      : job === 'archer'
      ? 115
      : 100;
  return base + (level - 1) * 10 + str * 5 + (trait === 'sturdy' ? 20 : 0);
};

export const primaryStatForJob = (job: JobType): 'str' | 'agi' | 'int' => {
  if (
    job === 'soldier' ||
    job === 'shieldbearer' ||
    job === 'guard' ||
    job === 'lumberjack' ||
    job === 'miner'
  ) {
    return 'str';
  }
  if (
    job === 'hunter' ||
    job === 'archer' ||
    job === 'forager' ||
    job === 'fisher' ||
    job === 'farmer' ||
    job === 'mine_hauler'
  ) {
    return 'agi';
  }
  return 'int';
};

/**
 * Grants XP (scaled by Intelligence & Clever trait) and levels the villager up in place if threshold is met.
 * Returns true if the villager leveled up.
 */
export const grantVillagerXp = (v: VillagerEntity, rawXp: number): boolean => {
  if (v.level >= MAX_VILLAGER_LEVEL) return false;
  const cleverMult = v.trait === 'clever' ? 1.25 : 1;
  const gain = Math.max(1, Math.round(rawXp * (1 + v.int * 0.05) * cleverMult));
  v.xp += gain;

  let leveledUp = false;
  while (v.level < MAX_VILLAGER_LEVEL && v.xp >= xpToNextLevel(v.level)) {
    v.xp -= xpToNextLevel(v.level);
    v.level += 1;
    const stat = primaryStatForJob(v.job);
    v[stat] += 1;
    const nextMax = computeMaxHp(v.job, v.level, v.str, v.trait);
    const hpDiff = Math.max(0, nextMax - v.maxHp);
    v.maxHp = nextMax;
    v.hp = Math.min(v.maxHp, v.hp + hpDiff + 10);
    leveledUp = true;
  }
  return leveledUp;
};

// --- Stat & Trait effect helpers ---

export const strDamageBonus = (v: VillagerEntity): number => v.str * 2;

export const traitDamageMultiplier = (v: VillagerEntity): number => {
  let mult = 1;
  if (v.trait === 'brave') {
    mult *= 1.15;
    // Active Heroic perk: +35% desperate combat fury when below half HP
    if (v.hp < v.maxHp * 0.5) mult *= 1.35;
  }
  if (v.trait === 'keen' && (v.job === 'archer' || v.job === 'hunter')) mult *= 1.2;
  return mult;
};

/** Active Critical Strike roll (Keen trait 22% / Flame Sword +25%). */
export const rollCritMultiplier = (v: VillagerEntity): number => {
  const chance =
    (v.trait === 'keen' ? 0.22 : 0) + (v.equippedHand === 'flame_sword' ? 0.25 : 0);
  if (chance > 0 && Math.random() < chance) return 1.75;
  return 1;
};

export interface VeteranRank {
  icon: string;
  titleLao: string;
  bonus: number; // e.g. 0.05 = +5% attack & defense
}

/** Veteran combat medals earned from lifetime enemy kills. */
export const veteranRankFor = (v: VillagerEntity): VeteranRank | null => {
  const kills = v.kills ?? 0;
  if (kills >= 15) return { icon: '🥇', titleLao: 'ວິລະບຸລຸດໝູ່ບ້ານ', bonus: 0.15 };
  if (kills >= 8) return { icon: '🥈', titleLao: 'ນັກຮົບເກົ່າ', bonus: 0.1 };
  if (kills >= 3) return { icon: '🥉', titleLao: 'ນັກຮົບຝຶກຫັດ', bonus: 0.05 };
  return null;
};

export const veteranCombatMultiplier = (v: VillagerEntity): number =>
  1 + (veteranRankFor(v)?.bonus ?? 0);

export const traitYieldMultiplier = (v: VillagerEntity): number =>
  v.trait === 'brawny' &&
  (v.job === 'miner' || v.job === 'mine_hauler' || v.job === 'lumberjack')
    ? 1.2
    : 1;

export const agiMoveMultiplier = (v: VillagerEntity): number =>
  1 + v.agi * 0.04 + (v.trait === 'swift' ? 0.15 : 0);

export const gatherSpeedMultiplier = (v: VillagerEntity): number =>
  1 +
  v.agi * 0.04 +
  (v.trait === 'diligent' ? 0.15 : 0) +
  (v.trait === 'gentle' && (v.job === 'farmer' || v.job === 'forager' || v.job === 'fisher')
    ? 0.2
    : 0);

export const craftBuildSpeedMultiplier = (v: VillagerEntity): number =>
  1 +
  v.int * 0.05 +
  (v.trait === 'crafty' ? 0.2 : 0) +
  (v.trait === 'diligent' ? 0.15 : 0) +
  (v.trait === 'gentle' && v.job === 'healer' ? 0.2 : 0);

export const traitColdMultiplier = (v: VillagerEntity): number =>
  v.trait === 'hardy' ? 0.75 : 1;

const PREFERRED_TRAITS: Partial<Record<JobType, VillagerTrait[]>> = {
  soldier: ['brave', 'sturdy'],
  shieldbearer: ['sturdy', 'brave'],
  guard: ['brave', 'hardy', 'sturdy'],
  archer: ['keen', 'swift'],
  hunter: ['keen', 'swift', 'hardy'],
  miner: ['brawny', 'hardy', 'diligent'],
  mine_hauler: ['swift', 'brawny', 'diligent'],
  lumberjack: ['brawny', 'hardy', 'diligent'],
  builder: ['crafty', 'diligent'],
  tailor: ['crafty', 'diligent', 'clever'],
  toolsmith: ['crafty', 'diligent', 'clever'],
  healer: ['gentle', 'clever'],
  farmer: ['gentle', 'diligent'],
  forager: ['swift', 'gentle', 'diligent'],
  fisher: ['swift', 'gentle', 'diligent'],
};

/** Higher score means this villager is naturally well-suited for `job`. */
export const jobAffinityScore = (v: VillagerEntity, job: JobType): number => {
  const stat = primaryStatForJob(job);
  const preferred = PREFERRED_TRAITS[job]?.includes(v.trait) ? 3 : 0;
  return v[stat] * 2 + preferred;
};

export const isWellSuitedForJob = (v: VillagerEntity, job: JobType): boolean =>
  jobAffinityScore(v, job) >= 7;
