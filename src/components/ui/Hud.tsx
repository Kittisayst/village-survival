import React, { useState } from 'react';
import {
  Anvil,
  Compass,
  FastForward,
  Flag,
  Flame,
  Grid,
  Hammer,
  Menu,
  Mountain,
  Pause,
  Play,
  Save,
  Trees,
  User,
  Wheat,
} from 'lucide-react';
import { useGameStore } from '../../store/useGameStore';
import { useUIStore } from '../../store/useUIStore';
import { BUILDINGS_CONFIG, isVillageCenter } from '../../data/buildingsConfig';
import { saveGame } from '../../engine/SaveSystem';
import { ResourceType, Season } from '../../types/game.types';
import { RESOURCE_LABELS } from '../../utils/cost';
import { AudioSettingsPanel } from './AudioControls';
import { Countdowns } from './Countdowns';

/*
 * A quiet HUD that leaves the village on screen: resources down the right edge,
 * time controls bottom-left, actions bottom-centre, the day bottom-right.
 */

const RESOURCE_ICONS: Record<ResourceType, React.FC<{ className?: string }>> = {
  wood: Trees,
  stone: Mountain,
  food: Wheat,
  firewood: Flame,
  iron: Anvil,
};

const SEASON_NAMES: Record<Season, string> = {
  spring: 'ໃບໄມ້ປົ່ງ',
  summer: 'ຮ້ອນ',
  autumn: 'ໃບໄມ້ຫຼົ່ນ',
  winter: 'ໜາວ',
};

const ResourceColumn: React.FC = () => {
  const resources = useGameStore((s) => s.resources);
  const storageCapacity = useGameStore((s) => s.storageCapacity);
  const season = useGameStore((s) => s.season);

  const running = (type: ResourceType) =>
    (type === 'food' && resources.food < 20) ||
    (type === 'firewood' && season === 'winter' && resources.firewood < 15);

  return (
    <ul
      aria-label="ຊັບພະຍາກອນ"
      // A soft backing keeps the figures legible over snow
      className="hud-ink fixed right-0 top-0 z-10 flex flex-col items-end gap-2.5 pl-10 pr-4 pt-4 pb-6 rounded-bl-[3rem] bg-gradient-to-l from-slate-900/55 to-transparent text-white pointer-events-none"
    >
      {(Object.keys(RESOURCE_ICONS) as ResourceType[]).map((type) => {
        const Icon = RESOURCE_ICONS[type];
        const low = running(type);
        return (
          <li
            key={type}
            title={RESOURCE_LABELS[type].name}
            className={`pointer-events-auto flex items-center gap-2 ${low ? 'text-rose-300' : ''}`}
          >
            <Icon className="w-6 h-6" />
            <span className="sr-only">{RESOURCE_LABELS[type].name}</span>
            <span className="w-12 text-xl font-light tabular-nums">{resources[type]}</span>
            {/* Shape as well as colour marks a shortage */}
            {low && <span className="sr-only">ໃກ້ໝົດ</span>}
            <span className={`w-1.5 h-1.5 rotate-45 ${low ? 'bg-rose-400' : 'bg-transparent'}`} />
          </li>
        );
      })}
      <li className="text-xs opacity-80 pr-3.5">ສາງ {storageCapacity}</li>
    </ul>
  );
};

/** The diamond-shaped button used all along the bottom bar. */
const Diamond: React.FC<{
  label: string;
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
  size?: 'small' | 'large';
  children: React.ReactNode;
}> = ({ label, onClick, active, disabled, size = 'small', children }) => (
  <button
    onClick={onClick}
    title={label}
    aria-label={label}
    aria-pressed={active}
    disabled={disabled}
    className={`group relative flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
      size === 'large' ? 'w-24 h-24' : 'w-12 h-12'
    }`}
  >
    <span
      className={`absolute rotate-45 border-2 border-white/90 shadow-lg transition-colors ${
        size === 'large' ? 'inset-4' : 'inset-2'
      } ${active ? 'bg-white' : 'bg-slate-900/45 group-hover:bg-slate-900/70'}`}
    />
    <span className={`relative ${active ? 'text-slate-900' : 'text-white'}`}>{children}</span>
  </button>
);

