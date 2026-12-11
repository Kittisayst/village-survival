export type ResourceType =
  | 'wood'
  | 'stone'
  | 'food'
  | 'firewood'
  | 'iron'
  | 'hide'
  | 'herb'
  | 'coal';

export type Resources = Record<ResourceType, number>;

export type Season = 'spring' | 'summer' | 'autumn' | 'winter';

export type MapId = 'river_valley' | 'twin_banks';

export type DifficultyId = 'relaxed' | 'normal' | 'brutal';

export interface ActiveVillageEvent {
  eventId: string;
  dayTriggered: number;
  /** Speed before the modal auto-paused so closing resumes smoothly. */
  resumeSpeed: 0 | 1 | 2;
}

export type BuildingType =
  | 'campfire'
  | 'town_hall'
  | 'house'
  | 'farm'
  | 'fishing_hut'
  | 'woodcutter'
  | 'forager_hut'
  | 'hunting_lodge'
  | 'workshop'
  | 'quarry'
  | 'iron_mine'
  | 'coal_mine'
  | 'apothecary'
  | 'gear_store'
  | 'tailor'
  | 'toolsmith'
  | 'barracks'
  | 'watchtower'
  | 'wall'
  | 'gate'
  | 'pier'
  | 'bridge'
  | 'ancient_altar';

export type BuildingCategory = 'housing' | 'economy' | 'defense';

export type JobType =
  | 'laborer'
  | 'builder'
  | 'lumberjack'
  | 'farmer'
  | 'miner'
  | 'mine_hauler'
  | 'forager'
  | 'fisher'
  | 'hunter'
  | 'guard'
  | 'tailor'
  | 'toolsmith'
  | 'healer'
  | 'soldier'
  | 'shieldbearer'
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

export type EquipmentId =
  | 'leather_coat'
  | 'fur_coat'
  | 'leather_pack'
  | 'iron_armor'
  | 'steel_armor'
  | 'wooden_spear'
  | 'iron_sword'
  | 'steel_sword'
  | 'flame_sword'
  | 'wooden_bow'
  | 'iron_bow'
  | 'steel_bow'
  | 'iron_shield'
  | 'steel_shield'
  | 'iron_tool'
  | 'steel_tool'
  | 'wooden_cart'
  | 'steel_cart';

export type EquipmentSlot = 'body' | 'hand';

export type GearStock = Record<EquipmentId, number>;

export type VillagerTrait =
  | 'brave'
  | 'diligent'
  | 'hardy'
  | 'swift'
  | 'crafty'
  | 'sturdy'
  | 'keen'
  | 'brawny'
  | 'gentle'
  | 'clever';

export type EnemyType =
  | 'wolf'
  | 'bear'
  | 'alpha_wolf'
  | 'shadow_wolf'
  | 'alpha_bear'
  | 'bandit'
  | 'bandit_archer'
  | 'bandit_raider'
  | 'bandit_thief'
  | 'bandit_captain'
  | 'bandit_boss';

export type SpecialNightType = 'none' | 'blood_moon' | 'blizzard' | 'monsoon';

export interface ExpeditionChoice {
  id: string;
  labelLao: string;
  stat: 'str' | 'agi' | 'int';
  difficulty: number;
  rewardHint: string;
}

export interface ActiveExpedition {
  id: string;
  siteId: string;
  siteNameLao: string;
  crewIds: string[];
  departDay: number;
  arriveDay: number;
  returnDay: number;
  status: 'traveling' | 'event' | 'returning';
  eventTitle?: string;
  eventText?: string;
  choices?: ExpeditionChoice[];
  resolvedSummary?: string;
  lootResources?: Partial<Resources>;
  lootRelics?: number;
  lootEquipment?: EquipmentId;
  lootSurvivor?: boolean;
}

export interface ChronicleEntry {
  id: string;
  day: number;
  year: number;
  icon: string;
  text: string;
}

export type GameStatus = 'playing' | 'victory' | 'gameover' | 'endless';

export type CellOccupantType =
  | 'empty'
  | 'building'
  | 'tree'
  | 'rock'
  | 'iron_ore'
  | 'coal_ore'
  | 'berry'
  | 'mushroom'
  | 'herb'
  | 'water';

export type RoadType = 'dirt' | 'stone';

export type TerrainType = 'land' | 'water';

export interface GridCell {
  x: number;
  z: number;
  terrain: TerrainType;
  occupantType: CellOccupantType;
  occupantId?: string;
  walkable: boolean;
  road?: RoadType;
}

