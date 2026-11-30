import React from 'react';
import {
  Home,
  Pickaxe,
  ShieldAlert,
  RotateCw,
  X,
  Users,
  Flag,
  Swords,
} from 'lucide-react';
import {
  BUILDING_LIST,
  BUILDINGS_CONFIG,
  isVillageCenter,
} from '../../data/buildingsConfig';
import { useUIStore } from '../../store/useUIStore';
import { useGameStore } from '../../store/useGameStore';
import { BuildingCategory, BuildingConfig } from '../../types/game.types';

const CATEGORIES: { id: BuildingCategory; label: string; icon: React.ReactNode }[] = [
  { id: 'housing', label: 'ທີ່ຢູ່ອາໄສ & ສາງ', icon: <Home className="w-4 h-4" /> },
  { id: 'economy', label: 'ຊັບພະຍາກອນ & ອາຫານ', icon: <Pickaxe className="w-4 h-4" /> },
  { id: 'defense', label: 'ການປ້ອງກັນ & ທະຫານ', icon: <ShieldAlert className="w-4 h-4" /> },
];

export const BuildMenu: React.FC = () => {
  const activeBuildCategory = useUIStore((s) => s.activeBuildCategory);
  const selectedBuildType = useUIStore((s) => s.selectedBuildType);
  const isSettingRallyPoint = useUIStore((s) => s.isSettingRallyPoint);
  const setSettingRallyPoint = useUIStore((s) => s.setSettingRallyPoint);
  const buildRotation = useUIStore((s) => s.buildRotation);
  const hoveredGridCell = useUIStore((s) => s.hoveredGridCell);
  const isJobPanelOpen = useUIStore((s) => s.isJobPanelOpen);
  const setActiveBuildCategory = useUIStore((s) => s.setActiveBuildCategory);
  const selectBuildType = useUIStore((s) => s.selectBuildType);
  const rotateBuildPreview = useUIStore((s) => s.rotateBuildPreview);
  const toggleJobPanel = useUIStore((s) => s.toggleJobPanel);
  const showNotification = useUIStore((s) => s.showNotification);

  const canAfford = useGameStore((s) => s.canAfford);
  const buildings = useGameStore((s) => s.buildings);
  const villagers = useGameStore((s) => s.villagers);
  const rallyPoint = useGameStore((s) => s.rallyPoint);
  const setRallyPoint = useGameStore((s) => s.setRallyPoint);
  const spawnBanditWave = useGameStore((s) => s.spawnBanditWave);

  const founded = buildings.some(isVillageCenter);
  // Before the village is founded the campfire is the only thing that can be built
  const filteredBuildings = BUILDING_LIST.filter((b) =>
    founded
      ? b.category === activeBuildCategory && b.type !== 'town_hall' && b.type !== 'campfire'
      : b.type === 'campfire'
  );

  const formatCost = (b: BuildingConfig) => {
    const cost = b.levels[0].cost;
    const parts: string[] = [];
    if (cost.wood) parts.push(`🪵 ${cost.wood}`);
    if (cost.stone) parts.push(`🪨 ${cost.stone}`);
    if (cost.iron) parts.push(`⚔️ ${cost.iron}`);
    return parts.length > 0 ? parts.join('  ') : 'ຟຣີ';
  };

  return (
    <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-2.5 pointer-events-none">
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

      {!founded && (
        <div className="pointer-events-auto bg-orange-950/95 border border-orange-400/70 text-orange-100 px-4 py-2 rounded-full shadow-lg text-xs font-semibold">
          🔥 ເລີ່ມຕົ້ນ: ເລືອກ "ກອງໄຟ" ແລ້ວຄລິກວາງເທິງແຜນທີ່
        </div>
      )}

      {/* Building Cards Drawer */}
      {(activeBuildCategory || !founded) && (
        <div className="pointer-events-auto flex items-center gap-2.5 bg-slate-900/95 backdrop-blur-md border border-slate-700/80 p-3 rounded-2xl shadow-2xl">
          {filteredBuildings.map((b) => {
            const isSelected = selectedBuildType === b.type;
            const affordable = canAfford(b.levels[0].cost);
            const count = buildings.filter((existing) => existing.type === b.type).length;

            return (
              <button
                key={b.type}
                onClick={() => selectBuildType(isSelected ? null : b.type)}
                className={`group relative flex flex-col items-start p-3 rounded-xl border text-left transition w-44 cursor-pointer ${
                  isSelected
                    ? 'bg-amber-500/20 border-amber-400 shadow-md'
                    : affordable
                    ? 'bg-slate-800/80 border-slate-700 hover:border-slate-500 hover:bg-slate-800'
                    : 'bg-slate-900/60 border-slate-800 opacity-60'
                }`}
              >
                <div className="flex items-center justify-between w-full mb-1">
                  <span className="font-bold text-sm text-slate-100">{b.nameLao}</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-700 text-slate-300">
                    {b.size[0]}×{b.size[1]}
                  </span>
                </div>

                <p className="text-[11px] text-slate-400 line-clamp-2 mb-2 h-8">
                  {b.levels[0].description}
                </p>

                <div className="flex items-center justify-between w-full mt-auto pt-1.5 border-t border-slate-700/60 text-xs">
                  <span
                    className={
                      affordable ? 'text-amber-300 font-medium' : 'text-red-400 font-medium'
                    }
                  >
                    {formatCost(b)}
                  </span>
                  {count > 0 && (
                    <span className="text-[10px] text-slate-400">ມີແລ້ວ: {count}</span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Bottom Category Tabs, Rally Point & Raid Trigger */}
      {founded && (
      <div className="pointer-events-auto flex flex-wrap items-center gap-2 bg-slate-900/95 backdrop-blur-md border border-slate-700/80 px-3 py-2 rounded-2xl shadow-xl">
        <button
          onClick={toggleJobPanel}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition cursor-pointer border ${
            isJobPanelOpen
              ? 'bg-sky-600 text-white border-sky-400 shadow-sm'
              : 'bg-slate-800 text-sky-300 border-slate-700 hover:bg-slate-700'
          }`}
        >
          <Users className="w-4 h-4" />
          ອາຊີບ ({villagers.length})
        </button>

        <div className="h-5 w-px bg-slate-700 mx-0.5" />

        {CATEGORIES.map((cat) => {
          const active = activeBuildCategory === cat.id;
          return (
            <button
              key={cat.id}
              onClick={() => setActiveBuildCategory(cat.id)}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                active
                  ? 'bg-amber-500 text-slate-950 shadow-sm'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              {cat.icon}
              {cat.label}
            </button>
          );
        })}

        <div className="h-5 w-px bg-slate-700 mx-0.5" />

        {/* Rally Point Control (GDD 6.2) */}
        <button
          onClick={() => {
            if (rallyPoint && !isSettingRallyPoint) {
              setRallyPoint(null);
              showNotification('ຍົກເລີກຈຸດລວມພົນແລ້ວ (ທະຫານກັບສູ່ໂໝດລາດຕະເວນ)');
            } else {
              setSettingRallyPoint(!isSettingRallyPoint);
            }
          }}
          className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
            isSettingRallyPoint
              ? 'bg-rose-600 text-white border-rose-400'
              : rallyPoint
              ? 'bg-rose-950/80 text-rose-300 border-rose-600/70 hover:bg-rose-900'
              : 'bg-slate-800 text-slate-200 border-slate-700 hover:bg-slate-700'
          }`}
          title="ສັ່ງໃຫ້ທະຫານທຸກຄົນໄປລວມພົນດັກໜ້າສັດຕູ"
        >
          <Flag className="w-3.5 h-3.5 text-rose-400" />
          {rallyPoint ? 'ຍົກເລີກຈຸດລວມພົນ' : 'ຈຸດລວມພົນ (Rally)'}
        </button>

        {/* Manual Test Wave Button (development builds only) */}
        {import.meta.env.DEV && (
        <button
          onClick={() => {
            const dir = spawnBanditWave(3, false);
            showNotification(`🏴‍☠️ ເອີ້ນກຸ່ມໂຈນປ່າບຸກທົດສອບຈາກ ${dir}!`);
          }}
          className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-rose-900/60 hover:bg-rose-800 border border-rose-700/60 text-rose-200 transition cursor-pointer"
          title="ທົດສອບເອີ້ນ Wave ໂຈນປ່າບຸກໝູ່ບ້ານທັນທີ"
        >
          <Swords className="w-3.5 h-3.5" />
          ເອີ້ນໂຈນບຸກ
        </button>
        )}
      </div>
      )}
    </div>
  );
};
