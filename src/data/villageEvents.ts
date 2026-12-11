import {
  EquipmentId,
  Resources,
  Season,
  VillagerEntity,
  VillagerTrait,
} from '../types/game.types';
import { GameState, useGameStore } from '../store/useGameStore';
import { useUIStore } from '../store/useUIStore';
import { isFounded, isVillageCenter } from './buildingsConfig';
import { autoAssignHousing, populationCap } from './housing';
import { isFighter } from './jobsConfig';
import { isRaidDay } from './wavesConfig';
import { computeMaxHp, rollVillagerStats } from './villagerStats';
import { EQUIPMENT_CONFIG, gearCapacity, totalGearCount } from './equipment';
import { gridManager } from '../engine/GridManager';

export interface VillageEventChoice {
  id: string;
  labelLao: string;
  hintLao: string;
  cost?: Partial<Resources>;
  /** Optional custom requirement check (e.g. minimum soldiers). */
  canChoose?: (s: GameState) => { ok: boolean; reason?: string };
  resolve: (s: GameState) => { tone: 'good' | 'mixed' | 'risk'; summaryLao: string };
}

export interface VillageEventDef {
  id: string;
  icon: string;
  titleLao: string;
  descriptionLao: string;
  minDay?: number;
  seasons?: Season[];
  condition?: (s: GameState) => boolean;
  choices: VillageEventChoice[];
}

const EVENT_NAMES = [
  'ທ້າວ ສິງ',
  'ນາງ ຄຳໃສ',
  'ທ້າວ ແສງ',
  'ນາງ ພິມ',
  'ທ້າວ ອິນ',
  'ນາງ ຕຸ້ຍ',
  'ທ້າວ ລິດ',
  'ນາງ ແພງ',
];

