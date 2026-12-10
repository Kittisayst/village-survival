import { autoAssignHousing, populationCap } from './housing';
import { EQUIPMENT_CONFIG } from './equipment';
import { computeMaxHp, grantVillagerXp, rollVillagerStats } from './villagerStats';
import { useGameStore } from '../store/useGameStore';
import { useUIStore } from '../store/useUIStore';
import {
  ActiveExpedition,
  EquipmentId,
  ExpeditionChoice,
  Resources,
  ResourceType,
  VillagerEntity,
} from '../types/game.types';
import { gridManager } from '../engine/GridManager';

export interface ExpeditionSite {
  id: string;
  icon: string;
  nameLao: string;
  difficultyStars: number;
  durationDays: number;
  summaryLao: string;
  eventTitle: string;
  eventText: string;
  choices: ExpeditionChoice[];
  baseLoot: Partial<Resources>;
  relicOnTriumph?: number;
  rareGearPool?: EquipmentId[];
  canRescueSurvivor?: boolean;
}

export const EXPEDITION_RATIONS_FOOD = 10;

export const EXPEDITION_SITES: ExpeditionSite[] = [
  {
    id: 'misty_woods',
    icon: '🌲',
    nameLao: 'ປ່າໝອກຕາເວັນອອກ',
    difficultyStars: 1,
    durationDays: 1.0,
    summaryLao: 'ປ່າດຶກດຳບັນອຸດົມດ້ວຍສະໝຸນໄພ, ໜັງສັດ ແລະ ຜູ້ຫຼົງທາງ',
    eventTitle: '🌲 ຄ້າຍພັກເກົ່າໃນມ່ານໝອກ',
    eventText:
      'ທີມສຳຫຼວດພົບຄ້າຍພັກຮ້າງກາງປ່າໝອກ ມີລັງສະບຽງປິດຕາຍ ແລະ ສຽງຮ້ອງຂໍຄວາມຊ່ວຍເຫຼືອຈາກຫ້ວຍໃກ້ໆ.',
    choices: [
      {
        id: 'mw_str',
        labelLao: '⚔️ ງັດລັງໄມ້ໃຫຍ່ ແລະ ລາດຕະເວນປ່າ',
        stat: 'str',
        difficulty: 12,
        rewardHint: 'ອາຫານ + ໜັງສັດຈຳນວນຫຼາຍ',
      },
      {
        id: 'mw_agi',
        labelLao: '⚡ ຕາມຮອຍສຽງຮ້ອງໄປຊ່ວຍຜູ້ຫຼົງທາງ',
        stat: 'agi',
        difficulty: 11,
        rewardHint: 'ໂອກາດພົບຊາວບ້ານໃໝ່ + ສະໝຸນໄພ',
      },
      {
        id: 'mw_int',
        labelLao: '🌿 ສຳຫຼວດສະໝຸນໄພຫາຍາກຕາມແຄມຫ້ວຍ',
        stat: 'int',
        difficulty: 11,
        rewardHint: 'ສະໝຸນໄພ + ອາຫານປ່າ',
      },
    ],
    baseLoot: { food: 22, herb: 10, hide: 6 },
    canRescueSurvivor: true,
  },
  {
    id: 'abandoned_mine',
    icon: '⛏️',
    nameLao: 'ຖ້ຳແຮ່ຮ້າງ',
    difficultyStars: 2,
    durationDays: 1.2,
    summaryLao: 'ອຸໂມງເໝືອງບູຮານທີ່ຍັງມີແຮ່ເຫຼັກ, ຖ່ານຫີນ ແລະ ເຄື່ອງມືເກົ່າ',
    eventTitle: '⛏️ ທາງແຍກໃນອຸໂມງເໝືອງ',
    eventText:
      'ພາຍໃນຖ້ຳແຮ່ມີກອງແຮ່ເຫຼັກແລະຖ່ານຫີນຊັ້ນດີ ແຕ່ຄານໄມ້ຄ້ຳເພດານເລີ່ມເກົ່າຊຸດໂຊມ.',
    choices: [
      {
        id: 'am_str',
        labelLao: '⛏️ ຂຸດຂົນແຮ່ເຫຼັກ ແລະ ຖ່ານຫີນຢ່າງໄວ',
        stat: 'str',
        difficulty: 16,
        rewardHint: 'ເຫຼັກ + ຖ່ານຫີນ + ຫີນຈຳນວນຫຼາຍ',
      },
      {
        id: 'am_agi',
        labelLao: '🏃 ລອດຊ່ອງແຄບໄປເອົາຫີບເຄື່ອງມືຊ່າງ',
        stat: 'agi',
        difficulty: 15,
        rewardHint: 'ໂອກາດໄດ້ເຄື່ອງມືເຫຼັກ/ກ້າ + ແຮ່',
      },
      {
        id: 'am_int',
        labelLao: '📐 ຄ້ຳເພດານຖ້ຳກ່ອນ ແລ້ວຂົນແຮ່ຢ່າງປອດໄພ',
        stat: 'int',
        difficulty: 14,
        rewardHint: 'ແຮ່ເຫຼັກ + ຖ່ານຫີນ (ປອດໄພສູງ)',
      },
    ],
    baseLoot: { iron: 18, coal: 16, stone: 25 },
    rareGearPool: ['iron_tool', 'steel_tool', 'iron_armor'],
  },
  {
    id: 'merchant_isle',
    icon: '🏝️',
    nameLao: 'ເກາະພໍ່ຄ້າເກົ່າ',
    difficultyStars: 3,
    durationDays: 1.4,
    summaryLao: 'ທ່າເຮືອພໍ່ຄ້າທີ່ຖືກປະຖິ້ມ — ຊັບສົມບັດ, ອຸປະກອນຫາຍາກ ແລະ ຫີນສັກສິດ',
    eventTitle: '🏝️ ໂກດັງສິນຄ້າທີ່ຖືກລັອກ',
    eventText:
      'ເທິງເກາະກາງແມ່ນ້ຳມີໂກດັງໄມ້ສັກຂອງພໍ່ຄ້າບູຮານ ທີ່ຍັງມີປະຕູກົນໄກລັອກແໜ້ນ ແລະ ໝາປ່າເຝົ້າຢູ່.',
    choices: [
      {
        id: 'mi_str',
        labelLao: '⚔️ ຂັບໄລ່ຝູງໝາປ່າ ແລະ ທຸບປະຕູໂກດັງ',
        stat: 'str',
        difficulty: 20,
        rewardHint: '💎 ຫີນສັກສິດ + ຊັບພະຍາກອນຫຼາກຫຼາຍ',
      },
      {
        id: 'mi_agi',
        labelLao: '🥷 ລັກລອບປີນຫຼັງຄາເຂົ້າໄປຄົ້ນຫີບສົມບັດ',
        stat: 'agi',
        difficulty: 19,
        rewardHint: 'ອຸປະກອນຫາຍາກ + 💎 ຫີນສັກສິດ',
      },
      {
        id: 'mi_int',
        labelLao: '🔑 ຖອດລະຫັດກົນໄກປະຕູຢ່າງສະຫຼາດ',
        stat: 'int',
        difficulty: 18,
        rewardHint: '💎 ຫີນສັກສິດ + ອຸປະກອນ & ເຄື່ອງໃຊ້',
      },
    ],
    baseLoot: { food: 20, iron: 14, coal: 12, hide: 8 },
    relicOnTriumph: 1,
    rareGearPool: ['leather_pack', 'steel_sword', 'steel_bow', 'flame_sword'],
  },
  {
    id: 'ancient_temple',
    icon: '🏛️',
    nameLao: 'ຊາກວັດບູຮານ',
    difficultyStars: 4,
    durationDays: 1.6,
    summaryLao: 'ວັດຫີນເກົ່າແກ່ແຄມຜາ — ແຫຼ່ງສຳຄັນຂອງ 💎 ຫີນສັກສິດບູຮານ',
    eventTitle: '🏛️ ແທ່ນບູຊາຫີນສັກສິດ',
    eventText:
      'ໃຈກາງຊາກວັດມີ 💎 ຫີນສັກສິດເປັ່ງແສງເທິງແທ່ນຫີນ ແຕ່ມີກັບດັກຫີນກິ້ງ ແລະ ອັກຂະລະບູຮານປ້ອງກັນໄວ້.',
    choices: [
      {
        id: 'at_str',
        labelLao: '🛡️ ໃຊ້ໂລ່ ແລະ ກຳລັງດັນປະຕູຫີນຍັກ',
        stat: 'str',
        difficulty: 24,
        rewardHint: '💎 ຫີນສັກສິດ 1 ກ້ອນ + ຫີນ & ຖ່ານຫີນ',
      },
      {
        id: 'at_agi',
        labelLao: '⚡ ພຸ່ງໂຕຫຼົບກັບດັກຄວ້າຫີນສັກສິດ',
        stat: 'agi',
        difficulty: 23,
        rewardHint: '💎 ຫີນສັກສິດ 1 ກ້ອນ + ສະໝຸນໄພ',
      },
      {
        id: 'at_int',
        labelLao: '📜 ອ່ານຈາລຶກບູຮານເພື່ອປົດກັບດັກ',
        stat: 'int',
        difficulty: 22,
        rewardHint: '💎 ຫີນສັກສິດ 1 ກ້ອນ + ອຸປະກອນເຫຼັກກ້າ',
      },
    ],
    baseLoot: { stone: 35, coal: 18, herb: 12 },
    relicOnTriumph: 1,
    rareGearPool: ['steel_armor', 'steel_shield', 'steel_sword'],
  },
  {
    id: 'guardian_cavern',
    icon: '🐉',
    nameLao: 'ຖ້ຳຜູ້ພິທັກ',
    difficultyStars: 5,
    durationDays: 1.8,
    summaryLao: 'ຖ້ຳລຶກລັບສຸດຂອບແມ່ນ້ຳ — ອັນຕະລາຍສູງສຸດ ແຕ່ໄດ້ 💎 ຫີນສັກສິດ + ດາບໄຟ',
    eventTitle: '🐉 ຫ້ອງສົມບັດແຫ່ງຜູ້ພິທັກ',
    eventText:
      'ໃນຖ້ຳເລິກມີກອງສົມບັດບູຮານ ແລະ ແສງໄຟສັກສິດ ແຕ່ອະສູນເງົາເຝົ້າປາກທາງໄວ້ຢ່າງແໜ້ນໜາ!',
    choices: [
      {
        id: 'gc_str',
        labelLao: '🔥 ຕັ້ງແນວບຸກທະລວງສູ້ກັບອະສູນເງົາ!',
        stat: 'str',
        difficulty: 28,
        rewardHint: '💎 ຫີນສັກສິດ 1–2 ກ້ອນ + ອາວຸດຕຳນານ',
      },
      {
        id: 'gc_agi',
        labelLao: '💨 ແບ່ງກຸ່ມຫຼອກລໍ້ ແລ້ວຊິງຫີນສັກສິດ',
        stat: 'agi',
        difficulty: 27,
        rewardHint: '💎 ຫີນສັກສິດ + ເຫຼັກ & ຖ່ານຫີນ',
      },
      {
        id: 'gc_int',
        labelLao: '🕯️ ຈູດຄົບໄຟລ້ອມຂັບໄລ່ຄວາມມືດ',
        stat: 'int',
        difficulty: 26,
        rewardHint: '💎 ຫີນສັກສິດ + ອາວຸດ/ເກາະຊັ້ນຍອດ',
      },
    ],
    baseLoot: { iron: 24, coal: 24, stone: 30, herb: 10 },
    relicOnTriumph: 1,
    rareGearPool: ['flame_sword', 'steel_armor', 'steel_sword', 'steel_bow'],
  },
];

