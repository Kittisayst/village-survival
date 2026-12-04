import type { GameState } from '../store/useGameStore';
import {
  BUILDINGS_CONFIG,
  isFounded,
  isVillageCenter,
} from './buildingsConfig';
import { foodForADay } from './food';
import { nightBurn } from './firewood';
import { homeOf, needsHouse } from './housing';
import { isFighter } from './jobsConfig';
import { workersAt, workplaceSlots } from './workplaces';
import { BuildingCategory, VillagerEntity } from '../types/game.types';

export type VoiceSeverity = 'critical' | 'warning' | 'tip' | 'calm';

export type VoiceAction =
  | { type: 'build'; category?: BuildingCategory }
  | { type: 'building'; buildingId: string }
  | { type: 'villager'; villagerId: string }
  | { type: 'jobs' }
  | { type: 'buildings_list' };

export interface VillagerVoice {
  id: string;
  severity: VoiceSeverity;
  speaker: VillagerEntity;
  message: string;
  actionLabel?: string;
  action?: VoiceAction;
}

function pickByDay<T>(items: T[], totalDay: number, salt = 0): T {
  return items[(totalDay + salt) % items.length];
}

/**
 * Evaluates current village state into prioritized "ສຽງຊາວບ້ານ" (Villager Voices)
 * spoken by real villagers in the settlement, with 1-click smart actions.
 */
