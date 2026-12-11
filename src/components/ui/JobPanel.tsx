import React, { useMemo, useState } from 'react';
import {
  Flame,
  Heart,
  Sparkles,
  Swords,
  Users,
  Utensils,
  X,
  Zap,
} from 'lucide-react';
import { JOB_LIST, JOBS_CONFIG } from '../../data/jobsConfig';
import { veteranRankFor } from '../../data/villagerStats';
import { populationCap } from '../../data/housing';
import { useGameStore } from '../../store/useGameStore';
import { useUIStore } from '../../store/useUIStore';
import { focusCameraAt } from '../../engine/gameFeel';
import { JobType } from '../../types/game.types';
import { VillagerPortrait } from './VillagerPortrait';
import { useDrawerClass } from './panelStyles';

type SortKey = 'str' | 'int' | 'agi' | null;

function healthIconColor(pct: number): string {
  if (pct >= 60) return 'text-emerald-400 fill-emerald-400';
  if (pct >= 30) return 'text-amber-400 fill-amber-400';
  return 'text-rose-500 fill-rose-500';
}

function needIconColor(pct: number, lowColor = 'text-rose-500'): string {
  if (pct >= 60) return 'text-emerald-400';
  if (pct >= 30) return 'text-amber-400';
  return lowColor;
}

export const JobPanel: React.FC = () => {
  const isJobPanelOpen = useUIStore((s) => s.isJobPanelOpen);
  if (!isJobPanelOpen) return null;
  return <JobPanelContent />;
};

