import React, { useState } from 'react';
import { Check, Star, X } from 'lucide-react';
import { BUILDINGS_CONFIG } from '../../data/buildingsConfig';
import {
  baseBuildSeconds,
  deliveryPercent,
  estimateSiteProgress,
  materialLines,
  materialsComplete,
} from '../../data/construction';
import { useGameStore } from '../../store/useGameStore';
import { useUIStore } from '../../store/useUIStore';
import { BuildingEntity } from '../../types/game.types';
import { RESOURCE_LABELS } from '../../utils/cost';
import { BuildingThumb } from './BuildingThumb';
import { MenuButton } from './menu/MenuButton';
import { useDrawerClass } from './panelStyles';
import { useMobileLayout } from '../../hooks/useMobile';

/** What a building site needs, how far along it is, and how to stop it. */
const Bar: React.FC<{ value: number; colour: string; label: string }> = ({
  value,
  colour,
  label,
}) => (
  <div
    role="progressbar"
    aria-label={label}
    aria-valuenow={value}
    aria-valuemin={0}
    aria-valuemax={100}
    className="h-3 border-2 border-white/80 bg-slate-900 p-0.5"
  >
    <div className={`h-full ${colour}`} style={{ width: `${value}%` }} />
  </div>
);

export const ConstructionPanel: React.FC<{ building: BuildingEntity }> = ({ building }) => {
  const selectBuilding = useUIStore((s) => s.selectBuilding);
  const showNotification = useUIStore((s) => s.showNotification);
  const togglePause = useGameStore((s) => s.toggleConstruction);
  const togglePriority = useGameStore((s) => s.toggleConstructionPriority);
  const demolishBuilding = useGameStore((s) => s.demolishBuilding);
  const [confirming, setConfirming] = useState(false);
  const drawerClass = useDrawerClass();
  const { isLandscapeShort } = useMobileLayout();

  const config = BUILDINGS_CONFIG[building.type];
  const campfire = building.type === 'campfire';
  const progress = building.constructionProgress;
  const paused = building.constructionPaused;
  const prioritized = Boolean(building.constructionPriority);
  // Only builders and laborers haul and build; without them nothing happens
  const villagers = useGameStore((s) => s.villagers);
  const hands = villagers.filter((v) => v.job === 'builder' || v.job === 'laborer').length;
  const lines = materialLines(building);
  const hauling = !materialsComplete(building);
  const { activeBuilders, activeHaulers, remainingSeconds } = estimateSiteProgress(
    building,
    villagers
  );
  const baseSec = campfire ? 15 : baseBuildSeconds(building.type);

  const destroy = () => {
    if (!confirming) {
      setConfirming(true);
      return;
    }
    const res = demolishBuilding(building.id);
    if (res.ok) {
      selectBuilding(null);
      showNotification(`ຍົກເລີກການສ້າງ ${config.nameLao} ແລ້ວ (ໄດ້ວັດສະດຸຄືນ)`);
    } else if (res.reason) {
      showNotification(res.reason);
    }
  };

  return (
    <aside
      aria-label={config.nameLao}
      className={`${drawerClass} flex flex-col overflow-y-auto bg-slate-950/90 backdrop-blur-md border border-white/15 shadow-2xl text-white`}
    >
      <header className={`flex items-center gap-2.5 shrink-0 ${isLandscapeShort ? 'px-2.5 py-2' : 'p-3'}`}>
        <BuildingThumb
          type={building.type}
          level={building.level}
          className={isLandscapeShort ? '!w-10 !h-10 rounded-lg' : 'rounded-lg'}
        />
        <div className="flex-1 min-w-0">
          <h3 className={isLandscapeShort ? 'text-sm font-semibold truncate' : 'text-lg font-light'}>
            {config.nameLao}
          </h3>
          {!isLandscapeShort && (
            <p className="text-xs text-slate-300">{config.levels[0].description}</p>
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

      <div className="px-4 pb-4 flex flex-col gap-4 text-center">
        <h4 className="text-base font-light border-b-2 border-white/70 pb-2">
          {paused ? 'ຢຸດການກໍ່ສ້າງຊົ່ວຄາວ' : hauling ? 'ກຳລັງຂົນວັດສະດຸ' : 'ກຳລັງກໍ່ສ້າງ'}
        </h4>

        {!campfire && hands === 0 && (
          <p role="alert" className="text-sm text-rose-300">
            ບໍ່ມີຊ່າງ ຫຼື ແຮງງານວ່າງ. ຖອນຄົນຈາກວຽກອື່ນ ຈຶ່ງຈະມີຄົນມາສ້າງ.
          </p>
        )}

        <section className="space-y-1.5">
          <h5 className="text-sm">ວັດສະດຸ {deliveryPercent(building)}%</h5>
          <Bar value={deliveryPercent(building)} colour="bg-sky-400" label="ວັດສະດຸ" />
          {lines.map((l) => (
            <p
              key={l.type}
              className="flex items-center justify-center gap-1 text-sm tabular-nums text-slate-200"
            >
              {RESOURCE_LABELS[l.type].name} : {l.delivered} / {l.required}
              {l.delivered >= l.required && (
                <Check className="w-4 h-4 text-emerald-400" aria-label="ຄົບແລ້ວ" />
              )}
            </p>
          ))}
        </section>

        <section className="space-y-1.5">
          <h5 className="text-sm">ການກໍ່ສ້າງ {progress}%</h5>
          <Bar value={progress} colour="bg-amber-400" label="ການກໍ່ສ້າງ" />
          <p className="text-xs text-slate-300 tabular-nums">
            {hauling
              ? activeHaulers > 0
                ? `📦 ກຳລັງຂົນວັດສະດຸ (${activeHaulers} ຄົນ) • ເວລາສ້າງພື້ນຖານ ~${baseSec} ວິ`
                : `ເລີ່ມສ້າງເມື່ອວັດສະດຸຄົບ • ເວລາສ້າງພື້ນຖານ ~${baseSec} ວິ`
              : activeBuilders > 0 && remainingSeconds !== null
              ? `🔨 ກຳລັງສ້າງ ${activeBuilders} ຄົນ • ⏱️ ເຫຼືອປະມານ ~${remainingSeconds} ວິ`
              : `ລໍຖ້າຊ່າງກໍ່ສ້າງ/ແຮງງານມາສ້າງ (~${baseSec} ວິ ຕໍ່ຊ່າງ 1 ຄົນ)`}
          </p>
        </section>

        {/* The first campfire is the village itself, so it cannot be stopped or removed */}
        {!campfire && (
          <>
            <MenuButton
              tone={prioritized ? 'light' : 'dark'}
              onClick={() => togglePriority(building.id)}
              className={
                prioritized
                  ? '!bg-amber-400 !text-slate-950 font-bold'
                  : '!border !border-amber-400/60 !text-amber-200 hover:!bg-amber-500/20'
              }
            >
              <span className="inline-flex items-center justify-center gap-1.5">
                <Star className={`w-4 h-4 ${prioritized ? 'fill-slate-950' : ''}`} />
                {prioritized ? 'ກຳລັງສ້າງດ່ວນ (ບຸລິມະສິດ)' : 'ຕັ້ງເປັນ ສ້າງດ່ວນ'}
              </span>
            </MenuButton>
            <MenuButton tone="light" onClick={() => togglePause(building.id)}>
              {paused ? 'ສ້າງຕໍ່' : 'ຢຸດຊົ່ວຄາວ'}
            </MenuButton>
            <MenuButton onClick={destroy} className="!bg-rose-800 hover:!bg-rose-700">
              {confirming ? 'ກົດອີກເທື່ອເພື່ອຢືນຢັນ' : 'ທຸບຖິ້ມ'}
            </MenuButton>
          </>
        )}
      </div>
    </aside>
  );
};
