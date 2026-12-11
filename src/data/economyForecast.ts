import { BuildingEntity, DifficultyId, Resources, Season, SpecialNightType, VillagerEntity } from '../types/game.types';
import { foodForADay } from './food';
import { houseNightBurn, nightBurn } from './firewood';
import { residentsOf } from './housing';
import { getDifficultyConfig } from './difficulty';
import { BUILDINGS_CONFIG } from './buildingsConfig';

export interface EconomyForecast {
  foodDailyBurn: number;
  foodEstProd: number;
  foodNet: number;
  foodRunwayDays: number;
  campfireNightBurn: number;
  housesNightBurn: number;
  firewoodNightBurn: number;
  firewoodEstProd: number;
  firewoodNet: number;
  firewoodRunwayNights: number;
  coalBackupFirewood: number;
  occupiedHouses: number;
  coldHouses: number;
  daysUntilWinter: number | null;
  tipTone: 'ok' | 'warn' | 'danger';
  tipLao: string;
}

export function computeEconomyForecast(params: {
  resources: Resources;
  villagers: VillagerEntity[];
  buildings: BuildingEntity[];
  season: Season;
  day: number;
  activeNightEvent: SpecialNightType;
  difficulty: DifficultyId;
}): EconomyForecast {
  const { resources, villagers, buildings, season, day, activeNightEvent, difficulty } = params;
  const diffCfg = getDifficultyConfig(difficulty);
  const blizzard = activeNightEvent === 'blizzard';
  const activeWorkers = villagers.filter((v) => !v.onExpeditionId);

  // --- Food daily consumption & estimated daily production ---
  const foodDailyBurn = Math.max(1, Math.round(foodForADay(villagers.length) * diffCfg.upkeepMultiplier));

  const buildingBonus = (bId?: string) => {
    if (!bId) return 1;
    const b = buildings.find((item) => item.id === bId && item.isConstructed);
    if (!b) return 1;
    const lvl = BUILDINGS_CONFIG[b.type].levels.find((l) => l.level === b.level);
    return lvl?.productionBonus ?? 1;
  };

  let foodEstProd = 0;
  let firewoodEstProd = 0;
  const hasWoodcutter = buildings.some((b) => b.type === 'woodcutter' && b.isConstructed);

  for (const v of activeWorkers) {
    const bonus = buildingBonus(v.workplaceId);
    if (v.job === 'farmer') {
      if (season !== 'winter') foodEstProd += 14 * bonus;
    } else if (v.job === 'fisher') {
      foodEstProd += (season === 'winter' ? 7 : 10) * bonus;
    } else if (v.job === 'hunter') {
      foodEstProd += 11 * bonus;
    } else if (v.job === 'forager') {
      if (season !== 'winter') foodEstProd += 8 * bonus;
    } else if (v.job === 'lumberjack' && hasWoodcutter) {
      firewoodEstProd += 14 * bonus;
    } else if (v.job === 'laborer') {
      if (!hasWoodcutter) firewoodEstProd += 2;
      if (season !== 'winter') foodEstProd += 1.5;
    }
  }

  foodEstProd = Math.round(foodEstProd);
  firewoodEstProd = Math.round(firewoodEstProd);
  const foodNet = foodEstProd - foodDailyBurn;
  const foodRunwayDays =
    resources.food <= 0 ? 0 : Math.round((resources.food / foodDailyBurn) * 10) / 10;

  // --- Firewood nightly consumption (Campfire + Occupied Houses) ---
  const campfireNightBurn = Math.max(
    1,
    Math.round(nightBurn(season) * (blizzard ? 1.5 : 1) * diffCfg.upkeepMultiplier)
  );

  let housesNightBurnRaw = 0;
  let occupiedHouses = 0;
  let coldHouses = 0;
  for (const b of buildings) {
    if (b.type !== 'house' || !b.isConstructed) continue;
    if (residentsOf(villagers, b.id).length <= 0) continue;
    occupiedHouses += 1;
    housesNightBurnRaw += houseNightBurn(b, season, blizzard);
    if ((b.firewoodStock ?? 0) <= 0 && !b.heatedTonight) coldHouses += 1;
  }
  const housesNightBurn = Math.round(housesNightBurnRaw * 10) / 10;
  const firewoodNightBurn = Math.max(1, Math.round((campfireNightBurn + housesNightBurn) * 10) / 10);
  const firewoodNet = Math.round((firewoodEstProd - firewoodNightBurn) * 10) / 10;
  const coalBackupFirewood = (resources.coal ?? 0) * 3;
  const firewoodRunwayNights =
    resources.firewood <= 0 ? 0 : Math.round((resources.firewood / firewoodNightBurn) * 10) / 10;

  const daysUntilWinter = season === 'winter' ? 0 : day < 16 ? 16 - day : null;

  // Contextual survival recommendation
  let tipTone: 'ok' | 'warn' | 'danger' = 'ok';
  let tipLao = '✅ ສະບຽງອາຫານ ແລະ ຟືນຢູ່ໃນລະດັບປອດໄພ';

  if (foodRunwayDays < 1.5) {
    tipTone = 'danger';
    tipLao = '🚨 ອາຫານໃກ້ໝົດ! ຈ້າງ ຄົນຫາປາ, ນາຍພານ ຫຼື ຊາວນາ ດ່ວນ';
  } else if (firewoodRunwayNights < 1.5 && coalBackupFirewood < firewoodNightBurn) {
    tipTone = 'danger';
    tipLao = '🔥 ຟືນໃກ້ໝົດ! ກອງໄຟ ແລະ ເຮືອນພັກຈະເຢັນ — ຮີບຕັດຟືນເພີ່ມ';
  } else if (coldHouses > 0) {
    tipTone = 'warn';
    tipLao = `🥶 ມີ ${coldHouses} ເຮືອນພັກທີ່ຟືນໝົດ — ສະສົມຟືນເພື່ອໃຫ້ຊາວບ້ານແບກເຂົ້າເຮືອນ`;
  } else if (daysUntilWinter !== null && daysUntilWinter > 0 && daysUntilWinter <= 5) {
    const winterFuelNeed = Math.round((10 * diffCfg.upkeepMultiplier + occupiedHouses * 2) * 5);
    if (resources.firewood + coalBackupFirewood < winterFuelNeed) {
      tipTone = 'warn';
      tipLao = `❄️ ອີກ ${daysUntilWinter} ມື້ຮອດລະດູໜາວ! ຄວນສະສົມຟືນໃຫ້ໄດ້ ${winterFuelNeed}+ ທ່ອນ`;
    } else if (resources.food < foodDailyBurn * 5) {
      tipTone = 'warn';
      tipLao = `❄️ ອີກ ${daysUntilWinter} ມື້ຮອດລະດູໜາວ! ໄຮ່ນາຈະຢຸດ — ຄວນມີອາຫານ ${foodDailyBurn * 5}+`;
    } else {
      tipTone = 'ok';
      tipLao = `❄️ ອີກ ${daysUntilWinter} ມື້ຮອດລະດູໜາວ — ສະບຽງກຽມພ້ອມດີແລ້ວ!`;
    }
  } else if (foodNet < 0) {
    tipTone = 'warn';
    tipLao = '⚠️ ການໃຊ້ອາຫານຫຼາຍກວ່າການຜະລິດ — ຄວນເພີ່ມຄົນຫາອາຫານ';
  } else if (firewoodNet < 0) {
    tipTone = 'warn';
    tipLao = '⚠️ ການເຜົາຟືນຫຼາຍກວ່າການຜະລິດ — ຄວນຈ້າງຄົນຕັດໄມ້/ຜ່າຟືນເພີ່ມ';
  }

  return {
    foodDailyBurn,
    foodEstProd,
    foodNet,
    foodRunwayDays,
    campfireNightBurn,
    housesNightBurn,
    firewoodNightBurn,
    firewoodEstProd,
    firewoodNet,
    firewoodRunwayNights,
    coalBackupFirewood,
    occupiedHouses,
    coldHouses,
    daysUntilWinter,
    tipTone,
    tipLao,
  };
}

export const formatRunway = (days: number, unit: 'ມ' | 'ຄ'): string => {
  if (days <= 0) return `0${unit}`;
  if (days >= 10) return `9+${unit}`;
  return `${days < 2 ? days.toFixed(1) : Math.floor(days)}${unit}`;
};
