import { BuildingEntity, ResourceType } from '../types/game.types';
import { firewoodCapacity } from './firewood';
import { isMineralResource, mineralCapacity } from './equipment';

/**
 * Single source of truth for per-resource maximum storage caps & upgrade conditions.
 *
 * Base capacities come from the village center (Campfire -> Town Hall Lv.1/2/3).
 * Specialist buildings add dedicated storage for their own resource when built/upgraded.
 */

const BASE_CAPS: Record<'wood' | 'food' | 'hide' | 'herb', [number, number, number, number]> = {
  //        [Campfire, TownHall Lv.1, Lv.2, Lv.3]
  wood: [100, 250, 500, 900],
  food: [80, 200, 450, 800],
  hide: [20, 60, 120, 200],
  herb: [20, 50, 100, 180],
};

function hallTier(buildings: BuildingEntity[]): 0 | 1 | 2 | 3 {
  const hall = buildings.find((b) => b.type === 'town_hall' && b.isConstructed);
  if (!hall) return 0;
  return Math.min(3, Math.max(1, hall.level)) as 1 | 2 | 3;
}

function bonusFrom(
  buildings: BuildingEntity[],
  types: BuildingEntity['type'][],
  perLevel: [number, number]
): number {
  return buildings
    .filter((b) => b.isConstructed && types.includes(b.type))
    .reduce((sum, b) => sum + (perLevel[b.level - 1] ?? perLevel[0]), 0);
}

/** Maximum storage capacity for a specific resource given the village's constructed buildings. */
export function resourceCapacity(resource: ResourceType, buildings: BuildingEntity[]): number {
  if (resource === 'firewood') return firewoodCapacity(buildings);
  if (isMineralResource(resource)) return mineralCapacity(buildings);

  const tier = hallTier(buildings);
  if (resource === 'wood') {
    return BASE_CAPS.wood[tier] + bonusFrom(buildings, ['woodcutter'], [50, 100]);
  }
  if (resource === 'food') {
    return (
      BASE_CAPS.food[tier] +
      bonusFrom(buildings, ['forager_hut', 'hunting_lodge', 'farm'], [40, 80])
    );
  }
  if (resource === 'hide') {
    return (
      BASE_CAPS.hide[tier] +
      bonusFrom(buildings, ['hunting_lodge'], [20, 40]) +
      bonusFrom(buildings, ['tailor'], [25, 50])
    );
  }
  if (resource === 'herb') {
    return BASE_CAPS.herb[tier] + bonusFrom(buildings, ['apothecary'], [40, 80]);
  }
  return BASE_CAPS.wood[tier];
}

/** Clear Lao tooltip explaining which building to build or upgrade to raise a resource's cap. */
export function storageUpgradeHint(resource: ResourceType): string {
  switch (resource) {
    case 'wood':
      return 'ເພີ່ມຄວາມຈຸ: ອັບເກດ ສາງກາງໝູ່ບ້ານ ຫຼື ສ້າງ/ອັບເກດ ໂຮງຕັດຟືນ (+50/+100)';
    case 'food':
      return 'ເພີ່ມຄວາມຈຸ: ອັບເກດ ສາງກາງໝູ່ບ້ານ ຫຼື ສ້າງ/ອັບເກດ ໄຮ່ນາ, ໂຮງເກັບຂອງປ່າ, ໂຮງລ່າສັດ (+40/+80)';
    case 'firewood':
      return 'ເພີ່ມຄວາມຈຸ: ສ້າງ/ອັບເກດ ໂຮງຕັດຟືນ (+60/+120)';
    case 'hide':
      return 'ເພີ່ມຄວາມຈຸ: ອັບເກດ ສາງກາງໝູ່ບ້ານ, ໂຮງລ່າສັດ ຫຼື ໂຮງຫຍິບ';
    case 'herb':
      return 'ເພີ່ມຄວາມຈຸ: ອັບເກດ ສາງກາງໝູ່ບ້ານ ຫຼື ສ້າງ/ອັບເກດ ໂຮງຢາສະໝຸນໄພ (+40/+80)';
    case 'stone':
    case 'iron':
    case 'coal':
      return 'ເພີ່ມຄວາມຈຸ: ສ້າງ/ອັບເກດ ສາງເກັບເຄື່ອງ (+120/+260)';
  }
}
