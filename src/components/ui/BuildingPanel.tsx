import React, { useCallback, useEffect, useState } from 'react';
import { ArrowUpCircle, Flag, Menu, Package, Plus, Trash2, User, X } from 'lucide-react';
import {
  BUILDINGS_CONFIG,
  CAMPFIRE_UPGRADE_COST,
  isVillageCenter,
} from '../../data/buildingsConfig';
import { JOBS_CONFIG } from '../../data/jobsConfig';
import { homeCapacity, homeOf, residentsOf } from '../../data/housing';
import { availableFor, workersAt, workplaceSlots } from '../../data/workplaces';
import { useGameStore } from '../../store/useGameStore';
import { useUIStore } from '../../store/useUIStore';
import { BuildingEntity, JobType, VillagerEntity } from '../../types/game.types';
import { formatCost } from '../../utils/cost';
import { BuildingThumb } from './BuildingThumb';
import { ConstructionPanel } from './ConstructionPanel';

type Tab = 'workers' | 'resources' | 'more';

const wide =
  'w-full min-h-9 px-3 rounded-lg font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed';

const WorkerRow: React.FC<{ villager: VillagerEntity; onRemove: () => void }> = ({
  villager,
  onRemove,
}) => {
  const job = JOBS_CONFIG[villager.job];
  return (
    <li className="flex items-stretch bg-white/10 rounded-lg overflow-hidden">
      <span className="w-14 flex items-center justify-center bg-white/10">
        <User className="w-8 h-8" style={{ color: job.color }} />
      </span>
      <span className="flex-1 min-w-0 px-2 py-1.5">
        <span className="block text-sm">{villager.name}</span>
        <span className="block text-xs text-slate-300 truncate">{villager.statusText}</span>
        <span className="block text-xs text-slate-400">
          {job.nameLao} • HP {Math.round(villager.hp)} • ອີ່ມ {Math.round(villager.hunger)} • ອຸ່ນ{' '}
          {Math.round(villager.warmth)}
        </span>
      </span>
      <button
        onClick={onRemove}
        aria-label={`ຖອນ ${villager.name} ອອກຈາກວຽກ`}
        title="ຖອນອອກຈາກວຽກ"
        className="w-10 flex items-center justify-center bg-rose-500/60 hover:bg-rose-500 cursor-pointer"
      >
        <X className="w-4 h-4" />
      </button>
    </li>
  );
};

const Meter: React.FC<{ label: string; value: number }> = ({ label, value }) => (
  <span className={`block tabular-nums ${value < 30 ? 'text-rose-300' : 'text-slate-300'}`}>
    {label} {Math.round(value)}
  </span>
);

