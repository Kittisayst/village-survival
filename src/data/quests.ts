import type { GameState } from '../store/useGameStore';
import { BuildingType, JobType } from '../types/game.types';
import { isFounded, isVillageCenter } from './buildingsConfig';

/** The guided path for a new village, in the order a player should tackle it. */
export interface Quest {
  id: string;
  title: string;
  hint: string;
  goal: number;
  progress: (s: GameState) => number;
  /** Buildings that appear in the build panel once this quest is reached. */
  unlocks?: BuildingType[];
}

const built = (s: GameState, type: BuildingType) =>
  s.buildings.filter((b) => b.type === type && b.isConstructed).length;

const hired = (s: GameState, ...jobs: JobType[]) =>
  s.villagers.filter((v) => jobs.includes(v.job)).length;

const yes = (done: boolean) => (done ? 1 : 0);

export const QUESTS: Quest[] = [
  {
    id: 'place_fire',
    title: 'ວາງກອງໄຟ',
    hint: 'ເລືອກ "ກອງໄຟ" ໃນແຜງສ້າງ ແລ້ວກົດບ່ອນວ່າງເທິງແຜນທີ່',
    goal: 1,
    progress: (s) => yes(s.buildings.some(isVillageCenter)),
  },
  {
    id: 'light_fire',
    title: 'ສ້າງກອງໄຟໃຫ້ສຳເລັດ',
    hint: 'ລໍຖ້າຊາວບ້ານເກັບໄມ້ມາສ້າງ',
    goal: 1,
    progress: (s) => yes(isFounded(s.buildings)),
  },
  {
    id: 'first_guard',
    title: 'ຕັ້ງຍາມ 1 ຄົນ',
    hint: 'ກົດໃສ່ກອງໄຟ ແລ້ວກົດ slot ຍາມ. ຄືນນີ້ອາດມີສັດຮ້າຍມາ',
    goal: 1,
    progress: (s) => hired(s, 'guard'),
  },
  {
    id: 'sticks',
    title: 'ເກັບຟືນໄວ້ທີ່ກອງໄຟ 4',
    hint: 'ແຮງງານເກັບກິ່ງໄມ້ເປັນຟືນໃຫ້ເອງ. ກອງໄຟກິນຟືນທຸກຄືນ',
    goal: 4,
    progress: (s) => s.resources.firewood,
  },
  {
    id: 'lodge',
    unlocks: ['hunting_lodge'],
    title: 'ສ້າງໂຮງລ່າສັດ',
    hint: 'ກົດ "ສ້າງ" ແລ້ວເລືອກໂຮງລ່າສັດ (ໄມ້ 25) ແລ້ວວາງ. ຊາວບ້ານຈະຂົນໄມ້ມາສ້າງ',
    goal: 1,
    progress: (s) => built(s, 'hunting_lodge'),
  },
  {
    id: 'hunter',
    title: 'ຈ້າງນາຍພານ 1 ຄົນ',
    hint: 'ກົດໃສ່ໂຮງລ່າສັດ ແລ້ວກົດ slot ວ່າງເພື່ອເລືອກຄົນ',
    goal: 1,
    progress: (s) => hired(s, 'hunter'),
  },
  {
    id: 'food',
    title: 'ສະສົມອາຫານ 12',
    hint: 'ນາຍພານ ແລະ ແຮງງານທົ່ວໄປຫາອາຫານໃຫ້',
    goal: 12,
    progress: (s) => s.resources.food,
  },
  {
    id: 'house',
    unlocks: ['house'],
    title: 'ສ້າງເຮືອນພັກ',
    hint: 'ສ້າງແລ້ວ ກົດໃສ່ເຮືອນເພື່ອເລືອກຄົນເຂົ້າຢູ່ (2 ຄົນ). ຄົນບໍ່ມີເຮືອນນອນອ້ອມກອງໄຟ',
    goal: 1,
    progress: (s) => built(s, 'house'),
  },
  {
    id: 'newcomer',
    title: 'ຮັບຄົນໃໝ່ຄົນທຳອິດ',
    hint: 'ມີເຮືອນວ່າງ ແລະ ອາຫານພໍ 1 ມື້ (ຄົນລະ 2): ຕອນເຊົ້າຈະມີຄົນອອກຈາກປ່າ. ກົດ 🙋',
    goal: 1,
    progress: (s) => s.welcomed,
  },
  {
    id: 'guards',
    title: 'ຕັ້ງຍາມ 2 ຄົນ',
    hint: 'ກົດໃສ່ກອງໄຟ ແລ້ວກົດ slot ຍາມ. ຍາມລາດຕະເວນຕອນກາງຄືນ ແລະ ນອນຕອນກາງເວັນ',
    goal: 2,
    progress: (s) => hired(s, 'guard'),
  },
  {
    id: 'tailor',
    unlocks: ['tailor'],
    title: 'ສ້າງໂຮງຫຍິບ ແລະ ຕັດເສື້ອ 1 ຜືນ',
    hint: 'ໄມ້ 30. ເພີ່ມຊ່າງຫຍິບ. ເສື້ອ 1 ຜືນ ໃຊ້ໜັງສັດ 3',
    goal: 1,
    progress: (s) => s.villagers.filter((v) => v.hasCoat).length,
  },
  {
    id: 'workshop',
    unlocks: ['workshop'],
    title: 'ສ້າງໂຮງຊ່າງ ແລະ ເພີ່ມຊ່າງ',
    hint: 'ໄມ້ 30. ສ້າງແລ້ວ ກົດໃສ່ເພື່ອເພີ່ມຊ່າງກໍ່ສ້າງ ຊຶ່ງສ້າງໄວກວ່າແຮງງານທົ່ວໄປ',
    goal: 1,
    progress: (s) => hired(s, 'builder'),
  },
  {
    id: 'woodcutter',
    unlocks: ['woodcutter'],
    title: 'ສ້າງໂຮງຕັດຟືນ ແລະ ເພີ່ມຄົນຕັດໄມ້',
    hint: 'ໄມ້ 35, ຫີນ 10. ສ້າງແລ້ວ ກົດໃສ່ເພື່ອເພີ່ມຄົນຕັດໄມ້ ຂົນໄມ້ເຂົ້າສາງ ແລະ ຜ່າຟືນ',
    goal: 1,
    progress: (s) => hired(s, 'lumberjack'),
  },
  {
    id: 'miner',
    unlocks: ['quarry'],
    title: 'ສ້າງໂຮງຂຸດຫີນ ແລະ ຈ້າງຄົນຂຸດ',
    hint: 'ໄມ້ 40. ສ້າງແລ້ວ ກົດໃສ່ເພື່ອຈ້າງຄົນຂຸດ. ຫີນໃຊ້ສ້າງຄ້າຍ ແລະ ຫໍຄອຍ',
    goal: 1,
    progress: (s) => hired(s, 'miner'),
  },
  {
    id: 'barracks',
    unlocks: ['barracks'],
    title: 'ສ້າງຄ້າຍທະຫານ',
    hint: 'ໄມ້ 60 ແລະ ຫີນ 40. ໂຈນຈະບຸກຄັ້ງທຳອິດໃນມື້ 17',
    goal: 1,
    progress: (s) => built(s, 'barracks'),
  },
  {
    id: 'soldiers',
    title: 'ຝຶກທະຫານ 2 ຄົນ',
    hint: 'ກົດໃສ່ຄ້າຍທະຫານ ແລ້ວເພີ່ມທະຫານ',
    goal: 2,
    progress: (s) => hired(s, 'soldier', 'archer'),
  },
  {
    id: 'tower',
    unlocks: ['watchtower', 'wall'],
    title: 'ສ້າງຫໍຄອຍຍິງທະນູ',
    hint: 'ຫໍຄອຍຍິງສັດຕູໃຫ້ອັດຕະໂນມັດ',
    goal: 1,
    progress: (s) => built(s, 'watchtower'),
  },
  {
    id: 'farm',
    unlocks: ['farm'],
    title: 'ສ້າງໄຮ່ນາ',
    hint: 'ອາຫານທີ່ໝັ້ນຄົງກວ່າການລ່າ (ແຕ່ຢຸດໃນລະດູໜາວ). ຢ່າລືມຈ້າງຊາວນາ',
    goal: 1,
    progress: (s) => built(s, 'farm'),
  },
  {
    id: 'firewood',
    title: 'ກຽມຟືນ 20 ກ່ອນລະດູໜາວ',
    hint: 'ໃຫ້ຄົນຕັດໄມ້ເຮັດວຽກຢູ່ໂຮງຕັດຟືນ. ລະດູໜາວເລີ່ມມື້ 16',
    goal: 20,
    progress: (s) => s.resources.firewood,
  },
  {
    id: 'town_hall',
    title: 'ອັບເກດເປັນສາງກາງ',
    hint: 'ກົດໃສ່ກອງໄຟ > ເພີ່ມເຕີມ. ຕ້ອງມີໄມ້ 60, ຫີນ 30 ໃນສາງ (ຄົນຕັດໄມ້ ແລະ ຄົນຂຸດຂົນເຂົ້າສາງ)',
    goal: 1,
    progress: (s) => yes(s.buildings.some((b) => b.type === 'town_hall')),
  },
  {
    id: 'winter',
    title: 'ຜ່ານລະດູໜາວທຳອິດ',
    hint: 'ໃຫ້ໝູ່ບ້ານຢູ່ລອດຈົນຮອດປີທີ 2',
    goal: 1,
    progress: (s) => yes(s.year >= 2),
  },
];

/** The first quest not yet completed, or undefined when all are done. */
export const currentQuest = (done: string[]) => QUESTS.find((q) => !done.includes(q.id));

/**
 * Buildings the player may choose: those of every quest reached so far, plus any
 * type the village already has. Everything opens once the quests are finished.
 */
export const isUnlocked = (
  type: BuildingType,
  done: string[],
  owned: BuildingType[]
): boolean => {
  const current = currentQuest(done);
  if (!current || owned.includes(type)) return true;
  return QUESTS.slice(0, QUESTS.indexOf(current) + 1).some((q) => q.unlocks?.includes(type));
};
