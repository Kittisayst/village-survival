import type { GameState } from '../store/useGameStore';
import { BuildingEntity, BuildingType, JobType, MapId } from '../types/game.types';
import { isFounded, isVillageCenter } from './buildingsConfig';
import { populationCap } from './housing';
import { GRID_HEIGHT, GRID_WIDTH, MAPS, getInnerRiverSpan } from './maps';
import { gridManager } from '../engine/GridManager';

/** The guided 4-Act path teaching the complete Game Loop from Day 1 to Boss Victory. */
export interface Quest {
  id: string;
  title: string;
  hint: string;
  goal: number;
  progress: (s: GameState) => number;
  /** Buildings that appear in the build panel once this quest is reached. */
  unlocks?: BuildingType[];
  /** Only active on maps with an inner dividing river (e.g. twin_banks). */
  requiresInnerRiver?: boolean;
}

/**
 * True when a 4-connected chain of bridge tiles spans all the way across the inner
 * dividing river from the West bank (Map 1) to the East bank (Map 2).
 * Always returns true on maps without an inner river.
 */
export function hasBridgeAcrossRiver(
  mapId: MapId,
  buildings: BuildingEntity[],
  includePlanned = false
): boolean {
  if (!MAPS[mapId]?.hasInnerRiver) return true;
  const bridges = buildings.filter(
    (b) => b.type === 'bridge' && (includePlanned || b.isConstructed)
  );
  if (bridges.length === 0) return false;

  const byKey = new Map<string, [number, number]>();
  for (const b of bridges) {
    const [bw, bd] = b.size;
    for (let dx = 0; dx < bw; dx++) {
      for (let dz = 0; dz < bd; dz++) {
        const cx = b.gridX + dx;
        const cz = b.gridZ + dz;
        byKey.set(`${cx},${cz}`, [cx, cz]);
      }
    }
  }

  const visited = new Set<string>();
  const dirs: ReadonlyArray<[number, number]> = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  for (const [startKey, startPos] of byKey) {
    if (visited.has(startKey)) continue;
    let touchesWest = false;
    let touchesEast = false;
    const stack: Array<[number, number]> = [startPos];
    visited.add(startKey);

    while (stack.length > 0) {
      const [gx, gz] = stack.pop()!;
      for (const [dx, dz] of dirs) {
        const nx = gx + dx;
        const nz = gz + dz;
        if (nx < 0 || nz < 0 || nx >= GRID_WIDTH || nz >= GRID_HEIGHT) continue;
        const nKey = `${nx},${nz}`;
        if (byKey.has(nKey)) {
          if (!visited.has(nKey)) {
            visited.add(nKey);
            stack.push([nx, nz]);
          }
        } else {
          const [minX, maxX] = getInnerRiverSpan(nz);
          if (nx < minX) touchesWest = true;
          else if (nx > maxX) touchesEast = true;
        }
      }
      if (touchesWest && touchesEast) {
        return includePlanned || gridManager.isEastBankReachableFromStart();
      }
    }
  }

  return false;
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
    hint: 'ສ້າງແລ້ວ ເພດານຄົນເພີ່ມເປັນ 8 ແລະ ຊາວບ້ານຈະຍ້າຍເຂົ້າຢູ່ອັດຕະໂນມັດ',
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
    unlocks: ['gear_store', 'pier', 'fishing_hut'],
    title: 'ສ້າງສາງເກັບຂອງ (ສາງຍ່ອຍ)',
    hint: 'ໄມ້ 25, ຫີນ 10. ຮັບສົ່ງທຸກຊັບພະຍາກອນ, ເກັບແຮ່ທາດ & ອຸປະກອນ (ວາງໄດ້ທັງ Map 1 & 2)',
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
    hint: 'ໄມ້ 30. ຊ່າງກໍ່ສ້າງສ້າງໄວ 2×, ສ້ອມອາຄານອັດຕະໂນມັດ & ຜະລິດລໍ້ໄມ້/ຫອກໄມ້/ທະນູໄມ້',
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
    hint: 'ໄມ້ 30, ຫີນ 10. ໝໍຢາປິ່ນປົວບາດເຈັບ ແລະ ແກ້ ☠️ ພິດ / 🥶 ໄຂ້ໜາວ ດ້ວຍ 🌿 ສະໝຸນໄພ',
    goal: 1,
    progress: (s) => hired(s, 'healer'),
  },
  {
    id: 'fishing_hut',
    unlocks: ['fishing_hut'],
    title: 'ສ້າງໂຮງຫາປາແຄມແມ່ນ້ຳ ແລະ ຈ້າງຄົນຫາປາ 1 ຄົນ',
    hint: 'ໄມ້ 25. ວາງຕິດແຄມແມ່ນ້ຳ — ຄົນຫາປາຫາອາຫານໄດ້ຕະຫຼອດປີ ລວມທັງລະດູໜາວ!',
    goal: 1,
    progress: (s) => hired(s, 'fisher'),
  },
  {
    id: 'bridge',
    requiresInnerRiver: true,
    unlocks: ['bridge'],
    title: 'ສ້າງຂົວຂ້າມແມ່ນ້ຳ 1 ອັນ',
    hint: 'ວາງຂົວ 1 ອັນໃສ່ແມ່ນ້ຳ — ລະບົບຈະຂະຫຍາຍຂ້າມຝັ່ງ ແລະ ຄິດໄລ່ໄມ້ (6/ຊ່ອງ) ອັດຕະໂນມັດ',
    goal: 1,
    progress: (s) => yes(hasBridgeAcrossRiver(s.mapId, s.buildings)),
  },
  {
    id: 'miner',
    unlocks: ['quarry'],
    title: 'ສ້າງໂຮງຂຸດຫີນ, ຈ້າງຄົນຂຸດ ແລະ ຄົນເກັບ',
    hint: 'ໄມ້ 40. ວາງພາຍໃນ 5 ຊ່ອງຈາກແຫຼ່ງຫີນໃຫຍ່ ແລ້ວຈ້າງຄົນຂຸດ 1 + ຄົນເກັບ 1',
    goal: 2,
    progress: (s) =>
      yes(
        s.villagers.some(
          (v) =>
            v.job === 'miner' &&
            s.buildings.some((b) => b.id === v.workplaceId && b.type === 'quarry')
        )
      ) +
      yes(
        s.villagers.some(
          (v) =>
            v.job === 'mine_hauler' &&
            s.buildings.some((b) => b.id === v.workplaceId && b.type === 'quarry')
        )
      ),
  },
  {
    id: 'iron_mine',
    unlocks: ['iron_mine'],
    title: 'ສ້າງເໝືອງເຫຼັກ, ຈ້າງຄົນຂຸດ ແລະ ຄົນເກັບ',
    hint: 'ໄມ້ 40, ຫີນ 15. ວາງໃກ້ແຫຼ່ງແຮ່ເຫຼັກ ແລ້ວຈ້າງຄົນຂຸດ 1 + ຄົນເກັບ 1',
    goal: 2,
    progress: (s) =>
      yes(
        s.villagers.some(
          (v) =>
            v.job === 'miner' &&
            s.buildings.some((b) => b.id === v.workplaceId && b.type === 'iron_mine')
        )
      ) +
      yes(
        s.villagers.some(
          (v) =>
            v.job === 'mine_hauler' &&
            s.buildings.some((b) => b.id === v.workplaceId && b.type === 'iron_mine')
        )
      ),
  },
  {
    id: 'toolsmith',
    unlocks: ['toolsmith'],
    title: 'ສ້າງໂຮງຕີເຫຼັກ ແລະ ຕີອຸປະກອນເຫຼັກ 1 ຊິ້ນ',
    hint: 'ໄມ້ 35, ຫີນ 20. ຈ້າງຊ່າງຕີເຫຼັກ ແລ້ວສັ່ງຕີດາບ/ທະນູ/ໂລ່/ເກາະ/ເຄື່ອງມືເຫຼັກ (+1)',
    goal: 1,
    progress: (s) => {
      if (built(s, 'toolsmith') === 0) return 0;
      return (
        (s.gear.iron_armor ?? 0) +
        (s.gear.iron_sword ?? 0) +
        (s.gear.iron_bow ?? 0) +
        (s.gear.iron_shield ?? 0) +
        (s.gear.iron_tool ?? 0) +
        (s.gear.steel_armor ?? 0) +
        (s.gear.steel_sword ?? 0) +
        (s.gear.steel_bow ?? 0) +
        (s.gear.steel_shield ?? 0) +
        (s.gear.steel_tool ?? 0) +
        (s.gear.steel_cart ?? 0) +
        s.villagers.filter(
          (v) =>
            v.equippedBody === 'iron_armor' ||
            v.equippedBody === 'steel_armor' ||
            v.equippedHand === 'iron_sword' ||
            v.equippedHand === 'steel_sword' ||
            v.equippedHand === 'iron_bow' ||
            v.equippedHand === 'steel_bow' ||
            v.equippedHand === 'iron_shield' ||
            v.equippedHand === 'steel_shield' ||
            v.equippedHand === 'iron_tool' ||
            v.equippedHand === 'steel_tool' ||
            v.equippedHand === 'steel_cart'
        ).length
      );
    },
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
    title: 'ສ້າງຫໍຄອຍ ແລະ ໃສ່ພົນທະນູປະຈຳ 1 ຄົນ',
    hint: 'ໄມ້ 40, ຫີນ 20. ກົດໃສ່ຫໍຄອຍແລ້ວໃສ່ພົນທະນູປະຈຳຈຶ່ງຈະຍິງສັດຕູໄດ້ (ປົດລັອກກຳແພງ & ປະຕູພ້ອມ)',
    goal: 1,
    progress: (s) =>
      s.villagers.filter(
        (v) =>
          v.job === 'archer' &&
          s.buildings.some(
            (b) => b.id === v.workplaceId && b.type === 'watchtower' && b.isConstructed
          )
      ).length,
  },
  {
    id: 'firewood',
    title: 'ກຽມຟືນ 40 ກ່ອນລະດູໜາວ',
    hint: 'ໃຫ້ຄົນຕັດໄມ້ຜ່າຟືນຢູ່ໂຮງຕັດຟືນ. ລະດູໜາວເລີ່ມມື້ 16 (ກິນຟືນ 10/ຄືນ)',
    goal: 40,
    progress: (s) => s.resources.firewood,
  },
  {
    id: 'winter',
    title: 'ຜ່ານລະດູໜາວທຳອິດ',
    hint: 'ໃຫ້ໝູ່ບ້ານຢູ່ລອດຈົນຮອດປີທີ 2',
    goal: 1,
    progress: (s) => yes(s.year >= 2),
  },

  // === ACT 4: Town Hall, Expeditions, Coal, Steel & Dual-Path Victory ===
  {
    id: 'town_hall',
    title: 'ອັບເກດກອງໄຟເປັນສາງກາງ (Town Hall)',
    hint: 'ກົດໃສ່ກອງໄຟ > ເພີ່ມເຕີມ (ໄມ້ 60, ຫີນ 30) ເພື່ອປົດລັອກຍຸກ Tier 3',
    goal: 1,
    progress: (s) => yes(s.buildings.some((b) => b.type === 'town_hall' && b.isConstructed)),
  },
  {
    id: 'pier_expedition',
    unlocks: ['pier'],
    title: 'ສ້າງທ່າເຮືອ ແລະ ອອກສຳຫຼວດທາງເຮືອ 1 ຄັ້ງ',
    hint: 'ໄມ້ 45, ຫີນ 15. ວາງລຽບແຄມແມ່ນ້ຳທິດໃຕ້ ແລ້ວກົດທີ່ທ່າເຮືອເພື່ອສົ່ງທີມ 2–4 ຄົນອອກສຳຫຼວດລ່າ 💎 ຫີນສັກສິດ',
    goal: 1,
    progress: (s) =>
      yes(
        built(s, 'pier') > 0 &&
          (s.activeExpedition !== null ||
            s.villagers.some((v) => (v.expeditionsDone ?? 0) > 0))
      ),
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
    title: 'ອັບເກດໂຮງຕີເຫຼັກ Lv.2 & ຜະລິດເຫຼັກກ້າ 1 ຊິ້ນ',
    hint: 'ອັບເກດໂຮງຕີເຫຼັກເປັນ Lv.2 ແລ້ວສັ່ງຜະລິດອຸປະກອນຂັ້ນ 2 (ເຫຼັກກ້າ)',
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
    title: 'ອັບເກດຄ້າຍ Lv.2 & ຝຶກທະຫານໂລ່ 2 ຄົນ',
    hint: 'ອັບເກດຄ້າຍທະຫານເປັນ Lv.2 ແລ້ວຝຶກ 🛡️ ທະຫານໂລ່ 2 ຄົນເພື່ອຢືນແນວໜ້າຮັບມືບອສ',
    goal: 2,
    progress: (s) =>
      s.buildings.some((b) => b.type === 'barracks' && b.isConstructed && b.level >= 2)
        ? hired(s, 'shieldbearer')
        : 0,
  },
  {
    id: 'ancient_altar',
    unlocks: ['ancient_altar'],
    title: 'ສ້າງທາດສັກສິດບູຮານ ຫຼື ສະສົມ 💎 ຫີນສັກສິດ 3 ກ້ອນ',
    hint: 'ອັບເກດສາງກາງ Lv.2 ແລ້ວສ້າງ ⛩️ ທາດສັກສິດບູຮານ (3×3) ຫຼື ລ່າ 💎 ຫີນສັກສິດຈາກການສຳຫຼວດ/ມິນິບອສ',
    goal: 1,
    progress: (s) => yes(built(s, 'ancient_altar') > 0 || s.altarCharged || s.relics >= 3),
  },
  {
    id: 'victory',
    title: 'ຄວ້າໄຊຊະນະ: ປາບຫົວໜ້າໂຈນປ່າ (2 ເສັ້ນທາງ)',
    hint: 'ເສັ້ນທາງ A: ບັນຈຸ 💎 3 ກ້ອນໃສ່ທາດສັກສິດ & ປາບບອສ | ເສັ້ນທາງ B: ສາງກາງ Lv.3 & ປາບບອສໃນປີ 3!',
    goal: 1,
    progress: (s) =>
      yes(
        s.bossDefeated &&
          (s.altarCharged ||
            s.buildings.some((b) => b.type === 'town_hall' && b.level >= 3 && b.isConstructed))
      ),
  },
];

/** Quests applicable to the given map (skips river-bridge quest on maps without an inner river). */
export const questsForMap = (mapId: MapId = 'twin_banks'): Quest[] => {
  const hasRiver = MAPS[mapId]?.hasInnerRiver ?? false;
  return QUESTS.filter((q) => !q.requiresInnerRiver || hasRiver);
};

/** The first quest not yet completed, or undefined when all are done. */
export const currentQuest = (done: string[], mapId: MapId = 'twin_banks') =>
  questsForMap(mapId).find((q) => !done.includes(q.id));
