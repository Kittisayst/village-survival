import type { GameState } from '../store/useGameStore';
import { BuildingEntity, BuildingType, EquipmentId, JobType } from '../types/game.types';
import { BUILDINGS_CONFIG, isVillageCenter } from './buildingsConfig';
import { isIndoors, populationCap } from './housing';
import { JOBS_CONFIG } from './jobsConfig';
import { hasBridgeAcrossRiver, QUESTS, questsForMap } from './quests';
import { availableFor } from './workplaces';

/*
 * What a new player should do next, spelled out step by step. Each step that
 * needs a click names the control to light up.
 */

/** Time stops for the player only during this many quests from the start. */
export const GUIDED_QUESTS = 12;

export interface GuideView {
  questId: string;
  steps: string[];
  current: number;
  /** The control to light up, if the current step is a click. */
  target: string | null;
  /** The player has something to do, so time waits for them. */
  action: boolean;
  /** Nothing to click: time waits until the player says they have read it. */
  needsAck: boolean;
}

export interface GuideUI {
  isBuildOpen: boolean;
  selectedBuildType: BuildingType | null;
  pinnedCell: [number, number] | null;
  selectedBuildingId: string | null;
  selectedVillagerId: string | null;
  pickingJob: JobType | null;
  activeEquipSlot: 'hand' | 'body' | null;
}

type Part = Omit<GuideView, 'questId'>;

const wait = (text: string, needsAck = true): Part => ({
  steps: [text],
  current: 0,
  target: null,
  action: false,
  needsAck,
});

const build = (type: BuildingType, s: GameState, ui: GuideUI): Part => {
  const name = BUILDINGS_CONFIG[type].nameLao;
  // The campfire card shows by itself, so there is no build button to press
  const open = type === 'campfire' ? [] : ['ກົດປຸ່ມ "ສ້າງ" ລຸ່ມຈໍ'];
  const steps = [
    ...open,
    `ເລືອກ "${name}" ໃນແຜງສ້າງ`,
    'ກົດບ່ອນວ່າງເທິງແຜນທີ່',
    'ກົດ "ວາງອາຄານ"',
    'ລໍຖ້າຊາວບ້ານຂົນວັດສະດຸ ແລະ ສ້າງ',
  ];
  const card = open.length;
  const at = (current: number, target: string | null, action = true): Part => ({
    steps,
    current,
    target,
    action,
    needsAck: false,
  });

  if (s.buildings.some((b) => b.type === type)) return at(card + 3, null, false);
  if (ui.selectedBuildType === type) {
    return ui.pinnedCell ? at(card + 2, 'confirm') : at(card + 1, null);
  }
  if (type !== 'campfire' && !ui.isBuildOpen) return at(0, 'build-button');
  return at(card, `card:${type}`);
};

const hire = (
  job: JobType,
  place: (b: BuildingEntity) => boolean,
  placeName: string,
  s: GameState,
  ui: GuideUI
): Part => {
  const building = s.buildings.find((b) => b.isConstructed && place(b));
  if (!building) return wait(`ລໍຖ້າສ້າງ ${placeName} ໃຫ້ສຳເລັດ`, false);
  // With nobody to hire, stopping time would leave the player stuck
  if (availableFor(s.villagers, s.buildings, job).length === 0) {
    const cap = populationCap(s.buildings);
    if (s.villagers.length >= cap) {
      return wait(
        `ທີ່ພັກເຕັມ (${s.villagers.length}/${cap})! ສ້າງ ຫຼື ອັບເກດເຮືອນພັກເພື່ອຮັບຄົນໃໝ່ ຫຼື ຖອນຄົນຈາກວຽກອື່ນ`,
        false
      );
    }
    return wait(
      `ຍັງບໍ່ມີແຮງງານວ່າງ — ລໍຖ້າຄົນໃໝ່ (ມີທີ່ວ່າງ ${cap - s.villagers.length}) ຫຼື ຖອນຄົນຈາກວຽກອື່ນ`,
      false
    );
  }

  const jobName = JOBS_CONFIG[job].nameLao;
  const steps = [
    `ກົດໃສ່ ${placeName} ເທິງແຜນທີ່ (ຕາມລູກສອນ)`,
    `ກົດ slot ວ່າງ "${jobName}"`,
    'ເລືອກຄົນໃນລາຍຊື່',
  ];
  const at = (current: number, target: string): Part => ({
    steps,
    current,
    target,
    action: true,
    needsAck: false,
  });

  if (ui.selectedBuildingId !== building.id) return at(0, `building:${building.id}`);
  if (ui.pickingJob !== job) return at(1, `slot:${job}`);
  return at(2, 'candidate');
};

