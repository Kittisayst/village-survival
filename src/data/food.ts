/*
 * Food is counted in small numbers: one berry per trip, two from a deer, and one
 * eaten per villager at each of the two daily meals.
 */

export const BERRY_PER_TRIP = 1;
/** Seconds to pick one berry, and to bring in one load from a field. */
export const BERRY_SECONDS = 12;
export const FARM_SECONDS = 20;

/** What the whole village eats at one meal. */
export const foodForAMeal = (villagers: number): number => villagers;

/** What the whole village eats in a day; below this the store counts as low. */
export const foodForADay = (villagers: number): number => villagers * 2;
