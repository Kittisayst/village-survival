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
import { MAPS } from '../../data/maps';
import { BuildingThumb } from './BuildingThumb';
import { useDrawerClass } from './panelStyles';
import { useMobileLayout } from '../../hooks/useMobile';

/** Right-hand list of everything that can be built right now. */
export const BuildPanel: React.FC = () => {
  const isBuildOpen = useUIStore((s) => s.isBuildOpen);
  const isQuestOpen = useUIStore((s) => s.isQuestOpen);
  const hasOtherDrawerOpen = useUIStore(
    (s) =>
      s.isQuestOpen ||
      s.isJobPanelOpen ||
      s.isBuildingsPanelOpen ||
      s.isVoicesOpen ||
      s.selectedBuildingId !== null ||
      s.selectedVillagerId !== null ||
      s.selectedEnemyId !== null ||
      s.selectedNatureId !== null
  );
  const toggleBuild = useUIStore((s) => s.toggleBuild);
  const selectedBuildType = useUIStore((s) => s.selectedBuildType);
  const selectBuildType = useUIStore((s) => s.selectBuildType);
  const roadBrush = useUIStore((s) => s.roadBrush);
  const setRoadBrush = useUIStore((s) => s.setRoadBrush);
  const buildings = useGameStore((s) => s.buildings);
  const stone = useGameStore((s) => s.resources.stone);
  const questsDone = useGameStore((s) => s.questsDone);
  const mapId = useGameStore((s) => s.mapId);
  const target = useUIStore((s) => s.guide?.target);
  const drawerClass = useDrawerClass();
  const { isLandscapeShort } = useMobileLayout();
  const hasQuarry = buildings.some((b) => b.type === 'quarry' && b.isConstructed);

  // Before the village is founded the campfire is the only thing that can be built
  const founded = isFounded(buildings);
  const unplaced = !buildings.some(isVillageCenter);
  // While the first fire is being built there is nothing to choose
  if (!unplaced && (!founded || !isBuildOpen)) return null;
  // The campfire card shows by itself, so it makes way for the quest list
  // Out of the way while the player opens another drawer or chooses a spot
  if (hasOtherDrawerOpen || isQuestOpen || selectedBuildType) return null;

  const hasInnerRiver = MAPS[mapId]?.hasInnerRiver ?? false;
  const buildable = BUILDING_LIST.filter((b) =>
    founded
      ? b.type !== 'town_hall' && b.type !== 'campfire' && (hasInnerRiver || b.type !== 'bridge')
      : b.type === 'campfire'
  );
  // Buildings open one quest at a time, with the one being asked for on top
  const wanted = founded ? currentQuest(questsDone, mapId)?.unlocks ?? [] : [];
  const owns = buildings.map((b) => b.type);
  const options = buildable
    .filter((b) => !founded || isUnlocked(b.type, questsDone, owns, mapId))
    .sort((a, b) => {
      const aScore = (wanted.includes(a.type) ? 2 : 0) + (a.type === 'bridge' ? 1 : 0);
      const bScore = (wanted.includes(b.type) ? 2 : 0) + (b.type === 'bridge' ? 1 : 0);
      return bScore - aScore;
    });
  const locked = buildable.length - options.length;

  return (
    <aside
      aria-label="ສ້າງ"
      className={`${drawerClass} flex flex-col bg-slate-950/90 backdrop-blur-md border border-white/15 shadow-2xl text-white overflow-hidden`}
    >
      <header className={`flex items-center justify-between px-3 border-b border-white/25 shrink-0 ${isLandscapeShort ? 'py-1.5' : 'py-2'}`}>
        <span className="w-10" />
        <h2 className={isLandscapeShort ? 'text-base font-medium tracking-normal' : 'text-lg font-medium tracking-normal'}>
          ສ້າງ
        </h2>
        {founded ? (
          <button
            onClick={toggleBuild}
            aria-label="ປິດ"
            className="w-10 h-10 flex items-center justify-center rounded-xl bg-white/8 hover:bg-white/15 active:scale-95 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        ) : (
          <span className="w-8" />
        )}
      </header>

      {founded && (
        <div className="px-2.5 py-2 border-b border-white/15 bg-black/30 space-y-1.5">
          <div className="text-[11px] font-semibold text-amber-200 flex items-center justify-between">
            <span>🛤️ ທາງຍ່າງ (ຄລິກ/ລາກເພື່ອປູ)</span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => setRoadBrush(roadBrush === 'dirt' ? null : 'dirt')}
              className={`min-h-11 px-2 py-2 rounded-xl border text-xs font-semibold transition active:scale-95 cursor-pointer ${
                roadBrush === 'dirt'
                  ? 'bg-amber-600 border-amber-300 text-white'
                  : 'bg-white/8 border-white/15 text-amber-100 hover:bg-white/15'
              }`}
            >
              <div>ທາງດິນ</div>
              <div className="text-[11px] text-amber-200/90 font-normal">ຟຣີ • +25%</div>
            </button>
            <button
              type="button"
              disabled={!hasQuarry}
              onClick={() => setRoadBrush(roadBrush === 'stone' ? null : 'stone')}
              title={hasQuarry ? `ປູທາງຫີນ (ມີຫີນ ${Math.floor(stone)})` : 'ຕ້ອງສ້າງໂຮງຂຸດຫີນກ່ອນ'}
              className={`min-h-11 px-2 py-2 rounded-xl border text-xs font-semibold transition active:scale-95 ${
                !hasQuarry
                  ? 'bg-white/5 border-transparent opacity-45 cursor-not-allowed'
                  : roadBrush === 'stone'
                  ? 'bg-slate-600 border-slate-200 text-white cursor-pointer'
                  : 'bg-white/8 border-white/15 text-slate-100 hover:bg-white/15 cursor-pointer'
              }`}
            >
              <div>ທາງຫີນ</div>
              <div className="text-[11px] text-slate-300 font-normal">
                {hasQuarry ? '1 ຫີນ • +45%' : 'ຕ້ອງມີໂຮງຫີນ'}
              </div>
            </button>
            <button
              type="button"
              onClick={() => setRoadBrush(roadBrush === 'erase' ? null : 'erase')}
              className={`min-h-11 px-2 py-2 rounded-xl border text-xs font-semibold transition active:scale-95 cursor-pointer ${
                roadBrush === 'erase'
                  ? 'bg-rose-600 border-rose-300 text-white'
                  : 'bg-white/8 border-white/15 text-rose-200 hover:bg-white/15'
              }`}
            >
              <div>ລົບທາງ</div>
              <div className="text-[11px] text-rose-200/80 font-normal">ລົບຊ່ອງ</div>
            </button>
          </div>
        </div>
      )}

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
