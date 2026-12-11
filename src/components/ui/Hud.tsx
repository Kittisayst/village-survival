import { populationCap } from '../../data/housing';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Anvil,
  Bell,
  BookOpen,
  Building2,
  FastForward,
  Flame,
  Gem,
  Hammer,
  Leaf,
  Maximize2,
  Menu,
  MessageCircle,
  Minimize2,
  Mountain,
  Pause,
  ScrollText,
  Shirt,
  Play,
  Trees,
  User,
  Wheat,
} from 'lucide-react';
import { useGameStore } from '../../store/useGameStore';
import { useUIStore } from '../../store/useUIStore';
import { isFounded } from '../../data/buildingsConfig';
import { ResourceType, Season } from '../../types/game.types';
import { RESOURCE_LABELS } from '../../utils/cost';
import { Countdowns } from './Countdowns';
import { foodForADay } from '../../data/food';
import { nightBurn } from '../../data/firewood';
import { hasGearStore, isMineralResource } from '../../data/equipment';
import { resourceCapacity, storageUpgradeHint } from '../../data/storage';
import { questsForMap } from '../../data/quests';
import { computeVillageMorale } from '../../data/morale';
import { computeEconomyForecast, formatRunway } from '../../data/economyForecast';
import { getDifficultyConfig } from '../../data/difficulty';
import { EconomyPopover } from './EconomyPopover';
import { DAYS_PER_YEAR } from '../../engine/SeasonManager';
import { evaluateVillagerVoices } from '../../data/villagerVoices';
import { useMobileLayout } from '../../hooks/useMobile';
import {
  enterFullscreen,
  exitFullscreen,
  isIOSDevice,
  useFullscreenState,
} from '../../utils/fullscreen';

/** Isolated conic-gradient sun/moon ring so MobileTopBar & DayClock never re-render between hours. */
const DayRing: React.FC<{ compact?: boolean }> = React.memo(({ compact = false }) => {
  // Quantize to 72 steps (5 deg per step) so DOM updates at most ~1x per second
  const step = useGameStore((s) => Math.round(s.timeOfDay * 72));
  const hour = useGameStore((s) => Math.floor(s.timeOfDay * 24));
  const isNight = hour < 6 || hour >= 19;
  const deg = (step / 72) * 360;

  return (
    <div
      role="img"
      aria-label={isNight ? 'ກາງຄືນ' : 'ກາງວັນ'}
      className={compact ? 'w-8 h-8 rounded-full p-0.5 shrink-0' : 'w-14 h-14 rounded-full p-1 shrink-0'}
      style={{
        background: `conic-gradient(#fbbf24 ${deg}deg, rgb(255 255 255 / 0.25) 0)`,
      }}
    >
      <div className="w-full h-full rounded-full bg-slate-900 flex items-center justify-center">
        <span
          className={`${compact ? 'w-3 h-3' : 'w-5 h-5'} rounded-full ${
            isNight
              ? compact
                ? 'bg-transparent shadow-[inset_-4px_-2px_0_0_#c7d2fe]'
                : 'bg-transparent shadow-[inset_-6px_-4px_0_0_#c7d2fe]'
              : 'bg-amber-400'
          }`}
        />
      </div>
    </div>
  );
});

/*
 * A quiet HUD that leaves the village on screen: resources down the right edge,
 * time controls bottom-left, actions bottom-centre, the day bottom-right.
 */

const GAIN_MS = 1800;

const RESOURCE_ICONS: Record<ResourceType, React.FC<{ className?: string }>> = {
  wood: Trees,
  stone: Mountain,
  food: Wheat,
  firewood: Flame,
  iron: Anvil,
  hide: Shirt,
  herb: Leaf,
  coal: Gem,
};

const SEASON_NAMES: Record<Season, string> = {
  spring: 'ໃບໄມ້ປົ່ງ',
  summer: 'ຮ້ອນ',
  autumn: 'ໃບໄມ້ຫຼົ່ນ',
  winter: 'ໜາວ',
};