const JobPanelContent: React.FC = () => {
  const toggleJobPanel = useUIStore((s) => s.toggleJobPanel);
  const selectVillager = useUIStore((s) => s.selectVillager);

  const villagers = useGameStore((s) => s.villagers);
  const buildings = useGameStore((s) => s.buildings);
  const food = useGameStore((s) => s.resources.food);

  const [activeTab, setActiveTab] = useState<'all' | JobType>('all');
  const [sortBy, setSortBy] = useState<SortKey>(null);
  const drawerClass = useDrawerClass(true);

  const jobTabs = useMemo(() => {
    return JOB_LIST.map((cfg) => ({
      cfg,
      count: villagers.filter((v) => v.job === cfg.job).length,
    })).filter((entry) => entry.count > 0);
  }, [villagers]);

  // If the selected job tab no longer has any villagers, fall back to 'all'
  const effectiveTab =
    activeTab === 'all' || jobTabs.some((t) => t.cfg.job === activeTab) ? activeTab : 'all';

  const visibleVillagers = useMemo(() => {
    const base =
      effectiveTab === 'all'
        ? villagers
        : villagers.filter((v) => v.job === effectiveTab);
    if (!sortBy) return base;
    return [...base].sort((a, b) => b[sortBy] - a[sortBy] || b.level - a.level);
  }, [villagers, effectiveTab, sortBy]);

  const maxPopulation = populationCap(buildings);
  const headerTitle =
    effectiveTab === 'all' ? 'ຊາວບ້ານທັງໝົດ' : JOBS_CONFIG[effectiveTab].nameLao;

  const toggleSort = (key: Exclude<SortKey, null>) => {
    setSortBy((prev) => (prev === key ? null : key));
  };

  return (
    <aside
      aria-label="ລາຍຊື່ຊາວບ້ານ"
      className={`${drawerClass} flex bg-slate-950/92 backdrop-blur-md border border-white/15 shadow-2xl text-slate-100 overflow-hidden`}
    >
      {/* Left Vertical Job Tabs */}
      <nav
        aria-label="ກອງຕາມອາຊີບ"
        className="w-14 sm:w-16 shrink-0 border-r border-white/15 bg-black/50 flex flex-col items-center gap-2 p-1.5 sm:p-2 overflow-y-auto overflow-x-hidden"
      >
        {/* All Villagers Tab */}
        <button
          onClick={() => setActiveTab('all')}
          title={`ຊາວບ້ານທັງໝົດ (${villagers.length}/${maxPopulation})`}
          className={`relative w-12 h-12 rounded-md border flex items-center justify-center transition cursor-pointer shrink-0 ${
            effectiveTab === 'all'
              ? 'border-amber-300 bg-amber-500/20 text-amber-200 ring-1 ring-amber-300/60'
              : 'border-white/25 bg-slate-900/80 text-slate-300 hover:border-white/60 hover:text-white'
          }`}
        >
          <Users className="w-5 h-5" />
          <span className="absolute top-0 left-0 px-1 py-0.5 bg-slate-950/90 text-[10px] font-bold text-white leading-none tabular-nums rounded-br">
            {villagers.length}
          </span>
        </button>

        {/* Per-Job Tabs */}
        {jobTabs.map(({ cfg, count }) => {
          const active = effectiveTab === cfg.job;
          return (
            <button
              key={cfg.job}
              onClick={() => setActiveTab(cfg.job)}
              title={`${cfg.nameLao} (${count} ຄົນ)`}
              className={`relative w-12 h-12 rounded-md overflow-hidden border transition cursor-pointer shrink-0 ${
                active
                  ? 'border-amber-300 ring-1 ring-amber-300/70 opacity-100'
                  : 'border-white/25 opacity-75 hover:opacity-100 hover:border-white/60'
              }`}
            >
              <VillagerPortrait
                job={cfg.job}
                className="!w-full !h-full !border-0 !rounded-none"
              />
              <span className="absolute top-0 left-0 px-1 py-0.5 bg-slate-950/90 text-[10px] font-bold text-white leading-none tabular-nums rounded-br">
                {count}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Right Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Header */}
        <header className="flex items-center justify-between px-3 py-2.5 border-b border-white/20 shrink-0">
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-white truncate">
              {headerTitle}
              <span className="ml-1.5 text-xs font-normal text-slate-400 tabular-nums">
                {effectiveTab === 'all'
                  ? `(${villagers.length}/${maxPopulation})`
                  : `(${visibleVillagers.length} ຄົນ)`}
              </span>
            </h3>
          </div>
          <button
            onClick={toggleJobPanel}
            aria-label="ປິດ"
            className="w-10 h-10 flex items-center justify-center rounded-xl bg-white/8 text-slate-300 hover:bg-white/15 hover:text-white active:scale-95 transition cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        {/* Villager Cards List */}
        <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
          {visibleVillagers.map((v) => {
            const jCfg = JOBS_CONFIG[v.job];
            const hpPct = v.maxHp > 0 ? Math.round((v.hp / v.maxHp) * 100) : 0;
            const warmthPct = Math.round(v.warmth);
            const hungerPct = Math.round(v.hunger);

            return (
              <button
                key={v.id}
                onClick={() => {
                  selectVillager(v.id);
                  if (!v.onExpeditionId) {
                    focusCameraAt(v.x, v.z);
                  }
                }}
                className="w-full text-left bg-slate-900/85 hover:bg-slate-800/95 border border-white/15 hover:border-white/40 rounded-lg p-2 transition cursor-pointer flex gap-2.5"
              >
                {/* Portrait + Level Badge */}
                <div className="relative shrink-0">
                  <VillagerPortrait
                    job={v.job}
                    gender={v.gender}
                    className="!w-12 !h-12 border-white/30 rounded-sm"
                  />
                  <span className="absolute -bottom-1 -right-1 px-1 py-0.5 bg-slate-950 border border-white/50 rounded text-[9px] font-bold text-amber-200 leading-none tabular-nums">
                    Lv.{v.level}
                  </span>
                </div>

                {/* Card Details */}
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="font-bold text-xs text-white truncate flex items-center gap-1">
                      <span className="truncate">{v.name}</span>
                      {veteranRankFor(v) && (
                        <span title={veteranRankFor(v)!.titleLao}>{veteranRankFor(v)!.icon}</span>
                      )}
                      {v.illness === 'poison' && <span title="ຕິດພິດ">☠️</span>}
                      {v.illness === 'frostbite' && <span title="ໄຂ້ໜາວ">🥶</span>}
                      {v.onExpeditionId && <span title="ກຳລັງອອກສຳຫຼວດ">⛵</span>}
                    </span>
                    {effectiveTab === 'all' && (
                      <span className="text-[10px] text-slate-400 shrink-0">
                        {jCfg.nameLao}
                      </span>
                    )}
                  </div>

                  {/* 3 Color-Coded Status Icons */}
                  <div className="flex items-center gap-3">
                    <span
                      className="inline-flex items-center"
                      title={`ພະລັງຊີວິດ: ${Math.round(v.hp)}/${v.maxHp}`}
                    >
                      <Heart className={`w-3.5 h-3.5 ${healthIconColor(hpPct)}`} />
                    </span>
                    <span
                      className="inline-flex items-center"
                      title={`ຄວາມອົບອຸ່ນ: ${warmthPct}%`}
                    >
                      <Flame className={`w-3.5 h-3.5 ${needIconColor(warmthPct, 'text-sky-400')}`} />
                    </span>
                    <span
                      className="inline-flex items-center"
                      title={`ຄວາມອີ່ມ: ${hungerPct}%`}
                    >
                      <Utensils className={`w-3.5 h-3.5 ${needIconColor(hungerPct)}`} />
                    </span>
                  </div>

                  {/* Activity Text */}
                  <div
                    className="text-[11px] text-slate-300 truncate"
                    title={v.statusText}
                  >
                    {v.statusText}
                  </div>

                  {/* 3 RPG Stats */}
                  <div className="flex items-center gap-3 pt-0.5 text-[11px] font-semibold text-slate-200 tabular-nums">
                    <span
                      className={`inline-flex items-center gap-1 ${
                        sortBy === 'str' ? 'text-amber-300' : ''
                      }`}
                      title={`ກຳລັງ: ${v.str}`}
                    >
                      <Swords className="w-3 h-3 text-slate-400" />
                      {v.str}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 ${
                        sortBy === 'agi' ? 'text-amber-300' : ''
                      }`}
                      title={`ຄວາມວ່ອງໄວ: ${v.agi}`}
                    >
                      <Zap className="w-3 h-3 text-slate-400" />
                      {v.agi}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 ${
                        sortBy === 'int' ? 'text-amber-300' : ''
                      }`}
                      title={`ສະຕິປັນຍາ: ${v.int}`}
                    >
                      <Sparkles className="w-3 h-3 text-slate-400" />
                      {v.int}
                    </span>
                  </div>
                </div>
              </button>
            );
          })}

          <p className="pt-1 text-center text-[11px] text-slate-400 leading-relaxed">
            {villagers.length >= maxPopulation
              ? `🏠 ທີ່ພັກເຕັມ (${villagers.length}/${maxPopulation}) — ສ້າງ ຫຼື ອັບເກດເຮືອນພັກເພື່ອຮັບຄົນໃໝ່.`
              : food < villagers.length
              ? `🍲 ຕ້ອງມີອາຫານຢ່າງໜ້ອຍ ${villagers.length} ເພື່ອໃຫ້ຄົນໃໝ່ອອກຈາກປ່າມາ.`
              : `🙋 ມີທີ່ວ່າງ ${maxPopulation - villagers.length} ຄົນ — ຄົນຈາກປ່າຈະມາຂໍຢູ່ນຳ (06:00–16:00).`}
          </p>
        </div>

        {/* Bottom 3-Icon Sort Bar */}
        <footer className="border-t border-white/20 px-2.5 py-2 bg-black/45 flex items-center justify-around gap-1.5 shrink-0">
          <button
            onClick={() => toggleSort('str')}
            title="ຈັດລຽງຕາມ ກຳລັງ (ສູງ → ຕ່ຳ)"
            className={`flex-1 py-1.5 rounded-lg flex items-center justify-center gap-1.5 text-xs font-semibold transition cursor-pointer ${
              sortBy === 'str'
                ? 'bg-amber-500/20 text-amber-200 border border-amber-400/60'
                : 'text-slate-300 hover:bg-white/10 hover:text-white border border-transparent'
            }`}
          >
            <Swords className="w-4 h-4" />
            <span className="text-[11px]">ກຳລັງ</span>
          </button>

          <button
            onClick={() => toggleSort('int')}
            title="ຈັດລຽງຕາມ ສະຕິປັນຍາ (ສູງ → ຕ່ຳ)"
            className={`flex-1 py-1.5 rounded-lg flex items-center justify-center gap-1.5 text-xs font-semibold transition cursor-pointer ${
              sortBy === 'int'
                ? 'bg-amber-500/20 text-amber-200 border border-amber-400/60'
                : 'text-slate-300 hover:bg-white/10 hover:text-white border border-transparent'
            }`}
          >
            <Sparkles className="w-4 h-4" />
            <span className="text-[11px]">ສະຕິປັນຍາ</span>
          </button>

          <button
            onClick={() => toggleSort('agi')}
            title="ຈັດລຽງຕາມ ຄວາມວ່ອງໄວ (ສູງ → ຕ່ຳ)"
            className={`flex-1 py-1.5 rounded-lg flex items-center justify-center gap-1.5 text-xs font-semibold transition cursor-pointer ${
              sortBy === 'agi'
                ? 'bg-amber-500/20 text-amber-200 border border-amber-400/60'
                : 'text-slate-300 hover:bg-white/10 hover:text-white border border-transparent'
            }`}
          >
            <Zap className="w-4 h-4" />
            <span className="text-[11px]">ວ່ອງໄວ</span>
          </button>
        </footer>
      </div>
    </aside>
  );
};
