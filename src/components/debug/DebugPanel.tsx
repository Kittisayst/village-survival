import React, { useEffect, useState } from 'react';
import { isBuildSite, isVillageCenter } from '../../data/buildingsConfig';
import { debugClock } from '../../engine/debugClock';
import { materialsFor } from '../../data/construction';
import { computeMaxHp, rollVillagerStats } from '../../data/villagerStats';
import { seasonManager } from '../../engine/SeasonManager';
import { useGameStore } from '../../store/useGameStore';
import { useUIStore } from '../../store/useUIStore';
import {
  BuildingType,
  EnemyType,
  Resources,
  Season,
  VillagerEntity,
} from '../../types/game.types';

/** Development-only tools. App.tsx does not load this file in production builds. */

const SEASON_START: Array<[Season, number, string]> = [
  ['spring', 1, '🌸'],
  ['summer', 6, '☀️'],
  ['autumn', 11, '🍂'],
  ['winter', 16, '❄️'],
];

const ENEMIES: Array<[EnemyType, string]> = [
  ['wolf', '🐺 ໝາປ່າ'],
  ['bear', '🐻 ໝີ'],
  ['bandit', '🏴‍☠️ ໂຈນ'],
  ['bandit_boss', '👑 ຫົວໜ້າ'],
];

const game = () => useGameStore.getState();
const notify = (msg: string) => useUIStore.getState().showNotification(`🛠 ${msg}`);

function setResources(change: (value: number, capacity: number) => number, keys?: string[]) {
  const { resources, storageCapacity } = game();
  const next = { ...resources };
  for (const key of Object.keys(next) as Array<keyof Resources>) {
    if (!keys || keys.includes(key)) next[key] = change(next[key], storageCapacity);
  }
  useGameStore.setState({ resources: next });
}

function finishBuildings() {
  useGameStore.setState((s) => ({
    buildings: s.buildings.map((b) =>
      b.isConstructed ? b : { ...b, delivered: { ...materialsFor(b.type) } }
    ),
  }));
  for (const b of game().buildings.filter(isBuildSite)) {
    game().advanceBuildingConstruction(b.id, 100);
  }
}

function repairBuildings() {
  for (const b of game().buildings) game().repairBuilding(b.id, b.maxHp);
}

/** Runs the real end-of-day logic (raids, growth, autosave), then lands on the next morning. */
function nextDay() {
  const speed = game().gameSpeed;
  useGameStore.setState({ gameSpeed: 1, timeOfDay: 0.9999 });
  seasonManager.update(0.1);
  useGameStore.setState({ timeOfDay: 0.28 });
  if (game().gameStatus === 'playing' || game().gameStatus === 'endless') {
    useGameStore.setState({ gameSpeed: speed });
  }
}

function spawnAtEdge(type: EnemyType) {
  const angle = Math.random() * Math.PI * 2;
  game().spawnEnemy(type, Math.cos(angle) * 21, Math.sin(angle) * 21);
}

/** Adds a villager even when there is no housing or food for one. */
function addVillager() {
  const id = `debug_${Date.now()}_${Math.random()}`;
  const stats = rollVillagerStats(id);
  const maxHp = computeMaxHp('laborer', stats.level, stats.str, stats.trait);
  const villager: VillagerEntity = {
    id,
    name: `ທົດສອບ ${game().villagers.length + 1}`,
    gender: Math.random() < 0.5 ? 'female' : 'male',
    job: 'laborer',
    x: (Math.random() - 0.5) * 5,
    z: (Math.random() - 0.5) * 5,
    rotationY: 0,
    hp: maxHp,
    maxHp,
    hunger: 100,
    warmth: 100,
    state: 'IDLE',
    statusText: 'ຫາກໍເຂົ້າມາ',
    path: [],
    workTimer: 0,
    workDuration: 2,
    carryingAmount: 0,
    attackCooldown: 0,
    ...stats,
  };
  useGameStore.setState((s) => ({ villagers: [...s.villagers, villager] }));
}

function refillNeeds() {
  // Mutate in place like the AI loop does, then publish a new array for the UI
  for (const v of game().villagers) {
    v.hp = v.maxHp;
    v.hunger = 100;
    v.warmth = 100;
  }
  useGameStore.setState((s) => ({ villagers: [...s.villagers] }));
}

