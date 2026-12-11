import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpCircle,
  Flag,
  Flame,
  Heart,
  Menu,
  Minus,
  Package,
  Plus,
  Sparkles,
  Star,
  Swords,
  Trash2,
  User,
  Utensils,
  X,
  Zap,
} from 'lucide-react';
import {
  BUILDINGS_CONFIG,
  CAMPFIRE_UPGRADE_COST,
  CAMPFIRE_UPGRADE_REQUIRES,
  isVillageCenter,
  missingBuildings,
} from '../../data/buildingsConfig';
import {
  EQUIPMENT_LIST,
  gearCapacity,
  itemsForBuilding,
  mineralCapacity,
  totalGearCount,
} from '../../data/equipment';
import { JOBS_CONFIG } from '../../data/jobsConfig';
import { homeCapacity, homeOf, needsHouse, residentsOf } from '../../data/housing';
import { availableFor, workersAt, workplaceSlots } from '../../data/workplaces';
import { isMineBuilding, MINE_RESOURCE, mineStockCapacity } from '../../data/deposits';
import {
  HOUSE_FIREWOOD_CAPACITY,
  houseMinFuelNeeded,
  houseNightBurn,
} from '../../data/firewood';
import {
  EXPEDITION_RATIONS_FOOD,
  EXPEDITION_SITES,
  launchExpedition,
  teamPowerForStat,
} from '../../data/expeditions';
import {
  isWellSuitedForJob,
  jobAffinityScore,
  primaryStatForJob,
  TRAITS_CONFIG,
} from '../../data/villagerStats';
import { useGameStore } from '../../store/useGameStore';
import { useUIStore } from '../../store/useUIStore';
import { BuildingEntity, JobType, VillagerEntity } from '../../types/game.types';
import { formatCost } from '../../utils/cost';
import { useMobileLayout } from '../../hooks/useMobile';
import { BuildingThumb } from './BuildingThumb';
import { useDrawerClass } from './panelStyles';
import { ConstructionPanel } from './ConstructionPanel';
import { VillagerPortrait } from './VillagerPortrait';

type Tab = 'workers' | 'resources' | 'more';

const wide =
  'w-full min-h-10 px-3 rounded-xl font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99] transition disabled:opacity-40 disabled:cursor-not-allowed';

const VitalBadge: React.FC<{ icon: React.ReactNode; value: number; label: string }> = ({
  icon,
  value,
  label,
}) => {
  const low = value < 30;
  return (
    <span
      title={`${label}: ${Math.round(value)}`}
      className={`inline-flex items-center gap-0.5 text-[11px] tabular-nums ${
        low ? 'text-rose-300 font-semibold' : 'text-slate-300'
      }`}
    >
      {icon}
      <span>{Math.round(value)}</span>
    </span>
  );
};

const WorkerRow: React.FC<{ villager: VillagerEntity; onRemove: () => void }> = ({
  villager,
  onRemove,
}) => {
  const job = JOBS_CONFIG[villager.job];
  const selectVillager = useUIStore((s) => s.selectVillager);
  return (
    <li className="flex items-stretch bg-white/[0.07] border border-white/10 rounded-xl overflow-hidden">
      <button
        type="button"
        onClick={() => selectVillager(villager.id)}
        title={`ເບິ່ງລາຍລະອຽດ ${villager.name}`}
        className="flex-1 min-w-0 flex items-center gap-2.5 p-2 text-left hover:bg-white/10 active:bg-white/15 transition cursor-pointer"
      >
        <VillagerPortrait job={villager.job} gender={villager.gender} className="!w-10 !h-10 rounded-lg" />
        <span className="flex-1 min-w-0 space-y-0.5">
          <span className="flex items-center justify-between gap-1.5">
            <span className="text-sm font-semibold text-white truncate">{villager.name}</span>
            <span className="text-[11px] text-amber-200/90 shrink-0">{job.nameLao}</span>
          </span>
          <span className="block text-xs text-slate-300 truncate">{villager.statusText}</span>
          <span className="flex items-center gap-2.5">
            <VitalBadge icon={<Heart className="w-3 h-3 text-emerald-400" />} value={villager.hp} label="HP" />
            <VitalBadge icon={<Utensils className="w-3 h-3 text-amber-300" />} value={villager.hunger} label="ອີ່ມ" />
            <VitalBadge icon={<Flame className="w-3 h-3 text-orange-400" />} value={villager.warmth} label="ອຸ່ນ" />
          </span>
        </span>
      </button>
      <button
        type="button"
        onClick={onRemove}
        aria-label={`ຖອນ ${villager.name} ອອກຈາກວຽກ`}
        title="ຖອນອອກຈາກວຽກ"
        className="w-11 flex items-center justify-center bg-rose-500/55 hover:bg-rose-500/85 active:bg-rose-600 transition cursor-pointer shrink-0"
      >
        <X className="w-4 h-4" />
      </button>
    </li>
  );
};

