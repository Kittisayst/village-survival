import React from 'react';
import {
  ArrowUpCircle,
  Trash2,
  X,
  Hammer,
  Heart,
  MapPin,
  Target,
  Briefcase,
  Package,
  Swords,
  UserPlus,
} from 'lucide-react';
import { useUIStore } from '../../store/useUIStore';
import { useGameStore } from '../../store/useGameStore';
import {
  BUILDINGS_CONFIG,
  CAMPFIRE_UPGRADE_COST,
  isVillageCenter,
} from '../../data/buildingsConfig';
import { JOB_LIST, JOBS_CONFIG } from '../../data/jobsConfig';
import { Resources } from '../../types/game.types';

export const Inspector: React.FC = () => {
  const selectedBuildingId = useUIStore((s) => s.selectedBuildingId);
  const selectedNatureId = useUIStore((s) => s.selectedNatureId);
  const selectedVillagerId = useUIStore((s) => s.selectedVillagerId);
  const selectedEnemyId = useUIStore((s) => s.selectedEnemyId);
  const selectBuilding = useUIStore((s) => s.selectBuilding);
  const selectNature = useUIStore((s) => s.selectNature);
  const selectVillager = useUIStore((s) => s.selectVillager);
  const selectEnemy = useUIStore((s) => s.selectEnemy);
  const showNotification = useUIStore((s) => s.showNotification);

  const buildings = useGameStore((s) => s.buildings);
  const natureNodes = useGameStore((s) => s.natureNodes);
  const villagers = useGameStore((s) => s.villagers);
  const enemies = useGameStore((s) => s.enemies);
  const priorityNatureIds = useGameStore((s) => s.priorityNatureIds);
  const upgradeBuilding = useGameStore((s) => s.upgradeBuilding);
  const demolishBuilding = useGameStore((s) => s.demolishBuilding);
  const advanceBuildingConstruction = useGameStore((s) => s.advanceBuildingConstruction);
  const harvestNatureNode = useGameStore((s) => s.harvestNatureNode);
  const markNaturePriority = useGameStore((s) => s.markNaturePriority);
  const setVillagerJob = useGameStore((s) => s.setVillagerJob);
  const changeJobCount = useGameStore((s) => s.changeJobCount);
  const canAfford = useGameStore((s) => s.canAfford);

  const building = buildings.find((b) => b.id === selectedBuildingId);
  const natureNode = natureNodes.find((n) => n.id === selectedNatureId);
  const villager = villagers.find((v) => v.id === selectedVillagerId);
  const enemy = enemies.find((e) => e.id === selectedEnemyId);

  if (!building && !natureNode && !villager && !enemy) return null;

  const formatCost = (cost: Partial<Resources>) => {
    const items: string[] = [];
    if (cost.wood) items.push(`🪵 ໄມ້ ${cost.wood}`);
    if (cost.stone) items.push(`🪨 ຫີນ ${cost.stone}`);
    if (cost.iron) items.push(`⚔️ ເຫຼັກ ${cost.iron}`);
    return items.join(' • ');
  };

  // 1. Building Inspector
  if (building) {
    const config = BUILDINGS_CONFIG[building.type];
    const currentLevelCfg = config.levels.find((l) => l.level === building.level);
    const nextLevelCfg = config.levels.find((l) => l.level === building.level + 1);
    const canUpgrade =
      building.isConstructed && nextLevelCfg ? canAfford(nextLevelCfg.cost) : false;

    const handleUpgrade = () => {
      const res = upgradeBuilding(building.id);
      if (res.ok) {
        showNotification(`ອັບເກດ ${config.nameLao} ເປັນ Lv.${building.level + 1} ສຳເລັດ!`);
      } else if (res.reason) {
        showNotification(res.reason);
      }
    };

    const handleDemolish = () => {
      const res = demolishBuilding(building.id);
      if (res.ok) {
        selectBuilding(null);
        showNotification(`ທຸບອາຄານ ${config.nameLao} ແລ້ວ`);
      } else if (res.reason) {
        showNotification(res.reason);
      }
    };

    return (
      <aside className="fixed right-4 top-20 z-20 w-80 bg-slate-900/95 backdrop-blur-md border border-slate-700/80 rounded-2xl p-4 shadow-2xl text-slate-100">
        <div className="flex items-start justify-between border-b border-slate-800 pb-3 mb-3">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-bold text-base text-amber-300">{config.nameLao}</h3>
              <span className="text-xs px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-300 font-semibold">
                {building.isConstructed ? `Lv.${building.level}` : 'ກຳລັງກໍ່ສ້າງ'}
              </span>
            </div>
            <p className="text-xs text-slate-400">{config.nameEn}</p>
          </div>
          <button
            onClick={() => selectBuilding(null)}
            className="p-1 rounded-lg text-slate-400 hover:bg-slate-800 hover:text-slate-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {!building.isConstructed && (
          <div className="mb-4 p-3 rounded-xl bg-amber-950/50 border border-amber-500/40">
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="text-amber-200 font-medium">ຄວາມຄືບໜ້າການກໍ່ສ້າງ:</span>
              <span className="font-bold text-amber-300">{building.constructionProgress}%</span>
            </div>
            <div className="w-full h-2.5 bg-slate-800 rounded-full overflow-hidden mb-2.5">
              <div
                className="h-full bg-amber-400 transition-all duration-300"
                style={{ width: `${building.constructionProgress}%` }}
              />
            </div>
            <p className="text-[11px] text-slate-300 mb-2">
              ຊ່າງກໍ່ສ້າງ (Builder) ກຳລັງຍ່າງມາສ້າງອາຄານນີ້...
            </p>
            {import.meta.env.DEV && (
            <button
              onClick={() => {
                const done = advanceBuildingConstruction(building.id, 35);
                if (done) {
                  showNotification(`ກໍ່ສ້າງ ${config.nameLao} ສຳເລັດແລ້ວ!`);
                }
              }}
              className="w-full py-1.5 px-3 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-semibold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <Hammer className="w-3.5 h-3.5" />
              ຊ່ວຍເລັ່ງກໍ່ສ້າງ (+35%)
            </button>
            )}
          </div>
        )}

        {/* Stats */}
        <div className="space-y-2.5 text-xs mb-4">
          <div className="flex items-center justify-between bg-slate-800/70 px-3 py-2 rounded-xl">
            <span className="flex items-center gap-1.5 text-slate-300">
              <Heart className="w-3.5 h-3.5 text-rose-400" />
              ຄວາມທົນທານ (HP):
            </span>
            <span className="font-bold text-emerald-400">
              {building.hp} / {building.maxHp}
            </span>
          </div>

          <div className="flex items-center justify-between bg-slate-800/70 px-3 py-2 rounded-xl">
            <span className="flex items-center gap-1.5 text-slate-300">
              <MapPin className="w-3.5 h-3.5 text-sky-400" />
              ຕຳແໜ່ງ Grid:
            </span>
            <span className="font-mono text-slate-200">
              ({building.gridX}, {building.gridZ}) • {building.size[0]}×{building.size[1]}
            </span>
          </div>

          <p className="text-slate-300 bg-slate-800/40 p-2.5 rounded-xl leading-relaxed">
            {currentLevelCfg?.description}
          </p>
        </div>

        {/* Barracks Quick Training Actions (Phase 4.1) */}
        {building.type === 'barracks' && building.isConstructed && (
          <div className="border-t border-slate-800 pt-3 mb-3 space-y-2">
            <div className="text-xs font-semibold text-amber-300 flex items-center gap-1.5">
              <Swords className="w-3.5 h-3.5" />
              ຝຶກທະຫານຈາກແຮງງານວ່າງ (Laborer):
            </div>
            <button
              onClick={() => {
                const res = changeJobCount('soldier', 1);
                if (res.ok) showNotification('⚔️ ຝຶກທະຫານດາບ (Swordsman) +1 ຄົນ!');
                else if (res.reason) showNotification(res.reason);
              }}
              className="w-full py-1.5 px-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-semibold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              ຝຶກທະຫານດາບ (+1 Swordsman)
            </button>

            <button
              onClick={() => {
                const res = changeJobCount('archer', 1);
                if (res.ok) showNotification('🏹 ຝຶກພົນທະນູ (Archer) +1 ຄົນ!');
                else if (res.reason) showNotification(res.reason);
              }}
              disabled={building.level < 2}
              className={`w-full py-1.5 px-3 rounded-xl font-semibold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer ${
                building.level >= 2
                  ? 'bg-pink-600 hover:bg-pink-500 text-white'
                  : 'bg-slate-800 text-slate-500 cursor-not-allowed'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" />
              {building.level >= 2
                ? 'ຝຶກພົນທະນູ (+1 Archer)'
                : 'ຝຶກພົນທະນູ (ຕ້ອງອັບເກດຄ້າຍເປັນ Lv.2)'}
            </button>
          </div>
        )}

        {/* Campfire -> Town Hall */}
        {building.type === 'campfire' && (
          <div className="border-t border-slate-800 pt-3">
            {building.hallProgress === undefined ? (
              <>
                <div className="text-xs text-amber-300 font-medium mb-2.5">
                  ຄ່າໃຊ້ຈ່າຍ: {formatCost(CAMPFIRE_UPGRADE_COST)}
                </div>
                <button
                  onClick={() => {
                    const res = upgradeBuilding(building.id);
                    if (res.ok) showNotification('ຊ່າງກໍ່ສ້າງຈະມາສ້າງສາງກາງ!');
                    else if (res.reason) showNotification(res.reason);
                  }}
                  disabled={!canAfford(CAMPFIRE_UPGRADE_COST)}
                  className={`w-full py-2 px-3 rounded-xl font-semibold text-xs flex items-center justify-center gap-2 transition cursor-pointer ${
                    canAfford(CAMPFIRE_UPGRADE_COST)
                      ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-md'
                      : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  <ArrowUpCircle className="w-4 h-4" />
                  ອັບເກດເປັນສາງກາງໝູ່ບ້ານ
                </button>
              </>
            ) : (
              <>
                <div className="text-xs text-amber-200 mb-2">
                  ກຳລັງສ້າງສາງກາງ: <strong>{building.hallProgress}%</strong>
                </div>
                {import.meta.env.DEV && (
                  <button
                    onClick={() => advanceBuildingConstruction(building.id, 35)}
                    className="w-full py-1.5 px-3 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-semibold text-xs cursor-pointer"
                  >
                    ຊ່ວຍເລັ່ງກໍ່ສ້າງ (+35%)
                  </button>
                )}
              </>
            )}
          </div>
        )}

        {/* Upgrade Section */}
        {building.isConstructed && building.type !== 'campfire' && (
          <>
            {nextLevelCfg ? (
              <div className="border-t border-slate-800 pt-3 mb-3">
                <div className="text-xs text-slate-400 mb-1.5">
                  ອັບເກດເປັນ <strong className="text-amber-300">Lv.{nextLevelCfg.level}</strong>:
                </div>
                <p className="text-[11px] text-slate-300 mb-2">{nextLevelCfg.description}</p>
                <div className="text-xs text-amber-300 font-medium mb-2.5">
                  ຄ່າໃຊ້ຈ່າຍ: {formatCost(nextLevelCfg.cost)}
                </div>
                <button
                  onClick={handleUpgrade}
                  disabled={!canUpgrade}
                  className={`w-full py-2 px-3 rounded-xl font-semibold text-xs flex items-center justify-center gap-2 transition cursor-pointer ${
                    canUpgrade
                      ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-md'
                      : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  <ArrowUpCircle className="w-4 h-4" />
                  ອັບເກດອາຄານ (Lv.{nextLevelCfg.level})
                </button>
              </div>
            ) : (
              <div className="text-center py-2 px-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs font-medium mb-3">
                ✨ ອາຄານນີ້ອັບເກດເຖິງລະດັບສູງສຸດແລ້ວ
              </div>
            )}
          </>
        )}

        {!isVillageCenter(building) && (
          <button
            onClick={handleDemolish}
            className="w-full py-2 px-3 rounded-xl font-semibold text-xs flex items-center justify-center gap-1.5 bg-rose-950/70 hover:bg-rose-900 border border-rose-700/60 text-rose-200 transition cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            {building.isConstructed
              ? 'ທຸບອາຄານຖິ້ມ (ຄືນຊັບພະຍາກອນ 50%)'
              : 'ຍົກເລີກໄຊຕ໌ກໍ່ສ້າງ (ຄືນຊັບພະຍາກອນ 80%)'}
          </button>
        )}
      </aside>
    );
  }

  // 2. Villager Inspector
  if (villager) {
    const jobCfg = JOBS_CONFIG[villager.job];

    return (
      <aside className="fixed right-4 top-20 z-20 w-80 bg-slate-900/95 backdrop-blur-md border border-slate-700/80 rounded-2xl p-4 shadow-2xl text-slate-100">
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
            className="p-1 rounded-lg text-slate-400 hover:bg-slate-800 cursor-pointer"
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
        </div>

        {/* Direct Job Switcher */}
        <div className="border-t border-slate-800 pt-3">
          <div className="flex items-center gap-1.5 text-xs text-slate-300 font-semibold mb-2">
            <Briefcase className="w-3.5 h-3.5 text-amber-400" />
            ປ່ຽນອາຊີບໃຫ້ຊາວບ້ານຄົນນີ້:
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {JOB_LIST.map((j) => {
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
      <aside className="fixed right-4 top-20 z-20 w-72 bg-slate-900/95 backdrop-blur-md border border-rose-700/80 rounded-2xl p-4 shadow-2xl text-slate-100">
        <div className="flex items-start justify-between border-b border-slate-800 pb-2.5 mb-3">
          <div>
            <h3 className="font-bold text-sm text-rose-400">{enemy.nameLao}</h3>
            <p className="text-xs text-slate-400">ໄພຄຸກຄາມຕໍ່ໝູ່ບ້ານ</p>
          </div>
          <button
            onClick={() => selectEnemy(null)}
            className="p-1 rounded-lg text-slate-400 hover:bg-slate-800 cursor-pointer"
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
      <aside className="fixed right-4 top-20 z-20 w-72 bg-slate-900/95 backdrop-blur-md border border-slate-700/80 rounded-2xl p-4 shadow-2xl text-slate-100">
        <div className="flex items-start justify-between border-b border-slate-800 pb-2.5 mb-3">
          <div>
            <h3 className="font-bold text-sm text-emerald-300">{labels.title}</h3>
            <p className="text-xs text-slate-400">
              ຕຳແໜ່ງ Grid: ({natureNode.gridX}, {natureNode.gridZ})
            </p>
          </div>
          <button
            onClick={() => selectNature(null)}
            className="p-1 rounded-lg text-slate-400 hover:bg-slate-800 cursor-pointer"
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

          {import.meta.env.DEV && (
          <button
            onClick={() => {
              harvestNatureNode(natureNode.id);
              selectNature(null);
              showNotification(`ເກັບກ່ຽວທັນທີສຳເລັດ: ${labels.yieldText}`);
            }}
            className="w-full py-2 px-3 rounded-xl font-semibold text-xs flex items-center justify-center gap-2 bg-amber-600/80 hover:bg-amber-500 text-white transition cursor-pointer"
          >
            <Hammer className="w-4 h-4" />
            ເກັບກ່ຽວທັນທີ (ບຸກເບີກພື້ນທີ່)
          </button>
          )}
        </div>
      </aside>
    );
  }

  return null;
};