export function siteById(id: string): ExpeditionSite | undefined {
  return EXPEDITION_SITES.find((s) => s.id === id);
}

/** Computes team power score for a given stat ('str' | 'agi' | 'int') + gear bonuses. */
export function teamPowerForStat(crew: VillagerEntity[], stat: 'str' | 'agi' | 'int'): number {
  let score = 0;
  for (const v of crew) {
    score += v[stat] + Math.floor(v.level * 0.6);
    if (v.equippedHand) score += v.equippedHand === 'flame_sword' ? 4 : 2;
    if (v.equippedBody) score += 2;
    if ((v.kills ?? 0) >= 8) score += 2;
    else if ((v.kills ?? 0) >= 3) score += 1;
  }
  return score;
}

/** Launches a new river expedition from a constructed Pier. */
export function launchExpedition(
  siteId: string,
  crewIds: string[]
): { ok: boolean; reason?: string } {
  const state = useGameStore.getState();
  const site = siteById(siteId);
  if (!site) return { ok: false, reason: 'ບໍ່ພົບສະຖານທີ່ສຳຫຼວດ' };

  const hasPier = state.buildings.some((b) => b.type === 'pier' && b.isConstructed);
  if (!hasPier) return { ok: false, reason: 'ຕ້ອງສ້າງທ່າເຮືອໃຫ້ສຳເລັດກ່ອນ!' };
  if (state.activeExpedition) return { ok: false, reason: 'ມີທີມສຳຫຼວດກຳລັງເດີນທາງຢູ່ແລ້ວ!' };
  if (crewIds.length < 2 || crewIds.length > 4) {
    return { ok: false, reason: 'ຕ້ອງເລືອກຊາວບ້ານ 2 ຫາ 4 ຄົນ!' };
  }
  if (state.resources.food < EXPEDITION_RATIONS_FOOD) {
    return {
      ok: false,
      reason: `ຕ້ອງການສະບຽງ ອາຫານ ${EXPEDITION_RATIONS_FOOD} ໜ່ວຍສຳລັບການເດີນທາງ!`,
    };
  }

  const crew = state.villagers.filter((v) => crewIds.includes(v.id) && !v.onExpeditionId);
  if (crew.length !== crewIds.length) {
    return { ok: false, reason: 'ມີຊາວບ້ານບາງຄົນບໍ່ພ້ອມອອກເດີນທາງ!' };
  }
  if (crew.some((v) => v.hp < v.maxHp * 0.35)) {
    return { ok: false, reason: 'ມີຊາວບ້ານບາດເຈັບໜັກ ກະລຸນາໃຫ້ພັກຟື້ນກ່ອນ!' };
  }

  state.consumeResource('food', EXPEDITION_RATIONS_FOOD);
  const now = (state.year - 1) * 25 + state.day + state.timeOfDay;
  const expId = `exp_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
  const halfTrip = site.durationDays * 0.5;
  const exp: ActiveExpedition = {
    id: expId,
    siteId: site.id,
    siteNameLao: site.nameLao,
    crewIds,
    departDay: now,
    arriveDay: now + halfTrip,
    returnDay: now + site.durationDays,
    status: 'traveling',
    eventTitle: site.eventTitle,
    eventText: site.eventText,
    choices: site.choices,
  };

  useGameStore.setState((s) => ({
    activeExpedition: exp,
    villagers: s.villagers.map((v) =>
      crewIds.includes(v.id)
        ? {
            ...v,
            onExpeditionId: expId,
            path: [],
            state: 'IDLE',
            statusText: `⛵ ກຳລັງສຳຫຼວດ ${site.nameLao}`,
          }
        : v
    ),
  }));
  useGameStore
    .getState()
    .addChronicle(
      '⛵',
      `ສົ່ງທີມສຳຫຼວດ ${crew.length} ຄົນ (${crew.map((c) => c.name).join(', ')}) ມຸ່ງໜ້າສູ່ ${site.nameLao}.`
    );
  return { ok: true };
}

/** Resolves the player's interactive choice when the expedition reaches its destination. */
export function resolveExpeditionChoice(choiceId: string): {
  outcome: 'triumph' | 'partial' | 'escape';
  summary: string;
} | null {
  const state = useGameStore.getState();
  const exp = state.activeExpedition;
  if (!exp || exp.status !== 'event') return null;

  const site = siteById(exp.siteId);
  const choice = exp.choices?.find((c) => c.id === choiceId);
  if (!site || !choice) return null;

  const crew = state.villagers.filter((v) => exp.crewIds.includes(v.id));
  const power = teamPowerForStat(crew, choice.stat);
  const roll = Math.floor(Math.random() * 5); // 0..4 variance
  const total = power + roll;

  let outcome: 'triumph' | 'partial' | 'escape' = 'escape';
  let mult = 0.35;
  let hpLoss = 24;
  if (total >= choice.difficulty) {
    outcome = 'triumph';
    mult = 1.15;
    hpLoss = 0;
  } else if (total >= choice.difficulty - 5) {
    outcome = 'partial';
    mult = 0.7;
    hpLoss = 12;
  }

  const lootResources: Partial<Resources> = {};
  for (const [k, v] of Object.entries(site.baseLoot)) {
    const amt = Math.max(1, Math.round((v ?? 0) * mult));
    lootResources[k as ResourceType] = amt;
  }

  let lootRelics = 0;
  if (site.relicOnTriumph) {
    if (outcome === 'triumph') {
      lootRelics = site.id === 'guardian_cavern' && total >= choice.difficulty + 5 ? 2 : site.relicOnTriumph;
    } else if (outcome === 'partial' && Math.random() < 0.45) {
      lootRelics = 1;
    }
  }

  let lootEquipment: EquipmentId | undefined;
  if (site.rareGearPool && site.rareGearPool.length > 0) {
    const gearChance = outcome === 'triumph' ? 0.75 : outcome === 'partial' ? 0.3 : 0;
    if (Math.random() < gearChance) {
      lootEquipment = site.rareGearPool[Math.floor(Math.random() * site.rareGearPool.length)];
    }
  }

  const lootSurvivor =
    Boolean(site.canRescueSurvivor) &&
    (outcome === 'triumph' || (outcome === 'partial' && choice.stat === 'agi'));

  const lootParts: string[] = [];
  for (const [k, v] of Object.entries(lootResources)) {
    if (v) lootParts.push(`${k}+${v}`);
  }
  if (lootRelics > 0) lootParts.push(`💎 ຫີນສັກສິດ +${lootRelics}`);
  if (lootEquipment) lootParts.push(`🎁 ${EQUIPMENT_CONFIG[lootEquipment].nameLao}`);
  if (lootSurvivor) lootParts.push(`🙋 ຊ່ວຍເຫຼືອຜູ້ລອດຊີວິດ +1 ຄົນ`);

  const headline =
    outcome === 'triumph'
      ? `🏆 ສຳເລັດຢ່າງງົດງາມ! (ພະລັງທີມ ${total} ≥ ${choice.difficulty})`
      : outcome === 'partial'
      ? `⚖️ ສຳເລັດບາງສ່ວນ — ມີບາດເຈັບເລັກນ້ອຍ (ພະລັງ ${total}/${choice.difficulty})`
      : `🛡️ ພົບອຸປະສັກໜັກ! ທີມຖອຍກັບພ້ອມຂອງທີ່ເກັບໄດ້ (ພະລັງ ${total}/${choice.difficulty})`;
  const summary = `${headline}${lootParts.length ? ` • ໄດ້ຮັບ: ${lootParts.join(', ')}` : ''}`;

  const now = (state.year - 1) * 25 + state.day + state.timeOfDay;
  const returnDuration = Math.max(0.35, site.durationDays * 0.45);

  useGameStore.setState((s) => ({
    activeExpedition: {
      ...exp,
      status: 'returning',
      returnDay: now + returnDuration,
      resolvedSummary: summary,
      lootResources,
      lootRelics,
      lootEquipment,
      lootSurvivor,
    },
    villagers: s.villagers.map((v) =>
      exp.crewIds.includes(v.id)
        ? {
            ...v,
            hp: Math.max(15, v.hp - hpLoss),
            statusText: `⛵ ກຳລັງເດີນທາງກັບຈາກ ${site.nameLao}`,
          }
        : v
    ),
  }));

  return { outcome, summary };
}

/** Ticks the active expedition timer each frame from SeasonManager. */
export function tickExpedition(nowDay: number): void {
  const state = useGameStore.getState();
  const exp = state.activeExpedition;
  if (!exp) return;

  if (exp.status === 'traveling' && nowDay >= exp.arriveDay) {
    useGameStore.setState({
      activeExpedition: {
        ...exp,
        status: 'event',
      },
      // Pause slightly so the player can read and choose calmly without missing night defense
      gameSpeed: 0,
    });
    useUIStore
      .getState()
      .showNotification(`🧭 ທີມສຳຫຼວດຮອດ ${exp.siteNameLao} ແລ້ວ! ກະລຸນາຕັດສິນໃຈແຜນການ`);
    return;
  }

  if (exp.status === 'returning' && nowDay >= exp.returnDay) {
    // Deposit all loot safely
    if (exp.lootResources) {
      for (const [res, amt] of Object.entries(exp.lootResources)) {
        if (amt && amt > 0) {
          state.depositResource(res as ResourceType, amt);
        }
      }
    }
    if (exp.lootRelics && exp.lootRelics > 0) {
      state.addRelics(exp.lootRelics);
    }

    const pier = state.buildings.find((b) => b.type === 'pier' && b.isConstructed);
    const [px, pz] = pier
      ? gridManager.gridToWorldCenter(pier.gridX, pier.gridZ, pier.size[0], pier.size[1])
      : [0, 0];

    let rescuedName: string | null = null;

    useGameStore.setState((s) => {
      const nextGear = { ...s.gear };
      if (exp.lootEquipment) {
        nextGear[exp.lootEquipment] = (nextGear[exp.lootEquipment] ?? 0) + 1;
      }

      const updatedVillagers: VillagerEntity[] = s.villagers.map((v) => {
        if (!exp.crewIds.includes(v.id)) return v;
        const copy: VillagerEntity = {
          ...v,
          onExpeditionId: undefined,
          expeditionsDone: (v.expeditionsDone ?? 0) + 1,
          x: px + (Math.random() - 0.5) * 2.5,
          z: pz + (Math.random() - 0.5) * 2.5,
          state: 'IDLE',
          path: [],
          statusText: `⛵ ກັບຈາກ ${exp.siteNameLao} ແລ້ວ!`,
        };
        grantVillagerXp(copy, 40);
        return copy;
      });

      // Rescued survivor joins if there is housing space
      if (exp.lootSurvivor && updatedVillagers.length < populationCap(s.buildings)) {
        const used = [...updatedVillagers, ...s.wanderers].map((p) => p.name);
        const name = s.freeName(used);
        rescuedName = name;
        const id = `villager_exp_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
        const stats = rollVillagerStats(id);
        const maxHp = computeMaxHp('laborer', stats.level, stats.str, stats.trait);
        updatedVillagers.push({
          id,
          name,
          gender: name.startsWith('ນາງ') ? 'female' : 'male',
          job: 'laborer',
          x: px,
          z: pz,
          rotationY: 0,
          hp: maxHp,
          maxHp,
          hunger: 85,
          warmth: 90,
          state: 'IDLE',
          statusText: '🙋 ຖືກຊ່ວຍເຫຼືອຈາກການສຳຫຼວດ!',
          path: [],
          workTimer: 0,
          workDuration: 2,
          carryingAmount: 0,
          attackCooldown: 0,
          ...stats,
        });
      }

      return {
        gear: nextGear,
        villagers: autoAssignHousing(updatedVillagers, s.buildings),
        activeExpedition: null,
      };
    });

    const extras: string[] = [];
    if (exp.lootRelics) extras.push(`💎 ຫີນສັກສິດ +${exp.lootRelics}`);
    if (exp.lootEquipment) extras.push(`🎁 ${EQUIPMENT_CONFIG[exp.lootEquipment].nameLao}`);
    if (rescuedName) extras.push(`🙋 ຊາວບ້ານໃໝ່: ${rescuedName}`);
    const note = `⛵ ທີມສຳຫຼວດກັບຈາກ ${exp.siteNameLao} ຢ່າງປອດໄພ!${
      extras.length ? ` (${extras.join(' • ')})` : ''
    }`;
    useUIStore.getState().showNotification(note);
    useGameStore.getState().addChronicle('⛵', note);
  }
}
