import { RESOURCE_LABELS } from '../../utils/cost';
import React, { useEffect, useState } from 'react';
import {
  X,
  Heart,
  Flame,
  Utensils,
  Target,
  Briefcase,
  ChevronLeft,
  Feather,
  Swords,
  Zap,
  Sparkles,
  Check,
} from 'lucide-react';
import { useUIStore } from '../../store/useUIStore';
import { useGameStore } from '../../store/useGameStore';
import {
  canEquipItem,
  EQUIPMENT_CONFIG,
  EQUIPMENT_LIST,
  haulLoadFor,
  mineralCapacity,
} from '../../data/equipment';
import { employerOf } from '../../data/workplaces';
import { BUILDINGS_CONFIG } from '../../data/buildingsConfig';
import { EquipmentId, VillagerEntity } from '../../types/game.types';
import { JOBS_CONFIG } from '../../data/jobsConfig';
import {
  MAX_VILLAGER_LEVEL,
  TRAITS_CONFIG,
  veteranRankFor,
  xpToNextLevel,
} from '../../data/villagerStats';
import { BuildingPanel } from './BuildingPanel';
import { VillagerPortrait } from './VillagerPortrait';
import { useDrawerClass } from './panelStyles';

function equipmentEmoji(id?: EquipmentId): string {
  if (!id) return '';
  if (id === 'leather_coat' || id === 'fur_coat') return '🧥';
  if (id === 'leather_pack') return '🎒';
  if (id === 'iron_armor' || id === 'steel_armor') return '🦺';
  if (id === 'wooden_spear') return '🔱';
  if (id === 'wooden_bow' || id === 'iron_bow' || id === 'steel_bow') return '🏹';
  if (id === 'flame_sword') return '🔥';
  if (id === 'iron_sword' || id === 'steel_sword') return '⚔️';
  if (id === 'iron_shield' || id === 'steel_shield') return '🛡️';
  if (id === 'iron_tool' || id === 'steel_tool') return '🛠️';
  if (id === 'wooden_cart' || id === 'steel_cart') return '🛒';
  return '';
}

