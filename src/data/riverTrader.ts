import { create } from 'zustand';
import { EquipmentId, ResourceType, Season } from '../types/game.types';
import { useGameStore } from '../store/useGameStore';
import { useUIStore } from '../store/useUIStore';
import { EQUIPMENT_CONFIG, gearCapacity, hasGearStore, totalGearCount } from './equipment';
import { playSfx } from '../utils/audioManager';

export type TraderStatus = 'AWAY' | 'ARRIVING' | 'DOCKED' | 'DEPARTING';

export interface TradeOffer {
  id: string;
  labelLao: string;
  giveResource: ResourceType;
  giveAmount: number;
  receiveResource?: ResourceType;
  receiveAmount?: number;
  receiveEquipment?: EquipmentId;
  stock: number;
}

export const RESOURCE_LAO: Record<ResourceType, { name: string; icon: string }> = {
  wood: { name: 'ໄມ້', icon: '🪵' },
  stone: { name: 'ຫີນ', icon: '🪨' },
  food: { name: 'ອາຫານ', icon: '🍖' },
  firewood: { name: 'ຟືນ', icon: '🔥' },
  iron: { name: 'ເຫຼັກ', icon: '⛓️' },
  hide: { name: 'ໜັງສັດ', icon: '🦌' },
  herb: { name: 'ສະໝຸນໄພ', icon: '🌿' },
  coal: { name: 'ຖ່ານຫີນ', icon: '🪨' },
};

const OFFER_POOL: Array<Omit<TradeOffer, 'id'>> = [
  {
    labelLao: 'ແລກໄມ້ ເອົາ ແຮ່ເຫຼັກ',
    giveResource: 'wood',
    giveAmount: 25,
    receiveResource: 'iron',
    receiveAmount: 10,
    stock: 3,
  },
  {
    labelLao: 'ແລກໜັງສັດ ເອົາ ຖ່ານຫີນ',
    giveResource: 'hide',
    giveAmount: 6,
    receiveResource: 'coal',
    receiveAmount: 12,
    stock: 3,
  },
  {
    labelLao: 'ແລກອາຫານ ເອົາ ສະໝຸນໄພ',
    giveResource: 'food',
    giveAmount: 18,
    receiveResource: 'herb',
    receiveAmount: 6,
    stock: 3,
  },
  {
    labelLao: 'ແລກໄມ້ ເອົາ ຫີນກໍ່ສ້າງ',
    giveResource: 'wood',
    giveAmount: 20,
    receiveResource: 'stone',
    receiveAmount: 18,
    stock: 3,
  },
  {
    labelLao: 'ແລກໜັງສັດ ເອົາ ອາຫານແຫ້ງ',
    giveResource: 'hide',
    giveAmount: 5,
    receiveResource: 'food',
    receiveAmount: 22,
    stock: 3,
  },
  {
    labelLao: 'ແລກຫີນ ເອົາ ຟືນແຫ້ງ',
    giveResource: 'stone',
    giveAmount: 15,
    receiveResource: 'firewood',
    receiveAmount: 18,
    stock: 3,
  },
  {
    labelLao: 'ແລກໄມ້ ເອົາ ດາບເຫຼັກ',
    giveResource: 'wood',
    giveAmount: 35,
    receiveEquipment: 'iron_sword',
    stock: 1,
  },
  {
    labelLao: 'ແລກໜັງສັດ ເອົາ ທະນູເຫຼັກ',
    giveResource: 'hide',
    giveAmount: 8,
    receiveEquipment: 'iron_bow',
    stock: 1,
  },
  {
    labelLao: 'ແລກອາຫານ ເອົາ ເກາະເຫຼັກ',
    giveResource: 'food',
    giveAmount: 32,
    receiveEquipment: 'iron_armor',
    stock: 1,
  },
  {
    labelLao: 'ແລກໄມ້ ເອົາ ຖົງຂົນຂອງໜັງ',
    giveResource: 'wood',
    giveAmount: 28,
    receiveEquipment: 'leather_pack',
    stock: 1,
  },
  {
    labelLao: 'ແລກໜັງສັດ ເອົາ ດາບເຫຼັກກ້າ',
    giveResource: 'hide',
    giveAmount: 14,
    receiveEquipment: 'steel_sword',
    stock: 1,
  },
  {
    labelLao: 'ແລກໄມ້ ເອົາ ທະນູເຫຼັກກ້າ',
    giveResource: 'wood',
    giveAmount: 55,
    receiveEquipment: 'steel_bow',
    stock: 1,
  },
  {
    labelLao: '🔥 ແລກຖ່ານຫີນ ເອົາ ດາບໄຟບູຮານ',
    giveResource: 'coal',
    giveAmount: 22,
    receiveEquipment: 'flame_sword',
    stock: 1,
  },
];

function rollOffers(year: number, season: Season, pierLevel: number, allowGear: boolean): TradeOffer[] {
  const pool = OFFER_POOL.filter((o) => {
    if (!o.receiveEquipment) return true;
    if (!allowGear) return false;
    if (
      pierLevel < 2 &&
      (o.receiveEquipment.startsWith('steel_') || o.receiveEquipment === 'flame_sword')
    ) {
      return false;
    }
    return true;
  });
  const count = pierLevel >= 2 ? 6 : 4;
  const shuffled = [...pool].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, count).map((o, idx) => ({
    ...o,
    id: `offer_${year}_${season}_${idx}_${Math.floor(Math.random() * 10000)}`,
  }));
}