const SystemControls: React.FC = () => {
  const [open, setOpen] = useState(false);
  const gameSpeed = useGameStore((s) => s.gameSpeed);
  const setGameSpeed = useGameStore((s) => s.setGameSpeed);
  const canSave = useGameStore((s) => s.buildings.some(isVillageCenter));
  const showGridLines = useUIStore((s) => s.showGridLines);
  const toggleGridLines = useUIStore((s) => s.toggleGridLines);
  const resetCamera = useUIStore((s) => s.resetCamera);
  const showNotification = useUIStore((s) => s.showNotification);

  const item =
    'flex items-center gap-2 w-full min-h-8 px-2 rounded-lg text-xs text-slate-200 hover:bg-slate-800 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed';

  return (
    <div
      className="pointer-events-auto relative flex items-center gap-1"
      onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}
    >
      <button
        onClick={() => setOpen(!open)}
        title="ເມນູ"
        aria-label="ເມນູ"
        aria-expanded={open}
        className="w-12 h-12 flex items-center justify-center rounded-lg text-white hud-ink cursor-pointer"
      >
        <Menu className="w-8 h-8" />
      </button>

      {open && (
        <div className="absolute left-0 bottom-14 w-60 bg-slate-900/95 border border-white/25 rounded-xl p-2 shadow-2xl space-y-1">
          <button className={item} onClick={toggleGridLines} aria-pressed={showGridLines}>
            <Grid className="w-4 h-4" /> {showGridLines ? 'ເຊື່ອງເສັ້ນຕາຕະລາງ' : 'ສະແດງເສັ້ນຕາຕະລາງ'}
          </button>
          <button className={item} onClick={resetCamera}>
            <Compass className="w-4 h-4" /> ກັບໄປກາງໝູ່ບ້ານ
          </button>
          <button
            className={item}
            disabled={!canSave}
            onClick={() => {
              if (saveGame()) showNotification('💾 ບັນທຶກເກມແລ້ວ');
            }}
          >
            <Save className="w-4 h-4" /> ບັນທຶກເກມ
          </button>
          <div className="border-t border-slate-700 pt-2 mt-1">
            <AudioSettingsPanel />
          </div>
        </div>
      )}

      <Diamond label="ຢຸດເວລາ" active={gameSpeed === 0} onClick={() => setGameSpeed(0)}>
        <Pause className="w-4 h-4" />
      </Diamond>
      <Diamond label="ຄວາມໄວປົກກະຕິ" active={gameSpeed === 1} onClick={() => setGameSpeed(1)}>
        <Play className="w-4 h-4" />
      </Diamond>
      <Diamond label="ເລັ່ງຄວາມໄວ 2 ເທົ່າ" active={gameSpeed === 2} onClick={() => setGameSpeed(2)}>
        <FastForward className="w-4 h-4" />
      </Diamond>
    </div>
  );
};

