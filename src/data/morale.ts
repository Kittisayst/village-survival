import { BuildingEntity, Resources, Season, VillagerEntity } from '../types/game.types';
import { isFounded } from './buildingsConfig';
import { foodForADay, foodForAMeal } from './food';
import { bedOf } from './housing';

export interface MoraleFactor {
  label: string;
  delta: number;
}

export interface MoraleSummary {
  score: number;
  labelLao: string;
  workMultiplier: number;
  tone: 'high' | 'normal' | 'low';
  factors: MoraleFactor[];
}

export interface MoraleInput {
  buildings: BuildingEntity[];
  villagers: VillagerEntity[];
  resources: Resources;
  fireLit: boolean;
  season: Season;
  feastActive?: boolean;
}

/**
 * Computes Village Morale (0–100) from housing, food reserves, campfire warmth, and villager health.
 * High morale (>= 75) grants +15% work speed and attracts wanderers faster; low morale (<= 35) slows work -15%.
 */
export function computeVillageMorale(input: MoraleInput): MoraleSummary {
  const { buildings, villagers, resources, fireLit, season, feastActive } = input;
  if (!isFounded(buildings) || villagers.length === 0) {
    return {
      score: 60,
      labelLao: 'ປົກກະຕິ',
      workMultiplier: 1.0,
      tone: 'normal',
      factors: [],
    };
  }

  let score = 55;
  const factors: MoraleFactor[] = [];

  // 1. Housing coverage
  const homeless = villagers.filter((v) => !bedOf(v, buildings)).length;
  if (homeless === 0) {
    score += 15;
    factors.push({ label: 'ທຸກຄົນມີເຮືອນພັກ', delta: 15 });
  } else if (homeless / villagers.length > 0.4) {
    score -= 15;
    factors.push({ label: `ຍັງບໍ່ມີເຮືອນ ${homeless} ຄົນ`, delta: -15 });
  } else {
    score -= 6;
    factors.push({ label: `ຍັງບໍ່ມີເຮືອນ ${homeless} ຄົນ`, delta: -6 });
  }

  // 2. Food security
  const dayFood = foodForADay(villagers.length);
  const mealFood = foodForAMeal(villagers.length);
  if (resources.food >= dayFood * 2) {
    score += 15;
    factors.push({ label: 'ອາຫານອຸດົມສົມບູນ', delta: 15 });
  } else if (resources.food >= dayFood) {
    score += 5;
    factors.push({ label: 'ອາຫານພຽງພໍ', delta: 5 });
  } else if (resources.food < mealFood) {
    score -= 20;
    factors.push({ label: 'ຂາດແຄນອາຫານ', delta: -20 });
  }

  // 3. Campfire warmth
  if (fireLit) {
    score += 10;
    factors.push({ label: 'ກອງໄຟອົບອຸ່ນ', delta: 10 });
  } else {
    const penalty = season === 'winter' ? -22 : -15;
    score += penalty;
    factors.push({ label: 'ກອງໄຟມອດ!', delta: penalty });
  }

  // 4. Overall health
  const avgHpRatio =
    villagers.reduce((sum, v) => sum + v.hp / Math.max(1, v.maxHp), 0) / villagers.length;
  const criticalCount = villagers.filter((v) => v.hp < v.maxHp * 0.45).length;
  if (criticalCount > 0) {
    score -= 10;
    factors.push({ label: `ມີຄົນບາດເຈັບໜັກ ${criticalCount} ຄົນ`, delta: -10 });
  } else if (avgHpRatio >= 0.88) {
    score += 5;
    factors.push({ label: 'ສຸຂະພາບແຂງແຮງ', delta: 5 });
  }

  // 5. Village Feast buff (+25 morale)
  if (feastActive) {
    score += 25;
    factors.push({ label: '🎉 ງານບຸນອ້ອມກອງໄຟ', delta: 25 });
  }

  score = Math.max(0, Math.min(100, Math.round(score)));
  const tone: MoraleSummary['tone'] = score >= 75 ? 'high' : score <= 35 ? 'low' : 'normal';
  const workMultiplier = tone === 'high' ? 1.15 : tone === 'low' ? 0.85 : 1.0;
  const labelLao =
    tone === 'high'
      ? 'ຂວັນດີຫຼາຍ (+15% ຄວາມໄວ)'
      : tone === 'low'
      ? 'ຂວັນຕ່ຳ (-15% ຄວາມໄວ)'
      : 'ປົກກະຕິ';

  return { score, labelLao, workMultiplier, tone, factors };
}
