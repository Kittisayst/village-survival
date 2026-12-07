import React, { useMemo } from 'react';
import { MessageCircle, X } from 'lucide-react';
import {
  evaluateVillagerVoices,
  VoiceAction,
  VoiceSeverity,
} from '../../data/villagerVoices';
import { JOBS_CONFIG } from '../../data/jobsConfig';
import { useGameStore } from '../../store/useGameStore';
import { useUIStore } from '../../store/useUIStore';
import { VillagerPortrait } from './VillagerPortrait';
import { useDrawerClass } from './panelStyles';

const SEVERITY_STYLE: Record<VoiceSeverity, string> = {
  critical: 'border-l-rose-500 bg-rose-950/75 hover:bg-rose-950/95 text-rose-50',
  warning: 'border-l-amber-400 bg-white/8 hover:bg-white/14 text-amber-50',
  tip: 'border-l-sky-400 bg-white/8 hover:bg-white/14 text-slate-100',
  calm: 'border-l-emerald-400 bg-emerald-950/40 hover:bg-emerald-950/60 text-emerald-50',
};

const SEVERITY_DOT: Record<VoiceSeverity, string> = {
  critical: 'bg-rose-500 animate-pulse',
  warning: 'bg-amber-400',
  tip: 'bg-sky-400',
  calm: 'bg-emerald-400',
};

/**
 * "ສຽງຊາວບ້ານ" — Toggleable drawer opened from the bottom HUD button next to Quests.
 * Keeps the top-left 3D viewport completely unobstructed until the player clicks to view.
 */
export const VillagerVoices: React.FC = () => {
  const isOpen = useUIStore((s) => s.isVoicesOpen);
  const toggleVoices = useUIStore((s) => s.toggleVoices);

  const villagers = useGameStore((s) => s.villagers);
  const buildings = useGameStore((s) => s.buildings);
  const resources = useGameStore((s) => s.resources);
  const season = useGameStore((s) => s.season);
  const day = useGameStore((s) => s.day);
  const year = useGameStore((s) => s.year);
  const storageCapacity = useGameStore((s) => s.storageCapacity);
  const fireLit = useGameStore((s) => s.fireLit);

  const toggleBuild = useUIStore((s) => s.toggleBuild);
  const setActiveBuildCategory = useUIStore((s) => s.setActiveBuildCategory);
  const selectBuilding = useUIStore((s) => s.selectBuilding);
  const selectVillager = useUIStore((s) => s.selectVillager);
  const toggleJobPanel = useUIStore((s) => s.toggleJobPanel);
  const toggleBuildingsPanel = useUIStore((s) => s.toggleBuildingsPanel);
  const drawerClass = useDrawerClass();

  const voices = useMemo(
    () =>
      isOpen
        ? evaluateVillagerVoices({
            ...useGameStore.getState(),
            villagers,
            buildings,
            resources,
            season,
            day,
            year,
            storageCapacity,
            fireLit,
          })
        : [],
    [isOpen, villagers, buildings, resources, season, day, year, storageCapacity, fireLit]
  );

  if (!isOpen) return null;

  const urgentCount = voices.filter(
    (v) => v.severity === 'critical' || v.severity === 'warning'
  ).length;

  const runAction = (action?: VoiceAction) => {
    if (!action) return;
    if (action.type === 'build') {
      if (action.category) setActiveBuildCategory(action.category);
      if (!useUIStore.getState().isBuildOpen) toggleBuild();
    } else if (action.type === 'building') {
      selectBuilding(action.buildingId);
    } else if (action.type === 'villager') {
      selectVillager(action.villagerId);
    } else if (action.type === 'jobs') {
      if (!useUIStore.getState().isJobPanelOpen) toggleJobPanel();
    } else if (action.type === 'buildings_list') {
      if (!useUIStore.getState().isBuildingsPanelOpen) toggleBuildingsPanel();
    }
  };

  return (
    <aside
      aria-label="ສຽງຊາວບ້ານ"
      className={`${drawerClass} flex flex-col bg-slate-950/92 backdrop-blur-md border border-white/15 shadow-2xl text-slate-100 overflow-hidden`}
    >
      <header className="flex items-center justify-between px-3.5 py-2.5 border-b border-white/15 bg-black/40 shrink-0">
        <div className="flex items-center gap-2">
          <MessageCircle className="w-4 h-4 text-amber-300" />
          <h3 className="text-sm font-semibold">ສຽງຊາວບ້ານ</h3>
          {urgentCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-rose-500/90 text-white text-[10px] font-bold tabular-nums">
              {urgentCount} ຂໍ້
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={toggleVoices}
          aria-label="ປິດ"
          className="w-10 h-10 flex items-center justify-center rounded-xl bg-white/8 hover:bg-white/15 active:scale-95 transition cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </header>

      <ul className="flex-1 overflow-y-auto p-2 space-y-2">
        {voices.length === 0 ? (
          <li className="p-4 text-center text-xs text-slate-400">
            ຕັ້ງກອງໄຟກ່ອນ ເພື່ອຟັງສຽງຄວາມຕ້ອງການຂອງຊາວບ້ານ.
          </li>
        ) : (
          voices.map((v) => (
            <li key={v.id}>
              <button
                type="button"
                onClick={() => runAction(v.action)}
                className={`w-full flex items-start gap-2.5 p-2.5 rounded-lg border-l-4 text-left transition cursor-pointer ${SEVERITY_STYLE[v.severity]}`}
              >
                <div className="relative shrink-0 mt-0.5">
                  <VillagerPortrait
                    job={v.speaker.job}
                    gender={v.speaker.gender}
                    className="!w-10 !h-10 !rounded-md"
                  />
                  <span
                    className={`absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full ring-2 ring-slate-950 ${SEVERITY_DOT[v.severity]}`}
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-bold truncate">{v.speaker.name}</span>
                    <span className="text-[10px] text-slate-300 shrink-0">
                      {JOBS_CONFIG[v.speaker.job].nameLao}
                    </span>
                  </div>
                  <p className="text-xs leading-snug text-white/95 mt-0.5">
                    “{v.message}”
                  </p>
                  {v.actionLabel && (
                    <span className="inline-block mt-1.5 text-[11px] font-semibold text-amber-300 underline decoration-amber-300/50">
                      → {v.actionLabel}
                    </span>
                  )}
                </div>
              </button>
            </li>
          ))
        )}
      </ul>
    </aside>
  );
};