/** Who lives here: the player chooses every resident. */
const Residents: React.FC<{ building: BuildingEntity }> = ({ building }) => {
  const villagers = useGameStore((s) => s.villagers);
  const assignResident = useGameStore((s) => s.assignResident);
  const removeResident = useGameStore((s) => s.removeResident);
  const selectVillager = useUIStore((s) => s.selectVillager);
  const showNotification = useUIStore((s) => s.showNotification);
  const buildings = useGameStore((s) => s.buildings);
  const [picking, setPicking] = useState(false);

  const capacity = homeCapacity(building);
  const residents = residentsOf(villagers, building.id);
  const homeless = villagers.filter((v) => !homeOf(v, buildings) && needsHouse(v.job));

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
          <li key={v.id} className="flex items-stretch bg-white/10 rounded-lg overflow-hidden">
            <button
              type="button"
              onClick={() => selectVillager(v.id)}
              title={`ເບິ່ງລາຍລະອຽດ ${v.name}`}
              className="flex-1 min-w-0 flex items-center gap-2.5 p-1.5 text-left hover:bg-white/10 transition cursor-pointer"
            >
              <VillagerPortrait job={v.job} gender={v.gender} />
              <span className="flex-1 min-w-0">
                <span className="block text-sm font-medium truncate">{v.name}</span>
                <span className="block text-xs text-slate-300 truncate">
                  {JOBS_CONFIG[v.job].nameLao} • HP {Math.round(v.hp)}
                </span>
              </span>
            </button>
            <button
              onClick={() => removeResident(v.id)}
              aria-label={`ໃຫ້ ${v.name} ຍ້າຍອອກ`}
              title="ໃຫ້ຍ້າຍອອກ"
              className="self-stretch w-10 flex items-center justify-center bg-rose-500/60 hover:bg-rose-500 cursor-pointer shrink-0"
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
        <div className="space-y-2">
          <div className="sticky top-0 z-10 -mx-1 px-1 py-1 bg-slate-950/95 backdrop-blur-sm flex items-center justify-between gap-2 border-b border-white/15">
            <button
              type="button"
              onClick={() => setPicking(false)}
              className="min-h-9 px-2.5 rounded-lg bg-white/10 hover:bg-white/20 active:scale-95 transition flex items-center gap-1 text-xs font-semibold text-white cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>ກັບຄືນ</span>
            </button>
            <span className="text-xs font-semibold text-amber-200 truncate">
              ຄົນທີ່ຍັງບໍ່ມີເຮືອນ ({homeless.length})
            </span>
          </div>
          {homeless.length === 0 ? (
            <p className="text-xs text-slate-300 py-2 text-center">ທຸກຄົນມີເຮືອນຢູ່ແລ້ວ.</p>
          ) : (
            <ul className="space-y-2">
              {homeless.map((v) => (
                <li key={v.id}>
                  <button
                    type="button"
                    onClick={() => {
                      const res = assignResident(building.id, v.id);
                      if (!res.ok && res.reason) showNotification(res.reason);
                      setPicking(false);
                    }}
                    className="w-full min-h-14 flex items-center gap-2.5 p-2 rounded-xl bg-white/[0.07] border border-white/10 hover:bg-white/15 hover:border-amber-400/50 active:scale-[0.99] text-left cursor-pointer transition"
                  >
                    <VillagerPortrait job={v.job} gender={v.gender} className="!w-10 !h-10 rounded-lg" />
                    <span className="flex-1 min-w-0">
                      <span className="block text-sm font-semibold text-white truncate">{v.name}</span>
                      <span className="block text-xs text-slate-300 truncate">
                        {JOBS_CONFIG[v.job].nameLao} • HP {Math.round(v.hp)}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
};

/** Who to hire: everyone free for this job, sorted by job affinity with clear primary stat highlight. */
const WorkerPicker: React.FC<{
  building: BuildingEntity;
  job: JobType;
  onDone: () => void;
}> = ({ building, job, onDone }) => {
  const villagers = useGameStore((s) => s.villagers);
  const buildings = useGameStore((s) => s.buildings);
  const assignWorker = useGameStore((s) => s.assignWorker);
  const showNotification = useUIStore((s) => s.showNotification);
  const free = [...availableFor(villagers, buildings, job)].sort(
    (a, b) => jobAffinityScore(b, job) - jobAffinityScore(a, job)
  );
  const primaryStat = primaryStatForJob(job);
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

  const statBadge = (
    key: 'str' | 'agi' | 'int',
    icon: React.ReactNode,
    value: number,
    label: string
  ) => {
    const isPrimary = primaryStat === key;
    return (
      <span
        title={label}
        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[11px] font-semibold tabular-nums border ${
          isPrimary
            ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
            : 'bg-white/5 border-white/10 text-slate-300'
        }`}
      >
        {icon}
        <span>{value}</span>
      </span>
    );
  };

  return (
    <div className="space-y-2">
      {/* Sticky header so Back/Cancel is always 1 tap away in phone landscape */}
      <div className="sticky top-0 z-10 -mx-1 px-1 py-1 bg-slate-950/95 backdrop-blur-sm flex items-center justify-between gap-2 border-b border-white/15">
        <button
          type="button"
          onClick={onDone}
          aria-label="ກັບຄືນ"
          className="min-h-9 px-2.5 rounded-lg bg-white/10 hover:bg-white/20 active:scale-95 transition flex items-center gap-1 text-xs font-semibold text-white cursor-pointer shrink-0"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>ກັບຄືນ</span>
        </button>
        <h4 className="text-xs font-semibold text-amber-200 truncate">
          ເລືອກ {JOBS_CONFIG[job].nameLao} ({free.length} ວ່າງ)
        </h4>
      </div>

      {free.length === 0 ? (
        <p className="text-xs text-slate-300 py-4 text-center">
          ບໍ່ມີຄົນວ່າງ. ຖອນຄົນອອກຈາກວຽກອື່ນກ່ອນ.
        </p>
      ) : (
        <ul className={`space-y-2 ${glow ? 'guide-glow p-1' : ''}`}>
          {free.map((v) => {
            const suited = isWellSuitedForJob(v, job);
            const trait = TRAITS_CONFIG[v.trait];
            return (
              <li key={v.id}>
                <button
                  type="button"
                  onClick={() => {
                    const res = assignWorker(building.id, job, v.id);
                    if (!res.ok && res.reason) showNotification(res.reason);
                    onDone();
                  }}
                  className={`w-full min-h-16 flex items-center gap-2.5 p-2 rounded-xl border text-left cursor-pointer active:scale-[0.99] transition ${
                    suited
                      ? 'bg-amber-500/[0.08] border-amber-400/40 hover:bg-amber-500/15'
                      : 'bg-white/[0.06] border-white/10 hover:bg-white/15 hover:border-white/25'
                  }`}
                >
                  <div className="relative shrink-0">
                    <VillagerPortrait
                      job={v.job}
                      gender={v.gender}
                      className="!w-11 !h-11 rounded-lg border-white/25"
                    />
                    <span className="absolute -bottom-1 -right-1 px-1 py-0.5 rounded bg-slate-950 border border-white/40 text-[10px] font-bold text-amber-200 leading-none tabular-nums">
                      Lv.{v.level}
                    </span>
                  </div>

                  <div className="flex-1 min-w-0 space-y-1">
                    {/* Row 1: Name + Suited badge + Vitals */}
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-sm font-semibold text-white truncate">{v.name}</span>
                        {suited && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-amber-400/20 border border-amber-300/60 text-amber-200 text-[10px] font-semibold shrink-0">
                            <Star className="w-2.5 h-2.5 fill-amber-300 text-amber-300" />
                            <span>ເໝາະສົມ</span>
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <VitalBadge icon={<Heart className="w-3 h-3 text-emerald-400" />} value={v.hp} label="HP" />
                        <VitalBadge icon={<Utensils className="w-3 h-3 text-amber-300" />} value={v.hunger} label="ອີ່ມ" />
                      </div>
                    </div>

                    {/* Row 2: Highlighted Job Primary Stat + All 3 Stats + Trait */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1 shrink-0">
                        {statBadge('str', <Swords className="w-3 h-3" />, v.str, 'ກຳລັງ (STR)')}
                        {statBadge('agi', <Zap className="w-3 h-3" />, v.agi, 'ຄວາມວ່ອງໄວ (AGI)')}
                        {statBadge('int', <Sparkles className="w-3 h-3" />, v.int, 'ສະຕິປັນຍາ (INT)')}
                      </div>
                      {trait && (
                        <span className="text-[11px] text-slate-300 truncate">{trait.nameLao}</span>
                      )}
                    </div>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};

/** Bonfire & Town Hall Active Powers: Overdrive & Village Feast. */
const BonfirePowersCard: React.FC = () => {
  const triggerBonfireOverdrive = useGameStore((s) => s.triggerBonfireOverdrive);
  const triggerVillageFeast = useGameStore((s) => s.triggerVillageFeast);
  const bonfireOverdriveUntilDay = useGameStore((s) => s.bonfireOverdriveUntilDay);
  const feastBuffUntilDay = useGameStore((s) => s.feastBuffUntilDay);
  const feastCooldownUntilDay = useGameStore((s) => s.feastCooldownUntilDay);
  const day = useGameStore((s) => s.day);
  const year = useGameStore((s) => s.year);
  const timeOfDay = useGameStore((s) => s.timeOfDay);
  const resources = useGameStore((s) => s.resources);
  const showNotification = useUIStore((s) => s.showNotification);

  const now = (year - 1) * 25 + day + timeOfDay;
  const overdriveActive = bonfireOverdriveUntilDay > now;
  const feastActive = feastBuffUntilDay > now;
  const feastWait = Math.max(0, Math.ceil(feastCooldownUntilDay - now));
  const canOverdrive = !overdriveActive && (resources.firewood >= 8 || resources.coal >= 3);
  const canFeast = feastWait === 0 && resources.food >= 15 && resources.firewood >= 6;

  return (
    <div className="bg-orange-950/50 border border-orange-400/35 rounded-xl p-2.5 space-y-2 text-xs">
      <div className="font-semibold text-orange-200 flex items-center justify-between">
        <span>🔥 ພະລັງກອງໄຟແຫ່ງຊີວິດ</span>
        {overdriveActive && (
          <span className="text-[10px] px-1.5 py-0.5 rounded bg-orange-500/30 text-orange-100">
            ກຳລັງລຸກໂຊນ
          </span>
        )}
      </div>

      <button
        type="button"
        disabled={!canOverdrive}
        onClick={() => {
          const res = triggerBonfireOverdrive();
          showNotification(
            res.ok
              ? '🔥 ເລັ່ງກອງໄຟແລ້ວ! ກັນໜາວທົ່ວບ້ານ & ທະຫານໂຈມຕີແຮງ +20%'
              : res.reason ?? ''
          );
        }}
        className={`${wide} !py-2 !text-xs ${
          overdriveActive
            ? 'bg-orange-600/40 text-orange-200'
            : 'bg-orange-600/85 hover:bg-orange-500 text-white'
        }`}
      >
        <span>
          {overdriveActive
            ? '🔥 ກອງໄຟກຳລັງລຸກແຮງ (+20% ໂຈມຕີ)'
            : '🔥 ເລັ່ງກອງໄຟ (8 ຟືນ ຫຼື 3 ຖ່ານຫີນ)'}
        </span>
      </button>

      <button
        type="button"
        disabled={!canFeast}
        onClick={() => {
          const res = triggerVillageFeast();
          showNotification(
            res.ok
              ? '🎉 ຈັດງານບຸນອ້ອມກອງໄຟ! ຊາວບ້ານຟື້ນ +35 HP & +25 ຂວັນກຳລັງໃຈ 2 ມື້!'
              : res.reason ?? ''
          );
        }}
        className={`${wide} !py-2 !text-xs ${
          feastActive
            ? 'bg-emerald-700/45 text-emerald-200'
            : 'bg-emerald-700/85 hover:bg-emerald-600 text-white'
        }`}
      >
        <span>
          {feastActive
            ? '🎉 ກຳລັງສະເຫຼີມສະຫຼອງ (+25 ຂວັນ)'
            : feastWait > 0
            ? `🎉 ງານບຸນອ້ອມກອງໄຟ (ລໍອີກ ${feastWait} ມື້)`
            : '🎉 ງານບຸນອ້ອມກອງໄຟ (15 ອາຫານ + 6 ຟືນ)'}
        </span>
      </button>
    </div>
  );
};

/** Where soldiers gather (Squad A & B) + Hold Ground vs Auto-Retreat combat stance. */
const RallyControl: React.FC = () => {
  const rallyPoint = useGameStore((s) => s.rallyPoint);
  const rallyPointB = useGameStore((s) => s.rallyPointB);
  const setRallyPoint = useGameStore((s) => s.setRallyPoint);
  const holdGround = useGameStore((s) => s.holdGround);
  const toggleHoldGround = useGameStore((s) => s.toggleHoldGround);
  const selectBuilding = useUIStore((s) => s.selectBuilding);
  const setSettingRallyPoint = useUIStore((s) => s.setSettingRallyPoint);
  const showNotification = useUIStore((s) => s.showNotification);

  const toggleSlot = (slot: 'A' | 'B', current: [number, number] | null) => {
    if (current) {
      setRallyPoint(null, slot);
      showNotification(`ຍົກເລີກຈຸດລວມພົນ ${slot} ແລ້ວ`);
      return;
    }
    selectBuilding(null);
    setSettingRallyPoint(true, slot);
  };

  return (
    <div className="space-y-1.5">
      <div className="grid grid-cols-2 gap-1.5">
        <button
          onClick={() => toggleSlot('A', rallyPoint)}
          className={`${wide} !py-2 !text-xs ${
            rallyPoint ? 'bg-rose-700/80 hover:bg-rose-600' : 'bg-white/15 hover:bg-white/25'
          }`}
        >
          <Flag className="w-3.5 h-3.5 text-rose-300 shrink-0" />
          <span className="truncate">{rallyPoint ? 'ຍົກເລີກ ຈຸດ A' : 'ຕັ້ງຈຸດ A'}</span>
        </button>
        <button
          onClick={() => toggleSlot('B', rallyPointB)}
          className={`${wide} !py-2 !text-xs ${
            rallyPointB ? 'bg-sky-700/80 hover:bg-sky-600' : 'bg-white/15 hover:bg-white/25'
          }`}
        >
          <Flag className="w-3.5 h-3.5 text-sky-300 shrink-0" />
          <span className="truncate">{rallyPointB ? 'ຍົກເລີກ ຈຸດ B' : 'ຕັ້ງຈຸດ B'}</span>
        </button>
      </div>
      <button
        type="button"
        onClick={toggleHoldGround}
        className={`${wide} !py-2 !text-xs ${
          holdGround
            ? 'bg-amber-600/80 hover:bg-amber-500 text-white'
            : 'bg-emerald-900/70 hover:bg-emerald-800 text-emerald-100'
        }`}
      >
        <span>
          {holdGround
            ? '⚔️ ໂໝດ: ສູ້ຈົນຕາຍ (ບໍ່ຖອຍ)'
            : '🛡️ ໂໝດ: ຖອຍໄປປິ່ນປົວເມື່ອ HP < 25%'}
        </span>
      </button>
    </div>
  );
};

/** Pier River Expedition Launcher & Active Expedition Progress Card. */
const PierExpeditionCard: React.FC = () => {
  const villagers = useGameStore((s) => s.villagers);
  const food = useGameStore((s) => s.resources.food);
  const activeExpedition = useGameStore((s) => s.activeExpedition);
  const day = useGameStore((s) => s.day);
  const year = useGameStore((s) => s.year);
  const timeOfDay = useGameStore((s) => s.timeOfDay);
  const showNotification = useUIStore((s) => s.showNotification);

  const [selectedSiteId, setSelectedSiteId] = useState<string>(EXPEDITION_SITES[0].id);
  const [selectedCrew, setSelectedCrew] = useState<string[]>([]);

  if (activeExpedition) {
    const now = (year - 1) * 25 + day + timeOfDay;
    const total = Math.max(0.1, activeExpedition.returnDay - activeExpedition.departDay);
    const pct = Math.max(
      5,
      Math.min(100, Math.round(((now - activeExpedition.departDay) / total) * 100))
    );
    const crewNames = villagers
      .filter((v) => activeExpedition.crewIds.includes(v.id))
      .map((v) => v.name)
      .join(', ');

    return (
      <div className="bg-cyan-950/50 border border-cyan-400/40 rounded-xl p-3 space-y-2 text-xs">
        <div className="font-bold text-cyan-200 flex items-center justify-between">
          <span>⛵ ກຳລັງອອກສຳຫຼວດ</span>
          <span className="tabular-nums">{pct}%</span>
        </div>
        <div className="text-white font-semibold">{activeExpedition.siteNameLao}</div>
        <div className="w-full h-1.5 rounded-full bg-slate-900 overflow-hidden">
          <div
            className="h-full bg-cyan-400 transition-all duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>
        <p className="text-[11px] text-slate-300">
          ສະຖານະ:{' '}
          {activeExpedition.status === 'traveling'
            ? 'ກຳລັງພາຍເຮືອໄປຈຸດໝາຍ...'
            : activeExpedition.status === 'event'
            ? '🧭 ຮອດຈຸດໝາຍແລ້ວ! ລໍຖ້າການຕັດສິນໃຈ'
            : 'ກຳລັງເດີນທາງກັບໝູ່ບ້ານພ້ອມຂອງລາງວັນ'}
        </p>
        <p className="text-[11px] text-slate-400">ທີມ: {crewNames}</p>
      </div>
    );
  }

  const eligible = villagers.filter((v) => !v.onExpeditionId && v.hp >= v.maxHp * 0.35);
  const chosenCrew = eligible.filter((v) => selectedCrew.includes(v.id));
  const toggleMember = (id: string) => {
    setSelectedCrew((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 4 ? [...prev, id] : prev
    );
  };

  const canLaunch = chosenCrew.length >= 2 && chosenCrew.length <= 4 && food >= EXPEDITION_RATIONS_FOOD;

  return (
    <div className="space-y-3 text-xs">
      <div className="bg-cyan-950/45 border border-cyan-400/35 rounded-xl p-2.5 space-y-1">
        <div className="font-bold text-cyan-200">⛵ ອອກສຳຫຼວດທາງເຮືອ (River Expedition)</div>
        <p className="text-[11px] text-slate-300 leading-relaxed">
          ເລືອກຈຸດໝາຍ ແລະ ຈັດທີມ 2–4 ຄົນ ເພື່ອຄົ້ນຫາ 💎 ຫີນສັກສິດ, ຊັບພະຍາກອນ ແລະ ອຸປະກອນຫາຍາກ.
        </p>
      </div>

      {/* Site selector */}
      <div className="space-y-1.5">
        <div className="font-semibold text-slate-200">1. ເລືອກຈຸດໝາຍ:</div>
        <div className="space-y-1.5">
          {EXPEDITION_SITES.map((s) => {
            const active = selectedSiteId === s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setSelectedSiteId(s.id)}
                className={`w-full text-left p-2 rounded-lg border transition cursor-pointer ${
                  active
                    ? 'bg-cyan-900/50 border-cyan-400 text-white'
                    : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                }`}
              >
                <div className="flex items-center justify-between gap-1 font-semibold">
                  <span>
                    {s.icon} {s.nameLao}
                  </span>
                  <span className="text-[10px] text-amber-300">
                    {'⭐'.repeat(s.difficultyStars)} • {s.durationDays} ມື້
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5 line-clamp-2">{s.summaryLao}</p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Crew selector */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-slate-200">
            2. ເລືອກທີມ ({chosenCrew.length}/4 ຄົນ • ຕ່ຳສຸດ 2):
          </span>
          {chosenCrew.length > 0 && (
            <span className="text-[10px] text-cyan-200 tabular-nums">
              ⚔️{teamPowerForStat(chosenCrew, 'str')} ⚡{teamPowerForStat(chosenCrew, 'agi')} ✨
              {teamPowerForStat(chosenCrew, 'int')}
            </span>
          )}
        </div>
        <div className="max-h-40 overflow-y-auto space-y-1 pr-0.5">
          {eligible.map((v) => {
            const picked = selectedCrew.includes(v.id);
            return (
              <button
                key={v.id}
                type="button"
                onClick={() => toggleMember(v.id)}
                className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg border text-left transition cursor-pointer ${
                  picked
                    ? 'bg-emerald-900/50 border-emerald-400 text-white'
                    : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <VillagerPortrait job={v.job} gender={v.gender} className="!w-7 !h-7 rounded" />
                  <div className="min-w-0">
                    <div className="font-semibold text-xs truncate">{v.name}</div>
                    <div className="text-[10px] text-slate-400">
                      {JOBS_CONFIG[v.job].nameLao} • Lv.{v.level}
                    </div>
                  </div>
                </div>
                <div className="text-[10px] tabular-nums text-slate-300 shrink-0">
                  ⚔️{v.str} ⚡{v.agi} ✨{v.int}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <button
        type="button"
        disabled={!canLaunch}
        onClick={() => {
          const res = launchExpedition(
            selectedSiteId,
            chosenCrew.map((c) => c.id)
          );
          if (res.ok) {
            setSelectedCrew([]);
            showNotification('⛵ ທີມສຳຫຼວດອອກເດີນທາງຈາກທ່າເຮືອແລ້ວ!');
          } else if (res.reason) {
            showNotification(res.reason);
          }
        }}
        className={`${wide} bg-cyan-600 hover:bg-cyan-500 text-white`}
      >
        <span>⛵ ອອກເດີນທາງ (ສະບຽງ {EXPEDITION_RATIONS_FOOD} ອາຫານ)</span>
      </button>
    </div>
  );
};

/** Sacred Monument (Ancient Altar) Victory Ritual Card. */
const AncientAltarCard: React.FC = () => {
  const relics = useGameStore((s) => s.relics);
  const altarCharged = useGameStore((s) => s.altarCharged);
  const bossDefeated = useGameStore((s) => s.bossDefeated);
  const hasActiveBoss = useGameStore((s) => s.enemies.some((e) => e.isBoss));
  const chargeAncientAltar = useGameStore((s) => s.chargeAncientAltar);
  const summonFinalBossFromAltar = useGameStore((s) => s.summonFinalBossFromAltar);
  const showNotification = useUIStore((s) => s.showNotification);

  return (
    <div className="bg-amber-950/50 border border-amber-400/45 rounded-xl p-3 space-y-3 text-xs">
      <div className="space-y-1">
        <div className="font-bold text-amber-200 flex items-center justify-between">
          <span>⛩️ ທາດສັກສິດບູຮານ</span>
          <span className="text-cyan-300 tabular-nums">
            {altarCharged ? '💎 3/3 ຄົບແລ້ວ' : `💎 ${relics} / 3`}
          </span>
        </div>
        <p className="text-[11px] text-slate-300 leading-relaxed">
          {bossDefeated && altarCharged
            ? '👑 ທ່ານໄດ້ປາບບອສສຸດທ້າຍ ແລະ ປົດປ່ອຍດິນແດນແລ້ວ!'
            : altarCharged
            ? 'ແສງທາດສັກສິດພ້ອມແລ້ວ! ຈູດແສງເພື່ອທ້າທາຍຫົວໜ້າໂຈນປ່າຄັ້ງສຸດທ້າຍ ແລະ ຄວ້າໄຊຊະນະ.'
            : 'ຮວບຮວມ 💎 ຫີນສັກສິດ 3 ກ້ອນ ຈາກການອອກສຳຫຼວດທາງເຮືອ, ຄືນຈັນສີເລືອດ ຫຼື ມິນິບອສ (ໝີຍັກ/ຫົວໜ້າກອງໂຈນ) ແລ້ວນຳມາບັນຈຸທີ່ນີ້.'}
        </p>
      </div>

      {!altarCharged ? (
        <button
          type="button"
          disabled={relics < 3}
          onClick={() => {
            const res = chargeAncientAltar();
            showNotification(
              res.ok
                ? '⛩️ ບັນຈຸຫີນສັກສິດ 3 ກ້ອນສຳເລັດ! ທາດສັກສິດເປັ່ງແສງທອງແລ້ວ!'
                : res.reason ?? ''
            );
          }}
          className={`${wide} bg-amber-600 hover:bg-amber-500 text-white`}
        >
          <span>💎 ບັນຈຸຫີນສັກສິດ ({Math.min(relics, 3)}/3)</span>
        </button>
      ) : !bossDefeated ? (
        <button
          type="button"
          disabled={hasActiveBoss}
          onClick={() => {
            const res = summonFinalBossFromAltar();
            showNotification(
              res.ok
                ? '🔥 ຈູດແສງທາດສັກສິດແລ້ວ! ຫົວໜ້າໂຈນປ່າບຸກມາແລ້ວ ກະກຽມປ້ອງກັນ!'
                : res.reason ?? ''
            );
          }}
          className={`${wide} bg-rose-600 hover:bg-rose-500 text-white`}
        >
          <span>
            {hasActiveBoss
              ? '⚔️ ຫົວໜ້າໂຈນປ່າກຳລັງບຸກໂຈມຕີ!'
              : '🔥 ຈູດແສງທາດສັກສິດ — ທ້າທາຍບອສສຸດທ້າຍ!'}
          </span>
        </button>
      ) : (
        <div className="text-center text-emerald-300 font-bold py-1">
          🏆 ໄຊຊະນະແຫ່ງທາດສັກສິດສຳເລັດແລ້ວ!
        </div>
      )}
    </div>
  );
};

const GearStoreView: React.FC = () => {
  const gear = useGameStore((s) => s.gear);
  const resources = useGameStore((s) => s.resources);
  const buildings = useGameStore((s) => s.buildings);
  const autoEquipFromStore = useGameStore((s) => s.autoEquipFromStore);
  const showNotification = useUIStore((s) => s.showNotification);
  const used = totalGearCount(gear);
  const cap = gearCapacity(buildings);
  const mCap = mineralCapacity(buildings);

  return (
    <div className="space-y-2.5 text-xs">
      {/* Mineral stockpile section */}
      <div className="bg-white/10 px-3 py-2 rounded-lg space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-slate-200">🪨 ຫີນ & ແຮ່ທາດ</span>
          <span className="text-[11px] text-slate-400">ຄວາມຈຸຊະນິດລະ {mCap}</span>
        </div>
        <div className="flex items-center justify-between text-slate-300">
          <span>🪨 ກ້ອນຫີນ (Stone)</span>
          <span className="font-bold text-slate-100 tabular-nums">
            {resources.stone} / {mCap}
          </span>
        </div>
        <div className="flex items-center justify-between text-slate-300">
          <span>⚔️ ເຫຼັກ (Iron)</span>
          <span className="font-bold text-sky-300 tabular-nums">
            {resources.iron} / {mCap}
          </span>
        </div>
        <div className="flex items-center justify-between text-slate-300">
          <span>⬛ ຖ່ານຫີນ (Coal)</span>
          <span className="font-bold text-amber-300 tabular-nums">
            {resources.coal} / {mCap}
          </span>
        </div>
      </div>

      {/* Crafted equipment section */}
      <div className="flex items-center justify-between bg-white/10 px-3 py-2 rounded-lg">
        <span className="text-slate-300">🎒 ອຸປະກອນໃນສາງ</span>
        <span className="font-bold text-amber-300 tabular-nums">
          {used} / {cap}
        </span>
      </div>

      <button
        type="button"
        disabled={used === 0}
        onClick={() => {
          const { equipped } = autoEquipFromStore();
          showNotification(
            equipped > 0
              ? `⚡ ຕິດຕັ້ງອຸປະກອນອັດຕະໂນມັດແລ້ວ ${equipped} ຊິ້ນ!`
              : '✅ ຊາວບ້ານທຸກຄົນໃສ່ອຸປະກອນທີ່ເໝາະສົມສູງສຸດແລ້ວ'
          );
        }}
        className={`${wide} !py-2 !text-xs bg-emerald-600/85 hover:bg-emerald-500 text-white`}
      >
        <Zap className="w-3.5 h-3.5" />
        <span>⚡ ໃສ່ອຸປະກອນອັດຕະໂນມັດ</span>
      </button>

      <ul className="space-y-1.5">
        {EQUIPMENT_LIST.map((item) => (
          <li
            key={item.id}
            className="flex items-center justify-between bg-white/5 px-3 py-2 rounded-lg"
          >
            <div className="min-w-0 pr-2">
              <div className="font-semibold text-slate-100">{item.nameLao}</div>
              <div className="text-[11px] text-slate-400 truncate">{item.summary}</div>
            </div>
            <span className="font-bold text-sm text-emerald-300 tabular-nums shrink-0">
              ×{gear[item.id] ?? 0}
            </span>
          </li>
        ))}
      </ul>
      <p className="text-[11px] text-slate-400 leading-relaxed">
        💡 ກົດປຸ່ມດ້ານເທິງເພື່ອແຈກຂອງທັງໝົດ ຫຼື ກົດໃສ່ຊາວບ້ານເທິງແຜນທີ່ເພື່ອປ່ຽນເອງ.
      </p>
    </div>
  );
};

const CraftQueueSection: React.FC<{ building: BuildingEntity }> = ({ building }) => {
  const gear = useGameStore((s) => s.gear);
  const queueCraft = useGameStore((s) => s.queueCraft);
  const target = useUIStore((s) => s.guide?.target);
  const [tierTab, setTierTab] = useState<1 | 2>(1);
  const allItems = itemsForBuilding(building.type, building.level);
  if (allItems.length === 0) return null;

  const hasTier2 = building.type === 'toolsmith' && building.level >= 2;
  const items = hasTier2 ? allItems.filter((it) => it.tier === tierTab) : allItems;

  return (
    <section className="space-y-1.5 pt-2 border-t border-white/15">
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-xs font-semibold text-amber-200">ຄິວສັ່ງຜະລິດ (ເຂົ້າສາງເກັບເຄື່ອງ)</h4>
      </div>
      {hasTier2 && (
        <div className="grid grid-cols-2 gap-1 text-[11px]">
          <button
            onClick={() => setTierTab(1)}
            className={`py-1 rounded font-semibold cursor-pointer transition ${
              tierTab === 1
                ? 'bg-amber-500/25 text-amber-200 border border-amber-400/60'
                : 'bg-white/5 text-slate-400 hover:text-white'
            }`}
          >
            ຂັ້ນ 1: ເຫຼັກ
          </button>
          <button
            onClick={() => setTierTab(2)}
            className={`py-1 rounded font-semibold cursor-pointer transition ${
              tierTab === 2
                ? 'bg-sky-500/25 text-sky-200 border border-sky-400/60'
                : 'bg-white/5 text-slate-400 hover:text-white'
            }`}
          >
            ຂັ້ນ 2: ເຫຼັກກ້າ
          </button>
        </div>
      )}
      <ul className="space-y-1.5">
        {items.map((item) => {
          const queued = building.craftQueue?.[item.id] ?? 0;
          const inStock = gear[item.id] ?? 0;
          return (
            <li
              key={item.id}
              className="bg-white/10 rounded-lg p-2 space-y-1 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-semibold text-slate-100">{item.nameLao}</div>
                  <div className="text-[11px] text-amber-200">{formatCost(item.cost)}</div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => queueCraft(building.id, item.id, -1)}
                    disabled={queued <= 0}
                    aria-label={`ຫຼຸດຄິວ ${item.nameLao}`}
                    className="w-10 h-10 flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 active:scale-95 transition disabled:opacity-30 cursor-pointer"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="w-6 text-center font-bold tabular-nums text-amber-300">
                    {queued}
                  </span>
                  <button
                    onClick={() => queueCraft(building.id, item.id, 1)}
                    aria-label={`ເພີ່ມຄິວ ${item.nameLao}`}
                    className={`w-10 h-10 flex items-center justify-center rounded-xl bg-emerald-600/85 hover:bg-emerald-500 active:scale-95 transition cursor-pointer ${
                      target === `craft:${item.id}` ? 'guide-glow' : ''
                    }`}
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span className="truncate pr-2">{item.summary}</span>
                <span className="shrink-0 text-slate-300">ໃນສາງ: {inStock}</span>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
};

const HouseFirewoodCard: React.FC<{ building: BuildingEntity }> = ({ building }) => {
  const season = useGameStore((s) => s.season);
  const activeNightEvent = useGameStore((s) => s.activeNightEvent);
  if (building.type !== 'house' || !building.isConstructed) return null;

  const stock = building.firewoodStock ?? 0;
  const blizzard = activeNightEvent === 'blizzard';
  const need = houseMinFuelNeeded(season, blizzard);
  const burn = houseNightBurn(building, season, blizzard);
  const pct = Math.min(100, Math.round((stock / HOUSE_FIREWOOD_CAPACITY) * 100));
  const heated = Boolean(building.heatedTonight);
  const isEmpty = stock <= 0 && !heated;
  const isLow = !heated && stock > 0 && stock < need;

  return (
    <div
      className={`rounded-xl border px-3 py-2 space-y-1.5 text-xs ${
        isEmpty
          ? 'bg-rose-950/45 border-rose-500/45'
          : heated
          ? 'bg-amber-950/35 border-amber-500/40'
          : 'bg-white/[0.07] border-white/15'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold text-slate-100">🪵 ຟືນໃນເຮືອນ</span>
        <span
          className={`font-bold tabular-nums ${
            isEmpty ? 'text-rose-300' : isLow ? 'text-amber-300' : 'text-emerald-300'
          }`}
        >
          {stock} / {HOUSE_FIREWOOD_CAPACITY}
        </span>
      </div>
      <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
        <div
          className={`h-full transition-all ${
            isEmpty ? 'bg-rose-500' : isLow ? 'bg-amber-400' : 'bg-orange-400'
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className={isEmpty ? 'text-rose-200 font-semibold' : 'text-slate-300'}>
          {heated
            ? '🔥 ເຕົາໄຟອຸ່ນຄືນນີ້'
            : isEmpty
            ? '🥶 ຂາດຟືນ! ຊາວບ້ານຈະໜາວຕອນນອນ'
            : isLow
            ? '🪵 ຟືນໃກ້ໝົດ (ຈະໄປເອົາກ່ອນນອນ)'
            : '✅ ພ້ອມສຳລັບຄືນນີ້'}
        </span>
        <span className="text-slate-400 tabular-nums shrink-0">
          ~{Number.isInteger(burn) ? burn : burn.toFixed(1)}/ຄືນ
        </span>
      </div>
    </div>
  );
};

const MineStockCard: React.FC<{ building: BuildingEntity }> = ({ building }) => {
  const villagers = useGameStore((s) => s.villagers);
  if (!isMineBuilding(building.type)) return null;
  const stock = building.oreStock ?? 0;
  const cap = mineStockCapacity(building);
  const pct = Math.min(100, Math.round((stock / cap) * 100));
  const res = MINE_RESOURCE[building.type];
  const label =
    res === 'stone'
      ? '🪨 ກອງຫີນທີ່ເໝືອງ'
      : res === 'iron'
      ? '⚔️ ກອງແຮ່ເຫຼັກທີ່ເໝືອງ'
      : '⬛ ກອງຖ່ານຫີນທີ່ເໝືອງ';
  const haulers = workersAt(villagers, building.id, 'mine_hauler').length;

  return (
    <div className="rounded-xl bg-white/[0.07] border border-white/15 px-3 py-2 space-y-1.5 text-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold text-slate-100">{label}</span>
        <span className={`font-bold tabular-nums ${stock >= cap ? 'text-amber-300' : 'text-sky-300'}`}>
          {stock} / {cap}
        </span>
      </div>
      <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
        <div
          className={`h-full transition-all ${stock >= cap ? 'bg-amber-400' : 'bg-sky-400'}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      {haulers === 0 && (
        <p className="text-[11px] text-amber-200 leading-snug">
          💡 ຈ້າງ <strong>ຄົນເກັບແຮ່</strong> ເພື່ອຂົນແຮ່ຈາກກອງນີ້ໄປສົ່ງສາງເກັບເຄື່ອງ
        </p>
      )}
    </div>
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
    if (building.type === 'gear_store') return <GearStoreView />;
    if (building.type === 'pier') return <PierExpeditionCard />;
    if (building.type === 'ancient_altar') return <AncientAltarCard />;
    if (isHome) {
      return (
        <div className="space-y-3">
          {building.type === 'house' && <HouseFirewoodCard building={building} />}
          <Residents building={building} />
        </div>
      );
    }
    return <p className="text-xs text-slate-300">ອາຄານນີ້ບໍ່ຕ້ອງໃຊ້ຄົນເຮັດວຽກ.</p>;
  }

  if (picking) return <WorkerPicker building={building} job={picking} onDone={stopPicking} />;

  const idle = villagers.filter((v) => v.job === 'laborer').length;

  return (
    <div className="space-y-3">
      {isVillageCenter(building) && <BonfirePowersCard />}
      {isHome && <Residents building={building} />}
      {building.type === 'barracks' && <RallyControl />}
      {(building.type === 'workshop' ||
        building.type === 'tailor' ||
        building.type === 'toolsmith') && <CraftQueueSection building={building} />}
      {isMineBuilding(building.type) && <MineStockCard building={building} />}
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
  const bridgeSpan =
    building.type === 'bridge' ? Math.max(1, building.size[0] * building.size[1]) : 1;
  const cost = campfire
    ? CAMPFIRE_UPGRADE_COST
    : next?.cost && bridgeSpan > 1
    ? Object.fromEntries(Object.entries(next.cost).map(([k, v]) => [k, (v ?? 0) * bridgeSpan]))
    : next?.cost;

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
        (() => {
          const allBuildings = useGameStore.getState().buildings;
          const missingUp = campfire
            ? missingBuildings(CAMPFIRE_UPGRADE_REQUIRES, allBuildings)
            : missingBuildings(next?.requiresBuildings, allBuildings, next?.requiresLevel);
          const lockedUp = missingUp.length > 0;
          return (
            <div className="space-y-1.5">
              {next && <p className="text-slate-300">{next.description}</p>}
              <p className="text-amber-200">ຄ່າໃຊ້ຈ່າຍ: {formatCost(cost)}</p>
              {lockedUp && (
                <p className="text-rose-300">🔒 ຕ້ອງມີ {missingUp.join(' + ')} ກ່ອນ</p>
              )}
              <button
                onClick={upgrade}
                disabled={lockedUp || !canAfford(cost)}
                className={`${wide} bg-emerald-600 hover:bg-emerald-500`}
              >
                <ArrowUpCircle className="w-4 h-4" />
                {campfire ? 'ອັບເກດເປັນສາງກາງໝູ່ບ້ານ' : `ອັບເກດເປັນ Lv.${next?.level}`}
              </button>
            </div>
          );
        })()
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
  const drawerClass = useDrawerClass();
  const { isLandscapeShort } = useMobileLayout();
  const selectBuilding = useUIStore((s) => s.selectBuilding);
  const pickingJob = useUIStore((s) => s.pickingJob);
  const villagers = useGameStore((s) => s.villagers);

  const config = BUILDINGS_CONFIG[building.type];
  const jobs = workplaceSlots(building);
  // People shown on the first tab: workers, plus residents of a home
  const slots = jobs.reduce((total, j) => total + j.slots, 0) + homeCapacity(building);
  const hired =
    jobs.reduce((total, j) => total + workersAt(villagers, building.id, j.job).length, 0) +
    residentsOf(villagers, building.id).length;

  const tabIconCls = isLandscapeShort ? 'w-4 h-4' : 'w-5 h-5';
  const tabs: { id: Tab; label: string; icon: React.ReactNode }[] = [
    { id: 'workers', label: slots ? `${hired}/${slots}` : 'ຄົນ', icon: <User className={tabIconCls} /> },
    { id: 'resources', label: 'ຂໍ້ມູນ', icon: <Package className={tabIconCls} /> },
    { id: 'more', label: 'ເພີ່ມເຕີມ', icon: <Menu className={tabIconCls} /> },
  ];

  // In short phone landscape while picking a worker, hide the tab bar so candidates get maximum vertical space
  const compactPicking = isLandscapeShort && tab === 'workers' && pickingJob !== null;

  return (
    <aside
      aria-label={config.nameLao}
      className={`${drawerClass} flex flex-col bg-slate-950/92 backdrop-blur-md border border-white/15 shadow-2xl text-white overflow-hidden`}
    >
      <header className={`flex items-center gap-2.5 shrink-0 ${isLandscapeShort ? 'px-2.5 py-2' : 'p-3'}`}>
        <BuildingThumb
          type={building.type}
          level={building.level}
          className={isLandscapeShort ? '!w-10 !h-10 rounded-lg' : 'rounded-lg'}
        />
        <div className="flex-1 min-w-0">
          <h3 className={`font-semibold truncate ${isLandscapeShort ? 'text-sm' : 'text-lg font-light'}`}>
            {config.nameLao}
          </h3>
          <p className="text-xs text-slate-400 truncate">
            {building.isConstructed
              ? `${config.nameEn} • Lv.${building.level}`
              : `ກຳລັງກໍ່ສ້າງ ${building.constructionProgress}%`}
          </p>
          {!isLandscapeShort && (
            <p className="text-xs text-slate-300 line-clamp-2">
              {config.levels.find((l) => l.level === building.level)?.description}
            </p>
          )}
        </div>
        <button
          onClick={() => selectBuilding(null)}
          aria-label="ປິດ"
          className="w-10 h-10 flex items-center justify-center shrink-0 rounded-xl bg-white/8 hover:bg-white/15 active:scale-95 transition cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </header>

      {!compactPicking && (
        <div role="tablist" className="flex justify-around border-b border-white/25 shrink-0 bg-black/25">
          {tabs.map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`flex items-center justify-center gap-1.5 flex-1 border-b-2 text-xs font-medium cursor-pointer transition-colors ${
                isLandscapeShort ? 'flex-row py-2' : 'flex-col py-1.5 gap-0.5'
              } ${
                tab === t.id
                  ? 'border-amber-400 text-white'
                  : 'border-transparent text-slate-400 hover:text-white'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </div>
      )}

      <div role="tabpanel" className={`flex-1 overflow-y-auto ${isLandscapeShort ? 'p-2.5' : 'p-3'}`}>
        {tab === 'workers' && <Workers building={building} />}
        {tab === 'resources' && <Resources building={building} />}
        {tab === 'more' && <More building={building} />}
      </div>
    </aside>
  );
};
