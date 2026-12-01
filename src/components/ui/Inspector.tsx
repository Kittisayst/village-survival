import { HAUL_LOAD } from '../../data/construction';
import { RESOURCE_LABELS } from '../../utils/cost';
import React from 'react';
import {
  X,
  Heart,
  Target,
  Briefcase,
  Package,
} from 'lucide-react';
import { useUIStore } from '../../store/useUIStore';
import { useGameStore } from '../../store/useGameStore';
import { JOB_LIST, JOBS_CONFIG } from '../../data/jobsConfig';
import { BuildingPanel } from './BuildingPanel';

export const Inspector: React.FC = () => {
  const selectedBuildingId = useUIStore((s) => s.selectedBuildingId);
  const selectedNatureId = useUIStore((s) => s.selectedNatureId);
  const selectedVillagerId = useUIStore((s) => s.selectedVillagerId);
  const selectedEnemyId = useUIStore((s) => s.selectedEnemyId);
  const selectNature = useUIStore((s) => s.selectNature);
  const selectVillager = useUIStore((s) => s.selectVillager);
  const selectEnemy = useUIStore((s) => s.selectEnemy);
  const showNotification = useUIStore((s) => s.showNotification);

  const buildings = useGameStore((s) => s.buildings);
  const natureNodes = useGameStore((s) => s.natureNodes);
  const villagers = useGameStore((s) => s.villagers);
  const enemies = useGameStore((s) => s.enemies);
  const priorityNatureIds = useGameStore((s) => s.priorityNatureIds);
  const markNaturePriority = useGameStore((s) => s.markNaturePriority);
  const setVillagerJob = useGameStore((s) => s.setVillagerJob);

  const building = buildings.find((b) => b.id === selectedBuildingId);
  const natureNode = natureNodes.find((n) => n.id === selectedNatureId);
  const villager = villagers.find((v) => v.id === selectedVillagerId);
  const enemy = enemies.find((e) => e.id === selectedEnemyId);

  if (!building && !natureNode && !villager && !enemy) return null;

  // 1. Building: workers, output and upgrades
  if (building) return <BuildingPanel key={building.id} building={building} />;

  // 2. Villager Inspector
  if (villager) {
    const jobCfg = JOBS_CONFIG[villager.job];

    return (
      <aside className="fixed right-32 top-[var(--hud-top,5rem)] max-h-[calc(100vh-var(--hud-top,5rem)-9.5rem)] overflow-y-auto z-20 w-80 bg-slate-900/95 backdrop-blur-md border border-slate-700/80 rounded-2xl p-4 shadow-2xl text-slate-100">
        <div className="flex items-start justify-between border-b border-slate-800 pb-3 mb-3">
          <div>
            <div className="flex items-center gap-2">
              <span
                className="w-3 h-3 rounded-full"
                style={{ backgroundColor: jobCfg.color }}
              />
              <h3 className="font-bold text-base text-amber-300">{villager.name}</h3>
            </div>
            <p className="text-xs text-slate-400">
              {jobCfg.nameLao} ({jobCfg.nameEn})
            </p>
          </div>
          <button
            onClick={() => selectVillager(null)}
            aria-label="ປິດ"
            className="w-8 h-8 flex items-center justify-center shrink-0 rounded-lg text-slate-400 hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2 text-xs mb-4">
          <div className="flex items-center justify-between bg-slate-800/70 px-3 py-2 rounded-xl">
            <span className="text-slate-300">ສະຖານະ AI (FSM):</span>
            <span className="font-semibold text-emerald-300">{villager.statusText}</span>
          </div>

          <div className="flex items-center justify-between bg-slate-800/70 px-3 py-2 rounded-xl">
            <span className="flex items-center gap-1.5 text-slate-300">
              <Heart className="w-3.5 h-3.5 text-rose-400" />
              ພະລັງຊີວິດ (HP):
            </span>
            <span className="font-bold text-emerald-400">
              {Math.round(villager.hp)} / {villager.maxHp}
            </span>
          </div>

          {/* Hunger Bar */}
          <div className="bg-slate-800/70 px-3 py-2 rounded-xl space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-slate-300">🍲 ຄວາມອີ່ມ (Hunger):</span>
              <span
                className={`font-bold ${
                  villager.hunger < 30 ? 'text-rose-400' : 'text-lime-300'
                }`}
              >
                {Math.round(villager.hunger)}%
              </span>
            </div>
            <div className="w-full h-1.5 bg-slate-950 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${
                  villager.hunger < 30 ? 'bg-rose-500' : 'bg-lime-400'
                }`}
                style={{ width: `${Math.round(villager.hunger)}%` }}
              />
            </div>
          </div>

          {/* Warmth Bar */}
          <div className="bg-slate-800/70 px-3 py-2 rounded-xl space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-slate-300">🔥 ຄວາມອົບອຸ່ນ (Warmth):</span>
              <span
                className={`font-bold ${
                  villager.warmth < 30 ? 'text-sky-400' : 'text-orange-300'
                }`}
              >
                {Math.round(villager.warmth)}%
              </span>
            </div>
            <div className="w-full h-1.5 bg-slate-950 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${
                  villager.warmth < 30 ? 'bg-sky-400' : 'bg-orange-400'
                }`}
                style={{ width: `${Math.round(villager.warmth)}%` }}
              />
            </div>
          </div>

          {villager.carryingAmount > 0 && (
            <div className="flex items-center justify-between bg-amber-950/60 border border-amber-500/40 px-3 py-2 rounded-xl">
              <span className="flex items-center gap-1.5 text-amber-200">
                <Package className="w-3.5 h-3.5 text-amber-400" />
                ກຳລັງແບກຊັບພະຍາກອນ:
              </span>
              <span className="font-bold text-amber-300">
                +{villager.carryingAmount} ({villager.carryingResource})
              </span>
            </div>
          )}

          {(villager.pouchAmount ?? 0) > 0 && villager.pouchResource && (
            <div className="flex items-center justify-between bg-sky-950/60 border border-sky-500/40 px-3 py-2 rounded-xl">
              <span className="flex items-center gap-1.5 text-sky-200">
                <Package className="w-3.5 h-3.5 text-sky-400" />
                ຖົງຕິດຕົວ (ໄປໄຊຕ໌ກໍ່ສ້າງ):
              </span>
              <span className="font-bold text-sky-300 tabular-nums">
                {RESOURCE_LABELS[villager.pouchResource].name} {villager.pouchAmount} / {HAUL_LOAD}
              </span>
            </div>
          )}
        </div>

        {/* Direct Job Switcher */}
        <div className="border-t border-slate-800 pt-3">
          <div className="flex items-center gap-1.5 text-xs text-slate-300 font-semibold mb-2">
            <Briefcase className="w-3.5 h-3.5 text-amber-400" />
            ປ່ຽນອາຊີບໃຫ້ຊາວບ້ານຄົນນີ້:
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {JOB_LIST.filter((j) => j.job !== 'hunter' && j.job !== 'guard').map((j) => {
              const active = villager.job === j.job;
              return (
                <button
                  key={j.job}
                  onClick={() => {
                    const res = setVillagerJob(villager.id, j.job);
                    if (res.ok) {
                      showNotification(`ປ່ຽນອາຊີບ ${villager.name} ເປັນ ${j.nameLao}`);
                    } else if (res.reason) {
                      showNotification(res.reason);
                    }
                  }}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 border transition cursor-pointer ${
                    active
                      ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                      : 'bg-slate-800/70 border-slate-700 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: j.color }}
                  />
                  <span className="truncate">{j.nameLao}</span>
                </button>
              );
            })}
          </div>
        </div>
      </aside>
    );
  }

  // 3. Enemy Inspector
  if (enemy) {
    return (
      <aside className="fixed right-32 top-[var(--hud-top,5rem)] max-h-[calc(100vh-var(--hud-top,5rem)-9.5rem)] overflow-y-auto z-20 w-72 bg-slate-900/95 backdrop-blur-md border border-rose-700/80 rounded-2xl p-4 shadow-2xl text-slate-100">
        <div className="flex items-start justify-between border-b border-slate-800 pb-2.5 mb-3">
          <div>
            <h3 className="font-bold text-sm text-rose-400">{enemy.nameLao}</h3>
            <p className="text-xs text-slate-400">ໄພຄຸກຄາມຕໍ່ໝູ່ບ້ານ</p>
          </div>
          <button
            onClick={() => selectEnemy(null)}
            aria-label="ປິດ"
            className="w-8 h-8 flex items-center justify-center shrink-0 rounded-lg text-slate-400 hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2 text-xs">
          <div className="flex items-center justify-between bg-slate-800/70 px-3 py-2 rounded-xl">
            <span className="text-slate-300">ພະລັງຊີວິດ (HP):</span>
            <span className="font-bold text-rose-400">
              {Math.round(enemy.hp)} / {enemy.maxHp}
            </span>
          </div>
          <div className="flex items-center justify-between bg-slate-800/70 px-3 py-2 rounded-xl">
            <span className="text-slate-300">ພະລັງໂຈມຕີ:</span>
            <span className="font-bold text-amber-300">{enemy.damage} ດາເມຈ</span>
          </div>
          {enemy.rewardFood && (
            <div className="flex items-center justify-between bg-slate-800/70 px-3 py-2 rounded-xl">
              <span className="text-slate-300">ລາງວັນເມື່ອປາບໄດ້:</span>
              <span className="font-bold text-lime-300">+{enemy.rewardFood} ອາຫານ</span>
            </div>
          )}
          {enemy.rewardIron && (
            <div className="flex items-center justify-between bg-slate-800/70 px-3 py-2 rounded-xl">
              <span className="text-slate-300">ລາງວັນອາວຸດ/ເຫຼັກ:</span>
              <span className="font-bold text-sky-300">+{enemy.rewardIron} ເຫຼັກ</span>
            </div>
          )}
        </div>
      </aside>
    );
  }

  // 4. Nature Node Inspector
  if (natureNode) {
    const isPriority = priorityNatureIds.includes(natureNode.id);
    const labels = {
      tree: { title: '🌲 ຕົ້ນໄມ້ໃຫຍ່ (Pine Tree)', yieldText: 'ໄມ້ (Wood)' },
      rock: { title: '🪨 ກ້ອນຫີນ (Stone Deposit)', yieldText: 'ຫີນ (Stone)' },
      iron_ore: { title: '⚔️ ສາຍແຮ່ເຫຼັກ (Iron Ore)', yieldText: 'ເຫຼັກ (Iron)' },
      berry: { title: '🍒 ພຸ່ມໝາກໄມ້ປ່າ (Berry Bush)', yieldText: 'ອາຫານ (Food)' },
    }[natureNode.type];

    return (
      <aside className="fixed right-32 top-[var(--hud-top,5rem)] max-h-[calc(100vh-var(--hud-top,5rem)-9.5rem)] overflow-y-auto z-20 w-72 bg-slate-900/95 backdrop-blur-md border border-slate-700/80 rounded-2xl p-4 shadow-2xl text-slate-100">
        <div className="flex items-start justify-between border-b border-slate-800 pb-2.5 mb-3">
          <div>
            <h3 className="font-bold text-sm text-emerald-300">{labels.title}</h3>
            <p className="text-xs text-slate-400">
              ຕຳແໜ່ງ Grid: ({natureNode.gridX}, {natureNode.gridZ})
            </p>
          </div>
          <button
            onClick={() => selectNature(null)}
            aria-label="ປິດ"
            className="w-8 h-8 flex items-center justify-center shrink-0 rounded-lg text-slate-400 hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="bg-slate-800/70 px-3 py-2 rounded-xl text-xs flex items-center justify-between mb-3">
          <span className="text-slate-300">ຊັບພະຍາກອນຄົງເຫຼືອ:</span>
          <span className="font-bold text-amber-300">
            {natureNode.amount} / {natureNode.maxAmount} {labels.yieldText}
          </span>
        </div>

        <div className="space-y-2">
          <button
            onClick={() => {
              markNaturePriority(natureNode.id);
              showNotification('ສັ່ງໃຫ້ຊາວບ້ານມາເກັບກ່ຽວຈຸດນີ້ເປັນບູລິມະສິດກ່ອນ!');
            }}
            disabled={isPriority}
            className={`w-full py-2 px-3 rounded-xl font-semibold text-xs flex items-center justify-center gap-2 transition cursor-pointer ${
              isPriority
                ? 'bg-emerald-900/50 border border-emerald-500/40 text-emerald-300'
                : 'bg-sky-600 hover:bg-sky-500 text-white shadow-md'
            }`}
          >
            <Target className="w-4 h-4" />
            {isPriority ? 'ກຳນົດເປັນເປົ້າໝາຍບູລິມະສິດແລ້ວ' : 'ສັ່ງຊາວບ້ານມາເກັບກ່ຽວກ່ອນ'}
          </button>

        </div>
      </aside>
    );
  }

  return null;
};
