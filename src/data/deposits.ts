import { BuildingEntity, BuildingType, NatureNodeEntity } from '../types/game.types';

export type MineBuildingType = 'quarry' | 'iron_mine' | 'coal_mine';

export const isMineBuilding = (type: BuildingType): type is MineBuildingType =>
  type === 'quarry' || type === 'iron_mine' || type === 'coal_mine';

/** Mineral resource stored in each mine's local ore stockpile. */
export const MINE_RESOURCE: Record<MineBuildingType, 'stone' | 'iron' | 'coal'> = {
  quarry: 'stone',
  iron_mine: 'iron',
  coal_mine: 'coal',
};

/** Max ore that miners can pile up at the mine before a mine_hauler must haul it away. */
const MINE_STOCK_CAP = [40, 80];

export const mineStockCapacity = (building: BuildingEntity): number =>
  MINE_STOCK_CAP[building.level - 1] ?? MINE_STOCK_CAP[0];

/** Max distance (in grid tiles between centers) a mining building can be placed from its deposit. */
export const MINING_PROXIMITY_RADIUS = 5;

/** Maps each mining building type to the mineral deposit node type it requires nearby. */
export const REQUIRED_DEPOSIT_FOR_BUILDING: Partial<
  Record<BuildingType, NatureNodeEntity['type']>
> = {
  quarry: 'rock',
  iron_mine: 'iron_ore',
  coal_mine: 'coal_ore',
};

export function depositNameLao(type: NatureNodeEntity['type']): string {
  if (type === 'rock') return 'ແຫຼ່ງຫີນໃຫຍ່';
  if (type === 'iron_ore') return 'ແຫຼ່ງແຮ່ເຫຼັກ';
  if (type === 'coal_ore') return 'ແຫຼ່ງຖ່ານຫີນ';
  return 'ແຫຼ່ງຊັບພະຍາກອນ';
}

export function nodeCenterGrid(node: NatureNodeEntity): [number, number] {
  const [w, d] = node.size ?? [1, 1];
  return [node.gridX + w / 2, node.gridZ + d / 2];
}

/** True if `type` doesn't need a deposit, or if a matching deposit is within MINING_PROXIMITY_RADIUS. */
export function isNearMatchingDeposit(
  type: BuildingType,
  gridX: number,
  gridZ: number,
  w: number,
  d: number,
  natureNodes: NatureNodeEntity[]
): boolean {
  const required = REQUIRED_DEPOSIT_FOR_BUILDING[type];
  if (!required) return true;

  const bx = gridX + w / 2;
  const bz = gridZ + d / 2;
  const maxDist = MINING_PROXIMITY_RADIUS + 0.5;

  return natureNodes.some((n) => {
    if (n.type !== required) return false;
    const [nx, nz] = nodeCenterGrid(n);
    return Math.hypot(bx - nx, bz - nz) <= maxDist;
  });
}

/** Returns matching deposits within range of a mining workplace (used by miner AI). */
export function depositsNearWorkplace(
  workplace: BuildingEntity,
  natureNodes: NatureNodeEntity[]
): NatureNodeEntity[] {
  const required = REQUIRED_DEPOSIT_FOR_BUILDING[workplace.type];
  if (!required) return [];

  const bx = workplace.gridX + workplace.size[0] / 2;
  const bz = workplace.gridZ + workplace.size[1] / 2;
  const maxDist = MINING_PROXIMITY_RADIUS + 1.5;

  return natureNodes.filter((n) => {
    if (n.type !== required) return false;
    const [nx, nz] = nodeCenterGrid(n);
    return Math.hypot(bx - nx, bz - nz) <= maxDist;
  });
}
