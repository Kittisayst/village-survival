/*
 * Villagers eat together twice a day: after waking, and before the night.
 */

/** Meal windows in hours of the day, wide enough for those far away to walk back. */
const MEALS = [
  { id: 'morning', from: 6, to: 8 },
  { id: 'evening', from: 17, to: 19 },
] as const;

export const MEAL_FOOD = 2;
/** Two meals of two give 70 hunger, a little more than a day uses up. */
export const HUNGER_PER_FOOD = 17.5;
/** How long a villager sits eating, in game seconds. */
export const MEAL_SECONDS = 5;
/** Only this hungry does anyone eat outside a meal. */
export const STARVING_HUNGER = 15;

/** A name for the meal being served right now, unique to that day, or null. */
export const mealAt = (timeOfDay: number, day: number, year: number): string | null => {
  const hour = Math.floor(timeOfDay * 24);
  const meal = MEALS.find((m) => hour >= m.from && hour < m.to);
  return meal ? `${year}-${day}-${meal.id}` : null;
};