const newcomer = (s: GameState): Part => {
  const steps = ['ມີຄົນພະເນຈອນກຳລັງຍ່າງອອກຈາກປ່າມາທີ່ກອງໄຟ...', 'ກົດ 🙋 ເທິງຫົວເຂົາ ແລ້ວກົດ "ຮັບ"'];
  const waiting = s.wanderers.some((w) => w.status === 'waiting');
  return {
    steps,
    current: waiting ? 1 : 0,
    target: waiting ? 'wanderer' : null,
    action: waiting,
    needsAck: false,
  };
};

const ofType = (type: BuildingType) => (b: BuildingEntity) => b.type === type;

/** A mine needs both a miner (digger) and a mine_hauler (collector). */
const buildThenStaffMine = (
  type: 'quarry' | 'iron_mine' | 'coal_mine',
  s: GameState,
  ui: GuideUI
): Part => {
  const b = s.buildings.find(ofType(type));
  if (!b) return build(type, s, ui);
  const name = BUILDINGS_CONFIG[type].nameLao;
  const hasMiner = s.villagers.some((v) => v.job === 'miner' && v.workplaceId === b.id);
  if (!hasMiner) return hire('miner', ofType(type), name, s, ui);
  return hire('mine_hauler', ofType(type), name, s, ui);
};

/** A workplace is only useful once somebody works there. */
const buildThenHire = (type: BuildingType, job: JobType, s: GameState, ui: GuideUI): Part =>
  s.buildings.some(ofType(type))
    ? hire(job, ofType(type), BUILDINGS_CONFIG[type].nameLao, s, ui)
    : build(type, s, ui);

const craft = (
  buildingType: BuildingType,
  itemId: EquipmentId,
  itemName: string,
  waitNote: string,
  s: GameState,
  ui: GuideUI
): Part => {
  const buildingName = BUILDINGS_CONFIG[buildingType].nameLao;
  const building = s.buildings.find((b) => b.type === buildingType && b.isConstructed);
  if (!building) return wait(`ລໍຖ້າສ້າງ ${buildingName} ໃຫ້ສຳເລັດ`, false);

  const steps = [
    `ກົດໃສ່ ${buildingName} ເທິງແຜນທີ່ (ຕາມລູກສອນ)`,
    `ກົດປຸ່ມ "+" ເພີ່ມຄິວສັ່ງຜະລິດ ${itemName} (+1)`,
    `ລໍຖ້າຊ່າງຜະລິດ ${itemName} ໃຫ້ສຳເລັດ ${waitNote}`,
  ];
  const at = (current: number, target: string | null, action = true): Part => ({
    steps,
    current,
    target,
    action,
    needsAck: false,
  });

  if ((building.craftQueue?.[itemId] ?? 0) > 0) return at(2, null, false);
  if (ui.selectedBuildingId !== building.id) return at(0, `building:${building.id}`);
  return at(1, `craft:${itemId}`);
};

const equip = (
  itemId: EquipmentId,
  slot: 'hand' | 'body',
  itemName: string,
  slotName: string,
  s: GameState,
  ui: GuideUI
): Part => {
  const villager = s.villagers.find((v) => !isIndoors(v)) ?? s.villagers[0];
  if (!villager) return wait(`ກົດໃສ່ຊາວບ້ານເທິງແຜນທີ່ ແລ້ວກົດຕິດຕັ້ງ ${itemName}`, false);

  const steps = [
    'ກົດໃສ່ຊາວບ້ານເທິງແຜນທີ່ (ຕາມລູກສອນ)',
    `ກົດຊ່ອງເພັດ "${slotName}" (◇)`,
    `ກົດປຸ່ມ "${itemName}" ເພື່ອຕິດຕັ້ງ`,
  ];
  const at = (current: number, target: string): Part => ({
    steps,
    current,
    target,
    action: true,
    needsAck: false,
  });

  if (!ui.selectedVillagerId) return at(0, `villager:${villager.id}`);
  if (ui.activeEquipSlot !== slot) return at(1, `equip-slot:${slot}`);
  return at(2, `equip-item:${itemId}`);
};

