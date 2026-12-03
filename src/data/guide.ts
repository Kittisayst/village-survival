import type { GameState } from '../store/useGameStore';
import { BuildingEntity, BuildingType, JobType } from '../types/game.types';
import { BUILDINGS_CONFIG, isVillageCenter } from './buildingsConfig';
import { JOBS_CONFIG } from './jobsConfig';
import { QUESTS } from './quests';
import { availableFor } from './workplaces';

/*
 * What a new player should do next, spelled out step by step. Each step that
 * needs a click names the control to light up.
 */

/** Time stops for the player only during this many quests from the start. */
export const GUIDED_QUESTS = 13;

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
  pickingJob: JobType | null;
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
    return wait('ຍັງບໍ່ມີແຮງງານວ່າງ. ຖອນຄົນຈາກວຽກອື່ນ ຫຼື ຮັບຄົນໃໝ່', false);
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
  const steps = ['ລໍຖ້າຕອນເຊົ້າ: ຕ້ອງມີທີ່ວ່າງ ແລະ ອາຫານພໍ 1 ມື້', 'ກົດ 🙋 ເທິງຫົວເຂົາ ແລ້ວກົດ "ຮັບ"'];
  const waiting = s.wanderers.some((w) => w.status === 'waiting');
  return {
    steps,
    current: waiting ? 1 : 0,
    target: waiting ? 'wanderer' : null,
    action: waiting,
    needsAck: !waiting,
  };
};

const ofType = (type: BuildingType) => (b: BuildingEntity) => b.type === type;

/** A workplace is only useful once somebody works there. */
const buildThenHire = (type: BuildingType, job: JobType, s: GameState, ui: GuideUI): Part =>
  s.buildings.some(ofType(type))
    ? hire(job, ofType(type), BUILDINGS_CONFIG[type].nameLao, s, ui)
    : build(type, s, ui);

const PARTS: Record<string, (s: GameState, ui: GuideUI) => Part> = {
  place_fire: (s, ui) => build('campfire', s, ui),
  light_fire: () => wait('ລໍຖ້າຊາວບ້ານເກັບໄມ້ມາສ້າງກອງໄຟ'),
  first_guard: (s, ui) => hire('guard', isVillageCenter, 'ກອງໄຟ', s, ui),
  sticks: () => wait('ລໍຖ້າແຮງງານເກັບກິ່ງໄມ້ມາໄວ້ທີ່ກອງໄຟໃຫ້ຄົບ 4'),
  lodge: (s, ui) => build('hunting_lodge', s, ui),
  hunter: (s, ui) => hire('hunter', ofType('hunting_lodge'), 'ໂຮງລ່າສັດ', s, ui),
  food: () => wait('ລໍຖ້ານາຍພານ ແລະ ແຮງງານ ຫາອາຫານໃຫ້ຄົບ 12'),
  house: (s, ui) => build('house', s, ui),
  newcomer: (s) => newcomer(s),
  guards: (s, ui) => hire('guard', isVillageCenter, 'ກອງໄຟ', s, ui),
  tailor: (s, ui) =>
    s.villagers.some((v) => v.job === 'tailor')
      ? wait(`ລໍຊ່າງຫຍິບຕັດເສື້ອ (ຕ້ອງມີໜັງ 3, ຕອນນີ້ ${s.resources.hide})`, false)
      : buildThenHire('tailor', 'tailor', s, ui),
  workshop: (s, ui) => buildThenHire('workshop', 'builder', s, ui),
  woodcutter: (s, ui) => buildThenHire('woodcutter', 'lumberjack', s, ui),
  miner: (s, ui) => buildThenHire('quarry', 'miner', s, ui),
  barracks: (s, ui) => build('barracks', s, ui),
  soldiers: (s, ui) => hire('soldier', ofType('barracks'), 'ຄ້າຍທະຫານ', s, ui),
  tower: (s, ui) => build('watchtower', s, ui),
  farm: (s, ui) => build('farm', s, ui),
};

/** The walkthrough for the current quest, or null if it needs none. */
export const guideFor = (s: GameState, ui: GuideUI): GuideView | null => {
  const quest = QUESTS.find((q) => !s.questsDone.includes(q.id));
  if (!quest) return null;
  // Already met but not yet ticked off: say nothing for that moment
  if (quest.progress(s) >= quest.goal) return null;
  const part = PARTS[quest.id]?.(s, ui);
  return part ? { questId: quest.id, ...part } : null;
};

export const pausesTime = (questId: string): boolean =>
  QUESTS.findIndex((q) => q.id === questId) < GUIDED_QUESTS;