/** Bonfire 2 inspired Villager Inspector panel. */
const VillagerInspectorPanel: React.FC<{ villager: VillagerEntity }> = ({ villager }) => {
  const previousBuildingId = useUIStore((s) => s.previousBuildingId);
  const returnToJobPanel = useUIStore((s) => s.returnToJobPanel);
  const selectBuilding = useUIStore((s) => s.selectBuilding);
  const selectVillager = useUIStore((s) => s.selectVillager);
  const toggleJobPanel = useUIStore((s) => s.toggleJobPanel);
  const showNotification = useUIStore((s) => s.showNotification);
  const guideTarget = useUIStore((s) => s.guide?.target);
  const setActiveEquipSlot = useUIStore((s) => s.setActiveEquipSlot);

  const gear = useGameStore((s) => s.gear);
  const equipItem = useGameStore((s) => s.equipItem);
  const unequipSlot = useGameStore((s) => s.unequipSlot);
  const renameVillager = useGameStore((s) => s.renameVillager);
  const sayVillager = useGameStore((s) => s.sayVillager);
  const employer = useGameStore((s) => employerOf(villager, s.buildings));

  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(villager.name);
  const [activeSlot, setActiveSlot] = useState<'hand' | 'body' | null>(null);
  const drawerClass = useDrawerClass();

  useEffect(() => {
    setActiveEquipSlot(activeSlot);
    return () => setActiveEquipSlot(null);
  }, [activeSlot, setActiveEquipSlot]);

  useEffect(() => {
    setNameDraft(villager.name);
    setEditingName(false);
    setActiveSlot(null);
  }, [villager.id, villager.name]);

  const jobCfg = JOBS_CONFIG[villager.job];
  const traitCfg = TRAITS_CONFIG[villager.trait] ?? TRAITS_CONFIG.diligent;
  const isMaxLevel = villager.level >= MAX_VILLAGER_LEVEL;
  const nextXp = xpToNextLevel(villager.level);
  const xpPct = isMaxLevel ? 100 : Math.min(100, Math.round((villager.xp / nextXp) * 100));

  const hpPct = villager.maxHp > 0 ? Math.max(0, Math.min(100, Math.round((villager.hp / villager.maxHp) * 100))) : 0;
  const warmthPct = Math.max(0, Math.min(100, Math.round(villager.warmth)));
  const hungerPct = Math.max(0, Math.min(100, Math.round(villager.hunger)));

  const handleBack = () => {
    if (previousBuildingId) {
      selectBuilding(previousBuildingId);
    } else if (returnToJobPanel) {
      toggleJobPanel();
    } else {
      selectVillager(null);
    }
  };

  const commitName = () => {
    const trimmed = nameDraft.trim();
    if (trimmed && trimmed !== villager.name) {
      renameVillager(villager.id, trimmed);
    }
    setEditingName(false);
  };

  // Determine carried resource for the 3rd diamond slot
  const carryingRes =
    villager.carryingAmount > 0 && villager.carryingResource
      ? {
          label: RESOURCE_LABELS[villager.carryingResource]?.name ?? villager.carryingResource,
          icon: RESOURCE_LABELS[villager.carryingResource]?.icon ?? '📦',
          amount: villager.carryingAmount,
          detail: `ກຳລັງແບກ ${RESOURCE_LABELS[villager.carryingResource]?.name ?? villager.carryingResource} +${villager.carryingAmount}`,
        }
      : (villager.pouchAmount ?? 0) > 0 && villager.pouchResource
      ? {
          label: RESOURCE_LABELS[villager.pouchResource]?.name ?? villager.pouchResource,
          icon: RESOURCE_LABELS[villager.pouchResource]?.icon ?? '📦',
          amount: villager.pouchAmount ?? 0,
          detail: `ຖົງຕິດຕົວ (ໄປໄຊຕ໌ກໍ່ສ້າງ): ${RESOURCE_LABELS[villager.pouchResource]?.name ?? villager.pouchResource} ${villager.pouchAmount}/${haulLoadFor(villager)}`,
        }
      : null;

  const slotOptions = activeSlot
    ? EQUIPMENT_LIST.filter(
        (item) => item.slot === activeSlot && canEquipItem(villager.job, item.id)
      )
    : [];
  const activeEquipped =
    activeSlot === 'hand'
      ? villager.equippedHand
      : activeSlot === 'body'
      ? villager.equippedBody
      : undefined;

  return (
    <aside className={`${drawerClass} overflow-y-auto bg-slate-950/92 backdrop-blur-md border border-white/15 shadow-2xl text-slate-100 flex flex-col`}>
      {/* Top Back Bar */}
      <button
        onClick={handleBack}
        className="w-full flex items-center gap-2 px-3.5 py-2.5 bg-slate-200/90 hover:bg-white text-slate-950 font-bold text-xs tracking-wide transition cursor-pointer shrink-0"
      >
        <ChevronLeft className="w-4 h-4 stroke-[2.5]" />
        <span>ກັບຄືນ</span>
      </button>

      <div className="p-3.5 space-y-3.5">
        {/* Header: Portrait + Name + Rename + Job + Diamond Level + Status */}
        <div className="flex items-start gap-3 pb-3 border-b border-white/20">
          <VillagerPortrait job={villager.job} gender={villager.gender} size="md" className="border-white/30 rounded-sm" />
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center justify-between gap-1.5">
              {editingName ? (
                <div className="flex items-center gap-1 flex-1 min-w-0">
                  <input
                    value={nameDraft}
                    onChange={(e) => setNameDraft(e.target.value)}
                    onBlur={commitName}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitName();
                      if (e.key === 'Escape') {
                        setNameDraft(villager.name);
                        setEditingName(false);
                      }
                    }}
                    maxLength={24}
                    autoFocus
                    className="w-full bg-slate-900 border border-white/40 rounded px-1.5 py-0.5 text-sm font-bold text-white outline-none"
                  />
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      commitName();
                    }}
                    className="p-1 text-emerald-300 hover:text-emerald-200 cursor-pointer"
                    aria-label="ບັນທຶກຊື່"
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <>
                  <h3 className="font-bold text-base text-white truncate leading-tight">
                    {villager.name}
                  </h3>
                  <button
                    onClick={() => {
                      setNameDraft(villager.name);
                      setEditingName(true);
                    }}
                    title="ປ່ຽນຊື່ຊາວບ້ານ"
                    aria-label="ປ່ຽນຊື່ຊາວບ້ານ"
                    className="p-1 text-slate-300 hover:text-white transition cursor-pointer shrink-0"
                  >
                    <Feather className="w-4 h-4" />
                  </button>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-300">
              <span>{jobCfg.nameLao}</span>
              {(() => {
                const rank = veteranRankFor(villager);
                return rank ? (
                  <span
                    title={`ສັງຫານສັດຕູ ${villager.kills ?? 0} ໂຕ — ໂຈມຕີ +${Math.round(
                      rank.bonus * 100
                    )}%`}
                    className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-amber-200 text-[10px] font-semibold"
                  >
                    {rank.icon} {rank.titleLao}
                  </span>
                ) : null;
              })()}
              {villager.illness === 'poison' && (
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-950/90 border border-lime-400/60 text-lime-300 text-[10px] font-semibold animate-pulse">
                  ☠️ ຕິດພິດ (-HP & ຊ້າລົງ)
                </span>
              )}
              {villager.illness === 'frostbite' && (
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-sky-950/90 border border-sky-400/60 text-sky-200 text-[10px] font-semibold animate-pulse">
                  🥶 ໄຂ້ໜາວ (ພັກໃນເຮືອນ/ໂຮງຢາ)
                </span>
              )}
              {villager.onExpeditionId && (
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-indigo-950/90 border border-indigo-400/60 text-indigo-200 text-[10px] font-semibold">
                  ⛵ ອອກສຳຫຼວດ
                </span>
              )}
            </div>

            {/* Diamond Level Badge + XP Bar */}
            <div className="flex items-center gap-2 pt-0.5">
              <div
                className="w-5 h-5 rotate-45 border border-white/80 bg-slate-900 flex items-center justify-center shrink-0"
                title={isMaxLevel ? 'ລະດັບສູງສຸດ' : `XP: ${villager.xp} / ${nextXp}`}
              >
                <span className="-rotate-45 text-[10px] font-bold text-white leading-none">
                  {villager.level}
                </span>
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between text-[10px] text-slate-300 leading-none mb-1">
                  <span className="tracking-wider">ລະດັບ</span>
                  <span className="text-slate-400 tabular-nums">
                    {isMaxLevel ? 'MAX' : `${villager.xp}/${nextXp} XP`}
                  </span>
                </div>
                <div className="w-full h-0.5 bg-white/15 overflow-hidden">
                  <div
                    className="h-full bg-amber-300 transition-all duration-300"
                    style={{ width: `${xpPct}%` }}
                  />
                </div>
              </div>
            </div>

            <p className="text-[11px] text-slate-300/90 truncate pt-0.5" title={villager.statusText}>
              {villager.statusText}
            </p>
          </div>
        </div>

        {/* 3 Thin Minimalist Stat Bars */}
        <div className="space-y-2.5 text-xs">
          {/* Health */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="flex items-center gap-1.5 text-slate-200 tracking-wide">
                <Heart className="w-3.5 h-3.5 text-white fill-white/90" />
                ພະລັງຊີວິດ
              </span>
              <span className="text-slate-300 tabular-nums">
                {Math.round(villager.hp)} / {villager.maxHp}
              </span>
            </div>
            <div className="w-full h-1 bg-white/15 overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${
                  hpPct < 30 ? 'bg-rose-400' : 'bg-white'
                }`}
                style={{ width: `${hpPct}%` }}
              />
            </div>
          </div>

          {/* Warmth */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="flex items-center gap-1.5 text-slate-200 tracking-wide">
                <Flame className="w-3.5 h-3.5 text-white" />
                ຄວາມອົບອຸ່ນ
              </span>
              <span className="text-slate-300 tabular-nums">{warmthPct}%</span>
            </div>
            <div className="w-full h-1 bg-white/15 overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${
                  warmthPct < 30 ? 'bg-sky-400' : 'bg-white'
                }`}
                style={{ width: `${warmthPct}%` }}
              />
            </div>
          </div>

          {/* Hunger */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="flex items-center gap-1.5 text-slate-200 tracking-wide">
                <Utensils className="w-3.5 h-3.5 text-white" />
                ຄວາມອີ່ມ
              </span>
              <span className="text-slate-300 tabular-nums">{hungerPct}%</span>
            </div>
            <div className="w-full h-1 bg-white/15 overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${
                  hungerPct < 30 ? 'bg-amber-400' : 'bg-white'
                }`}
                style={{ width: `${hungerPct}%` }}
              />
            </div>
          </div>
        </div>

        {/* 3 RPG Attributes Row */}
        <div className="grid grid-cols-3 gap-2 pt-1 text-center">
          <div
            className="flex flex-col items-center gap-0.5 cursor-help"
            title={`ກຳລັງ: ໂຈມຕີ +${villager.str * 2} | HP ສູງສຸດ +${villager.str * 5}`}
          >
            <div className="flex items-center gap-1.5 text-white font-bold text-sm">
              <Swords className="w-3.5 h-3.5 text-slate-300" />
              <span className="tabular-nums">{villager.str}</span>
            </div>
            <span className="text-xs text-slate-300">ກຳລັງ</span>
          </div>

          <div
            className="flex flex-col items-center gap-0.5 cursor-help"
            title={`ຄວາມວ່ອງໄວ: ຍ່າງ ແລະ ເກັບກ່ຽວໄວຂຶ້ນ +${villager.agi * 4}%`}
          >
            <div className="flex items-center gap-1.5 text-white font-bold text-sm">
              <Zap className="w-3.5 h-3.5 text-slate-300" />
              <span className="tabular-nums">{villager.agi}</span>
            </div>
            <span className="text-xs text-slate-300">ຄວາມວ່ອງໄວ</span>
          </div>

          <div
            className="flex flex-col items-center gap-0.5 cursor-help"
            title={`ສະຕິປັນຍາ: ກໍ່ສ້າງ, ຜະລິດ ແລະ XP ໄວຂຶ້ນ +${villager.int * 5}%`}
          >
            <div className="flex items-center gap-1.5 text-white font-bold text-sm">
              <Sparkles className="w-3.5 h-3.5 text-slate-300" />
              <span className="tabular-nums">{villager.int}</span>
            </div>
            <span className="text-xs text-slate-300">ສະຕິປັນຍາ</span>
          </div>
        </div>

        {/* Centered Trait Emblem */}
        <div className="flex flex-col items-center text-center pt-1 pb-2 border-b border-white/20">
          <div
            className="w-11 h-11 border border-white/60 bg-slate-900/90 flex items-center justify-center text-xl shadow-inner mb-1.5"
            title={`${traitCfg.nameLao}: ${traitCfg.description}`}
          >
            <span>{traitCfg.icon}</span>
          </div>
          <div className="text-xs font-semibold text-white">ນິໄສ: {traitCfg.nameLao}</div>
          <div className="text-xs text-slate-300">{traitCfg.description}</div>
          {((villager.kills ?? 0) > 0 || (villager.expeditionsDone ?? 0) > 0) && (
            <div className="mt-1.5 flex items-center justify-center gap-3 text-[11px] text-amber-200/90 tabular-nums">
              {(villager.kills ?? 0) > 0 && <span>⚔️ ສັງຫານ: {villager.kills}</span>}
              {(villager.expeditionsDone ?? 0) > 0 && (
                <span>⛵ ສຳຫຼວດ: {villager.expeditionsDone}</span>
              )}
            </div>
          )}
        </div>

        {/* Inline Equipment Picker Tray (shown when clicking hand or body diamond) */}
        {activeSlot && (
          <div className="bg-slate-900/95 border border-white/20 rounded-lg p-2.5 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-200">
                {activeSlot === 'hand' ? 'ອາວຸດ / ເຄື່ອງມື' : 'ຊຸດ / ເກາະ'}
              </span>
              <div className="flex items-center gap-2">
                {activeEquipped && (
                  <button
                    onClick={() => {
                      unequipSlot(villager.id, activeSlot);
                      setActiveSlot(null);
                    }}
                    className="min-h-9 px-2.5 py-1 rounded-lg bg-rose-900/80 hover:bg-rose-800 text-rose-100 text-xs font-medium cursor-pointer"
                  >
                    ຖອດອອກ
                  </button>
                )}
                <button
                  onClick={() => setActiveSlot(null)}
                  className="w-9 h-9 flex items-center justify-center rounded-lg bg-white/8 text-slate-300 hover:text-white hover:bg-white/15 cursor-pointer"
                  aria-label="ປິດຊ່ອງເລືອກ"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {slotOptions.length === 0 ? (
              <p className="text-[11px] text-slate-400">ອາຊີບນີ້ບໍ່ມີອຸປະກອນທີ່ໃຊ້ໄດ້ໃນຊ່ອງນີ້.</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {slotOptions.map((item) => {
                  const stock = gear[item.id] ?? 0;
                  const already = activeEquipped === item.id;
                  return (
                    <button
                      key={item.id}
                      disabled={already || stock <= 0}
                      onClick={() => {
                        const res = equipItem(villager.id, item.id);
                        if (res.ok) {
                          showNotification(`✅ ຕິດຕັ້ງ ${item.nameLao} ໃຫ້ ${villager.name}`);
                          sayVillager(villager.id, 'ໄດ້ອຸປະກອນໃໝ່ແລ້ວ!');
                          setActiveSlot(null);
                        } else if (res.reason) {
                          showNotification(res.reason);
                        }
                      }}
                      title={item.summary}
                      className={`px-2 py-1 rounded text-[11px] transition ${
                        already
                          ? 'bg-amber-500/20 text-amber-200 border border-amber-400/60 cursor-default'
                          : stock > 0
                          ? `bg-emerald-700/80 hover:bg-emerald-600 text-white cursor-pointer ${
                              guideTarget === `equip-item:${item.id}` ? 'guide-glow' : ''
                            }`
                          : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                      }`}
                    >
                      {item.nameLao} ({stock})
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Bottom 3 Diamond Equipment Slots */}
        <div className="grid grid-cols-3 gap-2 pt-2 pb-1 text-center">
          {/* Hand Slot */}
          <div className="flex flex-col items-center gap-2.5">
            <button
              onClick={() => setActiveSlot(activeSlot === 'hand' ? null : 'hand')}
              title={
                villager.equippedHand
                  ? `${EQUIPMENT_CONFIG[villager.equippedHand].nameLao} — ກົດເພື່ອປ່ຽນ`
                  : 'ກົດເພື່ອຕິດຕັ້ງອາວຸດ/ເຄື່ອງມື'
              }
              className={`w-11 h-11 rotate-45 border flex items-center justify-center transition cursor-pointer ${
                activeSlot === 'hand'
                  ? 'border-amber-300 bg-amber-500/20'
                  : villager.equippedHand
                  ? 'border-white/80 bg-slate-800/90 hover:border-amber-200'
                  : 'border-white/35 bg-slate-900/70 hover:border-white/70'
              } ${guideTarget === 'equip-slot:hand' ? 'guide-glow' : ''}`}
            >
              <span className="-rotate-45 text-base leading-none">
                {villager.equippedHand ? (
                  equipmentEmoji(villager.equippedHand)
                ) : (
                  <span className="text-slate-600 text-xs">—</span>
                )}
              </span>
            </button>
            <div className="text-[10px] leading-tight text-slate-300">
              <div>ອາວຸດ/ເຄື່ອງມື</div>
              {villager.equippedHand && (
                <div className="text-amber-200 font-semibold truncate max-w-[82px]">
                  {EQUIPMENT_CONFIG[villager.equippedHand].nameLao}
                </div>
              )}
            </div>
          </div>

          {/* Body Slot */}
          <div className="flex flex-col items-center gap-2.5">
            <button
              onClick={() => setActiveSlot(activeSlot === 'body' ? null : 'body')}
              title={
                villager.equippedBody
                  ? `${EQUIPMENT_CONFIG[villager.equippedBody].nameLao} — ກົດເພື່ອປ່ຽນ`
                  : 'ກົດເພື່ອຕິດຕັ້ງຊຸດ/ເກາະ'
              }
              className={`w-11 h-11 rotate-45 border flex items-center justify-center transition cursor-pointer ${
                activeSlot === 'body'
                  ? 'border-amber-300 bg-amber-500/20'
                  : villager.equippedBody
                  ? 'border-white/80 bg-slate-800/90 hover:border-amber-200'
                  : 'border-white/35 bg-slate-900/70 hover:border-white/70'
              } ${guideTarget === 'equip-slot:body' ? 'guide-glow' : ''}`}
            >
              <span className="-rotate-45 text-base leading-none">
                {villager.equippedBody ? (
                  equipmentEmoji(villager.equippedBody)
                ) : (
                  <span className="text-slate-600 text-xs">—</span>
                )}
              </span>
            </button>
            <div className="text-[10px] leading-tight text-slate-300">
              <div>ຊຸດ/ເກາະ</div>
              {villager.equippedBody && (
                <div className="text-amber-200 font-semibold truncate max-w-[82px]">
                  {EQUIPMENT_CONFIG[villager.equippedBody].nameLao}
                </div>
              )}
            </div>
          </div>

          {/* Carry Slot (read-only) */}
          <div className="flex flex-col items-center gap-2.5">
            <div
              title={carryingRes ? carryingRes.detail : 'ຍັງບໍ່ໄດ້ແບກຫຍັງ'}
              className={`w-11 h-11 rotate-45 border flex items-center justify-center ${
                carryingRes
                  ? 'border-white/75 bg-slate-800/90'
                  : 'border-white/25 bg-slate-900/60'
              }`}
            >
              <div className="-rotate-45 flex flex-col items-center justify-center leading-none">
                {carryingRes ? (
                  <>
                    <span className="text-sm">{carryingRes.icon}</span>
                    <span className="text-[9px] font-bold text-amber-200 tabular-nums">
                      {carryingRes.amount}
                    </span>
                  </>
                ) : (
                  <X className="w-4 h-4 text-white/40" />
                )}
              </div>
            </div>
            <div className="text-[10px] leading-tight text-slate-300">
              <div>ຂອງທີ່ແບກ</div>
              {carryingRes && (
                <div className="text-sky-200 font-semibold truncate max-w-[82px]">
                  {carryingRes.label}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Workplace Link */}
        <div className="border-t border-white/15 pt-2.5 text-xs">
          {employer ? (
            <button
              onClick={() => selectBuilding(employer.id)}
              className="w-full py-2 px-3 rounded-lg bg-slate-900/80 hover:bg-slate-800 border border-white/15 flex items-center justify-center gap-1.5 text-slate-200 cursor-pointer transition"
            >
              <Briefcase className="w-3.5 h-3.5 text-amber-300" />
              <span>ເຮັດວຽກຢູ່ {BUILDINGS_CONFIG[employer.type].nameLao}</span>
            </button>
          ) : (
            <p className="text-center text-[11px] text-slate-400">
              ກົດໃສ່ອາຄານ ແລ້ວເພີ່ມຄົນ ເພື່ອໃຫ້ອາຊີບ.
            </p>
          )}
        </div>
      </div>
    </aside>
  );
};

export const Inspector: React.FC = () => {
  const selectedBuildingId = useUIStore((s) => s.selectedBuildingId);
  const selectedNatureId = useUIStore((s) => s.selectedNatureId);
  const selectedVillagerId = useUIStore((s) => s.selectedVillagerId);
  const selectedEnemyId = useUIStore((s) => s.selectedEnemyId);

  if (!selectedBuildingId && !selectedNatureId && !selectedVillagerId && !selectedEnemyId) {
    return null;
  }

  return (
    <InspectorContent
      selectedBuildingId={selectedBuildingId}
      selectedNatureId={selectedNatureId}
      selectedVillagerId={selectedVillagerId}
      selectedEnemyId={selectedEnemyId}
    />
  );
};

const InspectorContent: React.FC<{
  selectedBuildingId: string | null;
  selectedNatureId: string | null;
  selectedVillagerId: string | null;
  selectedEnemyId: string | null;
}> = ({ selectedBuildingId, selectedNatureId, selectedVillagerId, selectedEnemyId }) => {
  const selectNature = useUIStore((s) => s.selectNature);
  const selectEnemy = useUIStore((s) => s.selectEnemy);
  const drawerClass = useDrawerClass();
  const showNotification = useUIStore((s) => s.showNotification);

  const buildings = useGameStore((s) => s.buildings);
  const natureNodes = useGameStore((s) => s.natureNodes);
  const villagers = useGameStore((s) => s.villagers);
  const enemies = useGameStore((s) => s.enemies);
  const priorityNatureIds = useGameStore((s) => s.priorityNatureIds);
  const markNaturePriority = useGameStore((s) => s.markNaturePriority);

  const building = buildings.find((b) => b.id === selectedBuildingId);
  const natureNode = natureNodes.find((n) => n.id === selectedNatureId);
  const villager = villagers.find((v) => v.id === selectedVillagerId);
  const enemy = enemies.find((e) => e.id === selectedEnemyId);

  if (!building && !natureNode && !villager && !enemy) return null;

  // 1. Building: workers, output and upgrades
  if (building) return <BuildingPanel key={building.id} building={building} />;

  // 2. Villager Inspector (Bonfire 2 style)
  if (villager) return <VillagerInspectorPanel villager={villager} />;

  // 3. Enemy Inspector
  if (enemy) {
    return (
      <aside className={`${drawerClass} overflow-y-auto bg-slate-900/95 backdrop-blur-md border border-rose-700/80 p-4 shadow-2xl text-slate-100`}>
        <div className="flex items-start justify-between border-b border-slate-800 pb-2.5 mb-3">
          <div>
            <h3 className="font-bold text-sm text-rose-400">{enemy.nameLao}</h3>
            <p className="text-xs text-slate-400">ໄພຄຸກຄາມຕໍ່ໝູ່ບ້ານ</p>
          </div>
          <button
            onClick={() => selectEnemy(null)}
            aria-label="ປິດ"
            className="w-10 h-10 flex items-center justify-center shrink-0 rounded-xl bg-white/8 text-slate-300 hover:bg-slate-800 hover:text-white active:scale-95 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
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
      rock: {
        title: natureNode.infinite ? '🪨 ແຫຼ່ງຫີນໃຫຍ່ (Stone Deposit)' : '🪨 ກ້ອນຫີນ (Stone)',
        yieldText: 'ຫີນ (Stone)',
      },
      iron_ore: {
        title: natureNode.infinite ? '⚔️ ແຫຼ່ງແຮ່ເຫຼັກ (Iron Deposit)' : '⚔️ ສາຍແຮ່ເຫຼັກ (Iron Ore)',
        yieldText: 'ເຫຼັກ (Iron)',
      },
      coal_ore: {
        title: '⬛ ແຫຼ່ງຖ່ານຫີນ (Coal Deposit)',
        yieldText: 'ຖ່ານຫີນ (Coal)',
      },
      berry: { title: '🍒 ພຸ່ມໝາກໄມ້ປ່າ (Berry Bush)', yieldText: 'ອາຫານ (Food)' },
      mushroom: { title: '🍄 ເຫັດປ່າ (Wild Mushroom)', yieldText: 'ອາຫານ (Food)' },
      herb: { title: '🌿 ພຸ່ມສະໝຸນໄພ (Medicinal Herb)', yieldText: 'ສະໝຸນໄພ (Herb)' },
    }[natureNode.type];

    return (
      <aside className={`${drawerClass} overflow-y-auto bg-slate-900/95 backdrop-blur-md border border-slate-700/80 p-4 shadow-2xl text-slate-100`}>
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
            className="w-10 h-10 flex items-center justify-center shrink-0 rounded-xl bg-white/8 text-slate-300 hover:bg-slate-800 hover:text-white active:scale-95 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="bg-slate-800/70 px-3 py-2 rounded-xl text-xs flex items-center justify-between mb-3">
          <span className="text-slate-300">ຊັບພະຍາກອນຄົງເຫຼືອ:</span>
          <span className="font-bold text-amber-300">
            {natureNode.infinite
              ? `∞ ບໍ່ມີວັນໝົດ (${labels.yieldText})`
              : `${natureNode.amount} / ${natureNode.maxAmount} ${labels.yieldText}`}
          </span>
        </div>

        {(natureNode.type === 'rock' || natureNode.type === 'iron_ore') &&
          mineralCapacity(buildings) <= 0 && (
            <div className="mb-3 px-3 py-2 rounded-xl bg-amber-950/60 border border-amber-600/50 text-[11px] text-amber-200 leading-relaxed">
              🔒 ຕ້ອງສ້າງ <strong>ສາງເກັບເຄື່ອງ</strong> ກ່ອນຈຶ່ງເກັບສະສົມຫີນ/ແຮ່ທາດເຂົ້າສາງໄດ້ (ຍັງຂົນໄປໄຊຕ໌ກໍ່ສ້າງໄດ້).
            </div>
          )}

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
