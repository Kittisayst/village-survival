import React from 'react';
import { X } from 'lucide-react';
import {
  BUILDING_LIST,
  isFounded,
  isVillageCenter,
  missingBuildings,
} from '../../data/buildingsConfig';
import { useGameStore } from '../../store/useGameStore';
import { useUIStore } from '../../store/useUIStore';
import { costEntries } from '../../utils/cost';
import { materialsFor } from '../../data/construction';
import { currentQuest, isUnlocked } from '../../data/quests';
import { BuildingThumb } from './BuildingThumb';

/** Right-hand list of everything that can be built right now. */
export const BuildPanel: React.FC = () => {
  const isBuildOpen = useUIStore((s) => s.isBuildOpen);
  const isQuestOpen = useUIStore((s) => s.isQuestOpen);
  const toggleBuild = useUIStore((s) => s.toggleBuild);
  const selectedBuildType = useUIStore((s) => s.selectedBuildType);
  const selectBuildType = useUIStore((s) => s.selectBuildType);
  const buildings = useGameStore((s) => s.buildings);
  const questsDone = useGameStore((s) => s.questsDone);
  const target = useUIStore((s) => s.guide?.target);

  // Before the village is founded the campfire is the only thing that can be built
  const founded = isFounded(buildings);
  const unplaced = !buildings.some(isVillageCenter);
  // While the first fire is being built there is nothing to choose
  if (!unplaced && (!founded || !isBuildOpen)) return null;
  // The campfire card shows by itself, so it makes way for the quest list
  // Out of the way while the player chooses a spot
  if (isQuestOpen || selectedBuildType) return null;

  const buildable = BUILDING_LIST.filter((b) =>
    founded ? b.type !== 'town_hall' && b.type !== 'campfire' : b.type === 'campfire'
  );
  // Buildings open one quest at a time, with the one being asked for on top
  const wanted = founded ? currentQuest(questsDone)?.unlocks ?? [] : [];
  const owns = buildings.map((b) => b.type);
  const options = buildable
    .filter((b) => !founded || isUnlocked(b.type, questsDone, owns))
    .sort((a, b) => Number(wanted.includes(b.type)) - Number(wanted.includes(a.type)));
  const locked = buildable.length - options.length;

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
          const cost = costEntries(materialsFor(b.type));
          const owned = buildings.filter((x) => x.type === b.type).length;
          const atCap = b.maxCount !== undefined && owned >= b.maxCount;
          const selected = selectedBuildType === b.type;
          const reqs = b.requiresBuildings ?? (b.requiresBuilding ? [b.requiresBuilding] : []);
          const missingList = missingBuildings(reqs, buildings);
          const blocked = atCap || missingList.length > 0;

          return (
            <li key={b.type}>
              <button
                onClick={() => !blocked && selectBuildType(selected ? null : b.type)}
                disabled={blocked}
                aria-pressed={selected}
                className={`w-full flex gap-3 p-2 rounded-lg text-left border transition ${
                  blocked
                    ? 'bg-white/5 border-transparent opacity-50 cursor-not-allowed'
                    : `cursor-pointer ${target === `card:${b.type}` ? 'guide-glow ' : ''}${
                        selected
                          ? 'bg-white/25 border-white'
                          : 'bg-white/10 border-transparent hover:bg-white/20'
                      }`
                }`}
              >
                <span className="relative">
                  <BuildingThumb type={b.type} />
                  {(owned > 0 || b.maxCount !== undefined) && (
                    <span
                      title={b.maxCount ? `ມີແລ້ວ ${owned}/${b.maxCount}` : `ມີແລ້ວ ${owned}`}
                      className={`absolute top-0 left-0 px-1.5 text-xs tabular-nums ${
                        atCap ? 'bg-amber-500 text-slate-950 font-bold' : 'bg-slate-950 text-white'
                      }`}
                    >
                      {b.maxCount ? `${owned}/${b.maxCount}` : `×${owned}`}
                    </span>
                  )}
                </span>

                <span className="flex-1 min-w-0">
                  <span className="block text-base font-light">{b.nameLao}</span>
                  {wanted.includes(b.type) && !atCap && (
                    <span className="inline-block px-1.5 rounded bg-amber-400 text-slate-900 text-xs font-semibold">
                      ພາລະກິດຕອນນີ້
                    </span>
                  )}
                  <span className="block text-xs">
                    {cost.map((c) => (
                      <span key={c.type} className="mr-2 whitespace-nowrap text-slate-200">
                        {c.name} {c.amount}
                      </span>
                    ))}
                  </span>
                  <span className="block text-xs text-amber-200">
                    {atCap
                      ? `✅ ສ້າງຄົບຈຳນວນສູງສຸດແລ້ວ (${owned}/${b.maxCount})`
                      : missingList.length > 0
                      ? `🔒 ຕ້ອງສ້າງ ${missingList.join(' + ')} ກ່ອນ`
                      : 'ຊາວບ້ານຈະຂົນມາສ້າງ'}
                  </span>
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
        {locked > 0 && (
          <li className="text-center text-xs text-slate-400 py-2">
            ອີກ {locked} ອາຄານ ຈະເປີດຕາມພາລະກິດ
          </li>
        )}
      </ul>
    </aside>
  );
};
