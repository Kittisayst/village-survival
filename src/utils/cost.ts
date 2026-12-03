import { ResourceType, Resources } from '../types/game.types';

export const RESOURCE_LABELS: Record<ResourceType, { icon: string; name: string }> = {
  wood: { icon: '🪵', name: 'ໄມ້' },
  stone: { icon: '🪨', name: 'ຫີນ' },
  food: { icon: '🌾', name: 'ອາຫານ' },
  firewood: { icon: '🔥', name: 'ຟືນ' },
  iron: { icon: '⚔️', name: 'ເຫຼັກ' },
  hide: { icon: '🟫', name: 'ໜັງສັດ' },
  herb: { icon: '🌿', name: 'ສະໝຸນໄພ' },
  coal: { icon: '⬛', name: 'ຖ່ານຫີນ' },
};

/** The resources a cost actually asks for. */
export const costEntries = (cost: Partial<Resources>) =>
  (Object.entries(cost) as [ResourceType, number][])
    .filter(([, amount]) => amount > 0)
    .map(([type, amount]) => ({ type, amount, ...RESOURCE_LABELS[type] }));

export const formatCost = (cost: Partial<Resources>): string =>
  costEntries(cost)
    .map((c) => `${c.icon} ${c.name} ${c.amount}`)
    .join(' • ') || 'ຟຣີ';
