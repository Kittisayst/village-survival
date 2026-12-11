import React, { useState } from 'react';
import { Sparkles } from 'lucide-react';
import { useGameStore } from '../../store/useGameStore';
import { getVillageEventById, resolveVillageEventChoice } from '../../data/villageEvents';
import { RESOURCE_LABELS } from '../../utils/cost';
import { ResourceType } from '../../types/game.types';

/** Interactive dilemma modal for random village events (auto-pauses game while choosing). */
export const VillageEventModal: React.FC = () => {
  const activeEvent = useGameStore((s) => s.activeVillageEvent);
  const canAfford = useGameStore((s) => s.canAfford);
  const setGameSpeed = useGameStore((s) => s.setGameSpeed);
  const [result, setResult] = useState<{
    icon: string;
    title: string;
    tone: 'good' | 'mixed' | 'risk';
    summaryLao: string;
    resumeSpeed: 0 | 1 | 2;
  } | null>(null);

  if (!activeEvent && !result) return null;

  const def = activeEvent ? getVillageEventById(activeEvent.eventId) : undefined;
  if (!def && !result) return null;
  const snapshot = useGameStore.getState();

  const handleChoose = (choiceId: string) => {
    if (!def) return;
    const res = resolveVillageEventChoice(choiceId);
    if (res) {
      setResult({
        icon: def.icon,
        title: def.titleLao,
        ...res,
      });
    }
  };

  const handleContinue = () => {
    const resume = result?.resumeSpeed ?? 1;
    setResult(null);
    setGameSpeed(resume);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="ເຫດການໝູ່ບ້ານ"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-3 sm:p-4"
    >
      <div className="w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-2xl bg-slate-900/95 border border-amber-400/40 shadow-2xl text-slate-100 p-4 sm:p-5 space-y-4">
        {/* Header */}
        <div className="flex items-start gap-3 border-b border-white/15 pb-3">
          <div className="w-11 h-11 rounded-xl bg-amber-500/20 border border-amber-300/40 flex items-center justify-center text-2xl shrink-0">
            {result ? result.icon : def?.icon ?? <Sparkles className="w-6 h-6 text-amber-300" />}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[11px] text-amber-300 font-semibold uppercase tracking-wide">
              📜 ເຫດການໝູ່ບ້ານ
            </div>
            <h2 className="text-base sm:text-lg font-bold text-white leading-snug">
              {result ? result.title : def?.titleLao}
            </h2>
          </div>
        </div>

        {result ? (
          <div className="space-y-4">
            <div
              className={`rounded-xl border p-3.5 text-sm leading-relaxed ${
                result.tone === 'good'
                  ? 'bg-emerald-950/60 border-emerald-400/50 text-emerald-100'
                  : result.tone === 'risk'
                  ? 'bg-rose-950/60 border-rose-400/50 text-rose-100'
                  : 'bg-slate-800/80 border-white/20 text-slate-100'
              }`}
            >
              {result.summaryLao}
            </div>
            <button
              type="button"
              onClick={handleContinue}
              className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm transition cursor-pointer active:scale-[0.99]"
            >
              ດຳເນີນເກມຕໍ່
            </button>
          </div>
        ) : (
          def && (
            <>
              <p className="text-sm text-slate-200 leading-relaxed">{def.descriptionLao}</p>
              <div className="space-y-2">
                {def.choices.map((c) => {
                  const affordOk = !c.cost || canAfford(c.cost);
                  const customCheck = c.canChoose ? c.canChoose(snapshot) : { ok: true };
                  const enabled = affordOk && customCheck.ok;
                  const costLabel = c.cost
                    ? (Object.entries(c.cost) as Array<[ResourceType, number]>)
                        .map(([r, amt]) => `${RESOURCE_LABELS[r].icon}${amt} ${RESOURCE_LABELS[r].name}`)
                        .join(' + ')
                    : null;

                  return (
                    <button
                      key={c.id}
                      type="button"
                      disabled={!enabled}
                      onClick={() => handleChoose(c.id)}
                      className={`w-full text-left rounded-xl border p-3 transition space-y-1 ${
                        enabled
                          ? 'bg-white/[0.07] hover:bg-amber-500/15 border-white/15 hover:border-amber-400/60 cursor-pointer active:scale-[0.99]'
                          : 'bg-slate-950/60 border-white/5 opacity-55 cursor-not-allowed'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-sm text-white">{c.labelLao}</span>
                        {costLabel && (
                          <span
                            className={`text-[11px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${
                              affordOk
                                ? 'bg-amber-500/20 text-amber-200'
                                : 'bg-rose-500/20 text-rose-300'
                            }`}
                          >
                            {costLabel}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-300 leading-snug">
                        {!customCheck.ok && customCheck.reason
                          ? `⚠️ ${customCheck.reason}`
                          : !affordOk
                          ? `⚠️ ຊັບພະຍາກອນບໍ່ພໍ (${costLabel})`
                          : c.hintLao}
                      </p>
                    </button>
                  );
                })}
              </div>
            </>
          )
        )}
      </div>
    </div>
  );
};
