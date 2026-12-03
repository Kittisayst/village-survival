import { nightBurn } from '../data/firewood';
import { isFounded } from '../data/buildingsConfig';
import { isNight } from '../data/restPose';
import { useGameStore } from '../store/useGameStore';
import { useUIStore } from '../store/useUIStore';
import { Season } from '../types/game.types';
import { combatSystem } from './CombatSystem';
import { saveGame } from './SaveSystem';
import { SECONDS_PER_DAY } from '../data/pace';
import { replenishDeer } from './Wildlife';

/**
 * Phase 3.1 & 3.4:
 * - Day length is set in data/pace.ts
 * - 1 Season = 5 Days (20 Days = 1 Year)
 * - Calculates ambient temperature by season and time of day
 * - Handles daily population growth check when housing & food are plentiful
 */
export const DAYS_PER_SEASON = 5;
export const DAYS_PER_YEAR = 20;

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

const NIGHTFALL = 19 / 24;

export class SeasonManager {
  public update(delta: number): void {
    const state = useGameStore.getState();
    if (state.gameSpeed === 0) return;

    const dt = Math.min(delta, 0.1) * state.gameSpeed;
    let nextTime = state.timeOfDay + dt / SECONDS_PER_DAY;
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

    useGameStore.setState({
      timeOfDay: nextTime,
      day: nextDay,
      year: nextYear,
      season: nextSeason,
      temperature: nextTemp,
    });

    // As night falls the village fire takes its wood, or goes out
    if (state.timeOfDay < NIGHTFALL && nextTime >= NIGHTFALL && isFounded(state.buildings)) {
      const need = nightBurn(nextSeason);
      const fireLit = useGameStore.getState().consumeResource('firewood', need) >= need;
      useGameStore.setState({ fireLit });
      if (!fireLit) {
        useUIStore.getState().showNotification('⚠️ ຟືນບໍ່ພໍ ກອງໄຟມອດ! ຄົນອ້ອມໄຟຈະໜາວ');
      }
    }

    // Night falls on a village that has not yet met its first wolf
    if (!state.firstWolfCame && isNight(nextTime) && isFounded(state.buildings)) {
      combatSystem.sendFirstWolf();
    }

    if (seasonChanged) {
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
      combatSystem.onNewDay(nextYear, nextDay, nextSeason);
      replenishDeer(nextSeason);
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
