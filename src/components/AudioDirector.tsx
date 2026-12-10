import { useEffect } from 'react';
import { useGameStore } from '../store/useGameStore';
import { useUIStore } from '../store/useUIStore';
import { EnemyType } from '../types/game.types';
import {
  playAmbient,
  playMusic,
  playSfx,
  setAudioTabHidden,
  setMusicPauseDuck,
} from '../utils/audioManager';

/*
 * The engine changes some values in place, so sounds are found by comparing
 * snapshots a few times a second rather than by subscribing to the store.
 */
const POLL_MS = 120;
/** Keep raid music active briefly after the last enemy falls to prevent jarring music ping-pong. */
const RAID_HYSTERESIS_MS = 4000;

const BEAST_TYPES = new Set<EnemyType>([
  'wolf',
  'shadow_wolf',
  'bear',
  'alpha_wolf',
  'alpha_bear',
]);

const RAIDER_TYPES = new Set<EnemyType>([
  'bandit',
  'bandit_archer',
  'bandit_raider',
  'bandit_thief',
  'bandit_captain',
  'bandit_boss',
]);

const HIGH_THREAT_MUSIC_TYPES = new Set<EnemyType>([
  'bandit',
  'bandit_archer',
  'bandit_raider',
  'bandit_thief',
  'bandit_captain',
  'bandit_boss',
  'alpha_wolf',
  'alpha_bear',
]);

const takeSnapshot = () => {
  const s = useGameStore.getState();
  return {
    buildings: new Map(
      s.buildings.map((b) => [b.id, { built: b.isConstructed, level: b.level }])
    ),
    enemies: new Map(s.enemies.map((e) => [e.id, e.attackCooldown])),
    meleeFighters: new Map(
      s.villagers
        .filter((v) => v.job === 'soldier' || v.job === 'guard' || v.job === 'shieldbearer')
        .map((v) => [v.id, v.attackCooldown])
    ),
    projectiles: new Set(s.projectiles.map((p) => p.id)),
  };
};

type Snapshot = ReturnType<typeof takeSnapshot>;

const playChanges = (before: Snapshot, after: Snapshot) => {
  const { buildings, enemies, villagers, gameSpeed } = useGameStore.getState();

  // One new building is the player placing it; several at once is a loaded save
  const added = buildings.filter((b) => !before.buildings.has(b.id));
  if (added.length === 1) playSfx('place');

  const finished = buildings.some((b) => {
    const old = before.buildings.get(b.id);
    return old && ((!old.built && b.isConstructed) || b.level > old.level);
  });
  if (finished) playSfx('complete');

  const newEnemies = enemies.filter((e) => !before.enemies.has(e.id));
  if (newEnemies.some((e) => BEAST_TYPES.has(e.type))) playSfx('wolf_howl');
  if (newEnemies.some((e) => RAIDER_TYPES.has(e.type))) playSfx('raid_horn');

  if (gameSpeed === 0) return;

  // A cooldown that jumps up means a blow was just struck
  const struck = (old: number | undefined, now: number) => old !== undefined && now > old + 0.2;
  if (
    enemies.some((e) => struck(before.enemies.get(e.id), e.attackCooldown)) ||
    villagers.some((v) => struck(before.meleeFighters.get(v.id), v.attackCooldown))
  ) {
    playSfx('sword');
  }
  if ([...after.projectiles].some((id) => !before.projectiles.has(id))) playSfx('bow');

  const working = new Set(
    villagers.filter((v) => v.state === 'WORK' && !v.onExpeditionId).map((v) => v.job)
  );
  if (working.has('builder')) playSfx('hammer');
  if (working.has('lumberjack')) playSfx('chop');
  if (working.has('miner')) playSfx('mine');
};

export const AudioDirector: React.FC = () => {
  useEffect(() => {
    let previous = takeSnapshot();
    // Browsers only allow sound after the player has interacted with the page
    let unlocked = false;
    let raidHoldUntil = 0;

    const unlock = () => {
      unlocked = true;
    };
    const onClick = (e: MouseEvent) => {
      unlocked = true;
      if ((e.target as HTMLElement).closest('button')) playSfx('click');
    };
    const onVisibility = () => {
      setAudioTabHidden(document.visibilityState === 'hidden');
    };

    window.addEventListener('pointerdown', unlock, true);
    window.addEventListener('keydown', unlock, true);
    window.addEventListener('click', onClick, true);
    document.addEventListener('visibilitychange', onVisibility);

    const updateMusicAndDuck = () => {
      const { enemies, season, activeNightEvent, activeExpedition, gameStatus } =
        useGameStore.getState();
      const { menu } = useUIStore.getState();

      const now = performance.now();
      const hasHighThreat =
        enemies.some((e) => HIGH_THREAT_MUSIC_TYPES.has(e.type)) ||
        activeNightEvent === 'blood_moon';

      if (hasHighThreat) {
        raidHoldUntil = now + RAID_HYSTERESIS_MS;
      }
      const inRaidMusic = hasHighThreat || now < raidHoldUntil;

      playMusic(
        inRaidMusic ? 'music_raid' : season === 'winter' ? 'music_winter' : 'music_village'
      );
      playAmbient(
        season === 'winter' || activeNightEvent === 'blizzard'
          ? 'ambient_winter'
          : 'ambient_river'
      );

      // Smoothly duck music when pause menu, expedition story choice, or end screen is open
      const shouldDuck =
        menu !== null ||
        activeExpedition?.status === 'event' ||
        gameStatus === 'gameover' ||
        gameStatus === 'victory';
      setMusicPauseDuck(shouldDuck);
    };

    const timer = window.setInterval(() => {
      const next = takeSnapshot();
      if (unlocked) {
        playChanges(previous, next);
        updateMusicAndDuck();
      }
      previous = next;
    }, POLL_MS);

    return () => {
      window.removeEventListener('pointerdown', unlock, true);
      window.removeEventListener('keydown', unlock, true);
      window.removeEventListener('click', onClick, true);
      document.removeEventListener('visibilitychange', onVisibility);
      window.clearInterval(timer);
    };
  }, []);

  return null;
};