/** One resource figure, which says how much just came in. */
const ResourceRow: React.FC<{
  type: ResourceType;
  low: boolean;
  limit?: number;
  hint?: string;
  runway?: { label: string; tone: 'ok' | 'warn' | 'danger' };
  onOpenForecast?: () => void;
}> = ({ type, low, limit, hint, runway, onOpenForecast }) => {
  const value = useGameStore((s) => s.resources[type]);
  const previous = useRef(value);
  const [gain, setGain] = useState<{ key: number; amount: number } | null>(null);
  const Icon = RESOURCE_ICONS[type];
  const full = limit !== undefined && limit > 0 && value >= limit;

  useEffect(() => {
    const amount = value - previous.current;
    previous.current = value;
    if (amount > 0) setGain((last) => ({ key: (last?.key ?? 0) + 1, amount }));
  }, [value]);

  useEffect(() => {
    if (!gain) return;
    const timer = window.setTimeout(() => setGain(null), GAIN_MS);
    return () => window.clearTimeout(timer);
  }, [gain]);

  const tooltip = [
    `${RESOURCE_LABELS[type].name}: ${value}${limit !== undefined ? `/${limit}` : ''}`,
    runway ? `📊 ຢູ່ໄດ້ ~${runway.label} (ກົດເບິ່ງພະຍາກອນ)` : '',
    full ? '⚠️ ເຕັມສາງແລ້ວ!' : '',
    hint ?? '',
  ]
    .filter(Boolean)
    .join('\n');

  const runwayCls =
    runway?.tone === 'danger'
      ? 'bg-rose-950/90 border-rose-400/70 text-rose-200'
      : runway?.tone === 'warn'
      ? 'bg-amber-950/85 border-amber-400/60 text-amber-200'
      : 'bg-emerald-950/80 border-emerald-400/50 text-emerald-200';

  return (
    <li
      title={tooltip}
      onClick={onOpenForecast}
      className={`pointer-events-auto relative flex items-center gap-2 ${
        onOpenForecast ? 'cursor-pointer hover:opacity-90' : ''
      } ${low ? 'text-rose-300' : full ? 'text-amber-300' : ''}`}
    >
      {gain && (
        <span key={gain.key} aria-live="polite" className="absolute right-full mr-2 gather-popup">
          +{gain.amount}
        </span>
      )}
      {runway && (
        <span
          className={`px-1.5 py-0.5 rounded-full border text-[10px] font-bold tabular-nums leading-none ${runwayCls}`}
        >
          {runway.label}
        </span>
      )}
      <Icon className="w-6 h-6" />
      <span className="sr-only">{RESOURCE_LABELS[type].name}</span>
      <span className="min-w-12 text-xl font-light tabular-nums">
        {value}
        {limit !== undefined && <span className="text-xs opacity-75">/{limit}</span>}
      </span>
      {/* Shape as well as colour marks a shortage or full storage */}
      {low && <span className="sr-only">ໃກ້ໝົດ</span>}
      <span
        className={`w-1.5 h-1.5 rotate-45 ${
          low ? 'bg-rose-400' : full ? 'bg-amber-400' : 'bg-transparent'
        }`}
      />
    </li>
  );
};