/** Who lives here: the player chooses every resident. */
const Residents: React.FC<{ building: BuildingEntity }> = ({ building }) => {
  const villagers = useGameStore((s) => s.villagers);
  const assignResident = useGameStore((s) => s.assignResident);
  const removeResident = useGameStore((s) => s.removeResident);
  const showNotification = useUIStore((s) => s.showNotification);
  const buildings = useGameStore((s) => s.buildings);
  const [picking, setPicking] = useState(false);

  const capacity = homeCapacity(building);
  const residents = residentsOf(villagers, building.id);
  const homeless = villagers.filter((v) => !homeOf(v, buildings));

  useEffect(() => {
    if (!picking) return;
    // Capture first, or the game's own Escape would close the whole panel
    const cancelOnEscape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopImmediatePropagation();
      setPicking(false);
    };
    window.addEventListener('keydown', cancelOnEscape, true);
    return () => window.removeEventListener('keydown', cancelOnEscape, true);
  }, [picking]);

  return (
    <section className="space-y-1.5">
      <h4 className="flex justify-between text-xs font-semibold">
        <span>ຜູ້ອາໄສ</span>
        <span className="tabular-nums">
          {residents.length}/{capacity}
        </span>
      </h4>

      <ul className="space-y-1.5">
        {residents.map((v) => (
          <li key={v.id} className="flex items-center bg-white/10 rounded-lg overflow-hidden">
            <span className="flex-1 min-w-0 px-3 py-2">
              <span className="block text-sm">{v.name}</span>
              <span className="block text-xs text-slate-400">{JOBS_CONFIG[v.job].nameLao}</span>
            </span>
            <button
              onClick={() => removeResident(v.id)}
              aria-label={`ໃຫ້ ${v.name} ຍ້າຍອອກ`}
              title="ໃຫ້ຍ້າຍອອກ"
              className="self-stretch w-10 flex items-center justify-center bg-rose-500/60 hover:bg-rose-500 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </li>
        ))}
        {!picking &&
          Array.from({ length: Math.max(0, capacity - residents.length) }, (_, i) => (
            <li key={i}>
              <button
                onClick={() => setPicking(true)}
                className="w-full flex items-center gap-3 px-3 py-2 rounded-lg border border-dashed border-white/30 bg-white/5 hover:bg-white/15 text-left text-sm cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                ເພີ່ມຄົນເຂົ້າຢູ່
              </button>
            </li>
          ))}
      </ul>

      {picking && (
        <div className="space-y-1.5">
          <p className="text-xs text-slate-300">ຄົນທີ່ຍັງບໍ່ມີເຮືອນ: {homeless.length}</p>
          <ul className="space-y-1.5">
            {homeless.map((v) => (
              <li key={v.id}>
                <button
                  onClick={() => {
                    const res = assignResident(building.id, v.id);
                    if (!res.ok && res.reason) showNotification(res.reason);
                    setPicking(false);
                  }}
                  className="w-full px-3 py-2 rounded-lg bg-white/10 hover:bg-white/25 text-left cursor-pointer"
                >
                  <span className="block text-sm">{v.name}</span>
                  <span className="block text-xs text-slate-400">{JOBS_CONFIG[v.job].nameLao}</span>
                </button>
              </li>
            ))}
          </ul>
          <button onClick={() => setPicking(false)} className={`${wide} bg-white/15 hover:bg-white/25`}>
            ຍົກເລີກ
          </button>
        </div>
      )}
    </section>
  );
};