const PARTS: Record<string, (s: GameState, ui: GuideUI) => Part> = {
  place_fire: (s, ui) => build('campfire', s, ui),
  light_fire: () => wait('ລໍຖ້າຊາວບ້ານເກັບໄມ້ມາສ້າງກອງໄຟ'),
  first_guard: (s, ui) => hire('guard', isVillageCenter, 'ກອງໄຟ', s, ui),
  sticks: () => wait('ລໍຖ້າແຮງງານເກັບກິ່ງໄມ້ມາໄວ້ທີ່ກອງໄຟໃຫ້ຄົບ 4'),
  forager_hut: (s, ui) => buildThenHire('forager_hut', 'forager', s, ui),
  food: () => wait('ລໍຖ້າຄົນເກັບຂອງປ່າ ແລະ ແຮງງານ ຫາອາຫານໃຫ້ຄົບ 12'),
  house: (s, ui) => build('house', s, ui),
  newcomer: (s) => newcomer(s),
  lodge: (s, ui) => buildThenHire('hunting_lodge', 'hunter', s, ui),
  guards: (s, ui) => hire('guard', isVillageCenter, 'ກອງໄຟ', s, ui),
  gear_store: (s, ui) => build('gear_store', s, ui),
  tailor: (s, ui) => {
    if (!s.villagers.some((v) => v.job === 'tailor')) {
      return buildThenHire('tailor', 'tailor', s, ui);
    }
    if ((s.gear.leather_coat ?? 0) > 0) {
      return equip('leather_coat', 'body', '🧥 ເສື້ອໜັງ', 'ຊຸດ/ເກາະ', s, ui);
    }
    return craft(
      'tailor',
      'leather_coat',
      '🧥 ເສື້ອໜັງ',
      `(ຕ້ອງມີໜັງ 3, ຕອນນີ້ ${s.resources.hide})`,
      s,
      ui
    );
  },
  second_house: (s, ui) => build('house', s, ui),
  workshop: (s, ui) => buildThenHire('workshop', 'builder', s, ui),
  woodcutter: (s, ui) => buildThenHire('woodcutter', 'lumberjack', s, ui),
  apothecary: (s, ui) => buildThenHire('apothecary', 'healer', s, ui),
  fishing_hut: (s, ui) => buildThenHire('fishing_hut', 'fisher', s, ui),
  bridge: (s, ui) => {
    const steps = [
      'ກົດປຸ່ມ "ສ້າງ" ລຸ່ມຈໍ',
      'ເລືອກ "ຂົວ" ໃນແຜງສ້າງ',
      'ກົດວາງຂົວ 1 ອັນໃສ່ແມ່ນ້ຳ (ລະບົບຈະຂະຫຍາຍຂ້າມຝັ່ງອັດຕະໂນມັດ)',
      'ລໍຖ້າຊາວບ້ານຂົນໄມ້ ແລະ ສ້າງຂົວໃຫ້ສຳເລັດ',
    ];
    const at = (current: number, target: string | null, action = true): Part => ({
      steps,
      current,
      target,
      action,
      needsAck: false,
    });
    if (hasBridgeAcrossRiver(s.mapId, s.buildings, true)) return at(3, null, false);
    if (ui.selectedBuildType === 'bridge') {
      return ui.pinnedCell ? at(2, 'confirm') : at(2, null);
    }
    if (!ui.isBuildOpen) return at(0, 'build-button');
    return at(1, 'card:bridge');
  },
  miner: (s, ui) => buildThenStaffMine('quarry', s, ui),
  iron_mine: (s, ui) => buildThenStaffMine('iron_mine', s, ui),
  toolsmith: (s, ui) =>
    s.villagers.some((v) => v.job === 'toolsmith')
      ? wait('ກົດໃສ່ໂຮງຕີເຫຼັກ ແລ້ວກົດສັ່ງຜະລິດ (+1) ອຸປະກອນເຫຼັກ', false)
      : buildThenHire('toolsmith', 'toolsmith', s, ui),
  barracks: (s, ui) => buildThenHire('barracks', 'soldier', s, ui),
  tower: (s, ui) => buildThenHire('watchtower', 'archer', s, ui),
  farm: (s, ui) => buildThenHire('farm', 'farmer', s, ui),
  pier_expedition: (s, ui) => {
    const pier = s.buildings.find((b) => b.type === 'pier' && b.isConstructed);
    if (!pier) return build('pier', s, ui);
    return wait('ກົດໃສ່ທ່າເຮືອ ເລືອກຈຸດໝາຍ + ທີມ 2–4 ຄົນ ແລ້ວກົດ "⛵ ອອກເດີນທາງ"', false);
  },
  coal_mine: (s, ui) => buildThenStaffMine('coal_mine', s, ui),
  ancient_altar: (s, ui) => build('ancient_altar', s, ui),
};

/** The walkthrough for the current quest, or null if it needs none. */
export const guideFor = (s: GameState, ui: GuideUI): GuideView | null => {
  const quest = questsForMap(s.mapId).find((q) => !s.questsDone.includes(q.id));
  if (!quest) return null;
  // Already met but not yet ticked off: say nothing for that moment
  if (quest.progress(s) >= quest.goal) return null;
  const part = PARTS[quest.id]?.(s, ui);
  return part ? { questId: quest.id, ...part } : null;
};

export const pausesTime = (questId: string): boolean =>
  QUESTS.findIndex((q) => q.id === questId) < GUIDED_QUESTS;