/** Compact tappable resource chip for the mobile horizontal top bar. */
const MobileResourceChip: React.FC<{
  type: ResourceType;
  low: boolean;
  limit?: number;
  hint?: string;
  runway?: { label: string; tone: 'ok' | 'warn' | 'danger' };
  onOpenForecast?: () => void;
}> = ({ type, low, limit, hint, runway, onOpenForecast }) => {
  const value = useGameStore((s) => s.resources[type]);
  const showNotification = useUIStore((s) => s.showNotification);
  const Icon = RESOURCE_ICONS[type];
  const full = limit !== undefined && limit > 0 && value >= limit;

  const handleTap = () => {
    if (onOpenForecast) {
      onOpenForecast();
      return;
    }
    const label = RESOURCE_LABELS[type].name;
    const cap = limit !== undefined ? `/${limit}` : '';
    const extra = full ? ` (ເຕັມສາງແລ້ວ${hint ? ` — ${hint}` : ''})` : low ? ' (ໃກ້ໝົດ!)' : '';
    showNotification(`${label}: ${value}${cap}${extra}`);
  };

  return (
    <button
      type="button"
      onClick={handleTap}
      aria-label={`${RESOURCE_LABELS[type].name} ${value}`}
      className={`pointer-events-auto shrink-0 min-h-8 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-950/75 border text-xs tabular-nums cursor-pointer active:scale-95 transition ${
        low
          ? 'border-rose-400/70 text-rose-200'
          : full
          ? 'border-amber-400/70 text-amber-200'
          : 'border-white/15 text-white'
      }`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span className="font-semibold">{value}</span>
      {limit !== undefined && <span className="text-[10px] opacity-65">/{limit}</span>}
      {runway && (
        <span
          className={`text-[9px] font-bold px-1 rounded ${
            runway.tone === 'danger'
              ? 'bg-rose-500/30 text-rose-200'
              : runway.tone === 'warn'
              ? 'bg-amber-500/30 text-amber-200'
              : 'bg-emerald-500/25 text-emerald-200'
          }`}
        >
          {runway.label}
        </span>
      )}
    </button>
  );
};

const useVisibleResources = () => {
  const resources = useGameStore((s) => s.resources);
  const season = useGameStore((s) => s.season);
  const day = useGameStore((s) => s.day);
  const activeNightEvent = useGameStore((s) => s.activeNightEvent);
  const difficulty = useGameStore((s) => s.difficulty);
  const buildings = useGameStore((s) => s.buildings);
  const villagerCount = useGameStore((s) => s.villagers.length);
  // Compact signature that only changes when villager jobs/homes/expeditions change (never on 3Hz walk sync!)
  const villagerEconomySig = useGameStore((s) => {
    let sig = `${s.villagers.length}`;
    for (const v of s.villagers) {
      sig += `|${v.job}:${v.homeId ?? ''}:${v.onExpeditionId ? 1 : 0}`;
    }
    return sig;
  });

  const forecast = useMemo(
    () =>
      computeEconomyForecast({
        resources,
        villagers: useGameStore.getState().villagers,
        buildings,
        season,
        day,
        activeNightEvent,
        difficulty,
      }),
    [resources, buildings, season, day, activeNightEvent, difficulty, villagerEconomySig]
  );

  const running = (type: ResourceType) =>
    (type === 'food' && resources.food < foodForADay(villagerCount)) ||
    (type === 'firewood' && season === 'winter' && resources.firewood < nightBurn(season));

  const runwayFor = (
    type: ResourceType
  ): { label: string; tone: 'ok' | 'warn' | 'danger' } | undefined => {
    if (!isFounded(buildings)) return undefined;
    if (type === 'food') {
      const d = forecast.foodRunwayDays;
      return {
        label: formatRunway(d, 'ມ'),
        tone: d < 1.5 ? 'danger' : d < 3.5 ? 'warn' : 'ok',
      };
    }
    if (type === 'firewood') {
      const n = forecast.firewoodRunwayNights;
      return {
        label: formatRunway(n, 'ຄ'),
        tone: n < 1.5 ? 'danger' : n < 3.5 ? 'warn' : 'ok',
      };
    }
    return undefined;
  };

  const showMinerals = hasGearStore(buildings);
  const showHerb =
    resources.herb > 0 ||
    buildings.some((b) => (b.type === 'forager_hut' || b.type === 'apothecary') && b.isConstructed);
  const showCoal =
    showMinerals &&
    (resources.coal > 0 ||
      buildings.some((b) => (b.type === 'town_hall' || b.type === 'coal_mine') && b.isConstructed));
  const visibleResources = (Object.keys(RESOURCE_ICONS) as ResourceType[]).filter((type) => {
    if (type === 'herb') return showHerb;
    if (type === 'coal') return showCoal;
    return !isMineralResource(type) || showMinerals;
  });

  return { visibleResources, running, buildings, runwayFor };
};

const ResourceColumn: React.FC<{ onOpenForecast: () => void }> = ({ onOpenForecast }) => {
  const { visibleResources, running, buildings, runwayFor } = useVisibleResources();

  return (
    <ul
      aria-label="ຊັບພະຍາກອນ"
      // A soft backing keeps the figures legible over snow
      className="hud-ink fixed right-0 top-0 z-10 flex flex-col items-end gap-2.5 pl-10 pr-4 pt-4 pb-6 rounded-bl-[3rem] bg-gradient-to-l from-slate-900/55 to-transparent text-white pointer-events-none"
    >
      {visibleResources.map((type) => (
        <ResourceRow
          key={type}
          type={type}
          low={running(type)}
          limit={resourceCapacity(type, buildings)}
          hint={storageUpgradeHint(type)}
          runway={runwayFor(type)}
          onOpenForecast={type === 'food' || type === 'firewood' ? onOpenForecast : undefined}
        />
      ))}
    </ul>
  );
};

const MobileTopBar: React.FC<{ hideResources: boolean; onOpenForecast: () => void }> = ({
  hideResources,
  onOpenForecast,
}) => {
  const gameSpeed = useGameStore((s) => s.gameSpeed);
  const setGameSpeed = useGameStore((s) => s.setGameSpeed);
  const setMenu = useUIStore((s) => s.setMenu);
  const showNotification = useUIStore((s) => s.showNotification);
  const day = useGameStore((s) => s.day);
  const year = useGameStore((s) => s.year);
  const season = useGameStore((s) => s.season);
  const hour = useGameStore((s) => Math.floor(s.timeOfDay * 24));
  const temperature = useGameStore((s) => s.temperature);
  const { visibleResources, running, buildings, runwayFor } = useVisibleResources();
  const { isFullscreen, canToggle } = useFullscreenState();

  const handleFullscreenToggle = async () => {
    if (isFullscreen) {
      await exitFullscreen();
      return;
    }
    const res = await enterFullscreen();
    if (res !== 'entered') {
      showNotification(
        isIOSDevice()
          ? '📱 ເທິງ iPhone: ກົດປຸ່ມ Share (↑) → "Add to Home Screen" ເພື່ອຫຼິ້ນເຕັມຈໍບໍ່ມີແຖບ URL!'
          : '📱 ກົດເພີ່ມລົງໜ້າຈໍຫຼັກ (Add to Home Screen) ເພື່ອຫຼິ້ນເຕັມຈໍ'
      );
    }
  };

  const speedBtn = (speed: 0 | 1 | 2, label: string, icon: React.ReactNode) => (
    <button
      type="button"
      onClick={() => setGameSpeed(speed)}
      aria-label={label}
      aria-pressed={gameSpeed === speed}
      className={`w-9 h-9 flex items-center justify-center rounded-xl border text-xs transition active:scale-95 cursor-pointer ${
        gameSpeed === speed
          ? 'bg-white text-slate-900 border-white shadow'
          : 'bg-slate-950/70 text-white border-white/25'
      }`}
    >
      {icon}
    </button>
  );

  return (
    <header
      className="fixed inset-x-0 top-0 z-20 pointer-events-none bg-gradient-to-b from-slate-950/80 via-slate-950/40 to-transparent"
      style={{
        paddingTop: 'max(0.35rem, var(--safe-top))',
        paddingLeft: 'max(0.5rem, var(--safe-left))',
        paddingRight: 'max(0.5rem, var(--safe-right))',
        paddingBottom: '0.5rem',
      }}
    >
      <div className="flex items-center justify-between gap-2">
        {/* Left: Menu + compact speed controls */}
        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setMenu('pause')}
            aria-label="ເມນູ"
            className="w-10 h-10 flex items-center justify-center rounded-xl bg-slate-950/70 border border-white/25 text-white active:scale-95 transition cursor-pointer"
          >
            <Menu className="w-5 h-5" />
          </button>
          {speedBtn(0, 'ຢຸດເວລາ', <Pause className="w-4 h-4" />)}
          {speedBtn(1, 'ຄວາມໄວປົກກະຕິ', <Play className="w-4 h-4" />)}
          {speedBtn(2, 'ເລັ່ງຄວາມໄວ 2 ເທົ່າ', <FastForward className="w-4 h-4" />)}
          {canToggle && (
            <button
              type="button"
              onClick={handleFullscreenToggle}
              aria-label={isFullscreen ? 'ອອກຈາກເຕັມຈໍ' : 'ເປີດເຕັມຈໍ'}
              title={isFullscreen ? 'ອອກຈາກເຕັມຈໍ' : 'ເປີດເຕັມຈໍ'}
              className="w-9 h-9 flex items-center justify-center rounded-xl border bg-slate-950/70 text-white border-white/25 active:scale-95 transition cursor-pointer"
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
          )}
        </div>

        {/* Right: Compact Day / Season / Temp / Sun-Moon ring */}
        <div className="pointer-events-auto hud-ink flex items-center gap-2 text-white">
          <div className="text-right leading-tight">
            <div className="text-sm font-semibold whitespace-nowrap">
              ມື້ {(year - 1) * DAYS_PER_YEAR + day}
            </div>
            <div className="text-[10px] text-slate-200 whitespace-nowrap">
              {SEASON_NAMES[season]} • {temperature}°C • {String(hour).padStart(2, '0')}:00
            </div>
          </div>
          <DayRing compact />
        </div>
      </div>

      {/* Horizontal scrollable resource chips (hidden during placement so top banner stays unobstructed) */}
      {!hideResources && (
        <div className="mt-1.5 flex items-center justify-between gap-2">
          <div
            aria-label="ຊັບພະຍາກອນ"
            className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pointer-events-auto py-0.5"
          >
            {visibleResources.map((type) => (
              <MobileResourceChip
                key={type}
                type={type}
                low={running(type)}
                limit={resourceCapacity(type, buildings)}
                hint={storageUpgradeHint(type)}
                runway={runwayFor(type)}
                onOpenForecast={type === 'food' || type === 'firewood' ? onOpenForecast : undefined}
              />
            ))}
          </div>
          <div className="shrink-0 flex items-center gap-1.5">
            <AlarmBellButton compact />
            <RelicBadge compact />
            <MoraleBadge compact />
            <Countdowns />
          </div>
        </div>
      )}
    </header>
  );
};

