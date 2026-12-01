import React from 'react';
import { Users, Plus, Minus, UserPlus, X } from 'lucide-react';
import { JOB_LIST } from '../../data/jobsConfig';
import { useGameStore } from '../../store/useGameStore';
import { useUIStore } from '../../store/useUIStore';
import { BUILDINGS_CONFIG } from '../../data/buildingsConfig';

export const JobPanel: React.FC = () => {
  const isJobPanelOpen = useUIStore((s) => s.isJobPanelOpen);
  const toggleJobPanel = useUIStore((s) => s.toggleJobPanel);
  const showNotification = useUIStore((s) => s.showNotification);
  const selectVillager = useUIStore((s) => s.selectVillager);
  const selectedVillagerId = useUIStore((s) => s.selectedVillagerId);

  const villagers = useGameStore((s) => s.villagers);
  const buildings = useGameStore((s) => s.buildings);
  const changeJobCount = useGameStore((s) => s.changeJobCount);
  const recruitVillager = useGameStore((s) => s.recruitVillager);

  if (!isJobPanelOpen) return null;

  const maxPopulation = buildings.reduce((acc, b) => {
    if (!b.isConstructed) return acc;
    const cfg = BUILDINGS_CONFIG[b.type];
    const lvl = cfg.levels.find((l) => l.level === b.level);
    return acc + (lvl?.housingCapacity ?? 0);
  }, 0);

  const laborerCount = villagers.filter((v) => v.job === 'laborer').length;

  return (
    <aside className="fixed left-4 top-[var(--hud-top,5rem)] z-20 w-80 bg-slate-900/95 backdrop-blur-md border border-slate-700/80 rounded-2xl p-4 shadow-2xl text-slate-100 max-h-[calc(100vh-var(--hud-top,5rem)-9.5rem)] overflow-y-auto">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-800 pb-2.5 mb-3">
        <div className="flex items-center gap-2">
          <Users className="w-4 h-4 text-amber-400" />
          <h3 className="font-bold text-sm text-amber-300">
            ຈັດການອາຊີບຊາວບ້ານ ({villagers.length}/{maxPopulation})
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

      {/* Job Assignment Controls (+ / -) */}
      <div className="space-y-2">
        {JOB_LIST.filter((j) => !['laborer', 'hunter', 'guard'].includes(j.job)).map((jobCfg) => {
          const count = villagers.filter((v) => v.job === jobCfg.job).length;
          return (
            <div
              key={jobCfg.job}
              className="flex items-center justify-between bg-slate-800/75 border border-slate-700/60 px-3 py-2 rounded-xl"
              title={jobCfg.description}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className="w-3 h-3 rounded-full shrink-0 shadow-sm"
                  style={{ backgroundColor: jobCfg.color }}
                />
                <div className="truncate">
                  <div className="text-xs font-bold text-slate-100 truncate">
                    {jobCfg.nameLao}
                  </div>
                  <div className="text-xs text-slate-400 truncate">
                    {jobCfg.description}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0 ml-2">
                <button
                  onClick={() => {
                    const res = changeJobCount(jobCfg.job, -1);
                    if (!res.ok && res.reason) showNotification(res.reason);
                  }}
                  disabled={count <= 0}
                  aria-label={`ຫຼຸດ ${jobCfg.nameLao}`}
                  className={`w-8 h-8 flex items-center justify-center rounded-lg border transition cursor-pointer ${
                    count > 0
                      ? 'bg-slate-700 hover:bg-slate-600 border-slate-500 text-slate-100'
                      : 'bg-slate-900 border-slate-800 text-slate-600 cursor-not-allowed'
                  }`}
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>

                <span className="w-6 text-center font-bold text-xs text-amber-300">
                  {count}
                </span>

                <button
                  onClick={() => {
                    const res = changeJobCount(jobCfg.job, 1);
                    if (!res.ok && res.reason) showNotification(res.reason);
                  }}
                  disabled={laborerCount <= 0}
                  aria-label={`ເພີ່ມ ${jobCfg.nameLao}`}
                  className={`w-8 h-8 flex items-center justify-center rounded-lg border transition cursor-pointer ${
                    laborerCount > 0
                      ? 'bg-emerald-600/80 hover:bg-emerald-500 border-emerald-400/60 text-white'
                      : 'bg-slate-900 border-slate-800 text-slate-600 cursor-not-allowed'
                  }`}
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Recruit New Villager Button */}
      <button
        onClick={() => {
          const res = recruitVillager();
          if (res.ok) {
            showNotification('ຮັບຊາວບ້ານໃໝ່ເຂົ້າໝູ່ບ້ານ +1 ຄົນ!');
          } else if (res.reason) {
            showNotification(res.reason);
          }
        }}
        className="mt-3 w-full py-2 px-3 rounded-xl font-semibold text-xs flex items-center justify-center gap-2 bg-amber-600 hover:bg-amber-500 text-white shadow-md transition cursor-pointer"
      >
        <UserPlus className="w-4 h-4" />
        ຮັບຊາວບ້ານໃໝ່ (🌾 ອາຫານ 30)
      </button>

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