const Actions: React.FC = () => {
  const villagers = useGameStore((s) => s.villagers);
  const buildings = useGameStore((s) => s.buildings);
  const rallyPoint = useGameStore((s) => s.rallyPoint);
  const setRallyPoint = useGameStore((s) => s.setRallyPoint);
  const isSettingRallyPoint = useUIStore((s) => s.isSettingRallyPoint);
  const setSettingRallyPoint = useUIStore((s) => s.setSettingRallyPoint);
  const isBuildOpen = useUIStore((s) => s.isBuildOpen);
  const toggleBuild = useUIStore((s) => s.toggleBuild);
  const isJobPanelOpen = useUIStore((s) => s.isJobPanelOpen);
  const toggleJobPanel = useUIStore((s) => s.toggleJobPanel);
  const showNotification = useUIStore((s) => s.showNotification);

  const founded = buildings.some(isVillageCenter);
  const maxPopulation = buildings.reduce((total, b) => {
    if (!b.isConstructed) return total;
    const level = BUILDINGS_CONFIG[b.type].levels.find((l) => l.level === b.level);
    return total + (level?.housingCapacity ?? 0);
  }, 0);
  const soldiers = villagers.filter((v) => v.job === 'soldier' || v.job === 'archer').length;

  const side =
    'pointer-events-auto hud-ink flex flex-col items-center min-w-16 rounded-lg text-white cursor-pointer hover:text-amber-200 disabled:opacity-40 disabled:cursor-not-allowed';

  return (
    <div className="flex items-end gap-3">
      <button
        className={side}
        disabled={!founded}
        title={rallyPoint ? 'ຍົກເລີກຈຸດລວມພົນ' : 'ຕັ້ງຈຸດລວມພົນທະຫານ'}
        aria-pressed={isSettingRallyPoint || !!rallyPoint}
        onClick={() => {
          if (rallyPoint && !isSettingRallyPoint) {
            setRallyPoint(null);
            showNotification('ຍົກເລີກຈຸດລວມພົນແລ້ວ (ທະຫານກັບສູ່ໂໝດລາດຕະເວນ)');
          } else {
            setSettingRallyPoint(!isSettingRallyPoint);
          }
        }}
      >
        <Flag className={`w-8 h-8 ${rallyPoint || isSettingRallyPoint ? 'text-rose-300' : ''}`} />
        <span className="text-lg font-light tabular-nums">{soldiers}</span>
        <span className="text-xs">ລວມພົນ</span>
      </button>

      <div className="pointer-events-auto hud-ink flex flex-col items-center text-white">
        <Diamond label="ສ້າງອາຄານ" size="large" active={isBuildOpen || !founded} onClick={toggleBuild}>
          <Hammer className="w-8 h-8" />
        </Diamond>
        <span className="text-sm tracking-widest">ສ້າງ</span>
      </div>

      <button
        className={side}
        onClick={toggleJobPanel}
        title="ຈັດການອາຊີບຊາວບ້ານ"
        aria-expanded={isJobPanelOpen}
      >
        <User className={`w-8 h-8 ${isJobPanelOpen ? 'text-amber-200' : ''}`} />
        <span className="text-lg font-light tabular-nums">
          {villagers.length} / {maxPopulation}
        </span>
        <span className="text-xs">ຊາວບ້ານ</span>
      </button>
    </div>
  );
};

const DayClock: React.FC = () => {
  const day = useGameStore((s) => s.day);
  const year = useGameStore((s) => s.year);
  const season = useGameStore((s) => s.season);
  const timeOfDay = useGameStore((s) => s.timeOfDay);
  const temperature = useGameStore((s) => s.temperature);

  const hour = Math.floor(timeOfDay * 24);
  const isNight = hour < 6 || hour >= 19;

  return (
    <div className="pointer-events-auto hud-ink flex flex-col items-end gap-1 text-white">
      <Countdowns />
      <div className="flex items-center gap-3">
        <div className="text-right">
          <div className="text-2xl font-light tracking-wide whitespace-nowrap">
            ມື້ {(year - 1) * 20 + day}
          </div>
          <div className="text-xs whitespace-nowrap">
            {SEASON_NAMES[season]} • {temperature}°C • {String(hour).padStart(2, '0')}:00
          </div>
        </div>
        {/* The ring fills as the day passes */}
        <div
          role="img"
          aria-label={isNight ? 'ກາງຄືນ' : 'ກາງວັນ'}
          className="w-14 h-14 rounded-full p-1 shrink-0"
          style={{
            background: `conic-gradient(#fbbf24 ${timeOfDay * 360}deg, rgb(255 255 255 / 0.25) 0)`,
          }}
        >
          <div className="w-full h-full rounded-full bg-slate-900 flex items-center justify-center">
            <span
              className={`w-5 h-5 rounded-full ${
                isNight ? 'bg-transparent shadow-[inset_-6px_-4px_0_0_#c7d2fe]' : 'bg-amber-400'
              }`}
            />
          </div>
        </div>
      </div>
    </div>
  );
};

export const Hud: React.FC = () => (
  <>
    <ResourceColumn />
    <footer className="fixed inset-x-0 bottom-0 z-30 px-4 pb-2 pt-8 flex items-end justify-between gap-2 pointer-events-none bg-gradient-to-t from-slate-950/60 to-transparent">
      <SystemControls />
      <div className="absolute left-1/2 -translate-x-1/2 bottom-2">
        <Actions />
      </div>
      <DayClock />
    </footer>
  </>
);
