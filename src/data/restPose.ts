/** Night runs from 19:00 until work starts again at 06:00. */
export const isNight = (timeOfDay: number): boolean => {
  const hour = Math.floor(timeOfDay * 24);
  return hour < 6 || hour >= 19;
};

/** At the fire everybody sleeps through the night and sits by day. */
export const restPoseFor = (_id: string, timeOfDay: number): 'sit' | 'sleep' =>
  isNight(timeOfDay) ? 'sleep' : 'sit';