/** A worst-case village for measuring performance: 40 villagers, 15 enemies, 30 buildings. */
function heavyScene() {
  setResources(() => 99999);
  const want: BuildingType[] = ['house', 'house', 'wall', 'wall', 'wall', 'farm', 'watchtower'];
  let placed = game().buildings.length;
  for (let z = 14; z < 38 && placed < 30; z += 1) {
    for (let x = 12; x < 38 && placed < 30; x += 3) {
      if (game().placeBuilding(want[placed % want.length], x, z).ok) placed += 1;
    }
  }
  finishBuildings();
  while (game().villagers.length < 40) {
    addVillager();
  }
  const enemies: EnemyType[] = ['wolf', 'bear', 'bandit'];
  for (let i = game().enemies.length; i < 15; i++) spawnAtEdge(enemies[i % 3]);
}

/** Counts WebGL draw calls per frame while the panel is open. */
function countDrawCalls() {
  const proto = WebGL2RenderingContext.prototype as unknown as Record<string, Function>;
  const names = ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced'];
  const originals = names.map((name) => proto[name]);
  const counter = { calls: 0 };
  names.forEach((name, i) => {
    proto[name] = function (this: unknown, ...args: unknown[]) {
      counter.calls += 1;
      return originals[i].apply(this, args);
    };
  });
  return { counter, restore: () => names.forEach((name, i) => (proto[name] = originals[i])) };
}

const Button: React.FC<{ onClick: () => void; active?: boolean; children: React.ReactNode }> = ({
  onClick,
  active,
  children,
}) => (
  <button
    onClick={onClick}
    className={`px-2 py-1 rounded-md border text-[11px] cursor-pointer ${
      active
        ? 'bg-fuchsia-600 border-fuchsia-300 text-white'
        : 'bg-slate-800 border-slate-600 text-slate-200 hover:bg-slate-700'
    }`}
  >
    {children}
  </button>
);

const Section: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <div>
    <div className="text-[11px] font-bold text-fuchsia-300 mb-1">{title}</div>
    <div className="flex flex-wrap gap-1">{children}</div>
  </div>
);

const Stats: React.FC = () => {
  const [fps, setFps] = useState(0);
  const [draws, setDraws] = useState(0);
  const villagers = useGameStore((s) => s.villagers.length);
  const enemies = useGameStore((s) => s.enemies.length);
  const buildings = useGameStore((s) => s.buildings.length);
  const nodes = useGameStore((s) => s.natureNodes.length);
  const day = useGameStore((s) => s.day);
  const timeOfDay = useGameStore((s) => s.timeOfDay);

  useEffect(() => {
    const { counter, restore } = countDrawCalls();
    let frames = 0;
    let since = performance.now();
    let handle = requestAnimationFrame(function tick(now) {
      frames += 1;
      if (now - since >= 500) {
        setFps(Math.round((frames * 1000) / (now - since)));
        setDraws(Math.round(counter.calls / frames));
        counter.calls = 0;
        frames = 0;
        since = now;
      }
      handle = requestAnimationFrame(tick);
    });
    return () => {
      cancelAnimationFrame(handle);
      restore();
    };
  }, []);

  return (
    <div className="font-mono text-[11px] text-slate-300 bg-slate-950/70 rounded-md px-2 py-1">
      FPS {fps} • draw {draws} • ມື້ {day}/20 {Math.floor(timeOfDay * 24)}:00
      <br />
      ຄົນ {villagers} • ສັດຕູ {enemies} • ອາຄານ {buildings} • ທຳມະຊາດ {nodes}
    </div>
  );
};