interface RiverTraderState {
  status: TraderStatus;
  boatProgress: number; // 0 (far west) -> 1 (docked) -> 2 (far east)
  dockedUntilDay: number;
  nextVisitDay: number;
  offers: TradeOffer[];
  modalOpen: boolean;
  openModal: () => void;
  closeModal: () => void;
  tick: (dt: number, totalDayFloat: number, season: Season) => void;
  executeTrade: (offerId: string) => boolean;
  reset: () => void;
}

export const useRiverTraderStore = create<RiverTraderState>((set, get) => ({
  status: 'AWAY',
  boatProgress: 0,
  dockedUntilDay: 0,
  nextVisitDay: 3,
  offers: [],
  modalOpen: false,

  openModal: () => set({ modalOpen: true }),
  closeModal: () => set({ modalOpen: false }),

  reset: () =>
    set({
      status: 'AWAY',
      boatProgress: 0,
      dockedUntilDay: 0,
      nextVisitDay: 3,
      offers: [],
      modalOpen: false,
    }),

  tick: (dt, totalDayFloat, season) => {
    const state = get();
    const game = useGameStore.getState();
    const pier = game.buildings.find((b) => b.type === 'pier' && b.isConstructed);

    if (state.status === 'AWAY') {
      // River trading requires a constructed Pier (ທ່າເຮືອ) and an unfrozen river
      if (!pier || season === 'winter') return;
      if (totalDayFloat >= state.nextVisitDay) {
        set({
          status: 'ARRIVING',
          boatProgress: 0,
          offers: rollOffers(game.year, season, pier.level, hasGearStore(game.buildings)),
        });
      }
      return;
    }

    if (state.status === 'ARRIVING') {
      if (!pier || season === 'winter') {
        set({ status: 'DEPARTING' });
        return;
      }
      const next = Math.min(1, state.boatProgress + dt * 0.14);
      if (next >= 1) {
        playSfx('boat_bell');
        useUIStore
          .getState()
          .showNotification('⛵ ເຮືອພໍ່ຄ້າທາງນ້ຳມາຈອດທີ່ທ່າເຮືອແລ້ວ! ກົດເພື່ອແລກປ່ຽນສິນຄ້າ');
        set({
          status: 'DOCKED',
          boatProgress: 1,
          dockedUntilDay: totalDayFloat + 1.0,
        });
      } else {
        set({ boatProgress: next });
      }
      return;
    }

    if (state.status === 'DOCKED') {
      if (!pier || season === 'winter' || totalDayFloat >= state.dockedUntilDay) {
        const interval = pier && pier.level >= 2 ? 2 : 3;
        set({
          status: 'DEPARTING',
          modalOpen: false,
          nextVisitDay: Math.floor(totalDayFloat) + interval,
        });
      }
      return;
    }

    if (state.status === 'DEPARTING') {
      const next = Math.min(2, state.boatProgress + dt * 0.14);
      if (next >= 2) {
        set({ status: 'AWAY', boatProgress: 0 });
      } else {
        set({ boatProgress: next });
      }
    }
  },

  executeTrade: (offerId) => {
    const state = get();
    if (state.status !== 'DOCKED') return false;
    const offer = state.offers.find((o) => o.id === offerId);
    if (!offer || offer.stock <= 0) return false;

    const game = useGameStore.getState();
    if ((game.resources[offer.giveResource] ?? 0) < offer.giveAmount) return false;

    if (offer.receiveEquipment) {
      if (!hasGearStore(game.buildings)) return false;
      if (totalGearCount(game.gear) >= gearCapacity(game.buildings)) return false;
    }

    game.consumeResource(offer.giveResource, offer.giveAmount);
    if (offer.receiveResource && offer.receiveAmount) {
      const r = offer.receiveResource;
      const amt = offer.receiveAmount;
      useGameStore.setState((s) => ({
        resources: {
          ...s.resources,
          [r]: (s.resources[r] ?? 0) + amt,
        },
      }));
    } else if (offer.receiveEquipment) {
      const eq = offer.receiveEquipment;
      useGameStore.setState((s) => ({
        gear: {
          ...s.gear,
          [eq]: (s.gear[eq] ?? 0) + 1,
        },
      }));
    }

    playSfx('trade_coin');
    set({
      offers: state.offers.map((o) => (o.id === offerId ? { ...o, stock: o.stock - 1 } : o)),
    });
    const receivedLabel = offer.receiveEquipment
      ? EQUIPMENT_CONFIG[offer.receiveEquipment].nameLao
      : `${offer.receiveAmount} ${RESOURCE_LAO[offer.receiveResource!].name}`;
    useUIStore.getState().showNotification(`⛵ ແລກປ່ຽນສຳເລັດ: ໄດ້ຮັບ ${receivedLabel}`);
    return true;
  },
}));
