import React, { useState } from 'react';
import { Compass, Sparkles, Swords, Zap } from 'lucide-react';
import { useGameStore } from '../../store/useGameStore';
import { resolveExpeditionChoice, siteById, teamPowerForStat } from '../../data/expeditions';
import { VillagerPortrait } from './VillagerPortrait';

/** Interactive event modal displayed when an expedition team arrives at its destination. */
export const ExpeditionModal: React.FC = () => {
  const activeExpedition = useGameStore((s) => s.activeExpedition);
  const villagers = useGameStore((s) => s.villagers);
  const setGameSpeed = useGameStore((s) => s.setGameSpeed);
  const [result, setResult] = useState<{
    outcome: 'triumph' | 'partial' | 'escape';
    summary: string;
  } | null>(null);

  if (!activeExpedition) {
    if (result) setResult(null);
    return null;
  }

  // Show modal while waiting for choice OR while displaying the just-resolved outcome
  if (activeExpedition.status !== 'event' && !result) return null;

  const site = siteById(activeExpedition.siteId);
  const crew = villagers.filter((v) => activeExpedition.crewIds.includes(v.id));

  const strTotal = teamPowerForStat(crew, 'str');
  const agiTotal = teamPowerForStat(crew, 'agi');
  const intTotal = teamPowerForStat(crew, 'int');

  const statLabel = (stat: 'str' | 'agi' | 'int') =>
    stat === 'str' ? '⚔️ ກຳລັງ (STR)' : stat === 'agi' ? '⚡ ວ່ອງໄວ (AGI)' : '✨ ປັນຍາ (INT)';

  const statPower = (stat: 'str' | 'agi' | 'int') =>
    stat === 'str' ? strTotal : stat === 'agi' ? agiTotal : intTotal;

  const handleChoose = (choiceId: string) => {
    const res = resolveExpeditionChoice(choiceId);
    if (res) setResult(res);
  };

  const handleContinue = () => {
    setResult(null);
    setGameSpeed(1);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="ເຫດການສຳຫຼວດທາງເຮືອ"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-3 sm:p-4"
    >
      <div className="w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-2xl bg-slate-900/95 border border-cyan-400/40 shadow-2xl text-slate-100 p-4 sm:p-5 space-y-4">
        {/* Header */}
        <div className="flex items-start gap-3 border-b border-white/15 pb-3">
          <div className="w-11 h-11 rounded-xl bg-cyan-500/20 border border-cyan-300/40 flex items-center justify-center text-2xl shrink-0">
            {site?.icon ?? <Compass className="w-6 h-6 text-cyan-300" />}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[11px] text-cyan-300 font-semibold uppercase tracking-wide">
              ⛵ ການສຳຫຼວດທາງເຮືອ — {activeExpedition.siteNameLao}
            </div>
            <h2 className="text-base sm:text-lg font-bold text-white leading-snug">
              {activeExpedition.eventTitle ?? activeExpedition.siteNameLao}
            </h2>
          </div>
        </div>

        {/* Crew strip + Team stat totals */}
        <div className="bg-slate-950/70 border border-white/10 rounded-xl p-2.5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-slate-300 font-semibold">ທີມສຳຫຼວດ ({crew.length} ຄົນ):</span>
            <div className="flex items-center gap-2.5 tabular-nums text-[11px] font-bold">
              <span className="inline-flex items-center gap-1 text-rose-300">
                <Swords className="w-3.5 h-3.5" /> {strTotal}
              </span>
              <span className="inline-flex items-center gap-1 text-amber-300">
                <Zap className="w-3.5 h-3.5" /> {agiTotal}
              </span>
              <span className="inline-flex items-center gap-1 text-sky-300">
                <Sparkles className="w-3.5 h-3.5" /> {intTotal}
              </span>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {crew.map((v) => (
              <div
                key={v.id}
                className="flex items-center gap-1.5 bg-slate-900/90 border border-white/15 rounded-lg px-2 py-1 text-xs"
              >
                <VillagerPortrait job={v.job} gender={v.gender} className="!w-6 !h-6 rounded" />
                <span className="font-medium text-white">{v.name}</span>
                <span className="text-[10px] text-amber-200">Lv.{v.level}</span>
              </div>
            ))}
          </div>
        </div>

        {result ? (
          /* Outcome Card */
          <div className="space-y-4">
            <div
              className={`rounded-xl border p-3.5 text-sm leading-relaxed ${
                result.outcome === 'triumph'
                  ? 'bg-emerald-950/70 border-emerald-400/60 text-emerald-100'
                  : result.outcome === 'partial'
                  ? 'bg-amber-950/70 border-amber-400/60 text-amber-100'
                  : 'bg-rose-950/70 border-rose-400/60 text-rose-100'
              }`}
            >
              {result.summary}
            </div>
            <p className="text-xs text-slate-300 text-center">
              ທີມສຳຫຼວດກຳລັງພາຍເຮືອກັບຄືນສູ່ທ່າເຮືອພ້ອມຂອງລາງວັນ...
            </p>
            <button
              type="button"
              onClick={handleContinue}
              className="w-full py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-sm cursor-pointer transition active:scale-98"
            >
              ⛵ ຕົກລົງ — ເດີນທາງກັບໝູ່ບ້ານ
            </button>
          </div>
        ) : (
          /* Interactive Choices */
          <div className="space-y-3">
            <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
              {activeExpedition.eventText}
            </p>
            <div className="space-y-2">
              {(activeExpedition.choices ?? []).map((choice) => {
                const power = statPower(choice.stat);
                const ratio = power / Math.max(1, choice.difficulty);
                const oddsBadge =
                  ratio >= 1.0
                    ? { label: '🟢 ໂອກາດສູງ', cls: 'text-emerald-300 bg-emerald-950/80 border-emerald-400/40' }
                    : ratio >= 0.78
                    ? { label: '🟡 ປານກາງ', cls: 'text-amber-300 bg-amber-950/80 border-amber-400/40' }
                    : { label: '🔴 ສ່ຽງສູງ', cls: 'text-rose-300 bg-rose-950/80 border-rose-400/40' };

                return (
                  <button
                    key={choice.id}
                    type="button"
                    onClick={() => handleChoose(choice.id)}
                    className="w-full text-left rounded-xl bg-slate-800/85 hover:bg-slate-700/90 border border-white/15 hover:border-cyan-400/60 p-3 transition cursor-pointer space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-xs sm:text-sm text-white">
                        {choice.labelLao}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold shrink-0 ${oddsBadge.cls}`}
                      >
                        {oddsBadge.label}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300">
                      <span>
                        {statLabel(choice.stat)}: <strong className="text-white">{power}</strong> / ຄວາມຍາກ{' '}
                        {choice.difficulty}
                      </span>
                      <span className="text-cyan-200">🎁 {choice.rewardHint}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