export default function DebugPanel() {
  const [open, setOpen] = useState(false);
  const [steps, setSteps] = useState(debugClock.steps);
  const [immortal, setImmortal] = useState(false);
  const founded = useGameStore((s) => s.buildings.some(isVillageCenter));
  const selectedNatureId = useUIStore((s) => s.selectedNatureId);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'F2') return;
      e.preventDefault();
      setOpen((value) => !value);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Keeps working while the panel is closed
  useEffect(() => {
    if (!immortal) return;
    const timer = setInterval(() => {
      refillNeeds();
      for (const b of game().buildings.filter(isVillageCenter)) b.hp = b.maxHp;
    }, 100);
    return () => clearInterval(timer);
  }, [immortal]);

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="fixed top-2 left-[22rem] z-40 px-2.5 py-1.5 rounded-lg bg-fuchsia-700/90 text-white text-xs font-bold cursor-pointer"
      >
        🛠 Debug (F2)
      </button>
    );
  }

  const changeSteps = (value: number) => {
    debugClock.steps = value;
    setSteps(value);
  };

  return (
    <aside className="fixed top-2 left-[22rem] z-40 w-72 max-h-[70vh] overflow-y-auto bg-slate-900/95 border border-fuchsia-500/60 rounded-xl p-3 shadow-2xl space-y-2.5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold text-fuchsia-200">🛠 Debug Panel (F2)</span>
        <Button onClick={() => setOpen(false)}>ປິດ</Button>
      </div>
      <Stats />

      {!founded ? (
        <p className="text-[11px] text-amber-200">ວາງກອງໄຟກ່ອນ ຈຶ່ງໃຊ້ເຄື່ອງມືໄດ້.</p>
      ) : (
        <>
          <Section title="ທົດສອບປະສິດທິພາບ">
            <Button onClick={heavyScene}>ສ້າງສາກໜັກ</Button>
          </Section>

          <Section title="ຊັບພະຍາກອນ">
            <Button onClick={() => setResources((v, cap) => Math.min(cap, v + 100))}>+100</Button>
            <Button onClick={() => setResources((_, cap) => cap)}>ເຕີມເຕັມສາງ</Button>
            <Button onClick={() => setResources(() => 0, ['food'])}>ອາຫານ = 0</Button>
            <Button onClick={() => setResources(() => 0, ['firewood'])}>ຟືນ = 0</Button>
          </Section>

          <Section title="ອາຄານ & ທຳມະຊາດ">
            <Button onClick={finishBuildings}>ສ້າງສຳເລັດທັງໝົດ</Button>
            <Button onClick={repairBuildings}>ສ້ອມທັງໝົດ</Button>
            <Button
              onClick={() => {
                if (!selectedNatureId) return notify('ຄລິກເລືອກຕົ້ນໄມ້/ຫີນກ່ອນ');
                game().harvestNatureNode(selectedNatureId);
                useUIStore.getState().selectNature(null);
              }}
            >
              ເກັບອັນທີ່ເລືອກ
            </Button>
          </Section>

          <Section title="ເວລາ & ລະດູ">
            {[1, 5, 10].map((value) => (
              <Button key={value} active={steps === value} onClick={() => changeSteps(value)}>
                ຄູນ ×{value}
              </Button>
            ))}
            <Button onClick={nextDay}>ມື້ຖັດໄປ ⏭</Button>
            <Button onClick={() => useGameStore.setState({ timeOfDay: 0.4 })}>ກາງວັນ</Button>
            <Button onClick={() => useGameStore.setState({ timeOfDay: 0.85 })}>ກາງຄືນ</Button>
            {SEASON_START.map(([season, day, icon]) => (
              <Button key={season} onClick={() => useGameStore.setState({ season, day })}>
                {icon}
              </Button>
            ))}
          </Section>

          <Section title="ສັດຕູ">
            {ENEMIES.map(([type, label]) => (
              <Button key={type} onClick={() => spawnAtEdge(type)}>
                {label}
              </Button>
            ))}
            <Button onClick={() => notify(`ໂຈນບຸກຈາກ ${game().spawnBanditWave(3, false)}`)}>
              ໂຈນບຸກ 1 ກຸ່ມ
            </Button>
            <Button onClick={() => useGameStore.setState({ enemies: [] })}>ລ້າງສັດຕູ</Button>
          </Section>

          <Section title="ຊາວບ້ານ">
            <Button onClick={addVillager}>+1 ຄົນ</Button>
            <Button onClick={refillNeeds}>ເຕີມ HP/ອີ່ມ/ອົບອຸ່ນ</Button>
            <Button active={immortal} onClick={() => setImmortal((value) => !value)}>
              ອົມຕະ {immortal ? 'ເປີດ' : 'ປິດ'}
            </Button>
          </Section>

          <p className="text-[10px] text-slate-400">
            ການປ່ຽນແປງຈາກ debug ຈະຖືກບັນທຶກລົງ save ນຳ.
          </p>
        </>
      )}
    </aside>
  );
}