/** Who to hire: everyone free for this job, chosen by the player. */
const WorkerPicker: React.FC<{
  building: BuildingEntity;
  job: JobType;
  onDone: () => void;
}> = ({ building, job, onDone }) => {
  const villagers = useGameStore((s) => s.villagers);
  const buildings = useGameStore((s) => s.buildings);
  const assignWorker = useGameStore((s) => s.assignWorker);
  const showNotification = useUIStore((s) => s.showNotification);
  const free = availableFor(villagers, buildings, job);
  const glow = useUIStore((s) => s.guide?.target === 'candidate');

  useEffect(() => {
    // Capture first, or the game's own Escape would close the whole panel
    const cancelOnEscape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopImmediatePropagation();
      onDone();
    };
    window.addEventListener('keydown', cancelOnEscape, true);
    return () => window.removeEventListener('keydown', cancelOnEscape, true);
  }, [onDone]);

  return (
    <div className="space-y-2">
      <h4 className="text-xs font-semibold">
        ເລືອກຄົນເປັນ {JOBS_CONFIG[job].nameLao} (ວ່າງ {free.length} ຄົນ)
      </h4>

      {free.length === 0 ? (
        <p className="text-xs text-slate-300">
          ບໍ່ມີຄົນວ່າງ. ຖອນຄົນອອກຈາກວຽກອື່ນກ່ອນ.
        </p>
      ) : (
        <ul className={`space-y-1.5 ${glow ? 'guide-glow' : ''}`}>
          {free.map((v) => (
            <li key={v.id}>
              <button
                onClick={() => {
                  const res = assignWorker(building.id, job, v.id);
                  if (!res.ok && res.reason) showNotification(res.reason);
                  onDone();
                }}
                className="w-full flex items-stretch rounded-lg overflow-hidden bg-white/10 hover:bg-white/25 text-left cursor-pointer"
              >
                <span className="w-14 flex items-center justify-center bg-white/10">
                  <User className="w-8 h-8" style={{ color: JOBS_CONFIG[v.job].color }} />
                </span>
                <span className="flex-1 min-w-0 px-2 py-1.5">
                  <span className="block text-sm">{v.name}</span>
                  <span className="block text-xs text-slate-300 truncate">{v.statusText}</span>
                  <span className="block text-xs text-slate-400">
                    {JOBS_CONFIG[v.job].nameLao}
                  </span>
                </span>
                <span className="px-2 py-1.5 text-right text-xs">
                  <Meter label="HP" value={v.hp} />
                  <Meter label="ອີ່ມ" value={v.hunger} />
                  <Meter label="ອຸ່ນ" value={v.warmth} />
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <button onClick={onDone} className={`${wide} bg-white/15 hover:bg-white/25`}>
        ຍົກເລີກ
      </button>
    </div>
  );
};

/** Where soldiers gather when there is no enemy to fight. */
const RallyControl: React.FC = () => {
  const rallyPoint = useGameStore((s) => s.rallyPoint);
  const setRallyPoint = useGameStore((s) => s.setRallyPoint);
  const selectBuilding = useUIStore((s) => s.selectBuilding);
  const setSettingRallyPoint = useUIStore((s) => s.setSettingRallyPoint);
  const showNotification = useUIStore((s) => s.showNotification);

  return (
    <button
      onClick={() => {
        if (rallyPoint) {
          setRallyPoint(null);
          showNotification('ຍົກເລີກຈຸດລວມພົນແລ້ວ (ທະຫານກັບສູ່ໂໝດລາດຕະເວນ)');
          return;
        }
        // Close the panel first, so the next click lands on the map
        selectBuilding(null);
        setSettingRallyPoint(true);
      }}
      className={`${wide} bg-white/15 hover:bg-white/25`}
    >
      <Flag className="w-4 h-4 text-rose-300" />
      {rallyPoint ? 'ຍົກເລີກຈຸດລວມພົນ' : 'ຕັ້ງຈຸດລວມພົນທະຫານ'}
    </button>
  );
};

const Workers: React.FC<{ building: BuildingEntity }> = ({ building }) => {
  const villagers = useGameStore((s) => s.villagers);
  const buildings = useGameStore((s) => s.buildings);
  const releaseWorker = useGameStore((s) => s.releaseWorker);
  const [picking, setPicking] = useState<JobType | null>(null);
  const stopPicking = useCallback(() => setPicking(null), []);
  const target = useUIStore((s) => s.guide?.target);
  const setPickingJob = useUIStore((s) => s.setPickingJob);
  // The walkthrough needs to know which list is open
  useEffect(() => {
    setPickingJob(picking);
    return () => setPickingJob(null);
  }, [picking, setPickingJob]);
  const jobs = workplaceSlots(building);

  if (!building.isConstructed) {
    return <p className="text-xs text-slate-300">ຈ້າງຄົນໄດ້ເມື່ອສ້າງສຳເລັດ.</p>;
  }
  const isHome = homeCapacity(building) > 0;
  if (jobs.length === 0) {
    if (isHome) return <Residents building={building} />;
    return <p className="text-xs text-slate-300">ອາຄານນີ້ບໍ່ຕ້ອງໃຊ້ຄົນເຮັດວຽກ.</p>;
  }

  if (picking) return <WorkerPicker building={building} job={picking} onDone={stopPicking} />;

  const idle = villagers.filter((v) => v.job === 'laborer').length;

  return (
    <div className="space-y-3">
      {isHome && <Residents building={building} />}
      {building.type === 'barracks' && <RallyControl />}
      <p className="text-xs text-slate-300">ແຮງງານວ່າງ: {idle} ຄົນ</p>
      {jobs.map(({ job, slots }) => {
        const config = JOBS_CONFIG[job];
        const hired = workersAt(villagers, building.id, job);
        // Villagers with this job who are not tied to any building yet
        const roaming = villagers.filter(
          (v) => v.job === job && !buildings.some((b) => b.id === v.workplaceId)
        ).length;

        return (
          <section key={job} className="space-y-1.5">
            <h4 className="flex justify-between text-xs font-semibold">
              <span>{config.nameLao}</span>
              <span className="tabular-nums">
                {hired.length}/{slots}
              </span>
            </h4>
            {slots === 0 ? (
              <p className="text-xs text-slate-400">ອັບເກດອາຄານເພື່ອເປີດຕຳແໜ່ງນີ້.</p>
            ) : (
              <ul className="space-y-1.5">
                {hired.map((v) => (
                  <WorkerRow key={v.id} villager={v} onRemove={() => releaseWorker(v.id)} />
                ))}
                {Array.from({ length: Math.max(0, slots - hired.length) }, (_, i) => (
                  <li key={i}>
                    <button
                      onClick={() => setPicking(job)}
                      className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg border border-dashed border-white/30 bg-white/5 hover:bg-white/15 text-left cursor-pointer ${
                        i === 0 && target === `slot:${job}` ? 'guide-glow' : ''
                      }`}
                    >
                      <span className="w-7 h-7 rotate-45 border-2 border-white flex items-center justify-center">
                        <Plus className="w-4 h-4 -rotate-45" />
                      </span>
                      <span>
                        <span className="block text-xs text-slate-300">ເພີ່ມຄົນເຮັດວຽກ</span>
                        <span className="block text-sm">{config.nameLao}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {roaming > 0 && (
              <p className="text-xs text-slate-400">
                ອີກ {roaming} ຄົນເຮັດອາຊີບນີ້ໂດຍບໍ່ປະຈຳອາຄານ.
              </p>
            )}
          </section>
        );
      })}
    </div>
  );
};

const Resources: React.FC<{ building: BuildingEntity }> = ({ building }) => {
  const resources = useGameStore((s) => s.resources);
  const storageCapacity = useGameStore((s) => s.storageCapacity);
  const level = BUILDINGS_CONFIG[building.type].levels.find((l) => l.level === building.level);

  return (
    <div className="space-y-2 text-xs text-slate-200">
      <p className="leading-relaxed">{level?.description}</p>
      {level?.housingCapacity && <p>ທີ່ພັກ: {level.housingCapacity} ຄົນ</p>}
      {level?.productionBonus && <p>ອັດຕາຜະລິດ: ×{level.productionBonus}</p>}
      {level?.firewoodSaving && <p>ປະຢັດຟືນ: {level.firewoodSaving * 100}%</p>}
      {level?.attackDamage && (
        <p>
          ດາເມຈ {level.attackDamage} • ໄລຍະ {level.attackRange}
        </p>
      )}
      {isVillageCenter(building) && (
        <p className="pt-2 border-t border-white/15">
          ໃນສາງ (ຈຸ {storageCapacity}): {formatCost(resources)}
        </p>
      )}
    </div>
  );
};

const More: React.FC<{ building: BuildingEntity }> = ({ building }) => {
  const upgradeBuilding = useGameStore((s) => s.upgradeBuilding);
  const demolishBuilding = useGameStore((s) => s.demolishBuilding);
  const canAfford = useGameStore((s) => s.canAfford);
  useGameStore((s) => s.resources); // re-check affordability as stock changes
  const selectBuilding = useUIStore((s) => s.selectBuilding);
  const showNotification = useUIStore((s) => s.showNotification);

  const config = BUILDINGS_CONFIG[building.type];
  const campfire = building.type === 'campfire';
  const next = campfire ? undefined : config.levels.find((l) => l.level === building.level + 1);
  const cost = campfire ? CAMPFIRE_UPGRADE_COST : next?.cost;

  const upgrade = () => {
    const res = upgradeBuilding(building.id);
    if (!res.ok) {
      if (res.reason) showNotification(res.reason);
      return;
    }
    showNotification(
      campfire
        ? 'ຊ່າງກໍ່ສ້າງຈະມາສ້າງສາງກາງ!'
        : `ອັບເກດ ${config.nameLao} ເປັນ Lv.${building.level + 1} ສຳເລັດ!`
    );
  };

  return (
    <div className="space-y-3 text-xs">
      <p className="text-slate-300">
        ຄວາມທົນທານ {building.hp} / {building.maxHp} • Grid ({building.gridX}, {building.gridZ})
      </p>

      {building.hallProgress !== undefined ? (
        <p className="text-amber-200">ກຳລັງສ້າງສາງກາງ: {building.hallProgress}%</p>
      ) : cost && building.isConstructed ? (
        <div className="space-y-1.5">
          {next && <p className="text-slate-300">{next.description}</p>}
          <p className="text-amber-200">ຄ່າໃຊ້ຈ່າຍ: {formatCost(cost)}</p>
          <button
            onClick={upgrade}
            disabled={!canAfford(cost)}
            className={`${wide} bg-emerald-600 hover:bg-emerald-500`}
          >
            <ArrowUpCircle className="w-4 h-4" />
            {campfire ? 'ອັບເກດເປັນສາງກາງໝູ່ບ້ານ' : `ອັບເກດເປັນ Lv.${next?.level}`}
          </button>
        </div>
      ) : (
        building.isConstructed && <p className="text-amber-200">ອັບເກດເຖິງລະດັບສູງສຸດແລ້ວ</p>
      )}

      {!isVillageCenter(building) && (
        <button
          onClick={() => {
            const res = demolishBuilding(building.id);
            if (res.ok) {
              selectBuilding(null);
              showNotification(`ທຸບອາຄານ ${config.nameLao} ແລ້ວ`);
            } else if (res.reason) {
              showNotification(res.reason);
            }
          }}
          className={`${wide} bg-rose-900/80 hover:bg-rose-800 text-rose-100`}
        >
          <Trash2 className="w-4 h-4" />
          {building.isConstructed
            ? 'ທຸບອາຄານ (ຄືນຊັບພະຍາກອນ 50%)'
            : 'ຍົກເລີກການສ້າງ (ຄືນ 80%)'}
        </button>
      )}
    </div>
  );
};

/** A site shows what it needs; a finished building shows what it does. */
export const BuildingPanel: React.FC<{ building: BuildingEntity }> = ({ building }) =>
  building.isConstructed ? (
    <FinishedPanel building={building} />
  ) : (
    <ConstructionPanel building={building} />
  );

/** Details of the selected building: its workers, output and upgrades. */
const FinishedPanel: React.FC<{ building: BuildingEntity }> = ({ building }) => {
  const [tab, setTab] = useState<Tab>('workers');
  const selectBuilding = useUIStore((s) => s.selectBuilding);
  const villagers = useGameStore((s) => s.villagers);

  const config = BUILDINGS_CONFIG[building.type];
  const jobs = workplaceSlots(building);
  // People shown on the first tab: workers, plus residents of a home
  const slots = jobs.reduce((total, j) => total + j.slots, 0) + homeCapacity(building);
  const hired =
    jobs.reduce((total, j) => total + workersAt(villagers, building.id, j.job).length, 0) +
    residentsOf(villagers, building.id).length;

  const tabs: { id: Tab; label: string; icon: React.ReactNode }[] = [
    { id: 'workers', label: slots ? `${hired}/${slots}` : 'ຄົນ', icon: <User className="w-6 h-6" /> },
    { id: 'resources', label: 'ຂໍ້ມູນ', icon: <Package className="w-6 h-6" /> },
    { id: 'more', label: 'ເພີ່ມເຕີມ', icon: <Menu className="w-6 h-6" /> },
  ];

  return (
    <aside
      aria-label={config.nameLao}
      className="fixed right-32 top-3 bottom-28 z-20 w-80 flex flex-col bg-slate-950/85 border border-white/15 rounded-xl shadow-2xl text-white"
    >
      <header className="flex gap-3 p-3">
        <BuildingThumb type={building.type} level={building.level} />
        <div className="flex-1 min-w-0">
          <h3 className="text-lg font-light">{config.nameLao}</h3>
          <p className="text-xs text-slate-400">
            {building.isConstructed
              ? `${config.nameEn} • Lv.${building.level}`
              : `ກຳລັງກໍ່ສ້າງ ${building.constructionProgress}%`}
          </p>
          <p className="text-xs text-slate-300 line-clamp-2">
            {config.levels.find((l) => l.level === building.level)?.description}
          </p>
        </div>
        <button
          onClick={() => selectBuilding(null)}
          aria-label="ປິດ"
          className="w-8 h-8 flex items-center justify-center shrink-0 rounded-lg hover:bg-white/10 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </header>

      <div role="tablist" className="flex justify-around border-b-2 border-white/60">
        {tabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`flex flex-col items-center gap-0.5 min-w-20 py-1.5 border-b-4 text-xs cursor-pointer ${
              tab === t.id ? 'border-white' : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            {t.icon}
            {t.label}
          </button>
        ))}
      </div>

      <div role="tabpanel" className="flex-1 overflow-y-auto p-3">
        {tab === 'workers' && <Workers building={building} />}
        {tab === 'resources' && <Resources building={building} />}
        {tab === 'more' && <More building={building} />}
      </div>
    </aside>
  );
};
