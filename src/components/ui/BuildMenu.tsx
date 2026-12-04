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

/** Banners for the current placement or rally mode, plus the build panel. */
export const BuildMenu: React.FC = () => {
  const isSettingRallyPoint = useUIStore((s) => s.isSettingRallyPoint);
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

  return (
    <>
      <div className="fixed bottom-32 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-2 pointer-events-none">
      {/* Road Paint Mode Banner */}
      {roadBrush && (
        <div className="pointer-events-auto flex items-center gap-3 bg-slate-950/92 border border-amber-400/70 text-amber-100 px-4 py-1.5 rounded-full shadow-lg text-xs">
          <span>
            {roadBrush === 'dirt'
              ? '🛤️ ກຳລັງປູທາງດິນ (+25% ຄວາມໄວ) — ຄລິກ ຫຼື ກົດຄ້າງລາກເທິງພື້ນ'
              : roadBrush === 'stone'
              ? '🪨 ກຳລັງປູທາງຫີນ (+45% ຄວາມໄວ • 1 ຫີນ/ຊ່ອງ) — ຄລິກ ຫຼື ລາກ'
              : '🧹 ໂໝດລົບທາງຍ່າງ — ຄລິກ ຫຼື ລາກເທິງທາງທີ່ຕ້ອງການລົບ'}
          </span>
          <button
            type="button"
            onClick={() => setRoadBrush(null)}
            className="flex items-center gap-1 px-2.5 py-0.5 rounded bg-amber-600 hover:bg-amber-500 text-white font-semibold cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            ສຳເລັດ (Esc)
          </button>
        </div>
      )}

      {/* Rally Point Mode Banner */}
      {isSettingRallyPoint && (
        <div className="pointer-events-auto flex items-center gap-3 bg-rose-950/90 border border-rose-500/70 text-rose-200 px-4 py-1.5 rounded-full shadow-lg text-xs">
          <span>🚩 ຄລິກໃສ່ພື້ນທີ່ເທິງແຜນທີ່ ເພື່ອກຳນົດຈຸດລວມພົນທະຫານ (Rally Point)</span>
          <button
            onClick={() => setSettingRallyPoint(false)}
            className="flex items-center gap-1 px-2 py-0.5 rounded bg-rose-800 hover:bg-rose-700 text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            ຍົກເລີກ
          </button>
        </div>
      )}

      {lighting && (
        <div className="pointer-events-auto bg-orange-950/95 border border-orange-400/70 text-orange-100 px-4 py-2 rounded-full shadow-lg text-xs font-semibold">
          🔥 ຊາວບ້ານກຳລັງສ້າງກອງໄຟ (ໄມ້ {Math.min(wood, CAMPFIRE_BUILD_WOOD)}/{CAMPFIRE_BUILD_WOOD})
        </div>
      )}

      {!founded && !placing && (
        <div className="pointer-events-auto bg-orange-950/95 border border-orange-400/70 text-orange-100 px-4 py-2 rounded-full shadow-lg text-xs font-semibold">
          🔥 ເລີ່ມຕົ້ນ: ເລືອກ "ກອງໄຟ" ແລ້ວຄລິກວາງເທິງແຜນທີ່
        </div>
      )}
      </div>
      <BuildPanel />
      <PlacementBar />
    </>
  );
};
