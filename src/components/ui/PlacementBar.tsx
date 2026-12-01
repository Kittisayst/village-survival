import React from 'react';
import { RotateCcw, RotateCw, X } from 'lucide-react';
import { BUILDINGS_CONFIG } from '../../data/buildingsConfig';
import { useGameStore } from '../../store/useGameStore';
import { useUIStore } from '../../store/useUIStore';
import { BuildingThumb } from './BuildingThumb';
import { confirmPlacement } from './confirmPlacement';

const round =
  'pointer-events-auto hud-ink w-14 h-14 flex items-center justify-center rounded-full text-white cursor-pointer hover:text-amber-200';

/** Shown while placing: the name on top, turn and confirm controls at the bottom. */
export const PlacementBar: React.FC = () => {
  const type = useUIStore((s) => s.selectedBuildType);
  const pinned = useUIStore((s) => s.pinnedCell);
  const rotation = useUIStore((s) => s.buildRotation);
  const rotate = useUIStore((s) => s.rotateBuildPreview);
  const selectBuildType = useUIStore((s) => s.selectBuildType);
  const canPlace = useGameStore((s) => s.canPlaceBuilding);
  const canAfford = useGameStore((s) => s.canAfford);
  useGameStore((s) => s.resources); // re-check as stock changes
  useGameStore((s) => s.gridVersion);

  if (!type) return null;
  const config = BUILDINGS_CONFIG[type];
  const valid =
    !!pinned &&
    canPlace(type, pinned[0], pinned[1], rotation) &&
    canAfford(config.levels[0].cost);

  return (
    <>
      <div className="fixed top-2 inset-x-0 z-30 flex flex-col items-center pointer-events-none">
        <h2 className="hud-ink text-2xl font-light tracking-wide text-white">{config.nameLao}</h2>
        <div className="w-full flex items-center gap-3 px-8">
          <span className="flex-1 border-t-2 border-white/70" />
          <button
            onClick={() => selectBuildType(null)}
            aria-label="ຍົກເລີກການວາງ (Esc)"
            title="ຍົກເລີກ (Esc)"
            className="pointer-events-auto relative w-11 h-11 flex items-center justify-center cursor-pointer text-white"
          >
            <span className="absolute inset-1.5 rotate-45 border-2 border-white bg-rose-800/90" />
            <X className="relative w-4 h-4" />
          </button>
          <span className="flex-1 border-t-2 border-white/70" />
        </div>
        <p className="hud-ink text-xs text-white">
          {!pinned
            ? 'ກົດເທິງແຜນທີ່ເພື່ອເລືອກບ່ອນ'
            : valid
            ? 'ກົດ "ວາງອາຄານ" ຫຼື ກົດບ່ອນເດີມອີກເທື່ອ'
            : 'ວາງບ່ອນນີ້ບໍ່ໄດ້ (ບໍ່ວ່າງ ຫຼື ຊັບພະຍາກອນບໍ່ພໍ)'}
        </p>
      </div>

      <div className="fixed bottom-2 left-1/2 -translate-x-1/2 z-30 flex items-center gap-4 pointer-events-none">
        <button className={round} onClick={() => rotate(-90)} aria-label="ໝຸນຊ້າຍ" title="ໝຸນຊ້າຍ">
          <RotateCcw className="w-9 h-9" />
        </button>
        <button
          onClick={confirmPlacement}
          disabled={!valid}
          className="pointer-events-auto hud-ink flex flex-col items-center text-white cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <BuildingThumb type={type} />
          <span className="text-sm">ວາງອາຄານ</span>
        </button>
        <button className={round} onClick={() => rotate(90)} aria-label="ໝຸນຂວາ (R)" title="ໝຸນຂວາ (R)">
          <RotateCw className="w-9 h-9" />
        </button>
      </div>
    </>
  );
};
