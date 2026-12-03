export type ResourceType = 'wood' | 'stone' | 'food' | 'firewood' | 'iron' | 'hide';

export type Resources = Record<ResourceType, number>;

export type Season = 'spring' | 'summer' | 'autumn' | 'winter';

export type BuildingType =
  | 'campfire'
  | 'town_hall'
  | 'house'
  | 'farm'
  | 'woodcutter'
  | 'hunting_lodge'
  | 'workshop'
  | 'quarry'
  | 'tailor'
  | 'barracks'
  | 'watchtower'
  | 'wall';

export type BuildingCategory = 'housing' | 'economy' | 'defense';

export type JobType =
  | 'laborer'
  | 'builder'
  | 'lumberjack'
  | 'farmer'
  | 'miner'
  | 'hunter'
  | 'guard'
  | 'tailor'
  | 'soldier'
  | 'archer';

export type VillagerState =
  | 'IDLE'
  | 'MOVE_TO_TARGET'
  | 'WORK'
  | 'RETURN_TO_STORAGE'
  | 'SEEKING_FOOD'
  | 'SEEKING_WARMTH'
  | 'GATHERING'
  | 'COMBAT';

export type EnemyType = 'wolf' | 'bear' | 'bandit' | 'bandit_boss';

export type GameStatus = 'playing' | 'victory' | 'gameover' | 'endless';

export type CellOccupantType =
  | 'empty'
  | 'building'
  | 'tree'
  | 'rock'
  | 'iron_ore'
  | 'berry'
  | 'water';

export interface GridCell {
  x: number;
  z: number;
  occupantType: CellOccupantType;
  occupantId?: string;
  walkable: boolean;
}

export interface BuildingLevelConfig {
  level: number;
  maxHp: number;
  cost: Partial<Resources>;
  description: string;
  housingCapacity?: number;
  firewoodSaving?: number; // 0.2 = burns 20% less
  storageBonus?: number;
  productionBonus?: number;
  attackDamage?: number;
  attackRange?: number;
}

export interface BuildingConfig {
  type: BuildingType;
  nameLao: string;
  nameEn: string;
  category: BuildingCategory;
  size: [number, number]; // [widthX, depthZ] in grid cells
  color: string;
  accentColor: string;
  height: number;
  levels: BuildingLevelConfig[];
}

export interface BuildingEntity {
  id: string;
  type: BuildingType;
  gridX: number;
  gridZ: number;
  size: [number, number];
  rotation: number; // 0, 90, 180, 270
  level: number;
  hp: number;
  maxHp: number;
  isConstructed: boolean;
  constructionProgress: number; // 0 to 100
  constructionPaused?: boolean; // The player told builders to leave it
  delivered?: Partial<Resources>; // Materials that have reached the site
  attackCooldown?: number;
  hallProgress?: number; // Campfire only: set while it is being built into the Town Hall
}

export interface NatureNodeEntity {
  id: string;
  type: 'tree' | 'rock' | 'iron_ore' | 'berry';
  gridX: number;
  gridZ: number;
  amount: number;
  maxAmount: number;
  scale: number;
  rotation: number;
}

/** A stranger who has come out of the forest and is not part of the village yet. */
export interface WandererEntity {
  id: string;
  name: string;
  x: number;
  z: number;
  /** Where they came from, and where they return if turned away. */
  entryX: number;
  entryZ: number;
  rotationY: number;
  path: [number, number][];
  status: 'arriving' | 'waiting' | 'leaving';
}

/** A beast lying where it fell, waiting to be skinned. */
export interface CarcassEntity {
  id: string;
  kind: EnemyType;
  x: number;
  z: number;
  meat: number;
  hides: number;
  /** Day count, with the time of day as a fraction, after which it is gone. */
  expiresAt: number;
}

export interface VillagerEntity {
  id: string;
  name: string;
  job: JobType;
  workplaceId?: string; // Building this villager is employed at
  x: number; // World X
  z: number; // World Z
  rotationY: number;
  hp: number;
  maxHp: number;
  hunger: number; // 0-100
  warmth: number; // 0-100
  state: VillagerState;
  statusText: string;
  path: Array<[number, number]>; // World coordinates waypoints [wx, wz]
  targetEntityId?: string;
  targetType?: 'nature' | 'building' | 'storage' | 'enemy' | 'deer' | 'withdraw' | 'deliver' | 'unload' | 'sticks' | 'fetch' | 'carcass';
  // Set while fetching or carrying materials for a building site
  haulSiteId?: string;
  haulResource?: ResourceType;
  haulAmount?: number;
  workTimer: number;
  workDuration: number;
  carryingResource?: ResourceType;
  carryingAmount: number;
  /** Material kept on their back for a building site; not part of the store. */
  pouchResource?: ResourceType;
  pouchAmount?: number;
  /** The house this villager sleeps in; without one they sleep by the fire. */
  homeId?: string;
  /** The last meal this villager sat down to. */
  lastMeal?: string;
  hasCoat?: boolean;
  /** Hides carried home along with the meat. */
  carryingHide?: number;
  /** What was last stored without being carried, so it can be announced. */
  made?: { resource: ResourceType; amount: number; count: number };
  /** Set while the current work is building a site. */
  constructing?: boolean;
  attackCooldown: number;
}

export interface EnemyEntity {
  id: string;
  type: EnemyType;
  nameLao: string;
  x: number;
  z: number;
  rotationY: number;
  hp: number;
  maxHp: number;
  damage: number;
  attackRange: number;
  moveSpeed: number;
  attackCooldown: number;
  rewardFood?: number;
  rewardIron?: number;
  targetId?: string;
  targetKind?: 'villager' | 'building';
  isBoss?: boolean;
}

/** A game animal that hunters bring home as food. */
export interface DeerEntity {
  id: string;
  x: number;
  z: number;
  rotationY: number;
  targetX: number;
  targetZ: number;
  rest: number; // Seconds left grazing before moving again
}

export interface ProjectileEntity {
  id: string;
  fromX: number;
  fromY: number;
  fromZ: number;
  toX: number;
  toY: number;
  toZ: number;
  progress: number; // 0 to 1
  color: string;
}