/** The diamond-shaped button used all along the bottom bar. */
const Diamond: React.FC<{
  label: string;
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
  size?: 'small' | 'medium' | 'large';
  children: React.ReactNode;
}> = ({ label, onClick, active, disabled, size = 'small', children }) => (
  <button
    onClick={onClick}
    title={label}
    aria-label={label}
    aria-pressed={active}
    disabled={disabled}
    className={`group relative flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
      size === 'large' ? 'w-24 h-24' : size === 'medium' ? 'w-16 h-16' : 'w-12 h-12'
    }`}
  >
    <span
      className={`absolute rotate-45 border-2 border-white/90 shadow-lg transition-colors ${
        size === 'large' ? 'inset-4' : size === 'medium' ? 'inset-2.5' : 'inset-2'
      } ${active ? 'bg-white' : 'bg-slate-900/45 group-hover:bg-slate-900/70'}`}
    />
    <span className={`relative ${active ? 'text-slate-900' : 'text-white'}`}>{children}</span>
  </button>
);

const SystemControls: React.FC = () => {
  const gameSpeed = useGameStore((s) => s.gameSpeed);
  const setGameSpeed = useGameStore((s) => s.setGameSpeed);
  const setMenu = useUIStore((s) => s.setMenu);

  return (
    <div className="pointer-events-auto flex items-center gap-1">
      <button
        onClick={() => setMenu('pause')}
        title="ເມນູ"
        aria-label="ເມນູ"
        className="w-12 h-12 flex items-center justify-center rounded-lg text-white hud-ink cursor-pointer"
      >
        <Menu className="w-8 h-8" />
      </button>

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

/** Throttled village voices badge (runs every 1.5s instead of 6x/sec on every villager tick). */
function useUrgentVoicesBadge(founded: boolean): { count: number; critical: boolean } {
  const [badge, setBadge] = useState<{ count: number; critical: boolean }>({ count: 0, critical: false });

  useEffect(() => {
    if (!founded) {
      setBadge({ count: 0, critical: false });
      return;
    }
    const compute = () => {
      const voices = evaluateVillagerVoices(useGameStore.getState());
      let count = 0;
      let critical = false;
      for (const v of voices) {
        if (v.severity === 'critical') {
          count++;
          critical = true;
        } else if (v.severity === 'warning') {
          count++;
        }
      }
      setBadge((prev) => (prev.count === count && prev.critical === critical ? prev : { count, critical }));
    };
    compute();
    const id = window.setInterval(compute, 1500);
    return () => window.clearInterval(id);
  }, [founded]);

  return badge;
}

const Actions: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const villagerCount = useGameStore((s) => s.villagers.length);
  const buildingCount = useGameStore((s) => s.buildings.length);
  const founded = useGameStore((s) => isFounded(s.buildings));
  const maxPopulation = useGameStore((s) => populationCap(s.buildings));
  const hasStalledSite = useGameStore((s) =>
    s.buildings.some((b) => b.type !== 'campfire' && !b.isConstructed && !b.constructionPaused)
  );
  const hasBuilders = useGameStore((s) =>
    s.villagers.some((v) => v.job === 'builder' || v.job === 'laborer')
  );
  const mapId = useGameStore((s) => s.mapId);
  const activeQuests = questsForMap(mapId);
  const questsDone = useGameStore(
    (s) => activeQuests.filter((q) => s.questsDone.includes(q.id)).length
  );
  const isBuildOpen = useUIStore((s) => s.isBuildOpen);
  const toggleBuild = useUIStore((s) => s.toggleBuild);
  const buildGlow = useUIStore((s) => s.guide?.target === 'build-button');
  const isQuestOpen = useUIStore((s) => s.isQuestOpen);
  const toggleQuests = useUIStore((s) => s.toggleQuests);
  const isJobPanelOpen = useUIStore((s) => s.isJobPanelOpen);
  const toggleJobPanel = useUIStore((s) => s.toggleJobPanel);
  const isBuildingsPanelOpen = useUIStore((s) => s.isBuildingsPanelOpen);
  const toggleBuildingsPanel = useUIStore((s) => s.toggleBuildingsPanel);
  const isVoicesOpen = useUIStore((s) => s.isVoicesOpen);
  const toggleVoices = useUIStore((s) => s.toggleVoices);

  const { count: urgentCount, critical: hasCriticalVoice } = useUrgentVoicesBadge(founded);
  const showNoBuilderAlert = hasStalledSite && !hasBuilders;

  const side = compact
    ? 'pointer-events-auto hud-ink flex flex-col items-center justify-center min-w-[54px] min-h-[44px] px-1 rounded-lg text-white cursor-pointer hover:text-amber-200 active:scale-95 transition'
    : 'pointer-events-auto hud-ink flex flex-col items-center min-w-16 rounded-lg text-white cursor-pointer hover:text-amber-200';
  const iconCls = compact ? 'w-5 h-5' : 'w-8 h-8';
  const numCls = compact ? 'text-xs font-medium tabular-nums leading-tight' : 'text-lg font-light tabular-nums';
  const lblCls = compact ? 'text-[10px] leading-tight whitespace-nowrap' : 'text-xs';

  return (
    <div className={`relative flex items-end ${compact ? 'gap-1.5 sm:gap-3' : 'gap-3'}`}>
      {showNoBuilderAlert && (
        <button
          type="button"
          onClick={toggleJobPanel}
          title="ກົດເພື່ອປັບອາຊີບຊາວບ້ານ"
          className="pointer-events-auto absolute -top-10 left-1/2 -translate-x-1/2 max-w-[92vw] flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-950/90 border border-rose-400/70 text-rose-200 text-[11px] sm:text-xs font-semibold whitespace-nowrap truncate shadow-lg animate-pulse cursor-pointer hover:bg-rose-900"
        >
          <AlertTriangle className="w-3.5 h-3.5 text-rose-300 shrink-0" />
          <span className="truncate">ບໍ່ມີຊ່າງກໍ່ສ້າງ/ແຮງງານວ່າງ! ກົດເພື່ອປັບອາຊີບ</span>
        </button>
      )}

      {founded && (
        <button
          className={`${side} relative`}
          onClick={toggleVoices}
          title="ສຽງຊາວບ້ານ (ຄວາມຕ້ອງການໝູ່ບ້ານ)"
          aria-expanded={isVoicesOpen}
        >
          <div className="relative">
            <MessageCircle className={`${iconCls} ${isVoicesOpen ? 'text-amber-200' : ''}`} />
            {urgentCount > 0 && (
              <span
                className={`absolute -top-1 -right-1.5 min-w-4 h-4 px-1 rounded-full text-[10px] font-bold text-white flex items-center justify-center tabular-nums shadow ${
                  hasCriticalVoice ? 'bg-rose-500 animate-pulse' : 'bg-amber-500'
                }`}
              >
                {urgentCount}
              </span>
            )}
          </div>
          <span className={numCls}>
            {urgentCount > 0 ? urgentCount : '✓'}
          </span>
          <span className={lblCls}>ສຽງຊາວບ້ານ</span>
        </button>
      )}

      <button
        className={side}
        onClick={toggleQuests}
        title="ພາລະກິດ"
        aria-expanded={isQuestOpen}
      >
        <ScrollText className={`${iconCls} ${isQuestOpen ? 'text-amber-200' : ''}`} />
        <span className={numCls}>
          {questsDone}/{activeQuests.length}
        </span>
        <span className={lblCls}>ພາລະກິດ</span>
      </button>

      <div className="pointer-events-auto hud-ink flex flex-col items-center text-white">
        <div className={buildGlow ? 'guide-glow !rounded-full' : ''}>
          <Diamond
            label="ສ້າງອາຄານ"
            size={compact ? 'medium' : 'large'}
            active={isBuildOpen || !founded}
            onClick={toggleBuild}
          >
            <Hammer className={compact ? 'w-6 h-6' : 'w-8 h-8'} />
          </Diamond>
        </div>
        <span className={compact ? 'text-[11px]' : 'text-sm'}>ສ້າງ</span>
      </div>

      <button
        className={side}
        onClick={toggleJobPanel}
        title="ຈັດການອາຊີບຊາວບ້ານ"
        aria-expanded={isJobPanelOpen}
      >
        <User className={`${iconCls} ${isJobPanelOpen ? 'text-amber-200' : ''}`} />
        <span className={numCls}>
          {villagerCount}/{maxPopulation}
        </span>
        <span className={lblCls}>ຊາວບ້ານ</span>
      </button>

      {buildingCount > 0 && (
        <button
          className={side}
          onClick={toggleBuildingsPanel}
          title="ລາຍຊື່ອາຄານທັງໝົດ"
          aria-expanded={isBuildingsPanelOpen}
        >
          <Building2 className={`${iconCls} ${isBuildingsPanelOpen ? 'text-amber-200' : ''}`} />
          <span className={numCls}>{buildingCount}</span>
          <span className={lblCls}>ອາຄານ</span>
        </button>
      )}
    </div>
  );
};

/** Compact Alarm Bell toggle (calls non-combatants indoors during raids). */
const AlarmBellButton: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const founded = useGameStore((s) => isFounded(s.buildings));
  const alarmActive = useGameStore((s) => s.alarmActive);
  const hasEnemies = useGameStore((s) => s.enemies.length > 0);
  const toggleAlarm = useGameStore((s) => s.toggleAlarm);
  const showNotification = useUIStore((s) => s.showNotification);
  if (!founded) return null;

  const handleClick = () => {
    const next = !alarmActive;
    toggleAlarm();
    showNotification(
      next
        ? '🔔 ລັ່ນລະຄັງເຕືອນໄພແລ້ວ! ຊາວບ້ານທົ່ວໄປກຳລັງຫຼົບໄພໃນເຮືອນ'
        : '🔕 ປິດລະຄັງເຕືອນໄພແລ້ວ ຊາວບ້ານກັບໄປເຮັດວຽກຕາມປົກກະຕິ'
    );
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-pressed={alarmActive}
      title={alarmActive ? 'ປິດລະຄັງເຕືອນໄພ (ໃຫ້ຊາວບ້ານອອກມາເຮັດວຽກ)' : 'ລັ່ນລະຄັງເຕືອນໄພ (ເອີ້ນຊາວບ້ານຫຼົບໄພໃນເຮືອນ)'}
      className={`pointer-events-auto inline-flex items-center gap-1 rounded-full border font-semibold cursor-pointer active:scale-95 transition shrink-0 ${
        alarmActive
          ? 'bg-rose-600/95 border-rose-300 text-white shadow-lg animate-pulse'
          : hasEnemies
          ? 'bg-rose-950/90 border-rose-400/80 text-rose-200 animate-pulse'
          : 'bg-slate-950/75 border-white/25 text-slate-100 hover:bg-slate-800/90'
      } ${compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'}`}
    >
      <Bell className={compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
      {!compact && <span>{alarmActive ? 'ກຳລັງຫຼົບໄພ' : 'ລະຄັງ'}</span>}
    </button>
  );
};

/** Compact Relic counter + Chronicle button shown once founded. */
const RelicBadge: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const founded = useGameStore((s) => isFounded(s.buildings));
  const relics = useGameStore((s) => s.relics);
  const isChronicleOpen = useUIStore((s) => s.isChronicleOpen);
  const toggleChronicle = useUIStore((s) => s.toggleChronicle);
  if (!founded) return null;

  return (
    <button
      type="button"
      onClick={toggleChronicle}
      title="ປຶ້ມບັນທຶກໝູ່ບ້ານ & ຫີນສັກສິດບູຮານ"
      className={`pointer-events-auto inline-flex items-center gap-1 rounded-full border font-semibold tabular-nums cursor-pointer active:scale-95 transition shrink-0 ${
        isChronicleOpen
          ? 'bg-amber-500/30 border-amber-300 text-amber-100'
          : 'bg-slate-950/75 border-white/25 text-amber-200 hover:bg-slate-800/90'
      } ${compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'}`}
    >
      <BookOpen className={compact ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
      {relics > 0 && <span>💎{relics}</span>}
    </button>
  );
};

/** Top-center pill showing active or upcoming Special Nights, Bonfire buffs, or waiting Expedition events. */
const WorldEventStrip: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const activeNightEvent = useGameStore((s) => s.activeNightEvent);
  const upcomingNightEvent = useGameStore((s) => s.upcomingNightEvent);
  const overdriveActive = useGameStore(
    (s) => s.bonfireOverdriveUntilDay > (s.year - 1) * DAYS_PER_YEAR + s.day + s.timeOfDay
  );
  const feastActive = useGameStore(
    (s) => s.feastBuffUntilDay > (s.year - 1) * DAYS_PER_YEAR + s.day + s.timeOfDay
  );
  const activeExpedition = useGameStore((s) => s.activeExpedition);
  const hasDrawerOpen = useUIStore(
    (s) =>
      s.isBuildOpen ||
      s.isQuestOpen ||
      s.isJobPanelOpen ||
      s.isBuildingsPanelOpen ||
      s.isVoicesOpen ||
      s.isChronicleOpen ||
      s.selectedBuildingId !== null ||
      s.selectedVillagerId !== null ||
      s.selectedNatureId !== null ||
      s.selectedEnemyId !== null
  );

  if (compact && hasDrawerOpen) return null;

  const pills: Array<{ key: string; text: string; cls: string }> = [];

  if (activeNightEvent === 'blood_moon') {
    pills.push({
      key: 'active-bm',
      text: compact ? '🩸 ຄືນຈັນສີເລືອດ (+30%)' : '🩸 ຄືນຈັນສີເລືອດ — ສັດຕູແຂງແກ່ງ +30% • ລາງວັນໜັງ 2×',
      cls: 'bg-rose-950/92 border-rose-400/80 text-rose-100',
    });
  } else if (activeNightEvent === 'blizzard') {
    pills.push({
      key: 'active-bliz',
      text: compact ? '❄️ ພາຍຸຫິມະ (ໜາວ 2×)' : '❄️ ພາຍຸຫິມະ — ໜາວ 2× & ຟືນ 1.5×',
      cls: 'bg-sky-950/92 border-sky-300/80 text-sky-100',
    });
  } else if (activeNightEvent === 'monsoon') {
    pills.push({
      key: 'active-mon',
      text: compact ? '⛈️ ພາຍຸຝົນມໍລະສຸມ' : '⛈️ ພາຍຸຝົນມໍລະສຸມ — ເຄື່ອນໄຫວຊ້າລົງ',
      cls: 'bg-indigo-950/92 border-indigo-300/80 text-indigo-100',
    });
  } else if (upcomingNightEvent !== 'none') {
    const label =
      upcomingNightEvent === 'blood_moon'
        ? '🩸 ຄືນມື້ອື່ນ: ຄືນຈັນສີເລືອດ!'
        : upcomingNightEvent === 'blizzard'
        ? '❄️ ມື້ອື່ນ: ພາຍຸຫິມະ! ກຽມຟືນ'
        : '⛈️ ມື້ອື່ນ: ພາຍຸຝົນມໍລະສຸມ';
    pills.push({
      key: 'upcoming',
      text: label,
      cls: 'bg-amber-950/90 border-amber-400/70 text-amber-100',
    });
  }

  if (overdriveActive) {
    pills.push({
      key: 'overdrive',
      text: compact ? '🔥 ເລັ່ງກອງໄຟ (+20%)' : '🔥 ເລັ່ງກອງໄຟ (+20% ໂຈມຕີ • ອົບອຸ່ນ)',
      cls: 'bg-orange-950/90 border-orange-400/80 text-orange-100',
    });
  }
  if (feastActive) {
    pills.push({
      key: 'feast',
      text: '🎉 ງານບຸນ (+25 ຂວັນ)',
      cls: 'bg-emerald-950/90 border-emerald-400/80 text-emerald-100',
    });
  }
  if (activeExpedition && activeExpedition.status !== 'event') {
    pills.push({
      key: 'exp',
      text:
        activeExpedition.status === 'traveling'
          ? `⛵ ສຳຫຼວດ ${activeExpedition.siteNameLao}...`
          : `⛵ ທີມສຳຫຼວດກຳລັງກັບ...`,
      cls: 'bg-cyan-950/90 border-cyan-400/70 text-cyan-100',
    });
  }

  if (pills.length === 0) return null;

  return (
    <div
      className="fixed left-1/2 -translate-x-1/2 z-20 pointer-events-none flex flex-wrap items-center justify-center gap-1.5 max-w-[92vw]"
      style={{
        top: compact ? 'calc(5.2rem + var(--safe-top))' : '0.75rem',
      }}
    >
      {pills.map((p) => (
        <div
          key={p.key}
          className={`px-2.5 py-1 rounded-full border shadow-lg text-[11px] font-semibold whitespace-nowrap ${p.cls}`}
        >
          {p.text}
        </div>
      ))}
    </div>
  );
};

