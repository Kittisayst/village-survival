import { ANIMAL_HOUR, FIRST_BEAR_DAY } from '../data/wavesConfig';
import { getDifficultyConfig } from '../data/difficulty';
import { nightBurn } from '../data/firewood';
import { isFounded } from '../data/buildingsConfig';
import { useGameStore } from '../store/useGameStore';
import { useUIStore } from '../store/useUIStore';
import { Season, SpecialNightType } from '../types/game.types';
import { combatSystem } from './CombatSystem';
import { saveGame } from './SaveSystem';
import { SECONDS_PER_DAY } from '../data/pace';
import {
  clearWinterBerries,
  replenishForageNodes,
  replenishTrees,
  replantWoodcutterTrees,
} from '../data/foraging';
import { replenishDeer } from './Wildlife';
import { useRiverTraderStore } from '../data/riverTrader';
import { tickExpedition } from '../data/expeditions';
import { maybeTriggerVillageEvent } from '../data/villageEvents';

/**
 * Phase 3.1 & 3.4:
 * - Day length is set in data/pace.ts
 * - 1 Season = 5 Days (20 Days = 1 Year)
 * - Calculates ambient temperature by season and time of day
 * - Handles daily population growth check when housing & food are plentiful
 */
export const DAYS_PER_SEASON = 5;
export const WINTER_DAYS = 10;
export const DAYS_PER_YEAR = DAYS_PER_SEASON * 3 + WINTER_DAYS; // 25 days (Spring 5, Summer 5, Autumn 5, Winter 10)

const SEASON_BASE_TEMP: Record<Season, number> = {
  spring: 20,
  summer: 29,
  autumn: 14,
  winter: -6,
};

const SEASON_NAMES_LAO: Record<Season, string> = {
  spring: '🌸 ລະດູໃບໄມ້ປົ່ງ (Spring)',
  summer: '☀️ ລະດູຮ້ອນ (Summer)',
  autumn: '🍂 ລະດູໃບໄມ້ຫຼົ່ນ (Autumn)',
  winter: '❄️ ລະດູໜາວ (Winter) - ກຽມຟືນ ແລະ ອາຫານ!',
};

const DAWN = 6 / 24;
const NIGHTFALL = 19 / 24;
const PROWL = ANIMAL_HOUR / 24;

export class SeasonManager {
  private liveTime = 0.25;
  private lastPublishedTime = 0.25;
  private publishAcc = 0;

  /** Smooth 60fps time-of-day for 3D sun/window shaders without triggering 60Hz React renders. */
  public getLiveTimeOfDay(): number {
    const storeTime = useGameStore.getState().timeOfDay;
    // Detect external resets (initNewGame, loadGame, debug skip)
    if (Math.abs(storeTime - this.lastPublishedTime) > 0.002) {
      this.liveTime = storeTime;
      this.lastPublishedTime = storeTime;
    }
    return this.liveTime;
  }

