import React from 'react';
import { X } from 'lucide-react';
import {
  CAMPFIRE_BUILD_WOOD,
  isFounded,
  isVillageCenter,
} from '../../data/buildingsConfig';
import { useUIStore } from '../../store/useUIStore';
import { useGameStore } from '../../store/useGameStore';
import { BuildPanel } from './BuildPanel';
import { PlacementBar } from './PlacementBar';
import { useMobileLayout } from '../../hooks/useMobile';

/** Banners for the current placement or rally mode, plus the build panel. */
export const BuildMenu: React.FC = () => {
  const isSettingRallyPoint = useUIStore((s) => s.isSettingRallyPoint);
  const rallySlot = useUIStore((s) => s.rallySlot);
  const setSettingRallyPoint = useUIStore((s) => s.setSettingRallyPoint);
  const roadBrush = useUIStore((s) => s.roadBrush);
  const setRoadBrush = useUIStore((s) => s.setRoadBrush);
  const placing = useUIStore((s) => s.selectedBuildType !== null);
  const founded = useGameStore((s) => s.buildings.some(isVillageCenter));
  const lighting = useGameStore(
    (s) => s.buildings.some(isVillageCenter) && !isFounded(s.buildings)
  );
  const wood = useGameStore(
    (s) => s.buildings.find((b) => b.type === 'campfire')?.delivered?.wood ?? 0
  );
  const { isCompact } = useMobileLayout();

  return (
    <>
      <div
        className="fixed left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-2 pointer-events-none w-max max-w-[94vw]"
        style={{
          bottom: isCompact
            ? 'calc(6.0rem + var(--safe-bottom))'
            : '8rem',
        }}
      >
      {/* Road Paint Mode Banner */}
      {roadBrush && (
        <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 sm:gap-3 bg-slate-950/92 border border-amber-400/70 text-amber-100 px-3 sm:px-4 py-1.5 rounded-2xl sm:rounded-full shadow-lg text-[11px] sm:text-xs text-center">
          <span>
            {roadBrush === 'dirt'
              ? '🛤️ ປູທາງດິນ (+25%) — ແຕະ ຫຼື ລາກເທິງພື້ນ'
              : roadBrush === 'stone'
              ? '🪨 ປູທາງຫີນ (+45% • 1 ຫີນ/ຊ່ອງ) — ແຕະ ຫຼື ລາກ'
              : '🧹 ລົບທາງຍ່າງ — ແຕະ ຫຼື ລາກເທິງທາງ'}
          </span>
          <button
            type="button"
            onClick={() => setRoadBrush(null)}
            className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-semibold cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
            ສຳເລັດ{isCompact ? '' : ' (Esc)'}
          </button>
        </div>
      )}

      {/* Rally Point Mode Banner */}
      {isSettingRallyPoint && (
        <div
          className={`pointer-events-auto flex flex-wrap items-center justify-center gap-2 sm:gap-3 px-3 sm:px-4 py-1.5 rounded-2xl sm:rounded-full shadow-lg text-[11px] sm:text-xs text-center border ${
            rallySlot === 'B'
              ? 'bg-sky-950/90 border-sky-400/70 text-sky-100'
              : 'bg-rose-950/90 border-rose-500/70 text-rose-200'
          }`}
        >
          <span>🚩 ແຕະເທິງແຜນທີ່ ເພື່ອກຳນົດຈຸດລວມພົນ ກອງ {rallySlot}</span>
          <button
            onClick={() => setSettingRallyPoint(false)}
            className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-white cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
            ຍົກເລີກ
          </button>
        </div>
      )}

      {lighting && (
        <div className="pointer-events-auto bg-orange-950/95 border border-orange-400/70 text-orange-100 px-3.5 py-1.5 sm:px-4 sm:py-2 rounded-full shadow-lg text-[11px] sm:text-xs font-semibold text-center">
          🔥 ຊາວບ້ານກຳລັງສ້າງກອງໄຟ (ໄມ້ {Math.min(wood, CAMPFIRE_BUILD_WOOD)}/{CAMPFIRE_BUILD_WOOD})
        </div>
      )}

      {!founded && !placing && (
        <div className="pointer-events-auto bg-orange-950/95 border border-orange-400/70 text-orange-100 px-3.5 py-1.5 sm:px-4 sm:py-2 rounded-full shadow-lg text-[11px] sm:text-xs font-semibold text-center">
          🔥 ເລີ່ມຕົ້ນ: ເລືອກ "ກອງໄຟ" ແລ້ວແຕະວາງເທິງແຜນທີ່
        </div>
      )}
      </div>
      <BuildPanel />
      <PlacementBar />
    </>
  );
};
