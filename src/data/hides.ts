import { BuildingEntity, EnemyType, JobType, VillagerEntity } from '../types/game.types';
import { isFighter } from './jobsConfig';

/*
 * Animals give meat and hide. A tailor turns hides into coats, and a coat keeps
 * its wearer warmer, healing faster and harder to hurt.
 */

export const DEER_HIDES = 1;
/** Beasts leave a carcass to be fetched; bandits do not. */
export const CARCASS_HIDES: Partial<Record<EnemyType, number>> = {
  wolf: 2,
  shadow_wolf: 3,
  bear: 3,
  alpha_wolf: 4,
  alpha_bear: 5,
};
/** How long a carcass stays on the ground, in days. */
export const CARCASS_DAYS = 1;
export const SKINNING_SECONDS = 3;

export const COAT_HIDES = 3;
export const SEWING_SECONDS = 30;
/** How a coat changes cold, healing and the force of a blow. */
export const COAT_COLD = 0.5;
export const COAT_HEALING = 1.5;
export const COAT_DAMAGE = 0.75;
export const COAT_COLOUR = '#6b4423';

const priority = (job: JobType) => (isFighter(job) ? 0 : job === 'hunter' ? 1 : 2);

/** Hides can only be skinned and collected once a Hunting Lodge has been built. */
export const canCollectHides = (buildings: BuildingEntity[]): boolean =>
  buildings.some((b) => b.type === 'hunting_lodge' && b.isConstructed);

/** Who the next coat is for: fighters first, then hunters, then everyone else. */
export const nextForCoat = (villagers: VillagerEntity[]): VillagerEntity | undefined =>
  villagers.filter((v) => !v.hasCoat).sort((a, b) => priority(a.job) - priority(b.job))[0];
