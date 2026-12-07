import { useEffect } from 'react';
import { useGameStore } from '../store/useGameStore';
import { playAmbient, playMusic, playSfx } from '../utils/audioManager';

/*
 * The engine changes some values in place, so sounds are found by comparing
 * snapshots a few times a second rather than by subscribing to the store.
 */
const POLL_MS = 120;

const takeSnapshot = () => {
  const s = useGameStore.getState();
  return {
    buildings: new Map(
      s.buildings.map((b) => [b.id, { built: b.isConstructed, level: b.level }])
    ),
    enemies: new Map(s.enemies.map((e) => [e.id, e.attackCooldown])),
    soldiers: new Map(
      s.villagers.filter((v) => v.job === 'soldier' || v.job === 'guard').map((v) => [v.id, v.attackCooldown])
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
  if (newEnemies.some((e) => e.type === 'wolf' || e.type === 'bear')) playSfx('wolf_howl');
  if (newEnemies.some((e) => e.type === 'bandit' || e.type === 'bandit_boss')) {
    playSfx('raid_horn');
  }

  if (gameSpeed === 0) return;

  // A cooldown that jumps up means a blow was just struck
  const struck = (old: number | undefined, now: number) => old !== undefined && now > old + 0.2;
  if (
    enemies.some((e) => struck(before.enemies.get(e.id), e.attackCooldown)) ||
    villagers.some((v) => struck(before.soldiers.get(v.id), v.attackCooldown))
  ) {
    playSfx('sword');
  }
  if ([...after.projectiles].some((id) => !before.projectiles.has(id))) playSfx('bow');

  const working = new Set(villagers.filter((v) => v.state === 'WORK').map((v) => v.job));
  if (working.has('builder')) playSfx('hammer');
  if (working.has('lumberjack')) playSfx('chop');
  if (working.has('miner')) playSfx('mine');
};

const updateMusic = () => {
  const { enemies, season } = useGameStore.getState();
  const raided = enemies.some((e) => e.type === 'bandit' || e.type === 'bandit_boss');
  playMusic(raided ? 'music_raid' : season === 'winter' ? 'music_winter' : 'music_village');
  playAmbient(season === 'winter' ? 'ambient_winter' : 'ambient_river');
};

export const AudioDirector: React.FC = () => {
  useEffect(() => {
    let previous = takeSnapshot();
    // Browsers only allow sound after the player has interacted with the page
    let unlocked = false;

    const onClick = (e: MouseEvent) => {
      unlocked = true;
      if ((e.target as HTMLElement).closest('button')) playSfx('click');
    };
    window.addEventListener('click', onClick, true);

    const timer = window.setInterval(() => {
      const next = takeSnapshot();
      if (unlocked) {
        playChanges(previous, next);
        updateMusic();
      }
      previous = next;
    }, POLL_MS);

    return () => {
      window.removeEventListener('click', onClick, true);
      window.clearInterval(timer);
    };
  }, []);

  return null;
};