  public update(delta: number): void {
    const state = useGameStore.getState();
    if (state.gameSpeed === 0) return;

    const dt = Math.min(delta, 0.1) * state.gameSpeed;
    const prevTime = this.getLiveTimeOfDay();
    let nextTime = prevTime + dt / SECONDS_PER_DAY;
    let nextDay = state.day;
    let nextYear = state.year;
    let dayChanged = false;

    if (nextTime >= 1.0) {
      nextTime -= 1.0;
      nextDay += 1;
      dayChanged = true;

      if (nextDay > DAYS_PER_YEAR) {
        nextDay = 1;
        nextYear += 1;
      }
    }

    const nextSeason = this.getSeasonForDay(nextDay);
    const seasonChanged = nextSeason !== state.season;

    // Diurnal temperature swing: warmest at 14:00 (0.58), coldest at 03:00 (0.12)
    const diurnalOffset = Math.sin((nextTime - 0.25) * Math.PI * 2) * 5;
    const nextTemp = Math.round(SEASON_BASE_TEMP[nextSeason] + diurnalOffset);

    this.liveTime = nextTime;
    this.publishAcc += delta;
    const hourChanged = Math.floor(prevTime * 24) !== Math.floor(nextTime * 24);
    const crossedThreshold =
      (prevTime < DAWN && nextTime >= DAWN) ||
      (prevTime < NIGHTFALL && nextTime >= NIGHTFALL) ||
      (prevTime < PROWL && nextTime >= PROWL);

    // Publish to Zustand at ~2Hz (or immediately on day/hour/temp/threshold change) instead of 60Hz
    if (
      dayChanged ||
      seasonChanged ||
      hourChanged ||
      crossedThreshold ||
      nextTemp !== state.temperature ||
      this.publishAcc >= 0.5
    ) {
      this.publishAcc = 0;
      this.lastPublishedTime = nextTime;
      useGameStore.setState({
        timeOfDay: nextTime,
        day: nextDay,
        year: nextYear,
        season: nextSeason,
        temperature: nextTemp,
      });
    }

    // Carcasses left too long are gone
    const now = (nextYear - 1) * DAYS_PER_YEAR + nextDay + nextTime;
    useRiverTraderStore.getState().tick(dt, now, nextSeason);
    tickExpedition(now);
    const { carcasses } = useGameStore.getState();
    if (carcasses.some((c) => c.expiresAt <= now)) {
      useGameStore.setState({ carcasses: carcasses.filter((c) => c.expiresAt > now) });
    }

    const bearDay = (nextYear - 1) * DAYS_PER_YEAR + nextDay === FIRST_BEAR_DAY;
    if (bearDay && isFounded(state.buildings)) {
      if (dayChanged) {
        useUIStore.getState().showNotification('🐻 ພົບຮອຍໝີໃກ້ໝູ່ບ້ານ! ຄືນນີ້ມັນຈະມາ');
      }
    }

    // Late at night the beasts come out
    const prowling = prevTime < PROWL && nextTime >= PROWL;
    if (prowling) {
      if (bearDay && isFounded(state.buildings)) combatSystem.sendFirstBear();
      combatSystem.onAnimalHour(nextYear, nextDay, nextSeason);
    }

    // At dawn, clear overnight house hearth burn state & relight the campfire if firewood is on hand
    if (prevTime < DAWN && nextTime >= DAWN && isFounded(state.buildings)) {
      useGameStore.getState().clearHouseNightHeat();
      if (!state.fireLit && state.resources.firewood > 0) {
        useGameStore.setState({ fireLit: true });
      }
    }

    // As night falls the village fire takes firewood (or coal as 1:3 winter backup!)
    if (prevTime < NIGHTFALL && nextTime >= NIGHTFALL && isFounded(state.buildings)) {
      const current = useGameStore.getState();
      if (current.bonfireOverdriveUntilDay > now) {
        useGameStore.setState({ fireLit: true });
      } else {
        const diffCfg = getDifficultyConfig(current.difficulty);
        const baseNeed = nightBurn(nextSeason);
        const need = Math.max(
          1,
          Math.round(
            baseNeed *
              (current.activeNightEvent === 'blizzard' ? 1.5 : 1) *
              diffCfg.upkeepMultiplier
          )
        );
        let fireLit = false;
        if (current.resources.firewood >= need) {
          current.consumeResource('firewood', need);
          fireLit = true;
        } else {
          const deficit = need - current.resources.firewood;
          const coalNeeded = Math.ceil(deficit / 3);
          if ((current.resources.coal ?? 0) >= coalNeeded) {
            if (current.resources.firewood > 0) {
              current.consumeResource('firewood', current.resources.firewood);
            }
            current.consumeResource('coal', coalNeeded);
            fireLit = true;
          }
        }
        useGameStore.setState({ fireLit });
        if (!fireLit) {
          useUIStore.getState().showNotification('⚠️ ຟືນ ແລະ ຖ່ານຫີນບໍ່ພໍ ກອງໄຟມອດ! ຄົນອ້ອມໄຟຈະໜາວ');
        }
      }

      // Burn nightly firewood inside occupied Houses (ເຮືອນພັກ)
      const latest = useGameStore.getState();
      const overdrive = latest.bonfireOverdriveUntilDay > now;
      const blizzard = latest.activeNightEvent === 'blizzard';
      const coldHouses = latest.burnHouseFirewoodForNight(nextSeason, blizzard, overdrive);
      if (coldHouses > 0 && latest.resources.firewood <= 0) {
        useUIStore
          .getState()
          .showNotification(
            `🥶 ມີ ${coldHouses} ເຮືອນພັກທີ່ບໍ່ມີຟືນຄືນນີ້! ຊາວບ້ານໃນເຮືອນຈະໜາວ`
          );
      }
    }

    // A village's first night out brings its first wolf
    if (!state.firstWolfCame && nextTime >= PROWL && isFounded(state.buildings)) {
      combatSystem.sendFirstWolf();
    }

    if (seasonChanged) {
      if (nextSeason === 'winter') {
        clearWinterBerries();
      }
      useUIStore
        .getState()
        .showNotification(`ເຂົ້າສູ່ ${SEASON_NAMES_LAO[nextSeason]}`);
    } else if (dayChanged && nextDay === 14) {
      // Warn player 2 days before Winter (Day 16 is Winter)
      useUIStore
        .getState()
        .showNotification('⚠️ ແຈ້ງເຕືອນ: ອີກ 2 ມື້ຈະເຂົ້າສູ່ລະດູໜາວ! ກະລຸນາສະສົມອາຫານ ແລະ ຟືນ.');
    }

    if (dayChanged) {
      // Special Night Events (Phase C): promote yesterday's forecast to today's active event,
      // and forecast the next event 1 day ahead every 6 days (starting Day 6+)
      const latest = useGameStore.getState();
      const absDay = (nextYear - 1) * DAYS_PER_YEAR + nextDay;
      const nextActive: SpecialNightType = latest.upcomingNightEvent;
      let nextUpcoming: SpecialNightType = 'none';

      if (nextActive !== 'none') {
        const msg =
          nextActive === 'blood_moon'
            ? '🩸 ຄືນນີ້ຄື ຄືນຈັນສີເລືອດ! ສັດຕູໂຈມຕີແຮງ +30% ແຕ່ໄດ້ໜັງ 2× ແລະ ໂອກາດດຣອບຫີນສັກສິດ!'
            : nextActive === 'blizzard'
            ? '❄️ ພາຍຸຫິມະພັດເຂົ້າໝູ່ບ້ານ! ຄວາມໜາວເພີ່ມ 2× ແລະ ໃຊ້ຟືນ 1.5× — ແນະນຳໃຫ້ເລັ່ງກອງໄຟ!'
            : '⛈️ ພາຍຸຝົນມໍລະສຸມຕົກໜັກ! ການເຄື່ອນໄຫວຊ້າລົງ 15%.';
        useUIStore.getState().showNotification(msg);
        latest.addChronicle(
          nextActive === 'blood_moon' ? '🩸' : nextActive === 'blizzard' ? '❄️' : '⛈️',
          msg
        );
      } else if (isFounded(latest.buildings) && absDay >= 6 && absDay % 6 === 0) {
        const roll = Math.random();
        if (nextSeason === 'winter') {
          nextUpcoming = roll < 0.6 ? 'blizzard' : 'blood_moon';
        } else if (nextSeason === 'summer') {
          nextUpcoming = 'blood_moon';
        } else {
          nextUpcoming = roll < 0.5 ? 'monsoon' : 'blood_moon';
        }
        const warn =
          nextUpcoming === 'blood_moon'
            ? '⚠️ ພະຍາກອນ: ຄືນມື້ອື່ນຈະເກີດ 🩸 ຄືນຈັນສີເລືອດ! ກະກຽມທະຫານ ແລະ ລະຄັງເຕືອນໄພ'
            : nextUpcoming === 'blizzard'
            ? '⚠️ ພະຍາກອນ: ມື້ອື່ນຈະມີ ❄️ ພາຍຸຫິມະ! ສະສົມຟືນ ແລະ ຖ່ານຫີນດ່ວນ'
            : '⚠️ ພະຍາກອນ: ມື້ອື່ນຈະມີ ⛈️ ພາຍຸຝົນມໍລະສຸມ';
        useUIStore.getState().showNotification(warn);
      }

      useGameStore.setState({
        activeNightEvent: nextActive,
        upcomingNightEvent: nextUpcoming,
      });

      combatSystem.onNewDay(nextYear, nextDay, nextSeason);
      replenishDeer(nextSeason);
      maybeTriggerVillageEvent(nextYear, nextDay, nextSeason);
      replenishForageNodes(nextSeason, seasonChanged);
      replenishTrees(nextSeason);
      replantWoodcutterTrees(nextSeason);
      useGameStore.getState().checkVictoryOrDefeat();
      // Autosave last, so a reload cannot skip the new day's raid
      saveGame();
    }
  }

  public getSeasonForDay(day: number): Season {
    if (day <= 5) return 'spring';
    if (day <= 10) return 'summer';
    if (day <= 15) return 'autumn';
    return 'winter';
  }
}

export const seasonManager = new SeasonManager();
