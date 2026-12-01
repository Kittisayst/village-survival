/*
 * How long a day lasts, and what has to stretch with it.
 *
 * Needs are counted per day, so their per-second rates shrink as the day grows.
 * Work takes longer too, or villagers would bring home several times more per day.
 * Walking, fighting and animations stay in real time.
 */

/** Real seconds for one in-game day at 1x speed. */
export const SECONDS_PER_DAY = 180;

/** How much longer a day is than the 24 seconds the numbers were first tuned for. */
export const PACE = SECONDS_PER_DAY / 24;

/**
 * Work at buildings and resources takes this many times longer. Higher than PACE
 * because the walk to and from work does not stretch; tuned with tools/simulate.mjs.
 */
export const WORK_PACE = 20;
