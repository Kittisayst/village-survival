import React from 'react';
import { Users, X } from 'lucide-react';
import { JOB_LIST } from '../../data/jobsConfig';
import { useGameStore } from '../../store/useGameStore';
import { useUIStore } from '../../store/useUIStore';
import { populationCap } from '../../data/housing';

export const JobPanel: React.FC = () => {
  const isJobPanelOpen = useUIStore((s) => s.isJobPanelOpen);
  const toggleJobPanel = useUIStore((s) => s.toggleJobPanel);
  const showNotification = useUIStore((s) => s.showNotification);
  const selectVillager = useUIStore((s) => s.selectVillager);
  const selectedVillagerId = useUIStore((s) => s.selectedVillagerId);

  const villagers = useGameStore((s) => s.villagers);
  const buildings = useGameStore((s) => s.buildings);

  if (!isJobPanelOpen) return null;

  const maxPopulation = populationCap(buildings);

  const laborerCount = villagers.filter((v) => v.job === 'laborer').length;

  return (
    <aside className="fixed left-4 top-[var(--hud-top,5rem)] z-20 w-80 bg-slate-900/95 backdrop-blur-md border border-slate-700/80 rounded-2xl p-4 shadow-2xl text-slate-100 max-h-[calc(100vh-var(--hud-top,5rem)-9.5rem)] overflow-y-auto">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-800 pb-2.5 mb-3">
        <div className="flex items-center gap-2">
          <Users className="w-4 h-4 text-amber-400" />
          <h3 className="font-bold text-sm text-amber-300">
            ຊາວບ້ານ ({villagers.length}/{maxPopulation})
          </h3>
        </div>
        <button
          onClick={toggleJobPanel}
          aria-label="ປິດ"
            className="w-8 h-8 flex items-center justify-center shrink-0 rounded-lg text-slate-400 hover:bg-slate-800 hover:text-slate-200 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Available Laborers Pool Banner */}
      <div className="flex items-center justify-between bg-sky-950/60 border border-sky-500/40 px-3 py-2 rounded-xl mb-3 text-xs">
        <span className="text-sky-200 font-medium">ແຮງງານທົ່ວໄປ (Laborer):</span>
        <span className="font-bold text-sm text-sky-300">{laborerCount} ຄົນ</span>
      </div>

      {/* How many hold each job; jobs are given at buildings */}
      <div className="space-y-1">
        {JOB_LIST.filter((j) => j.job !== 'laborer').map((jobCfg) => {
          const count = villagers.filter((v) => v.job === jobCfg.job).length;
          if (count === 0) return null;
          return (
            <div
              key={jobCfg.job}
              className="flex items-center gap-2.5 bg-slate-800/75 border border-slate-700/60 px-3 py-1.5 rounded-xl text-xs"
            >
              <span
                className="w-3 h-3 rounded-full shrink-0"
                style={{ backgroundColor: jobCfg.color }}
              />
              <span className="flex-1">{jobCfg.nameLao}</span>
              <span className="font-bold text-amber-300 tabular-nums">{count}</span>
            </div>
          );
        })}
        <p className="text-xs text-slate-400">ກົດໃສ່ອາຄານ ແລ້ວເພີ່ມຄົນ ເພື່ອໃຫ້ອາຊີບ.</p>
      </div>

      {/* New people only come out of the forest */}
      <p className="mt-3 text-xs text-slate-400">
        🙋 ຄົນຈາກປ່າຈະມາຂໍຢູ່ນຳຕອນເຊົ້າ ເມື່ອມີອາຫານ ແລະ ທີ່ວ່າງ.
      </p>

      {/* Live Villager Roster List */}
      <div className="mt-3 pt-2.5 border-t border-slate-800">
        <div className="text-xs font-semibold text-slate-400 mb-1.5">
          ສະຖານະຊາວບ້ານປັດຈຸບັນ (ຄລິກເພື່ອເບິ່ງ):
        </div>
        <div className="space-y-1">
          {villagers.map((v) => {
            const jCfg = JOB_LIST.find((j) => j.job === v.job)!;
            const isSelected = selectedVillagerId === v.id;
            return (
              <button
                key={v.id}
                onClick={() => selectVillager(v.id)}
                className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-left text-xs transition cursor-pointer ${
                  isSelected
                    ? 'bg-amber-500/20 border border-amber-400/60'
                    : 'bg-slate-800/50 hover:bg-slate-800'
                }`}
              >
                <div className="flex items-center gap-1.5 truncate">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: jCfg.color }}
                  />
                  <span className="font-semibold text-slate-200">{v.name}</span>
                  <span className="text-xs text-slate-400">({jCfg.nameLao})</span>
                </div>
                <span className="text-xs text-emerald-300 truncate max-w-[115px]">
                  {v.statusText}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </aside>
  );
};
