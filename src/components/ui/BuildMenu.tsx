import React from 'react';
import { RotateCw, X } from 'lucide-react';
import {
  BUILDINGS_CONFIG,
  CAMPFIRE_BUILD_WOOD,
  isFounded,
  isVillageCenter,
} from '../../data/buildingsConfig';
import { useUIStore } from '../../store/useUIStore';
import { useGameStore } from '../../store/useGameStore';
import { BuildPanel } from './BuildPanel';

/** Banners for the current placement or rally mode, plus the build panel. */
export const BuildMenu: React.FC = () => {
  const selectedBuildType = useUIStore((s) => s.selectedBuildType);
  const isSettingRallyPoint = useUIStore((s) => s.isSettingRallyPoint);
  const setSettingRallyPoint = useUIStore((s) => s.setSettingRallyPoint);
  const buildRotation = useUIStore((s) => s.buildRotation);
  const hoveredGridCell = useUIStore((s) => s.hoveredGridCell);
  const selectBuildType = useUIStore((s) => s.selectBuildType);
  const rotateBuildPreview = useUIStore((s) => s.rotateBuildPreview);
  const founded = useGameStore((s) => s.buildings.some(isVillageCenter));
  const lighting = useGameStore(
    (s) => s.buildings.some(isVillageCenter) && !isFounded(s.buildings)
  );
  const wood = useGameStore((s) => s.resources.wood);

  return (
    <>
      <div className="fixed bottom-32 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-2 pointer-events-none">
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

      {/* Active Placement Mode Banner */}
      {selectedBuildType && (
        <div className="pointer-events-auto flex items-center gap-3 bg-amber-950/90 border border-amber-500/70 text-amber-200 px-4 py-1.5 rounded-full shadow-lg text-xs">
          <span>
            ກຳລັງວາງໄຊຕ໌ກໍ່ສ້າງ: <strong>{BUILDINGS_CONFIG[selectedBuildType].nameLao}</strong>
            {hoveredGridCell && ` [Grid: ${hoveredGridCell[0]}, ${hoveredGridCell[1]}]`}
          </span>
          <button
            onClick={rotateBuildPreview}
            className="flex items-center gap-1 px-2 py-0.5 rounded bg-amber-800/80 hover:bg-amber-700 text-amber-100 cursor-pointer transition"
            title="ໝຸນອາຄານ (ປຸ່ມ R)"
          >
            <RotateCw className="w-3.5 h-3.5" />
            ໝຸນ ({buildRotation}°) [R]
          </button>
          <button
            onClick={() => selectBuildType(null)}
            className="flex items-center gap-1 px-2 py-0.5 rounded bg-red-900/80 hover:bg-red-800 text-red-100 cursor-pointer transition"
            title="ຍົກເລີກ (Esc)"
          >
            <X className="w-3.5 h-3.5" />
            ຍົກເລີກ [Esc]
          </button>
        </div>
      )}

      {lighting && (
        <div className="pointer-events-auto bg-orange-950/95 border border-orange-400/70 text-orange-100 px-4 py-2 rounded-full shadow-lg text-xs font-semibold">
          🔥 ຊາວບ້ານກຳລັງສ້າງກອງໄຟ (ໄມ້ {Math.min(wood, CAMPFIRE_BUILD_WOOD)}/{CAMPFIRE_BUILD_WOOD})
        </div>
      )}

      {!founded && (
        <div className="pointer-events-auto bg-orange-950/95 border border-orange-400/70 text-orange-100 px-4 py-2 rounded-full shadow-lg text-xs font-semibold">
          🔥 ເລີ່ມຕົ້ນ: ເລືອກ "ກອງໄຟ" ແລ້ວຄລິກວາງເທິງແຜນທີ່
        </div>
      )}
      </div>
      <BuildPanel />
    </>
  );
};
