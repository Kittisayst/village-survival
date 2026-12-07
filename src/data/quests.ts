import type { GameState } from '../store/useGameStore';
import { BuildingType, JobType } from '../types/game.types';
import { isFounded, isVillageCenter } from './buildingsConfig';
import { populationCap } from './housing';

/** The guided 4-Act path (29 Quests) teaching the complete Game Loop from Day 1 to Boss Victory. */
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
  // === ACT 1: Campfire & First Nights (Quests 1–10) ===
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
    hint: 'ກົດໃສ່ກອງໄຟ ແລ້ວກົດ slot ຍາມ. ຄືນນີ້ອາດມີໝາປ່າມາ',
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
    id: 'forager_hut',
    unlocks: ['forager_hut'],
    title: 'ສ້າງໂຮງເກັບຂອງປ່າ ແລະ ຈ້າງຄົນເກັບ 1 ຄົນ',
    hint: 'ໄມ້ 15. ຄົນເກັບຂອງປ່າເກັບເບີຣີ, ເຫັດປ່າ & ສະໝຸນໄພ ແລະ ໃຊ້ເປັນຈຸດສົ່ງອາຫານໄດ້',
    goal: 1,
    progress: (s) => hired(s, 'forager'),
  },
  {
    id: 'food',
    title: 'ສະສົມອາຫານ 12',
    hint: 'ຄົນເກັບຂອງປ່າ ແລະ ແຮງງານທົ່ວໄປຫາອາຫານໃຫ້',
    goal: 12,
    progress: (s) => s.resources.food,
  },
  {
    id: 'house',
    unlocks: ['house'],
    title: 'ສ້າງເຮືອນພັກ',
    hint: 'ສ້າງແລ້ວ ເພດານຄົນເພີ່ມເປັນ 8. ກົດໃສ່ເຮືອນເພື່ອເພີ່ມຍາມ/ແຮງງານເຂົ້າຢູ່',
    goal: 1,
    progress: (s) => built(s, 'house'),
  },
  {
    id: 'newcomer',
    title: 'ຮັບຄົນໃໝ່ຄົນທຳອິດ',
    hint: 'ມີຄົນອອກຈາກປ່າມາຂໍຢູ່ນຳແລ້ວ! ກົດ 🙋 ເທິງຫົວເຂົາ ແລ້ວກົດ "ຮັບ"',
    goal: 1,
    progress: (s) => s.welcomed,
  },
  {
    id: 'lodge',
    unlocks: ['hunting_lodge'],
    title: 'ສ້າງໂຮງລ່າສັດ ແລະ ຈ້າງນາຍພານ 1 ຄົນ',
    hint: 'ໄມ້ 25. ນາຍພານລ່າກວາງ & ໝູປ່າ ແລະ ປົດລັອກການເກັບໜັງສັດ',
    goal: 1,
    progress: (s) => hired(s, 'hunter'),
  },
  {
    id: 'guards',
    title: 'ຕັ້ງຍາມ 2 ຄົນ',
    hint: 'ກົດໃສ່ກອງໄຟ ແລ້ວເພີ່ມຍາມອີກ 1 ຄົນ ເພື່ອກຽມຮັບໝີປ່າຄືນທີ 5',
    goal: 2,
    progress: (s) => hired(s, 'guard'),
  },

  // === ACT 2: Workshops, Gear, Apothecary & Mines (Quests 11–20) ===
  {
    id: 'gear_store',
    unlocks: ['gear_store', 'pier'],
    title: 'ສ້າງສາງເກັບເຄື່ອງ',
    hint: 'ໄມ້ 25, ຫີນ 10. ເກັບອຸປະກອນ ແລະ ແຮ່ທາດ (ປົດລັອກທ່າເຮືອຄ້າຂາຍທາງນ້ຳພ້ອມ)',
    goal: 1,
    progress: (s) => built(s, 'gear_store'),
  },
  {
    id: 'tailor',
    unlocks: ['tailor'],
    title: 'ສ້າງໂຮງຫຍິບ, ຕັດ ແລະ ຕິດຕັ້ງເສື້ອໜັງ 1 ຜືນ',
    hint: 'ໄມ້ 30. ຈ້າງຊ່າງຫຍິບ, ກົດສັ່ງຕັດ (+1) ແລ້ວກົດໃສ່ຊາວບ້ານເພື່ອຕິດຕັ້ງ',
    goal: 1,
    progress: (s) =>
      s.villagers.filter((v) => v.equippedBody === 'leather_coat' || v.equippedBody === 'fur_coat')
        .length,
  },
  {
    id: 'second_house',
    title: 'ຂະຫຍາຍທີ່ພັກ (ເພດານຄົນ ≥ 10)',
    hint: 'ສ້າງເຮືອນພັກຫຼັງທີ 2 ຫຼື ອັບເກດເຮືອນເປັນ Lv.2 ເພື່ອຮັບຄົນງານໃໝ່ເຂົ້າໝູ່ບ້ານ',
    goal: 10,
    progress: (s) => populationCap(s.buildings),
  },
  {
    id: 'workshop',
    unlocks: ['workshop'],
    title: 'ສ້າງໂຮງຊ່າງ ແລະ ຈ້າງຊ່າງກໍ່ສ້າງ',
    hint: 'ໄມ້ 30. ຊ່າງກໍ່ສ້າງສ້າງອາຄານໄວ 2× ແລະ ສ້ອມແປງອາຄານທີ່ເສຍຫາຍ',
    goal: 1,
    progress: (s) => hired(s, 'builder'),
  },
  {
    id: 'woodcutter',
    unlocks: ['woodcutter'],
    title: 'ສ້າງໂຮງຕັດຟືນ ແລະ ຈ້າງຄົນຕັດໄມ້',
    hint: 'ໄມ້ 35, ຫີນ 10. ຜ່າໄມ້ 1 ເປັນຟືນ 2 ແລະ ເປັນຈຸດສົ່ງໄມ້ໃກ້ປ່າ',
    goal: 1,
    progress: (s) => hired(s, 'lumberjack'),
  },
  {
    id: 'apothecary',
    unlocks: ['apothecary'],
    title: 'ສ້າງໂຮງຢາສະໝຸນໄພ ແລະ ຈ້າງໝໍຢາ 1 ຄົນ',
    hint: 'ໄມ້ 30, ຫີນ 10. ຊາວບ້ານທີ່ບາດເຈັບຈະຍ່າງມາໂຮງຢາເພື່ອໃຫ້ໝໍຢາປິ່ນປົວດ້ວຍ 🌿 ສະໝຸນໄພ',
    goal: 1,
    progress: (s) => hired(s, 'healer'),
  },
  {
    id: 'miner',
    unlocks: ['quarry'],
    title: 'ສ້າງໂຮງຂຸດຫີນ (ໃກ້ແຫຼ່ງຫີນ) ແລະ ຈ້າງຄົນຂຸດ',
    hint: 'ໄມ້ 40. ວາງພາຍໃນ 5 ຊ່ອງຈາກແຫຼ່ງຫີນໃຫຍ່ ແລ້ວຈ້າງຄົນຂຸດຫີນ',
    goal: 1,
    progress: (s) =>
      s.villagers.filter(
        (v) =>
          v.job === 'miner' &&
          s.buildings.some((b) => b.id === v.workplaceId && b.type === 'quarry')
      ).length,
  },
  {
    id: 'iron_mine',
    unlocks: ['iron_mine'],
    title: 'ສ້າງເໝືອງເຫຼັກ (ໃກ້ແຫຼ່ງເຫຼັກ) ແລະ ຈ້າງຄົນຂຸດ',
    hint: 'ໄມ້ 40, ຫີນ 15. ວາງໃກ້ແຫຼ່ງແຮ່ເຫຼັກ ເພື່ອຂຸດເຫຼັກກຽມສ້າງອາວຸດ & ເຄື່ອງມື',
    goal: 1,
    progress: (s) =>
      s.villagers.filter(
        (v) =>
          v.job === 'miner' &&
          s.buildings.some((b) => b.id === v.workplaceId && b.type === 'iron_mine')
      ).length,
  },
  {
    id: 'toolsmith',
    unlocks: ['toolsmith'],
    title: 'ສ້າງໂຮງສ້າງເຄື່ອງມື ແລະ ຜະລິດອຸປະກອນ 1 ຊິ້ນ',
    hint: 'ໄມ້ 35, ຫີນ 20. ຈ້າງຊ່າງເຄື່ອງມື ແລ້ວສັ່ງຜະລິດດາບ/ທະນູ/ໂລ່/ເຄື່ອງມື/ລໍ້ຍູ້ (+1)',
    goal: 1,
    progress: (s) =>
      (s.gear.iron_armor ?? 0) +
      (s.gear.iron_sword ?? 0) +
      (s.gear.iron_bow ?? 0) +
      (s.gear.iron_shield ?? 0) +
      (s.gear.iron_tool ?? 0) +
      (s.gear.wooden_cart ?? 0) +
      s.villagers.filter(
        (v) =>
          v.equippedBody === 'iron_armor' ||
          v.equippedHand === 'iron_sword' ||
          v.equippedHand === 'iron_bow' ||
          v.equippedHand === 'iron_shield' ||
          v.equippedHand === 'iron_tool' ||
          v.equippedHand === 'wooden_cart'
      ).length,
  },
  {
    id: 'farm',
    unlocks: ['farm'],
    title: 'ສ້າງໄຮ່ນາ ແລະ ຈ້າງຊາວນາ 1 ຄົນ',
    hint: 'ໄມ້ 40, ຫີນ 15. ຜະລິດອາຫານໝັ້ນຄົງ (ຢຸດໃນລະດູໜາວ)',
    goal: 1,
    progress: (s) => hired(s, 'farmer'),
  },

  // === ACT 3: Army & First Winter (Quests 21–24) ===
  {
    id: 'barracks',
    unlocks: ['barracks'],
    title: 'ສ້າງຄ້າຍທະຫານ ແລະ ຝຶກທະຫານດາບ 2 ຄົນ',
    hint: 'ໄມ້ 60, ຫີນ 40. ໂຈນປ່າຈະບຸກຄັ້ງທຳອິດໃນມື້ 17',
    goal: 2,
    progress: (s) => hired(s, 'soldier', 'shieldbearer', 'archer'),
  },
  {
    id: 'tower',
    unlocks: ['watchtower', 'wall', 'gate'],
    title: 'ສ້າງຫໍຄອຍຍິງທະນູ',
    hint: 'ໄມ້ 40, ຫີນ 20. ໃສ່ທະຫານທະນູປະຈຳຫໍຄອຍເພື່ອຍິງສັດຕູ (ປົດລັອກກຳແພງ & ປະຕູກຳແພງພ້ອມ)',
    goal: 1,
    progress: (s) => built(s, 'watchtower'),
  },
  {
    id: 'firewood',
    title: 'ກຽມຟືນ 20 ກ່ອນລະດູໜາວ',
    hint: 'ໃຫ້ຄົນຕັດໄມ້ຜ່າຟືນຢູ່ໂຮງຕັດຟືນ. ລະດູໜາວເລີ່ມມື້ 16',
    goal: 20,
    progress: (s) => s.resources.firewood,
  },
  {
    id: 'winter',
    title: 'ຜ່ານລະດູໜາວທຳອິດ',
    hint: 'ໃຫ້ໝູ່ບ້ານຢູ່ລອດຈົນຮອດປີທີ 2',
    goal: 1,
    progress: (s) => yes(s.year >= 2),
  },

  // === ACT 4: Town Hall, Coal, Steel & Boss Victory (Quests 25–29) ===
  {
    id: 'town_hall',
    title: 'ອັບເກດກອງໄຟເປັນສາງກາງ (Town Hall)',
    hint: 'ກົດໃສ່ກອງໄຟ > ເພີ່ມເຕີມ (ໄມ້ 60, ຫີນ 30) ເພື່ອປົດລັອກຍຸກ Tier 3',
    goal: 1,
    progress: (s) => yes(s.buildings.some((b) => b.type === 'town_hall' && b.isConstructed)),
  },
  {
    id: 'coal_mine',
    unlocks: ['coal_mine'],
    title: 'ສ້າງເໝືອງຖ່ານຫີນ ແລະ ຂຸດຖ່ານຫີນ 10',
    hint: 'ວາງເໝືອງຖ່ານຫີນໃກ້ແຫຼ່ງຖ່ານຫີນ (2×2). ຖ່ານຫີນໃຊ້ຫຼອມເຫຼັກກ້າ & ເປັນເຊື້ອໄຟໜາວ',
    goal: 10,
    progress: (s) => s.resources.coal,
  },
  {
    id: 'steel_gear',
    title: 'ອັບເກດໂຮງສ້າງເຄື່ອງມື Lv.2 & ຜະລິດເຫຼັກກ້າ 1 ຊິ້ນ',
    hint: 'ອັບເກດໂຮງສ້າງເຄື່ອງມືເປັນ Lv.2 ແລ້ວສັ່ງຜະລິດອຸປະກອນຂັ້ນ 2 (ເຫຼັກກ້າ)',
    goal: 1,
    progress: (s) =>
      (s.gear.steel_armor ?? 0) +
      (s.gear.steel_sword ?? 0) +
      (s.gear.steel_bow ?? 0) +
      (s.gear.steel_shield ?? 0) +
      (s.gear.steel_tool ?? 0) +
      (s.gear.steel_cart ?? 0) +
      s.villagers.filter(
        (v) =>
          v.equippedBody === 'steel_armor' ||
          v.equippedHand === 'steel_sword' ||
          v.equippedHand === 'steel_bow' ||
          v.equippedHand === 'steel_shield' ||
          v.equippedHand === 'steel_tool' ||
          v.equippedHand === 'steel_cart'
      ).length,
  },
  {
    id: 'elite_army',
    title: 'ອັບເກດຄ້າຍ Lv.2 & ຝຶກທະຫານໂລ່ ຫຼື ພົນທະນູ',
    hint: 'ອັບເກດຄ້າຍທະຫານເປັນ Lv.2 ແລ້ວຝຶກ 🛡️ ທະຫານໂລ່ ຫຼື 🏹 ພົນທະນູ ຢ່າງໜ້ອຍ 2 ຄົນ',
    goal: 2,
    progress: (s) => hired(s, 'shieldbearer', 'archer'),
  },
  {
    id: 'victory',
    title: 'ອັບເກດສາງກາງ Lv.3 & ປາບຫົວໜ້າໂຈນປ່າ',
    hint: 'ອັບເກດສາງກາງເປັນ Lv.3 ແລະ ຕ້ານຄື້ນ 👑 ຫົວໜ້າໂຈນປ່າ ໃນປີທີ 3!',
    goal: 1,
    progress: (s) =>
      yes(
        s.bossDefeated &&
          s.buildings.some((b) => b.type === 'town_hall' && b.level >= 3 && b.isConstructed)
      ),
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
