import React, { useMemo } from 'react';
import { Building2, Hammer, Heart, Users, X } from 'lucide-react';
import { BUILDINGS_CONFIG, isVillageCenter } from '../../data/buildingsConfig';
import { HOUSE_FIREWOOD_CAPACITY } from '../../data/firewood';
import { homeCapacity, residentsOf } from '../../data/housing';
import { workersAt, workplaceSlots } from '../../data/workplaces';
import { useGameStore } from '../../store/useGameStore';
import { useUIStore } from '../../store/useUIStore';
import { gridManager } from '../../engine/GridManager';
import { focusCameraAt } from '../../engine/gameFeel';
import { BuildingEntity } from '../../types/game.types';
import { BuildingThumb } from './BuildingThumb';
import { useDrawerClass } from './panelStyles';

function sortWeight(b: BuildingEntity): number {
  if (isVillageCenter(b)) return 0;
  if (!b.isConstructed) return 1;
  if (b.type === 'wall') return 4;
  if (b.type === 'house') return 3;
  return 2;
}

/** Quick-select list of all buildings in the village (especially handy at night when villagers crowd the campfire). */
export const BuildingsPanel: React.FC = () => {
  const isOpen = useUIStore((s) => s.isBuildingsPanelOpen);
  if (!isOpen) return null;
  return <BuildingsPanelContent />;
};

const BuildingsPanelContent: React.FC = () => {
  const toggle = useUIStore((s) => s.toggleBuildingsPanel);
  const selectBuilding = useUIStore((s) => s.selectBuilding);
  const buildings = useGameStore((s) => s.buildings);
  const villagers = useGameStore((s) => s.villagers);
  const drawerClass = useDrawerClass();

  const sorted = useMemo(
    () =>
      [...buildings].sort(
        (a, b) =>
          sortWeight(a) - sortWeight(b) ||
          BUILDINGS_CONFIG[a.type].nameLao.localeCompare(BUILDINGS_CONFIG[b.type].nameLao)
      ),
    [buildings]
  );

  return (
    <aside
      aria-label="ລາຍຊື່ອາຄານ"
      className={`${drawerClass} flex flex-col bg-slate-950/92 backdrop-blur-md border border-white/15 shadow-2xl text-slate-100 overflow-hidden`}
    >
      <header className="flex items-center justify-between px-3.5 py-2.5 border-b border-white/15 bg-black/40 shrink-0">
        <div className="flex items-center gap-2">
          <Building2 className="w-4 h-4 text-amber-300" />
          <h3 className="text-sm font-semibold">ອາຄານໃນໝູ່ບ້ານ ({buildings.length})</h3>
        </div>
        <button
          onClick={toggle}
          aria-label="ປິດ"
          className="w-10 h-10 flex items-center justify-center rounded-xl bg-white/8 hover:bg-white/15 active:scale-95 transition cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </header>

      <ul className="flex-1 overflow-y-auto p-2 space-y-1.5">
        {sorted.map((b) => {
          const cfg = BUILDINGS_CONFIG[b.type];
          const slots = b.isConstructed ? workplaceSlots(b) : [];
          const totalSlots = slots.reduce((sum, s) => sum + s.slots, 0);
          const filledSlots = slots.reduce(
            (sum, s) => sum + workersAt(villagers, b.id, s.job).length,
            0
          );
          const houseCap = b.isConstructed ? homeCapacity(b) : 0;
          const residents = houseCap > 0 ? residentsOf(villagers, b.id).length : 0;
          const damaged = b.isConstructed && b.hp < b.maxHp;

          return (
            <li key={b.id}>
              <button
                type="button"
                onClick={() => {
                  selectBuilding(b.id);
                  const [wx, wz] = gridManager.gridToWorldCenter(
                    b.gridX,
                    b.gridZ,
                    b.size[0],
                    b.size[1]
                  );
                  focusCameraAt(wx, wz);
                }}
                className="w-full flex items-center gap-2.5 p-1.5 rounded-lg bg-white/8 hover:bg-white/16 border border-white/10 hover:border-amber-300/60 transition text-left cursor-pointer"
              >
                <BuildingThumb type={b.type} level={b.level} className="!w-11 !h-11 rounded-md" />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-semibold truncate">{cfg.nameLao}</span>
                    {b.isConstructed && cfg.levels.length > 1 && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-200 font-bold shrink-0">
                        Lv.{b.level}
                      </span>
                    )}
                  </div>

                  <div className="mt-0.5 flex items-center gap-2 text-[11px] text-slate-300">
                    {!b.isConstructed ? (
                      <span className="inline-flex items-center gap-1 text-amber-300">
                        <Hammer className="w-3 h-3" />
                        {b.constructionPaused
                          ? 'ຢຸດຊົ່ວຄາວ'
                          : `ກຳລັງສ້າງ ${b.constructionProgress}%`}
                      </span>
                    ) : totalSlots > 0 ? (
                      <span
                        className={`inline-flex items-center gap-1 ${
                          filledSlots === 0 ? 'text-amber-300' : 'text-emerald-300'
                        }`}
                      >
                        <Users className="w-3 h-3" />
                        {filledSlots}/{totalSlots} ຄົນ
                      </span>
                    ) : houseCap > 0 ? (
                      <>
                        <span className="inline-flex items-center gap-1 text-sky-300">
                          <Users className="w-3 h-3" />
                          {residents}/{houseCap} ຜູ້ອາໄສ
                        </span>
                        {b.type === 'house' && (
                          <span
                            className={`inline-flex items-center gap-0.5 tabular-nums font-semibold ${
                              (b.firewoodStock ?? 0) <= 0 && !b.heatedTonight
                                ? 'text-rose-300'
                                : 'text-amber-300'
                            }`}
                          >
                            🪵 {b.firewoodStock ?? 0}/{HOUSE_FIREWOOD_CAPACITY}
                          </span>
                        )}
                      </>
                    ) : (
                      <span className="text-slate-400">ພ້ອມໃຊ້ງານ</span>
                    )}

                    {damaged && (
                      <span className="inline-flex items-center gap-0.5 text-rose-400 ml-auto">
                        <Heart className="w-3 h-3" />
                        {Math.round((b.hp / b.maxHp) * 100)}%
                      </span>
                    )}
                  </div>
                </div>
              </button>
            </li>
          );
        })}
      </ul>
    </aside>
  );
};
