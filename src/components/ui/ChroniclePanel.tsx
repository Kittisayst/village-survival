import React from 'react';
import { BookOpen, X } from 'lucide-react';
import { useGameStore } from '../../store/useGameStore';
import { useUIStore } from '../../store/useUIStore';
import { useDrawerClass } from './panelStyles';

/** Village Chronicle drawer — records every historic milestone, boss kill, expedition & relic. */
export const ChroniclePanel: React.FC = () => {
  const isChronicleOpen = useUIStore((s) => s.isChronicleOpen);
  const toggleChronicle = useUIStore((s) => s.toggleChronicle);
  const chronicle = useGameStore((s) => s.chronicle);
  const relics = useGameStore((s) => s.relics);
  const altarCharged = useGameStore((s) => s.altarCharged);
  const bossDefeated = useGameStore((s) => s.bossDefeated);
  const enemiesKilled = useGameStore((s) => s.enemiesKilled);
  const year = useGameStore((s) => s.year);
  const day = useGameStore((s) => s.day);
  const drawerClass = useDrawerClass();

  if (!isChronicleOpen) return null;

  const entries = [...chronicle].reverse();

  return (
    <aside
      aria-label="ປຶ້ມບັນທຶກໝູ່ບ້ານ"
      className={`${drawerClass} flex flex-col bg-slate-950/92 backdrop-blur-md border border-white/15 shadow-2xl text-slate-100 overflow-hidden`}
    >
      <header className="flex items-center justify-between px-3.5 py-3 border-b border-white/15 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <BookOpen className="w-5 h-5 text-amber-300 shrink-0" />
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-white truncate">📜 ປຶ້ມບັນທຶກໝູ່ບ້ານ</h3>
            <p className="text-[11px] text-slate-400">
              ປີ {year} • ມື້ {day} • ກຳຈັດສັດຕູ {enemiesKilled} ໂຕ
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={toggleChronicle}
          aria-label="ປິດ"
          className="w-10 h-10 flex items-center justify-center rounded-xl bg-white/8 text-slate-300 hover:bg-white/15 hover:text-white cursor-pointer shrink-0"
        >
          <X className="w-5 h-5" />
        </button>
      </header>

      {/* Dual-Path Victory & Relics summary */}
      <div className="px-3.5 py-2.5 border-b border-white/10 bg-amber-950/30 space-y-1.5 text-xs shrink-0">
        <div className="flex items-center justify-between font-semibold">
          <span className="text-amber-200">💎 ຫີນສັກສິດບູຮານ (Relics)</span>
          <span className="text-cyan-300 tabular-nums">
            {altarCharged ? 'ບັນຈຸຄົບ 3/3 ແລ້ວ ✓' : `${relics} / 3`}
          </span>
        </div>
        <p className="text-[11px] text-slate-300 leading-relaxed">
          {bossDefeated && altarCharged
            ? '👑 ຄວ້າໄຊຊະນະແຫ່ງທາດສັກສິດແລ້ວ!'
            : altarCharged
            ? '⛩️ ທາດສັກສິດພ້ອມແລ້ວ! ກົດທີ່ທາດເພື່ອທ້າທາຍບອສສຸດທ້າຍ'
            : 'ຫາ 💎 ຫີນສັກສິດ 3 ກ້ອນ ຈາກການອອກສຳຫຼວດທາງເຮືອ, ຄືນຈັນສີເລືອດ ຫຼື ມິນິບອສ ແລ້ວນຳໄປບັນຈຸໃນ ⛩️ ທາດສັກສິດບູຮານ.'}
        </p>
      </div>

      {/* Chronicle Timeline */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {entries.length === 0 ? (
          <p className="text-xs text-slate-400 text-center py-6">ຍັງບໍ່ມີບັນທຶກປະຫວັດສາດ.</p>
        ) : (
          entries.map((entry) => (
            <div
              key={entry.id}
              className="rounded-xl bg-slate-900/80 border border-white/10 p-2.5 flex items-start gap-2.5 text-xs"
            >
              <span className="text-base leading-none shrink-0 mt-0.5">{entry.icon}</span>
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="text-[10px] font-semibold text-amber-300/90 tabular-nums">
                  ປີ {entry.year} • ມື້ {entry.day}
                </div>
                <p className="text-slate-200 leading-relaxed">{entry.text}</p>
              </div>
            </div>
          ))
        )}
      </div>
    </aside>
  );
};