/** Compact Village Morale badge (subscribes to derived feastActive boolean to avoid 2Hz clock re-renders). */
const MoraleBadge: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const buildings = useGameStore((s) => s.buildings);
  const villagers = useGameStore((s) => s.villagers);
  const resources = useGameStore((s) => s.resources);
  const fireLit = useGameStore((s) => s.fireLit);
  const season = useGameStore((s) => s.season);
  const feastActive = useGameStore(
    (s) => s.feastBuffUntilDay > (s.year - 1) * DAYS_PER_YEAR + s.day + s.timeOfDay
  );
  const showNotification = useUIStore((s) => s.showNotification);
  if (!isFounded(buildings)) return null;

  const morale = computeVillageMorale({
    buildings,
    villagers,
    resources,
    fireLit,
    season,
    feastActive,
  });
  const emoji = morale.tone === 'high' ? '😊' : morale.tone === 'low' ? '😟' : '🙂';
  const toneCls =
    morale.tone === 'high'
      ? 'bg-emerald-950/80 border-emerald-400/60 text-emerald-200'
      : morale.tone === 'low'
      ? 'bg-rose-950/85 border-rose-400/70 text-rose-200 animate-pulse'
      : 'bg-slate-950/75 border-white/25 text-slate-100';
  const details = morale.factors
    .map((f) => `${f.delta > 0 ? '+' : ''}${f.delta} ${f.label}`)
    .join(' • ');
  const summaryText = `${emoji} ຂວັນກຳລັງໃຈ ${morale.score}% (${morale.labelLao})${
    details ? ` — ${details}` : ''
  }`;

  return (
    <button
      type="button"
      onClick={() => showNotification(summaryText)}
      title={summaryText}
      aria-label={`ຂວັນກຳລັງໃຈ ${morale.score}%`}
      className={`pointer-events-auto inline-flex items-center gap-1 rounded-full border font-semibold tabular-nums cursor-pointer active:scale-95 transition shrink-0 ${toneCls} ${
        compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'
      }`}
    >
      <span>{emoji}</span>
      <span>{morale.score}%</span>
    </button>
  );
};

