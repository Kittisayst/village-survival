import { BuildingEntity, Season } from '../types/game.types';
import { BUILDINGS_CONFIG } from './buildingsConfig';

/*
 * The village fire burns firewood every night. At first labourers pick up sticks
 * and keep a small pile at the campfire; a woodcutter's hut splits logs and
 * stores far more.
 */

const NIGHT_BURN = 4;
const AUTUMN_NIGHT_BURN = 6;
const WINTER_NIGHT_BURN = 10;
/** One cold villager warming up. */
export const WARMUP_BURN = 2;
export const STICKS_PER_TRIP = 1;
export const STICK_SECONDS = 12;
export const WOOD_PER_SPLIT = 1;
export const FIREWOOD_PER_SPLIT = 2;
export const SPLIT_SECONDS = 12;
/** Picking up the night's firewood at the hut. */
export const FETCH_SECONDS = 2;
/** Home hearth firewood rules for Houses (ເຮືອນພັກ). */
export const HOUSE_FIREWOOD_CAPACITY = 6;
/** How many firewood logs one resident fetches per trip to stock their house. */
export const HOUSE_FUEL_TRIP = 3;
/** Time spent grabbing firewood from the woodcutter/store/campfire for home. */
export const HOUSE_FETCH_SECONDS = 1.5;
/** What fits in the pile beside the campfire. */
const CAMPFIRE_PILE = 20;
const HUT_STORE = [60, 120];

export const nightBurn = (season: Season): number => {
  if (season === 'winter') return WINTER_NIGHT_BURN;
  if (season === 'autumn') return AUTUMN_NIGHT_BURN;
  return NIGHT_BURN;
};

/** Effective firewood burned per night by a single occupied House (respects Lv.2/Lv.3 insulation). */
export const houseNightBurn = (
  house: BuildingEntity,
  season: Season,
  blizzard = false
): number => {
  const base = season === 'winter' || blizzard ? 2 : 1;
  const lvl = BUILDINGS_CONFIG.house.levels.find((l) => l.level === house.level);
  const saving = lvl?.firewoodSaving ?? 0;
  return Math.max(0.5, base * (1 - saving));
};

/** Minimum firewood a House wants stocked before bedtime so its hearth burns all night. */
export const houseMinFuelNeeded = (season: Season, blizzard = false): number =>
  season === 'winter' || blizzard ? 2 : 1;

/** Consumes one night's firewood from a House, returning updated stock/debt/heated status. */
export const consumeHouseNightFuel = (
  house: BuildingEntity,
  season: Season,
  blizzard: boolean,
  overdriveActive: boolean
): { firewoodStock: number; firewoodDebt: number; heatedTonight: boolean } => {
  const stock = house.firewoodStock ?? 0;
  const prevDebt = house.firewoodDebt ?? 0;
  if (overdriveActive) {
    return { firewoodStock: stock, firewoodDebt: prevDebt, heatedTonight: true };
  }
  if (stock <= 0) {
    return { firewoodStock: 0, firewoodDebt: prevDebt, heatedTonight: false };
  }
  const cost = houseNightBurn(house, season, blizzard);
  const nextDebt = prevDebt + cost;
  const whole = Math.floor(nextDebt + 1e-9);
  const burned = Math.min(stock, whole);
  const remDebt = Math.max(0, nextDebt - burned);
  return {
    firewoodStock: stock - burned,
    firewoodDebt: remDebt,
    heatedTonight: true,
  };
};

export const finishedHuts = (buildings: BuildingEntity[]) =>
  buildings.filter((b) => b.type === 'woodcutter' && b.isConstructed);

export const firewoodCapacity = (buildings: BuildingEntity[]): number => {
  const huts = finishedHuts(buildings);
  return CAMPFIRE_PILE + huts.reduce((total, b) => total + (HUT_STORE[b.level - 1] ?? HUT_STORE[0]), 0);
};

export const splitYield = (hut: BuildingEntity): number => {
  const level = BUILDINGS_CONFIG.woodcutter.levels.find((l) => l.level === hut.level);
  return Math.round(FIREWOOD_PER_SPLIT * (level?.productionBonus ?? 1));
};
