import React from 'react';
import { X } from 'lucide-react';
import {
  BUILDING_LIST,
  CAMPFIRE_BUILD_WOOD,
  isFounded,
  isVillageCenter,
} from '../../data/buildingsConfig';
import { useGameStore } from '../../store/useGameStore';
import { useUIStore } from '../../store/useUIStore';
import { costEntries } from '../../utils/cost';
import { BuildingThumb } from './BuildingThumb';

/** Right-hand list of everything that can be built right now. */
export const BuildPanel: React.FC = () => {
  const isBuildOpen = useUIStore((s) => s.isBuildOpen);
  const isQuestOpen = useUIStore((s) => s.isQuestOpen);
  const toggleBuild = useUIStore((s) => s.toggleBuild);
  const selectedBuildType = useUIStore((s) => s.selectedBuildType);
  const selectBuildType = useUIStore((s) => s.selectBuildType);
  const buildings = useGameStore((s) => s.buildings);
  const resources = useGameStore((s) => s.resources);

  // Before the village is founded the campfire is the only thing that can be built
  const founded = isFounded(buildings);
  const unplaced = !buildings.some(isVillageCenter);
  // While the first fire is being built there is nothing to choose
  if (!unplaced && (!founded || !isBuildOpen)) return null;
  // The campfire card shows by itself, so it makes way for the quest list
  // Out of the way while the player chooses a spot
  if (isQuestOpen || selectedBuildType) return null;

  const options = BUILDING_LIST.filter((b) =>
    founded ? b.type !== 'town_hall' && b.type !== 'campfire' : b.type === 'campfire'
  );

  return (
    <aside
      aria-label="ສ້າງ"
      className="fixed right-32 top-3 bottom-28 z-20 w-80 flex flex-col bg-slate-950/85 border border-white/15 rounded-xl shadow-2xl text-white"
    >
      <header className="flex items-center justify-between px-3 py-2 border-b-2 border-white/60">
        <span className="w-8" />
        <h2 className="text-lg font-light tracking-[0.3em]">ສ້າງ</h2>
        {founded ? (
          <button
            onClick={toggleBuild}
            aria-label="ປິດ"
            className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        ) : (
          <span className="w-8" />
        )}
      </header>

      <ul className="overflow-y-auto p-2 space-y-2">
        {options.map((b) => {
          const level = b.levels[0];
          // The campfire's wood is brought by the villagers after placing it
          const cost = costEntries(
            b.type === 'campfire' ? { wood: CAMPFIRE_BUILD_WOOD } : level.cost
          );
          const affordable =
            b.type === 'campfire' || cost.every((c) => resources[c.type] >= c.amount);
          const owned = buildings.filter((x) => x.type === b.type).length;
          const selected = selectedBuildType === b.type;

          return (
            <li key={b.type}>
              <button
                onClick={() => selectBuildType(selected ? null : b.type)}
                aria-pressed={selected}
                className={`w-full flex gap-3 p-2 rounded-lg text-left border transition cursor-pointer ${
                  selected
                    ? 'bg-white/25 border-white'
                    : 'bg-white/10 border-transparent hover:bg-white/20'
                }`}
              >
                <span className={`relative ${affordable ? '' : 'opacity-50'}`}>
                  <BuildingThumb type={b.type} />
                  {owned > 0 && (
                    <span
                      title={`ມີແລ້ວ ${owned}`}
                      className="absolute top-0 left-0 bg-slate-950 px-1.5 text-xs"
                    >
                      ×{owned}
                    </span>
                  )}
                </span>

                <span className="flex-1 min-w-0">
                  <span className="block text-base font-light">{b.nameLao}</span>
                  <span className="block text-xs">
                    {cost.length === 0 && <span className="text-emerald-300">ຟຣີ</span>}
                    {cost.map((c) => {
                      const missing = b.type === 'campfire' ? 0 : c.amount - resources[c.type];
                      return (
                        <span
                          key={c.type}
                          className={`mr-2 whitespace-nowrap ${
                            missing > 0 ? 'text-rose-300' : 'text-slate-200'
                          }`}
                        >
                          {c.name} {c.amount}
                          {missing > 0 && ` (ຂາດ ${Math.ceil(missing)})`}
                        </span>
                      );
                    })}
                  </span>
                  {b.type === 'campfire' && (
                    <span className="block text-xs text-amber-200">ຊາວບ້ານຈະໄປເກັບມາເອງ</span>
                  )}
                  <span className="block mt-1 text-xs text-slate-300 leading-relaxed">
                    {level.description}
                  </span>
                  <span className="block text-xs text-slate-400">
                    HP {level.maxHp} • {b.size[0]}×{b.size[1]}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </aside>
  );
};
