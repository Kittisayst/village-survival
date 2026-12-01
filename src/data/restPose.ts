import { JobType } from '../types/game.types';
import { isFighter } from './jobsConfig';

/** Night runs from 19:00 until work starts again at 06:00. */
export const isNight = (timeOfDay: number): boolean => {
  const hour = Math.floor(timeOfDay * 24);
  return hour < 6 || hour >= 19;
};

/** Everyone sleeps at night except fighters, who sleep by day. */
export const isSleepTime = (job: JobType, timeOfDay: number): boolean =>
  isFighter(job) ? !isNight(timeOfDay) : isNight(timeOfDay);

/** At the fire a villager sleeps in their sleeping hours and sits otherwise. */
export const restPoseFor = (job: JobType, timeOfDay: number): 'sit' | 'sleep' =>
  isSleepTime(job, timeOfDay) ? 'sleep' : 'sit';
