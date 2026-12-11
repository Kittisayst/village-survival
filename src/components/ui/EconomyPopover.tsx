import React from 'react';
import { Flame, TrendingDown, TrendingUp, Wheat, X } from 'lucide-react';
import { useGameStore } from '../../store/useGameStore';
import { computeEconomyForecast } from '../../data/economyForecast';
import { getDifficultyConfig } from '../../data/difficulty';

interface EconomyPopoverProps {
  onClose: () => void;
}

/** Expandable daily Food & Firewood forecast panel triggered from HUD resource pills. */
export const EconomyPopover: React.FC<EconomyPopoverProps> = ({ onClose }) => {
  const resources = useGameStore((s) => s.resources);
  const villagers = useGameStore((s) => s.villagers);
  const buildings = useGameStore((s) => s.buildings);
  const season = useGameStore((s) => s.season);
  const day = useGameStore((s) => s.day);
  const activeNightEvent = useGameStore((s) => s.activeNightEvent);
  const difficulty = useGameStore((s) => s.difficulty);

  const f = computeEconomyForecast({
    resources,
    villagers,
    buildings,
    season,
    day,
    activeNightEvent,
    difficulty,
  });
  const diffCfg = getDifficultyConfig(difficulty);

  const fmtSigned = (n: number) => `${n >= 0 ? '+' : ''}${Number.isInteger(n) ? n : n.toFixed(1)}`;
  const runwayTone = (d: number) =>
    d < 1.5 ? 'text-rose-300' : d < 3.5 ? 'text-amber-300' : 'text-emerald-300';

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center sm:items-start sm:justify-end bg-slate-950/45 sm:bg-transparent p-3 sm:pt-16 sm:pr-5"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label="ພະຍາກອນເສດຖະກິດປະຈຳມື້"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xs sm:max-w-sm rounded-2xl bg-slate-950/94 backdrop-blur-md border border-white/15 shadow-2xl text-slate-100 p-3.5 sm:p-4 space-y-3"
      >
        <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2">
          <div>
            <h3 className="text-sm font-bold text-white">📊 ພະຍາກອນເສດຖະກິດປະຈຳມື້</h3>
            <p className="text-[11px] text-slate-400">
              {diffCfg.icon} ຄວາມຍາກ: {diffCfg.nameLao} • ຊາວບ້ານ {villagers.length} ຄົນ
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ປິດ"
            className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Food Card */}
        <div className="rounded-xl bg-white/[0.06] border border-white/10 p-2.5 space-y-1.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 font-bold text-amber-200">
              <Wheat className="w-4 h-4" /> ອາຫານ ({resources.food})
            </span>
            <span className={`font-extrabold tabular-nums ${runwayTone(f.foodRunwayDays)}`}>
              ຢູ່ໄດ້ ~{f.foodRunwayDays >= 10 ? '9+' : f.foodRunwayDays} ມື້
            </span>
          </div>
          <div className="grid grid-cols-3 gap-1.5 text-[11px] tabular-nums">
            <div className="rounded-lg bg-slate-900/80 px-2 py-1">
              <div className="text-slate-400">ຜະລິດ/ມື້</div>
              <div className="font-bold text-emerald-300">+{f.foodEstProd}</div>
            </div>
            <div className="rounded-lg bg-slate-900/80 px-2 py-1">
              <div className="text-slate-400">ກິນ/ມື້</div>
              <div className="font-bold text-rose-300">-{f.foodDailyBurn}</div>
            </div>
            <div className="rounded-lg bg-slate-900/80 px-2 py-1">
              <div className="text-slate-400">ສຸດທິ/ມື້</div>
              <div
                className={`font-bold inline-flex items-center gap-0.5 ${
                  f.foodNet >= 0 ? 'text-emerald-300' : 'text-rose-300'
                }`}
              >
                {f.foodNet >= 0 ? (
                  <TrendingUp className="w-3 h-3" />
                ) : (
                  <TrendingDown className="w-3 h-3" />
                )}
                {fmtSigned(f.foodNet)}
              </div>
            </div>
          </div>
        </div>

        {/* Firewood Card */}
        <div className="rounded-xl bg-white/[0.06] border border-white/10 p-2.5 space-y-1.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 font-bold text-orange-200">
              <Flame className="w-4 h-4" /> ຟືນ ({resources.firewood})
            </span>
            <span className={`font-extrabold tabular-nums ${runwayTone(f.firewoodRunwayNights)}`}>
              ຢູ່ໄດ້ ~{f.firewoodRunwayNights >= 10 ? '9+' : f.firewoodRunwayNights} ຄືນ
            </span>
          </div>
          <div className="grid grid-cols-3 gap-1.5 text-[11px] tabular-nums">
            <div className="rounded-lg bg-slate-900/80 px-2 py-1">
              <div className="text-slate-400">ຜະລິດ/ມື້</div>
              <div className="font-bold text-emerald-300">+{f.firewoodEstProd}</div>
            </div>
            <div className="rounded-lg bg-slate-900/80 px-2 py-1">
              <div className="text-slate-400">ເຜົາ/ຄືນ</div>
              <div className="font-bold text-rose-300">-{f.firewoodNightBurn}</div>
            </div>
            <div className="rounded-lg bg-slate-900/80 px-2 py-1">
              <div className="text-slate-400">ສຸດທິ</div>
              <div
                className={`font-bold inline-flex items-center gap-0.5 ${
                  f.firewoodNet >= 0 ? 'text-emerald-300' : 'text-rose-300'
                }`}
              >
                {f.firewoodNet >= 0 ? (
                  <TrendingUp className="w-3 h-3" />
                ) : (
                  <TrendingDown className="w-3 h-3" />
                )}
                {fmtSigned(f.firewoodNet)}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] text-slate-400 pt-0.5">
            <span>
              🔥 ກອງໄຟ -{f.campfireNightBurn} • 🏠 ເຮືອນ ({f.occupiedHouses}) -{f.housesNightBurn}
            </span>
            {f.coalBackupFirewood > 0 && (
              <span className="text-sky-300 font-semibold">
                +ຖ່ານຫີນສຳຮອງ {f.coalBackupFirewood}
              </span>
            )}
          </div>
        </div>

        {/* Smart Survival Tip */}
        <div
          className={`rounded-xl border px-3 py-2 text-[11px] leading-relaxed font-medium ${
            f.tipTone === 'danger'
              ? 'bg-rose-950/60 border-rose-500/50 text-rose-100'
              : f.tipTone === 'warn'
              ? 'bg-amber-950/55 border-amber-500/45 text-amber-100'
              : 'bg-emerald-950/45 border-emerald-500/40 text-emerald-100'
          }`}
        >
          {f.tipLao}
        </div>
      </div>
    </div>
  );
};