const DayClock: React.FC = () => {
  const day = useGameStore((s) => s.day);
  const year = useGameStore((s) => s.year);
  const season = useGameStore((s) => s.season);
  const difficulty = useGameStore((s) => s.difficulty);
  const hour = useGameStore((s) => Math.floor(s.timeOfDay * 24));
  const temperature = useGameStore((s) => s.temperature);
  const diffCfg = getDifficultyConfig(difficulty);

  return (
    <div className="pointer-events-auto hud-ink flex flex-col items-end gap-1 text-white">
      <div className="flex items-center gap-2">
        {difficulty !== 'normal' && (
          <span
            className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${
              difficulty === 'brutal'
                ? 'bg-rose-950/90 border-rose-400/70 text-rose-200'
                : 'bg-emerald-950/90 border-emerald-400/70 text-emerald-200'
            }`}
          >
            {diffCfg.icon} {diffCfg.nameLao}
          </span>
        )}
        <AlarmBellButton />
        <RelicBadge />
        <MoraleBadge />
        <Countdowns />
      </div>
      <div className="flex items-center gap-3">
        <div className="text-right">
          <div className="text-2xl font-light whitespace-nowrap">
            ມື້ {(year - 1) * DAYS_PER_YEAR + day}
          </div>
          <div className="text-xs whitespace-nowrap">
            {SEASON_NAMES[season]} • {temperature}°C • {String(hour).padStart(2, '0')}:00
          </div>
        </div>
        <DayRing />
      </div>
    </div>
  );
};

export const Hud: React.FC = () => {
  // The placement controls take the centre of the bar
  const placing = useUIStore((s) => s.selectedBuildType !== null);
  const { isCompact } = useMobileLayout();
  const [forecastOpen, setForecastOpen] = useState(false);

  if (isCompact) {
    return (
      <>
        <MobileTopBar hideResources={placing} onOpenForecast={() => setForecastOpen((v) => !v)} />
        {forecastOpen && <EconomyPopover onClose={() => setForecastOpen(false)} />}
        {!placing && <WorldEventStrip compact />}
        {!placing && (
          <footer
            className="fixed inset-x-0 bottom-0 z-30 pt-4 px-2 flex items-end justify-center pointer-events-none bg-gradient-to-t from-slate-950/75 to-transparent"
            style={{ paddingBottom: 'max(0.4rem, var(--safe-bottom))' }}
          >
            <Actions compact />
          </footer>
        )}
      </>
    );
  }

  return (
    <>
      <WorldEventStrip />
      <ResourceColumn onOpenForecast={() => setForecastOpen((v) => !v)} />
      {forecastOpen && <EconomyPopover onClose={() => setForecastOpen(false)} />}
      <footer className="fixed inset-x-0 bottom-0 z-30 px-4 pb-2 pt-8 flex items-end justify-between gap-2 pointer-events-none bg-gradient-to-t from-slate-950/60 to-transparent">
        <SystemControls />
        {!placing && (
          <div className="absolute left-1/2 -translate-x-1/2 bottom-2">
            <Actions />
          </div>
        )}
        <DayClock />
      </footer>
    </>
  );
};