function recruitEventVillager(
  preferredTrait?: VillagerTrait,
  startLevel = 1
): VillagerEntity | null {
  const s = useGameStore.getState();
  if (s.villagers.length >= populationCap(s.buildings) + 2) return null;
  const center = s.buildings.find(isVillageCenter);
  const [cx, cz] = center
    ? gridManager.gridToWorldCenter(center.gridX, center.gridZ, center.size[0], center.size[1])
    : [0, 0];

  const id = `v_evt_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
  const name = EVENT_NAMES[Math.floor(Math.random() * EVENT_NAMES.length)];
  const rolled = rollVillagerStats(id);
  const trait = preferredTrait ?? rolled.trait;
  const level = startLevel;
  const maxHp = computeMaxHp('laborer', level, rolled.str, trait);
  const newcomer: VillagerEntity = {
    id,
    name,
    gender: name.startsWith('ນາງ') ? 'female' : 'male',
    job: 'laborer',
    x: cx + (Math.random() - 0.5) * 3,
    z: cz + 2.4,
    rotationY: 0,
    hp: maxHp,
    maxHp,
    hunger: 85,
    warmth: 90,
    state: 'IDLE',
    statusText: 'ເຂົ້າຮ່ວມໝູ່ບ້ານໃໝ່',
    path: [],
    workTimer: 0,
    workDuration: 2,
    carryingAmount: 0,
    attackCooldown: 0,
    ...rolled,
    level,
    trait,
  };
  const nextVillagers = autoAssignHousing([...s.villagers, newcomer], s.buildings);
  useGameStore.setState({ villagers: nextVillagers });
  return newcomer;
}

function grantGearIfRoom(itemId: EquipmentId): boolean {
  const s = useGameStore.getState();
  const cap = gearCapacity(s.buildings);
  if (cap <= 0 || totalGearCount(s.gear) >= cap) return false;
  useGameStore.setState({
    gear: { ...s.gear, [itemId]: (s.gear[itemId] ?? 0) + 1 },
  });
  return true;
}

function healAllVillagers(amount: number): void {
  const s = useGameStore.getState();
  for (const v of s.villagers) {
    v.hp = Math.min(v.maxHp, v.hp + amount);
    v.warmth = Math.min(100, v.warmth + 15);
  }
  useGameStore.setState({ villagers: [...s.villagers] });
}

function extendFeastMorale(days: number): void {
  const s = useGameStore.getState();
  const now = (s.year - 1) * 25 + s.day + s.timeOfDay;
  useGameStore.setState({
    feastBuffUntilDay: Math.max(s.feastBuffUntilDay, now + days),
  });
}

function spawnEdgeThreat(type: 'wolf' | 'bandit', count: number): void {
  const s = useGameStore.getState();
  const halfW = gridManager.width / 2 - 4;
  const halfH = gridManager.height / 2 - 4;
  for (let i = 0; i < count; i++) {
    const sx = -halfW + 1 + i * 1.2;
    const sz = (Math.random() - 0.5) * halfH;
    s.spawnEnemy(type, sx, sz);
  }
}

export const VILLAGE_EVENTS: VillageEventDef[] = [
  {
    id: 'wounded_traveler',
    icon: '🩹',
    titleLao: 'ນັກເດີນທາງບາດເຈັບໜ້າໝູ່ບ້ານ',
    descriptionLao:
      'ນັກເດີນທາງຄົນໜຶ່ງລົ້ມຟຸບຢູ່ຊາຍປ່າໃກ້ໝູ່ບ້ານ ມີບາດແຜຈາກສັດປ່າ ແລະ ຂໍຄວາມຊ່ວຍເຫຼືອ.',
    choices: [
      {
        id: 'heal_and_welcome',
        labelLao: '🌿 ປິ່ນປົວດ້ວຍອາຫານ & ສະໝຸນໄພ',
        hintLao: 'ໃຊ້ 8 ອາຫານ (+2 ສະໝຸນໄພຖ້າມີ) — ໂອກາດສູງທີ່ຈະເຂົ້າຮ່ວມໝູ່ບ້ານ Lv.2',
        cost: { food: 8 },
        resolve: (s) => {
          s.consumeResource('food', 8);
          if (s.resources.herb >= 2) s.consumeResource('herb', 2);
          const recruited = recruitEventVillager('brave', 2);
          if (recruited) {
            return {
              tone: 'good',
              summaryLao: `✅ ${recruited.name} (Lv.2) ຫາຍດີແລ້ວ ແລະ ຂໍເຂົ້າຮ່ວມປົກປ້ອງໝູ່ບ້ານ!`,
            };
          }
          s.depositResource('iron', 8);
          s.depositResource('hide', 4);
          return {
            tone: 'good',
            summaryLao: '✅ ນັກເດີນທາງຊາບຊຶ້ງໃຈ ມອບ +8 ເຫຼັກ ແລະ +4 ໜັງສັດ ກ່ອນອອກເດີນທາງຕໍ່!',
          };
        },
      },
      {
        id: 'shelter_only',
        labelLao: '🔥 ໃຫ້ພັກຜີງໄຟຄືນດຽວ',
        hintLao: 'ບໍ່ເສຍຊັບພະຍາກອນ — ໄດ້ຮັບຄຳຂອບໃຈ & ຂວັນກຳລັງໃຈເລັກນ້ອຍ',
        resolve: (s) => {
          s.depositResource('wood', 10);
          extendFeastMorale(1);
          return {
            tone: 'mixed',
            summaryLao: '🔥 ນັກເດີນທາງພັກຜ່ອນຈົນດີຂຶ້ນ ຊ່ວຍຕັດໄມ້ໄວ້ໃຫ້ +10 ໄມ້ ແລ້ວລາຈາກ.',
          };
        },
      },
      {
        id: 'turn_away',
        labelLao: '🚪 ປະຕິເສດ ເພາະສະບຽງຈຳກັດ',
        hintLao: 'ປອດໄພ ບໍ່ເສຍຫຍັງ',
        resolve: () => ({
          tone: 'mixed',
          summaryLao: 'ນັກເດີນທາງຄ່ອຍໆ ຍ່າງຫາຍເຂົ້າໄປໃນປ່າ. ໝູ່ບ້ານຍັງຄົງສະຫງົບ.',
        }),
      },
    ],
  },
  {
    id: 'bandit_tribute',
    icon: '🏴‍☠️',
    titleLao: 'ລູກນ້ອງໂຈນມາຂູ່ເອົາຄ່າຄຸ້ມຄອງ',
    descriptionLao:
      'ໂຈນສອດແນມ 2 ຄົນມາຢືນຮ້ອງໜ້າຊາຍປ່າ ບອກໃຫ້ສົ່ງສະບຽງໃຫ້ ບໍ່ຊັ້ນພວກມັນຈະບຸກທັນທີ!',
    minDay: 7,
    choices: [
      {
        id: 'bluff_soldiers',
        labelLao: '🛡️ ໃຫ້ນາຍຍາມ/ທະຫານອອກມາຂູ່ກັບ',
        hintLao: 'ຕ້ອງມີນັກສູ້ຢ່າງໜ້ອຍ 2 ຄົນ — ໄລ່ໂຈນໜີ ພ້ອມໄດ້ຂອງຕົກ!',
        canChoose: (s) => {
          const fighters = s.villagers.filter((v) => isFighter(v.job) && !v.onExpeditionId).length;
          return fighters >= 2
            ? { ok: true }
            : { ok: false, reason: `ຕ້ອງມີຍາມ/ທະຫານ 2+ ຄົນ (ປັດຈຸບັນ ${fighters})` };
        },
        resolve: (s) => {
          s.depositResource('iron', 8);
          extendFeastMorale(1.5);
          return {
            tone: 'good',
            summaryLao: '🛡️ ໂຈນເຫັນທະຫານພ້ອມສູ້ກໍ່ຟ້າວແລ່ນໜີ ຖິ້ມອາວຸດເຫຼັກໄວ້ (+8 ເຫຼັກ, +ຂວັນກຳລັງໃຈ)!',
          };
        },
      },
      {
        id: 'pay_tribute',
        labelLao: '🍖 ຍອມຈ່າຍສະບຽງເພື່ອຕັດບັນຫາ',
        hintLao: 'ໃຊ້ 14 ອາຫານ — ໂຈນຍອມຖອຍກັບໂດຍບໍ່ສູ້',
        cost: { food: 14 },
        resolve: (s) => {
          s.consumeResource('food', 14);
          return {
            tone: 'mixed',
            summaryLao: '🍖 ໂຈນຫົວຂວັນແລ້ວແບກອາຫານ 14 ໜ່ວຍໜີໄປ — ໝູ່ບ້ານປອດໄພຈາກການປະທະ.',
          };
        },
      },
      {
        id: 'refuse_fight',
        labelLao: '⚔️ ປະຕິເສດ! ບໍ່ຍອມກົ້ມຫົວໃຫ້ໂຈນ',
        hintLao: 'ໂຈນ 2 ຄົນຈະບຸກເຂົ້າມາທັນທີ — ຖ້າຊະນະໄດ້ຂວັນກຳລັງໃຈ + ເຫຼັກຈາກໂຈນ!',
        resolve: () => {
          spawnEdgeThreat('bandit', 2);
          extendFeastMorale(2);
          return {
            tone: 'risk',
            summaryLao: '⚔️ ໂຈນ 2 ຄົນໂກດແຄ້ນ ແລະ ບຸກເຂົ້າມາແລ້ວ! ກຽມທະຫານສະກັດກັ້ນ!',
          };
        },
      },
    ],
  },
  {
    id: 'forest_bounty',
    icon: '🍄',
    titleLao: 'ພົບດົງເຫັດ ແລະ ສະໝຸນໄພກາງປ່າ',
    descriptionLao:
      'ຄົນຫາຂອງປ່າພົບຮ່ອມຫ້ວຍອຸດົມສົມບູນທີ່ມີເຫັດປ່າ ແລະ ສະໝຸນໄພຂຶ້ນເຕັມ ແຕ່ມີຮອຍຕີນໝາປ່າຢູ່ໃກ້ໆ.',
    seasons: ['spring', 'summer', 'autumn'],
    choices: [
      {
        id: 'gather_careful',
        labelLao: '🧺 ເກັບຢ່າງລະມັດລະວັງ',
        hintLao: 'ໄດ້ +14 ອາຫານ ແລະ +5 ສະໝຸນໄພ (ປອດໄພ 100%)',
        resolve: (s) => {
          s.depositResource('food', 14);
          s.depositResource('herb', 5);
          return {
            tone: 'good',
            summaryLao: '🧺 ຊາວບ້ານເກັບກັບມາໄດ້ຢ່າງປອດໄພ: +14 ອາຫານ ແລະ +5 ສະໝຸນໄພ!',
          };
        },
      },
      {
        id: 'gather_greedy',
        labelLao: '⚡ ເລັ່ງເກັບໃຫ້ໝົດດົງ!',
        hintLao: 'ໄດ້ +26 ອາຫານ, +9 ສະໝຸນໄພ ແຕ່ອາດດຶງດູດໝາປ່າ 1 ໂຕ!',
        resolve: (s) => {
          s.depositResource('food', 26);
          s.depositResource('herb', 9);
          if (Math.random() < 0.55) {
            spawnEdgeThreat('wolf', 1);
            return {
              tone: 'risk',
              summaryLao: '🐺 ໄດ້ +26 ອາຫານ & +9 ສະໝຸນໄພ ແຕ່ໝາປ່າ 1 ໂຕແລ່ນຕາມມາຮອດຊາຍປ່າ!',
            };
          }
          return {
            tone: 'good',
            summaryLao: '✨ ໂຊກດີຫຼາຍ! ເກັບໄດ້ເຕັມກະຕ່າ (+26 ອາຫານ, +9 ສະໝຸນໄພ) ໂດຍບໍ່ພົບສັດປ່າ!',
          };
        },
      },
    ],
  },
  {
    id: 'stranded_merchant',
    icon: '🛒',
    titleLao: 'ກວຽນພໍ່ຄ້າຕິດຕົມໃກ້ໝູ່ບ້ານ',
    descriptionLao:
      'ກວຽນສິນຄ້າຂອງພໍ່ຄ້າຕ່າງແດນລໍ້ຫັກຕິດຕົມຢູ່ແຄມທາງ ເຂົາສະເໜີຕອບແທນຢ່າງງາມຖ້າຊ່ວຍສ້ອມ.',
    choices: [
      {
        id: 'repair_wheel',
        labelLao: '🪵 ມອບໄມ້ຊ່ວຍສ້ອມລໍ້ກວຽນ',
        hintLao: 'ໃຊ້ 15 ໄມ້ — ຮັບ +12 ເຫຼັກ ຫຼື ອຸປະກອນເຫຼັກຟຣີ!',
        cost: { wood: 15 },
        resolve: (s) => {
          s.consumeResource('wood', 15);
          const gifted = grantGearIfRoom('iron_tool');
          if (gifted) {
            return {
              tone: 'good',
              summaryLao: `🎁 ພໍ່ຄ້າຂອບໃຈຫຼາຍ! ມອບ ${EQUIPMENT_CONFIG.iron_tool.nameLao} ເຂົ້າສາງເກັບຂອງ!`,
            };
          }
          s.depositResource('iron', 12);
          s.depositResource('coal', 6);
          return {
            tone: 'good',
            summaryLao: '🎁 ພໍ່ຄ້າຂອບໃຈຫຼາຍ! ມອບ +12 ເຫຼັກ ແລະ +6 ຖ່ານຫີນ ຕອບແທນ!',
          };
        },
      },
      {
        id: 'barter_fuel',
        labelLao: '🔥 ແລກອາຫານກັບຟືນແຫ້ງ & ຖ່ານຫີນ',
        hintLao: 'ໃຊ້ 10 ອາຫານ — ຮັບ +16 ຟືນ & +6 ຖ່ານຫີນ',
        cost: { food: 10 },
        resolve: (s) => {
          s.consumeResource('food', 10);
          s.depositResource('firewood', 16);
          s.depositResource('coal', 6);
          return {
            tone: 'good',
            summaryLao: '🔥 ແລກປ່ຽນສຳເລັດ! ໄດ້ +16 ຟືນ ແລະ +6 ຖ່ານຫີນ ໄວ້ໃຊ້ຍາມໜາວ.',
          };
        },
      },
      {
        id: 'pass_by',
        labelLao: '👋 ຂໍໂທດ ຊ່ວຍບໍ່ໄດ້ໃນຕອນນີ້',
        hintLao: 'ບໍ່ເສຍຊັບພະຍາກອນ',
        resolve: () => ({
          tone: 'mixed',
          summaryLao: 'ພໍ່ຄ້າພະຍາຍາມແກ້ໄຂດ້ວຍຕົວເອງ ແລະ ເດີນທາງອອກໄປໃນຕອນບ່າຍ.',
        }),
      },
    ],
  },
  {
    id: 'orphan_siblings',
    icon: '🧒',
    titleLao: 'ຜູ້ລອດຊີວິດຫຼົງປ່າມາຂໍອາໄສ',
    descriptionLao:
      'ໜຸ່ມນ້ອຍຜູ້ລອດຊີວິດຈາກໝູ່ບ້ານທີ່ຖືກໂຈນປຸ້ນເດີນທາງມາຮອດ ຂໍພຽງອາຫານ ແລະ ບ່ອນຢູ່.',
    choices: [
      {
        id: 'welcome_newcomer',
        labelLao: '🏠 ຮັບເຂົ້າເປັນສະມາຊິກໝູ່ບ້ານ',
        hintLao: 'ໃຊ້ 8 ອາຫານ — ໄດ້ຊາວບ້ານໃໝ່ +1 ຄົນ (ນິໄສຂະຫຍັນ) + ຂວັນກຳລັງໃຈ',
        cost: { food: 8 },
        resolve: (s) => {
          s.consumeResource('food', 8);
          const v = recruitEventVillager('diligent', 1);
          extendFeastMorale(1);
          if (v) {
            return {
              tone: 'good',
              summaryLao: `🎉 ${v.name} (ນິໄສຂະຫຍັນ) ເຂົ້າຮ່ວມໝູ່ບ້ານແລ້ວ! ຊາວບ້ານທຸກຄົນດີໃຈ.`,
            };
          }
          return {
            tone: 'mixed',
            summaryLao: '🏠 ເຮືອນພັກເຕັມແລ້ວ — ຈຶ່ງມອບອາຫານໃຫ້ເດີນທາງຕໍ່ (+ຂວັນກຳລັງໃຈ).',
          };
        },
      },
      {
        id: 'give_rations',
        labelLao: '🍞 ມອບສະບຽງໃຫ້ເດີນທາງຕໍ່',
        hintLao: 'ໃຊ້ 5 ອາຫານ — ເພີ່ມຂວັນກຳລັງໃຈໝູ່ບ້ານ',
        cost: { food: 5 },
        resolve: (s) => {
          s.consumeResource('food', 5);
          extendFeastMorale(1.5);
          return {
            tone: 'good',
            summaryLao: '🍞 ຜູ້ລອດຊີວິດກ່າວອວຍພອນໝູ່ບ້ານກ່ອນອອກເດີນທາງ (+ຂວັນກຳລັງໃຈ 1.5 ມື້).',
          };
        },
      },
    ],
  },
  {
    id: 'winter_shelter_plea',
    icon: '🥶',
    titleLao: 'ຄອບຄົວອົບພະຍົບໜີລົມໜາວ',
    descriptionLao:
      'ກຸ່ມນາຍພານອົບພະຍົບໜີອາກາດໜາວຈັດມາຂໍແບ່ງປັນຟືນ ແລະ ສະບຽງ ພ້ອມສະເໜີແບ່ງໜັງສັດໃຫ້.',
    seasons: ['autumn', 'winter'],
    choices: [
      {
        id: 'share_full',
        labelLao: '🧥 ແບ່ງຟືນ & ອາຫານ ແລ້ວຊວນມາຢູ່ນຳ',
        hintLao: 'ໃຊ້ 8 ຟືນ & 10 ອາຫານ — ໄດ້ຊາວບ້ານໃໝ່ (ທົນໜາວ) + 8 ໜັງສັດ!',
        cost: { firewood: 8, food: 10 },
        resolve: (s) => {
          s.consumeResource('firewood', 8);
          s.consumeResource('food', 10);
          s.depositResource('hide', 8);
          const v = recruitEventVillager('hardy', 1);
          return {
            tone: 'good',
            summaryLao: v
              ? `🧥 ${v.name} (ທົນໜາວ) ຕັດສິນໃຈຢູ່ຊ່ວຍໝູ່ບ້ານ ພ້ອມມອບ +8 ໜັງສັດ!`
              : '🧥 ພວກເຂົາຂອບໃຈຫຼາຍ ແລະ ມອບ +8 ໜັງສັດ ໄວ້ໃຫ້ຕັດເສື້ອກັນໜາວ!',
          };
        },
      },
      {
        id: 'share_firewood',
        labelLao: '🔥 ແບ່ງຟືນໃຫ້ແລກກັບໜັງສັດ',
        hintLao: 'ໃຊ້ 6 ຟືນ — ຮັບ +6 ໜັງສັດ',
        cost: { firewood: 6 },
        resolve: (s) => {
          s.consumeResource('firewood', 6);
          s.depositResource('hide', 6);
          return {
            tone: 'good',
            summaryLao: '🔥 ແບ່ງຟືນໃຫ້ 6 ທ່ອນ — ໄດ້ຮັບ +6 ໜັງສັດ ກັບມາ!',
          };
        },
      },
      {
        id: 'keep_supplies',
        labelLao: '❄️ ເກັບຟືນໄວ້ໃຫ້ໝູ່ບ້ານກ່ອນ',
        hintLao: 'ປອດໄພ ບໍ່ເສຍຟືນ',
        resolve: () => ({
          tone: 'mixed',
          summaryLao: 'ຄອບຄົວອົບພະຍົບເດີນທາງມຸ່ງໜ້າໄປທາງໃຕ້ຕໍ່.',
        }),
      },
    ],
  },
  {
    id: 'ancient_shrine_omen',
    icon: '💎',
    titleLao: 'ພົບແທ່ນຫີນບູຮານເຫຼື້ອມແສງ',
    descriptionLao:
      'ຊາວບ້ານພົບແທ່ນຫີນສະຫຼັກບູຮານຢູ່ຕີນພູ ມີແສງສີທອງອ່ອນໆ ລອດອອກມາຈາກຮອຍແຕກ.',
    minDay: 8,
    choices: [
      {
        id: 'offer_ritual',
        labelLao: '🕯️ ຈູດຟືນ & ສະໝຸນໄພບູຊາແທ່ນຫີນ',
        hintLao: 'ໃຊ້ 8 ຟືນ & 4 ສະໝຸນໄພ — ໄດ້ຮັບ +1 💎 ຫີນສັກສິດ!',
        cost: { firewood: 8, herb: 4 },
        resolve: (s) => {
          s.consumeResource('firewood', 8);
          s.consumeResource('herb', 4);
          s.addRelics(1);
          return {
            tone: 'good',
            summaryLao: '💎 ແທ່ນຫີນເປີດອອກເຜີຍ ຫີນສັກສິດ +1 ໜ່ວຍ! ຊາວບ້ານຕື່ນເຕັ້ນຫຼາຍ!',
          };
        },
      },
      {
        id: 'mine_ruins',
        labelLao: '⛏️ ຂຸດເອົາຫີນ ແລະ ເຫຼັກຮອບແທ່ນ',
        hintLao: 'ໄດ້ +24 ຫີນ & +8 ເຫຼັກ ທັນທີ',
        resolve: (s) => {
          s.depositResource('stone', 24);
          s.depositResource('iron', 8);
          return {
            tone: 'good',
            summaryLao: '⛏️ ຊາວບ້ານຂົນກັບມາໄດ້ +24 ຫີນ ແລະ +8 ເຫຼັກ!',
          };
        },
      },
      {
        id: 'pray_peace',
        labelLao: '🙏 ໄຫວ້ຂໍພອນເພື່ອຄວາມສະຫງົບ',
        hintLao: 'ຟື້ນ HP ຊາວບ້ານທຸກຄົນ +20 & ຂວັນກຳລັງໃຈ',
        resolve: () => {
          healAllVillagers(20);
          extendFeastMorale(2);
          return {
            tone: 'good',
            summaryLao: '🙏 ຈິດໃຈຊາວບ້ານສະຫງົບອົບອຸ່ນ — ຟື້ນ HP +20 ທຸກຄົນ & +ຂວັນກຳລັງໃຈ!',
          };
        },
      },
    ],
  },
  {
    id: 'timber_windfall',
    icon: '🪵',
    titleLao: 'ລົມແຮງພັດຕົ້ນໄມ້ໃຫຍ່ລົ້ມໃກ້ປ່າ',
    descriptionLao:
      'ລົມພາຍຸກາງຄືນພັດຕົ້ນໄມ້ໃຫຍ່ຫຼາຍຕົ້ນລົ້ມຢູ່ຂອບປ່າ ສາມາດເກັບກູ້ເປັນໄມ້ທ່ອນ ຫຼື ຜ່າເປັນຟືນໄດ້ທັນທີ.',
    choices: [
      {
        id: 'take_wood',
        labelLao: '🪵 ຂົນເປັນໄມ້ກໍ່ສ້າງ (+32 ໄມ້)',
        hintLao: 'ເໝາະສຳລັບສ້າງເຮືອນ, ຂົວ ແລະ ກຳແພງ',
        resolve: (s) => {
          s.depositResource('wood', 32);
          return {
            tone: 'good',
            summaryLao: '🪵 ຊາວບ້ານຊ່ວຍກັນຂົນໄມ້ກັບສາງໄດ້ +32 ໄມ້!',
          };
        },
      },
      {
        id: 'chop_firewood',
        labelLao: '🔥 ຜ່າເປັນຟືນແຫ້ງທັນທີ (+20 ຟືນ)',
        hintLao: 'ເໝາະສຳລັບກຽມຮັບມືລະດູໜາວ ແລະ ໃສ່ເຮືອນພັກ',
        resolve: (s) => {
          s.depositResource('firewood', 20);
          return {
            tone: 'good',
            summaryLao: '🔥 ຜ່າຟືນເກັບເຂົ້າຄັງໄດ້ +20 ຟືນ!',
          };
        },
      },
    ],
  },
  {
    id: 'iron_vein_rumor',
    icon: '⛏️',
    titleLao: 'ພົບສາຍແຮ່ເຫຼັກຕາມຮ່ອມພູ',
    descriptionLao:
      'ນາຍພານກັບມາແຈ້ງວ່າພົບຫີນແຮ່ເຫຼັກ ແລະ ຖ່ານຫີນໂຜ່ຂຶ້ນຕາມແຄມຫ້ວຍ ຖ້າຈັດທີມໄປຂົນຕອນນີ້ຈະໄດ້ຫຼາຍ.',
    minDay: 6,
    choices: [
      {
        id: 'full_haul',
        labelLao: '⛏️ ຈັດສະບຽງໄປຂຸດຂົນໃຫ້ເຕັມທີ່',
        hintLao: 'ໃຊ້ 10 ອາຫານ — ໄດ້ +16 ເຫຼັກ & +10 ຖ່ານຫີນ',
        cost: { food: 10 },
        resolve: (s) => {
          s.consumeResource('food', 10);
          s.depositResource('iron', 16);
          s.depositResource('coal', 10);
          return {
            tone: 'good',
            summaryLao: '⛏️ ທີມຂຸດຂົນກັບມາພ້ອມ +16 ເຫຼັກ ແລະ +10 ຖ່ານຫີນ!',
          };
        },
      },
      {
        id: 'surface_grab',
        labelLao: '🪨 ເກັບແຄ່ກ້ອນຫີນ ແລະ ແຮ່ຜິວໜ້າ',
        hintLao: 'ຟຣີ — ໄດ້ +20 ຫີນ & +5 ເຫຼັກ',
        resolve: (s) => {
          s.depositResource('stone', 20);
          s.depositResource('iron', 5);
          return {
            tone: 'good',
            summaryLao: '🪨 ເກັບກັບມາໄດ້ +20 ຫີນ ແລະ +5 ເຫຼັກ ໂດຍບໍ່ເສຍສະບຽງ.',
          };
        },
      },
    ],
  },
  {
    id: 'village_celebration',
    icon: '🎶',
    titleLao: 'ຊາວບ້ານຢາກຈັດງານລ້ຽງນ້ອຍອ້ອມກອງໄຟ',
    descriptionLao:
      'ຫຼັງຈາກເຮັດວຽກໜັກມາຫຼາຍມື້ ຊາວບ້ານຢາກຮ່ວມກິນເຂົ້າສາມັກຄີອ້ອມກອງໄຟເພື່ອຜ່ອນຄາຍ ແລະ ເສີມກຳລັງໃຈ.',
    seasons: ['spring', 'summer', 'autumn'],
    choices: [
      {
        id: 'host_feast',
        labelLao: '🍲 ຈັດງານລ້ຽງອ້ອມກອງໄຟ!',
        hintLao: 'ໃຊ້ 12 ອາຫານ & 5 ຟືນ — ຟື້ນ HP +30 ທຸກຄົນ & ຂວັນ +25 ນານ 3 ມື້!',
        cost: { food: 12, firewood: 5 },
        resolve: (s) => {
          s.consumeResource('food', 12);
          s.consumeResource('firewood', 5);
          healAllVillagers(30);
          extendFeastMorale(3);
          return {
            tone: 'good',
            summaryLao: '🎉 ສຽງຫົວຂວັນດັງກ້ອງກອງໄຟ! ຊາວບ້ານທຸກຄົນຟື້ນ HP +30 ແລະ ເຮັດວຽກໄວຂຶ້ນ 3 ມື້!',
          };
        },
      },
      {
        id: 'warm_tea',
        labelLao: '🌿 ຕົ້ມນ້ຳຊາສະໝຸນໄພແຈກກັນ',
        hintLao: 'ໃຊ້ 3 ສະໝຸນໄພ — ຟື້ນ HP +20 ທຸກຄົນ',
        cost: { herb: 3 },
        resolve: (s) => {
          s.consumeResource('herb', 3);
          healAllVillagers(20);
          return {
            tone: 'good',
            summaryLao: '🌿 ນ້ຳຊາສະໝຸນໄພອຸ່ນໆ ຊ່ວຍໃຫ້ຊາວບ້ານທຸກຄົນຟື້ນ HP +20!',
          };
        },
      },
      {
        id: 'keep_working',
        labelLao: '🔨 ຕັ້ງໃຈເຮັດວຽກຕໍ່ກ່ອນ',
        hintLao: 'ປະຢັດສະບຽງໄວ້ໃຊ້ຍາມຈຳເປັນ',
        resolve: () => ({
          tone: 'mixed',
          summaryLao: 'ຊາວບ້ານເຂົ້າໃຈສະຖານະການ ແລະ ກັບໄປປະຈຳໜ້າທີ່ຢ່າງເປັນລະບຽບ.',
        }),
      },
    ],
  },
];

export const getVillageEventById = (id: string): VillageEventDef | undefined =>
  VILLAGE_EVENTS.find((e) => e.id === id);

/** Called on dawn (dayChanged) to roll a random interactive village dilemma every ~4-5 days. */
export function maybeTriggerVillageEvent(year: number, day: number, season: Season): void {
  // Never block headless balance simulations
  if (typeof window === 'undefined') return;
  const s = useGameStore.getState();
  if (!isFounded(s.buildings)) return;
  if (s.gameStatus !== 'playing' && s.gameStatus !== 'endless') return;
  if (s.activeVillageEvent || s.activeExpedition?.status === 'event') return;

  const absDay = (year - 1) * 25 + day;
  if (absDay < Math.max(4, s.nextEventDay)) return;
  // Skip Raid days & Day 12 Alpha Bear so events never clash with major combat nights
  if (isRaidDay(absDay, s.difficulty) || absDay === 12) return;

  const eligible = VILLAGE_EVENTS.filter((e) => {
    if (e.minDay && absDay < e.minDay) return false;
    if (e.seasons && !e.seasons.includes(season)) return false;
    if (e.condition && !e.condition(s)) return false;
    if (s.recentEventIds.includes(e.id)) return false;
    return true;
  });

  const pool =
    eligible.length > 0
      ? eligible
      : VILLAGE_EVENTS.filter(
          (e) =>
            (!e.minDay || absDay >= e.minDay) &&
            (!e.seasons || e.seasons.includes(season))
        );
  if (pool.length === 0) return;

  const picked = pool[Math.floor(Math.random() * pool.length)];
  const nextGap = 4 + Math.floor(Math.random() * 2); // 4-5 days
  const resumeSpeed = s.gameSpeed === 0 ? 1 : s.gameSpeed;

  useGameStore.setState({
    activeVillageEvent: {
      eventId: picked.id,
      dayTriggered: absDay,
      resumeSpeed,
    },
    nextEventDay: absDay + nextGap,
    recentEventIds: [...s.recentEventIds.slice(-4), picked.id],
    gameSpeed: 0,
  });
}

export function resolveVillageEventChoice(
  choiceId: string
): { tone: 'good' | 'mixed' | 'risk'; summaryLao: string; resumeSpeed: 0 | 1 | 2 } | null {
  const s = useGameStore.getState();
  const active = s.activeVillageEvent;
  if (!active) return null;
  const def = getVillageEventById(active.eventId);
  if (!def) {
    useGameStore.setState({ activeVillageEvent: null, gameSpeed: active.resumeSpeed });
    return null;
  }
  const choice = def.choices.find((c) => c.id === choiceId);
  if (!choice) return null;
  if (choice.cost && !s.canAfford(choice.cost)) return null;
  if (choice.canChoose && !choice.canChoose(s).ok) return null;

  const outcome = choice.resolve(useGameStore.getState());
  useGameStore.getState().addChronicle(def.icon, `${def.titleLao} — ${outcome.summaryLao}`);
  useUIStore.getState().showNotification(`${def.icon} ${outcome.summaryLao}`);
  useGameStore.setState({ activeVillageEvent: null });

  return { ...outcome, resumeSpeed: active.resumeSpeed };
}