export interface BuildingLevelConfig {
  level: number;
  maxHp: number;
  cost: Partial<Resources>;
  description: string;
  /** Constructed buildings required to upgrade to this level. */
  requiresBuildings?: BuildingType[];
  /** Minimum level of specific buildings required to upgrade to this level. */
  requiresLevel?: Partial<Record<BuildingType, number>>;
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
  /** Maximum number of this building type allowed in the village. */
  maxCount?: number;
  /** Building type that must be constructed before this one can be placed (legacy single). */
  requiresBuilding?: BuildingType;
  /** All building types that must be constructed before this one can be placed. */
  requiresBuildings?: BuildingType[];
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
  constructionPriority?: boolean; // Player marked as priority ("ສ້າງດ່ວນ")
  delivered?: Partial<Resources>; // Materials that have reached the site
  attackCooldown?: number;
  hallProgress?: number; // Campfire only: set while it is being built into the Town Hall
  /** Items queued to be crafted at this workshop (tailor / toolsmith). */
  craftQueue?: Partial<Record<EquipmentId, number>>;
  /** Mined ore piled at this quarry / iron_mine / coal_mine awaiting a mine_hauler. */
  oreStock?: number;
  /** Firewood stored in a House's hearth (0..HOUSE_FIREWOOD_CAPACITY) for nightly warmth. */
  firewoodStock?: number;
  /** True while this House's hearth is burning for the current night. */
  heatedTonight?: boolean;
  /** Fractional firewood debt used to honor Lv.2 (-20%) & Lv.3 (-40%) house savings. */
  firewoodDebt?: number;
}

export interface NatureNodeEntity {
  id: string;
  type: 'tree' | 'rock' | 'iron_ore' | 'coal_ore' | 'berry' | 'mushroom' | 'herb';
  gridX: number;
  gridZ: number;
  /** Footprint in grid cells (defaults to [1, 1]; large mineral deposits use [2, 2]). */
  size?: [number, number];
  /** True for permanent mineral deposits that never deplete. */
  infinite?: boolean;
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
  gender: 'male' | 'female';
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
  targetType?: 'nature' | 'building' | 'storage' | 'enemy' | 'deer' | 'withdraw' | 'deliver' | 'unload' | 'sticks' | 'fetch' | 'carcass' | 'heal' | 'collect_ore' | 'deposit_mine' | 'fetch_home_fuel' | 'deposit_home_fuel';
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
  /** Legacy save field migrated to equippedBody. */
  hasCoat?: boolean;
  equippedBody?: EquipmentId;
  equippedHand?: EquipmentId;
  /** Item currently being crafted at tailor/toolsmith. */
  craftingItemId?: EquipmentId;
  /** RPG progression & attributes. */
  level: number;
  xp: number;
  str: number;
  agi: number;
  int: number;
  trait: VillagerTrait;
  /** Short-lived 3D speech bubble shown above the villager. */
  speech?: { text: string; until: number };
  /** Hides carried home along with the meat. */
  carryingHide?: number;
  /** What was last stored without being carried, so it can be announced. */
  made?: { resource: ResourceType; amount: number; count: number };
  /** Set while the current work is building a site. */
  constructing?: boolean;
  /** Watchtower ID when this archer is physically stationed on top of a tower. */
  garrisonedBuildingId?: string;
  /** Lifetime enemy kills for Veteran Medals. */
  kills?: number;
  /** Completed river expeditions. */
  expeditionsDone?: number;
  /** Active affliction cured by the Apothecary or resting indoors. */
  illness?: 'poison' | 'frostbite';
  /** Seconds remaining for periodic illness ticks / recovery. */
  illnessTimer?: number;
  /** Set while away on a river expedition (hidden from map & safe from local raids). */
  onExpeditionId?: string;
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
  rewardCoal?: number;
  rewardRelic?: number;
  targetId?: string;
  targetKind?: 'villager' | 'building';
  isBoss?: boolean;
  isMiniBoss?: boolean;
  stolenResource?: ResourceType;
  stolenAmount?: number;
  fleeing?: boolean;
}

/** A game animal that hunters bring home as food. */
export interface DeerEntity {
  id: string;
  /** Defaults to 'deer'; 'boar' fights back when hunted and drops extra meat + hides. */
  kind?: 'deer' | 'boar';
  x: number;
  z: number;
  rotationY: number;
  targetX: number;
  targetZ: number;
  rest: number; // Seconds left grazing before moving again
  /** Wild boars have HP and fight back against the hunter who shot them. */
  hp?: number;
  maxHp?: number;
  aggroHunterId?: string;
  attackCooldown?: number;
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