export function evaluateVillagerVoices(state: GameState): VillagerVoice[] {
  const { villagers, buildings, resources, season, day, year, storageCapacity, fireLit } = state;
  if (villagers.length === 0 || !isFounded(buildings)) return [];

  const totalDay = (year - 1) * 20 + day;
  const voices: VillagerVoice[] = [];
  const defaultSpeaker = pickByDay(villagers, totalDay, 1);

  const findSpeaker = (pred: (v: VillagerEntity) => boolean, salt: number): VillagerEntity => {
    const matches = villagers.filter(pred);
    return matches.length > 0 ? pickByDay(matches, totalDay, salt) : defaultSpeaker;
  };

  // 1. CRITICAL: Fire out or not enough fuel (firewood + coal*3) for tonight
  const burnNeeded = nightBurn(season);
  const effectiveFuel = resources.firewood + resources.coal * 3;
  if (!fireLit || effectiveFuel < burnNeeded) {
    const speaker = findSpeaker((v) => v.job === 'lumberjack' || v.warmth < 55, 2);
    const woodcutter = buildings.find((b) => b.type === 'woodcutter' && b.isConstructed);
    voices.push({
      id: 'firewood',
      severity: 'critical',
      speaker,
      message: !fireLit
        ? 'ກອງໄຟດັບແລ້ວ! ຮີບຫາຟືນ ຫຼື ຖ່ານຫີນມາຕື່ມດ່ວນ!'
        : `ຟືນຍັງບໍ່ພໍຄືນນີ້ (ຕ້ອງການ ${burnNeeded})! ຖ້າໄຟດັບທຸກຄົນຈະໜາວ.`,
      actionLabel: woodcutter ? 'ເບິ່ງໂຮງຕັດຟືນ' : 'ສ້າງໂຮງຕັດຟືນ',
      action: woodcutter
        ? { type: 'building', buildingId: woodcutter.id }
        : { type: 'build', category: 'economy' },
    });
  }

  // 2. CRITICAL: Food critically low (< 1 day supply)
  const dailyFood = foodForADay(villagers.length);
  if (resources.food < dailyFood) {
    const hungriest = [...villagers].sort((a, b) => a.hunger - b.hunger)[0];
    const foodBld = buildings.find(
      (b) => (b.type === 'forager_hut' || b.type === 'farm') && b.isConstructed
    );
    voices.push({
      id: 'food',
      severity: 'critical',
      speaker: hungriest,
      message: pickByDay(
        [
          `ອາຫານເຫຼືອໜ້ອຍຫຼາຍ (${Math.floor(resources.food)}/${dailyFood})! ຄວນຫາຄົນເກັບຂອງປ່າ ຫຼື ສ້າງໄຮ່ນາ.`,
          `ທ້ອງຫິວແລ້ວ! ອາຫານໃນສາງບໍ່ພໍກິນມື້ນີ້ (ມີ ${Math.floor(resources.food)}).`,
        ],
        totalDay,
        3
      ),
      actionLabel: foodBld ? 'ເພີ່ມຄົນຫາອາຫານ' : 'ສ້າງໂຮງເກັບຂອງປ່າ',
      action: foodBld
        ? { type: 'building', buildingId: foodBld.id }
        : { type: 'build', category: 'economy' },
    });
  }

  // 3. CRITICAL: Injured villagers (HP < 60%)
  const injured = villagers
    .filter((v) => v.hp < v.maxHp * 0.6)
    .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp);
  if (injured.length > 0) {
    const apo = buildings.find((b) => b.type === 'apothecary' && b.isConstructed);
    const hasHealer = apo && workersAt(villagers, apo.id, 'healer').length > 0;
    let msg = `ຂ້ອຍບາດເຈັບ (${injured.length} ຄົນ)! ຄວນສ້າງໂຮງຢາສະໝຸນໄພເພື່ອປິ່ນປົວ.`;
    let label = 'ສ້າງໂຮງຢາ';
    let action: VoiceAction = { type: 'build', category: 'economy' };
    if (apo && !hasHealer) {
      msg = `ມີຄົນບາດເຈັບ ${injured.length} ຄົນ ແຕ່ໂຮງຢາຍັງບໍ່ມີໝໍຢາປະຈຳ!`;
      label = 'ຈ້າງໝໍຢາ';
      action = { type: 'building', buildingId: apo.id };
    } else if (apo && resources.herb < 1) {
      msg = `ມີຄົນບາດເຈັບ ${injured.length} ຄົນ ແຕ່ໂຮງຢາຂາດສະໝຸນໄພ!`;
      label = 'ເບິ່ງຄົນເຈັບ';
      action = { type: 'villager', villagerId: injured[0].id };
    } else if (apo) {
      msg = `ຂ້ອຍບາດເຈັບ ກຳລັງໄປໃຫ້ໝໍຢາປິ່ນປົວຢູ່ໂຮງຢາ (${injured.length} ຄົນ).`;
      label = 'ເບິ່ງຄົນເຈັບ';
      action = { type: 'villager', villagerId: injured[0].id };
    }
    voices.push({
      id: 'injured',
      severity: 'critical',
      speaker: injured[0],
      message: msg,
      actionLabel: label,
      action,
    });
  }

  // 4. WARNING: Stalled construction site with 0 builders/laborers
  const stalledSite = buildings.find(
    (b) => b.type !== 'campfire' && !b.isConstructed && !b.constructionPaused
  );
  const hands = villagers.filter((v) => v.job === 'builder' || v.job === 'laborer').length;
  if (stalledSite && hands === 0) {
    voices.push({
      id: 'no_builder',
      severity: 'warning',
      speaker: defaultSpeaker,
      message: `ໄຊຕ໌ກໍ່ສ້າງ "${BUILDINGS_CONFIG[stalledSite.type].nameLao}" ບໍ່ມີຊ່າງ ຫຼື ແຮງງານວ່າງ!`,
      actionLabel: 'ປັບອາຊີບຊາວບ້ານ',
      action: { type: 'jobs' },
    });
  }

  // 5. WARNING: Homeless villagers
  const homeless = villagers.filter((v) => needsHouse(v.job) && !homeOf(v, buildings));
  if (homeless.length > 0 && totalDay >= 2) {
    voices.push({
      id: 'homeless',
      severity: 'warning',
      speaker: pickByDay(homeless, totalDay, 5),
      message:
        homeless.length === 1
          ? 'ຂ້ອຍຍັງບໍ່ມີເຮືອນນອນ! ສ້າງເຮືອນພັກໃຫ້ແດ່.'
          : `ພວກເຮົາ ${homeless.length} ຄົນ ຍັງບໍ່ມີເຮືອນນອນ! ຄວນສ້າງເຮືອນພັກເພີ່ມ.`,
      actionLabel: 'ສ້າງເຮືອນພັກ',
      action: { type: 'build', category: 'housing' },
    });
  }

  // 6. WARNING: Autumn/Winter approaching without coats
  if (season === 'autumn' || season === 'winter') {
    const uncoated = villagers.filter((v) => !v.equippedBody);
    if (uncoated.length >= 2) {
      const tailor = buildings.find((b) => b.type === 'tailor' && b.isConstructed);
      voices.push({
        id: 'winter_coats',
        severity: 'warning',
        speaker: pickByDay(uncoated, totalDay, 6),
        message:
          season === 'winter'
            ? `ໜາວຫຼາຍ! ຍັງມີ ${uncoated.length} ຄົນ ບໍ່ມີເສື້ອກັນໜາວ.`
            : `ອາກາດເລີ່ມເຢັນແລ້ວ! ຄວນຫຍິບເສື້ອໜັງໃຫ້ອີກ ${uncoated.length} ຄົນ ກ່ອນລະດູໜາວ.`,
        actionLabel: tailor ? 'ໄປໂຮງຫຍິບ' : 'ສ້າງໂຮງຫຍິບ',
        action: tailor
          ? { type: 'building', buildingId: tailor.id }
          : { type: 'build', category: 'economy' },
      });
    }
  }

  // 7. WARNING: Constructed workplace with 0 workers
  const emptyWorkplace = buildings.find((b) => {
    if (!b.isConstructed || isVillageCenter(b)) return false;
    const slots = workplaceSlots(b);
    const total = slots.reduce((sum, s) => sum + s.slots, 0);
    if (total === 0) return false;
    const filled = slots.reduce((sum, s) => sum + workersAt(villagers, b.id, s.job).length, 0);
    return filled === 0;
  });
  if (emptyWorkplace) {
    const name = BUILDINGS_CONFIG[emptyWorkplace.type].nameLao;
    voices.push({
      id: `empty_${emptyWorkplace.id}`,
      severity: 'warning',
      speaker: findSpeaker((v) => v.job === 'laborer', 7),
      message: `"${name}" ສ້າງສຳເລັດແລ້ວ ແຕ່ຍັງບໍ່ມີຄົນປະຈຳວຽກເລີຍ!`,
      actionLabel: 'ຈ້າງຄົນເຂົ້າເຮັດວຽກ',
      action: { type: 'building', buildingId: emptyWorkplace.id },
    });
  }

  // 8. WARNING: General storage nearly full (>= 90%)
  if (resources.wood >= storageCapacity * 0.9 || resources.food >= storageCapacity * 0.9) {
    const vc = buildings.find(isVillageCenter);
    voices.push({
      id: 'storage_full',
      severity: 'warning',
      speaker: findSpeaker((v) => v.job === 'lumberjack' || v.job === 'farmer', 8),
      message: 'ສາງເກັບເຄື່ອງເກືອບເຕັມແລ້ວ! ຄວນອັບເກດສາງກາງ ຫຼື ໃຊ້ຊັບພະຍາກອນສ້າງອາຄານ.',
      actionLabel: vc ? 'ເບິ່ງສາງກາງ' : 'ເບິ່ງອາຄານ',
      action: vc ? { type: 'building', buildingId: vc.id } : { type: 'buildings_list' },
    });
  }

  // 9. TIP: Many idle laborers (>= 3)
  const idleLaborers = villagers.filter((v) => v.job === 'laborer' && !v.workplaceId);
  if (idleLaborers.length >= 3 && !stalledSite) {
    voices.push({
      id: 'idle_laborers',
      severity: 'tip',
      speaker: pickByDay(idleLaborers, totalDay, 9),
      message: `ພວກເຮົາ ${idleLaborers.length} ຄົນ ວ່າງຢູ່ — ສາມາດມອບໝາຍໄປເກັບຂອງປ່າ, ຕັດໄມ້ ຫຼື ຂຸດແຮ່ໄດ້!`,
      actionLabel: 'ຈັດການອາຊີບ',
      action: { type: 'jobs' },
    });
  }

  // 10. TIP: Low defense before bandit raids (Day >= 10)
  const fighters = villagers.filter((v) => isFighter(v.job)).length;
  if (totalDay >= 10 && fighters < 2) {
    const barracks = buildings.find((b) => b.type === 'barracks' && b.isConstructed);
    const vc = buildings.find(isVillageCenter);
    voices.push({
      id: 'low_defense',
      severity: 'tip',
      speaker: findSpeaker((v) => isFighter(v.job), 10),
      message: 'ໃກ້ມີໂຈນປ່າບຸກແລ້ວ! ຄວນຝຶກຍາມ ຫຼື ທະຫານປ້ອງກັນໝູ່ບ້ານເພີ່ມ.',
      actionLabel: barracks ? 'ຝຶກທະຫານ' : 'ຈ້າງຍາມ',
      action: barracks
        ? { type: 'building', buildingId: barracks.id }
        : vc
        ? { type: 'building', buildingId: vc.id }
        : { type: 'build', category: 'defense' },
    });
  }

  // Healthy state: 1 seasonal greeting from a real villager when everything is running well
  if (voices.length === 0) {
    const seasonalGreetings: Record<typeof season, string[]> = {
      spring: [
        'ອາກາດໃບໄມ້ປົ່ງສົດຊື່ນ! ສະໝຸນໄພ ແລະ ຕົ້ນໄມ້ກຳລັງປົ່ງໃໝ່.',
        'ໝູ່ບ້ານສະຫງົບສຸກດີ ທຸກຄົນອີ່ມທ້ອງ ແລະ ພ້ອມເຮັດວຽກ!',
      ],
      summer: [
        'ລະດູຮ້ອນແດດດີ ເໝາະແກ່ການປູກຝັງ ແລະ ສະສົມອາຫານໄວ້!',
        'ທຸກຢ່າງໃນໝູ່ບ້ານພຽງພໍດີ ພວກເຮົາມີກຳລັງໃຈເຕັມຮ້ອຍ!',
      ],
      autumn: [
        'ໃບໄມ້ຫຼົ່ນແລ້ວ ເຫັດປ່າອອກຫຼາຍ! ຢ່າລືມສະສົມຟືນໄວ້ຮັບລະດູໜາວ.',
        'ລົມໜາວໃກ້ມາແລ້ວ ແຕ່ຕອນນີ້ໝູ່ບ້ານເຮົາກຽມພ້ອມດີ!',
      ],
      winter: [
        'ຫິມະຕົກໜາວເຢັນ ແຕ່ກອງໄຟອຸ່ນ ແລະ ອາຫານພຽງພໍ ທຸກຄົນປອດໄພ!',
        'ຂອບໃຈທີ່ດູແລຟືນ ແລະ ອາຫານ — ພວກເຮົາຈະຜ່ານລະດູໜາວໄປນຳກັນ!',
      ],
    };
    voices.push({
      id: 'all_good',
      severity: 'calm',
      speaker: defaultSpeaker,
      message: pickByDay(seasonalGreetings[season], totalDay, 11),
      actionLabel: 'ເບິ່ງຊາວບ້ານ',
      action: { type: 'villager', villagerId: defaultSpeaker.id },
    });
  }

  return voices;
}
