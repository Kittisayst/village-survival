import React, { useRef, useState } from 'react';
import { Download, Flame, Map as MapIcon, Maximize2, Minimize2, Upload, X } from 'lucide-react';
import {
  clearSave,
  exportSlotJson,
  getLatestReadySlot,
  getSlotSummary,
  importSlotJson,
  loadGame,
  setActiveSlot,
  SLOT_COUNT,
  SlotSummary,
} from '../../../engine/SaveSystem';
import { MAP_LIST, MAPS } from '../../../data/maps';
import { DIFFICULTY_LIST, getDifficultyConfig } from '../../../data/difficulty';
import { DifficultyId, MapId } from '../../../types/game.types';
import { useGameStore } from '../../../store/useGameStore';
import { useUIStore } from '../../../store/useUIStore';
import { useMobileLayout } from '../../../hooks/useMobile';
import {
  enterFullscreen,
  exitFullscreen,
  isIOSDevice,
  useFullscreenState,
} from '../../../utils/fullscreen';
import { MenuButton } from './MenuButton';
import { SettingsPanel } from './SettingsPanel';
import { TitleArt } from './TitleArt';

const readSlots = (): SlotSummary[] =>
  Array.from({ length: SLOT_COUNT }, (_, i) => getSlotSummary(i + 1));

const panel =
  'w-full max-w-md max-h-[90dvh] overflow-y-auto bg-slate-950/88 backdrop-blur-md border border-white/10 rounded-2xl p-5 sm:p-6 shadow-2xl text-white';

const SaveSlots: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  const [slots, setSlots] = useState(readSlots);
  const [confirming, setConfirming] = useState<number | null>(null);
  const [pickingMapForSlot, setPickingMapForSlot] = useState<number | null>(null);
  const [selectedDifficulty, setSelectedDifficulty] = useState<DifficultyId>('normal');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const importTargetSlot = useRef<number>(1);
  const setScreen = useUIStore((s) => s.setScreen);
  const initNewGame = useGameStore((s) => s.initNewGame);
  const { isTouch } = useMobileLayout();

  const startMapInSlot = (slot: number, mapId: MapId) => {
    if (isTouch) void enterFullscreen();
    setActiveSlot(slot);
    initNewGame(mapId, selectedDifficulty);
    setPickingMapForSlot(null);
    setScreen('game');
  };

  const open = ({ slot, status }: SlotSummary) => {
    if (status === 'ready') {
      if (isTouch) void enterFullscreen();
      if (loadGame(slot)) setScreen('game');
      else setSlots(readSlots());
      return;
    }
    setPickingMapForSlot(slot);
  };

  const remove = (slot: number) => {
    if (confirming !== slot) {
      setConfirming(slot);
      return;
    }
    clearSave(slot);
    setConfirming(null);
    setSlots(readSlots());
  };

  const handleExport = (slot: number) => {
    const json = exportSlotJson(slot);
    if (!json) return;
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `village-survival-slot${slot}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMsg(`✅ ດາວໂຫຼດໄຟລ໌ສຳຮອງຊ່ອງທີ ${slot} ແລ້ວ`);
  };

  const triggerImport = (slot: number) => {
    importTargetSlot.current = slot;
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const ok = importSlotJson(importTargetSlot.current, text);
      if (ok) {
        setSlots(readSlots());
        setStatusMsg(`✅ ນຳເຂົ້າ Save ໃສ່ຊ່ອງທີ ${importTargetSlot.current} ສຳເລັດ!`);
      } else {
        setStatusMsg('⚠️ ໄຟລ໌ Save ບໍ່ຖືກຕ້ອງ ຫຼື ເສຍຫາຍ');
      }
    } catch {
      setStatusMsg('⚠️ ອ່ານໄຟລ໌ບໍ່ສຳເລັດ');
    }
  };

  if (pickingMapForSlot !== null) {
    return (
      <div className={panel}>
        <div className="flex items-center justify-center gap-2 mb-1">
          <MapIcon className="w-5 h-5 text-amber-300" />
          <h2 className="text-xl font-semibold">ເລືອກແຜນທີ່ (ຊ່ອງທີ {pickingMapForSlot})</h2>
        </div>
        <p className="text-xs text-slate-400 text-center mb-3">
          ເລືອກລະດັບຄວາມຍາກ ແລະ ພູມສັນຖານສຳລັບໝູ່ບ້ານໃໝ່
        </p>

        {/* Difficulty Selector (3 presets) */}
        <div className="mb-3.5 rounded-xl bg-slate-900/75 border border-white/10 p-2.5 space-y-2">
          <div className="grid grid-cols-3 gap-1.5">
            {DIFFICULTY_LIST.map((d) => {
              const active = selectedDifficulty === d.id;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setSelectedDifficulty(d.id)}
                  className={`py-2 px-1.5 rounded-lg border text-xs font-bold transition cursor-pointer ${
                    active
                      ? d.id === 'relaxed'
                        ? 'bg-emerald-500/25 border-emerald-400 text-emerald-100 shadow'
                        : d.id === 'brutal'
                        ? 'bg-rose-500/25 border-rose-400 text-rose-100 shadow'
                        : 'bg-amber-500/25 border-amber-400 text-amber-100 shadow'
                      : 'bg-white/[0.04] border-white/10 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {d.icon} {d.nameLao}
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-slate-300 text-center leading-snug">
            {getDifficultyConfig(selectedDifficulty).summaryLao}
          </p>
        </div>

        <div className="space-y-3">
          {MAP_LIST.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => startMapInSlot(pickingMapForSlot, m.id)}
              className="w-full text-left p-3.5 rounded-xl bg-white/[0.07] hover:bg-amber-500/15 border border-white/15 hover:border-amber-400/60 transition cursor-pointer space-y-1 active:scale-[0.99]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-sm text-amber-200">{m.nameLao}</span>
                <span
                  className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                    m.id === 'twin_banks'
                      ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                      : 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                  }`}
                >
                  {m.difficultyLao}
                </span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">{m.descriptionLao}</p>
            </button>
          ))}
        </div>

        <div className="mt-5 w-44 mx-auto">
          <MenuButton onClick={() => setPickingMapForSlot(null)}>ກັບຄືນ</MenuButton>
        </div>
      </div>
    );
  }

  return (
    <div className={panel}>
      <h2 className="text-2xl font-light text-center mb-3">ຊ່ອງບັນທຶກ</h2>

      {statusMsg && (
        <div className="mb-3 px-3 py-1.5 rounded-lg bg-slate-800/90 border border-amber-400/40 text-xs text-amber-200 text-center">
          {statusMsg}
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={handleFileChange}
      />

      <ul className="space-y-2.5">
        {slots.map((s) => (
          <li key={s.slot} className="flex items-center gap-1.5">
            <span className="flex-1 min-w-0">
              <MenuButton
                tone="light"
                // A damaged slot has to be deleted before it can be used again
                disabled={s.status === 'unreadable'}
                onClick={() => open(s)}
              >
                <span className="block text-sm sm:text-base truncate">
                  {s.status === 'ready' && `ໝູ່ບ້ານ • ມື້ ${s.day} • ${s.population} ຄົນ`}
                  {s.status === 'none' && 'ເລີ່ມເກມໃໝ່'}
                  {s.status === 'unreadable' && 'ອ່ານ save ນີ້ບໍ່ໄດ້'}
                </span>
                <span className="block text-[11px] text-slate-600 truncate">
                  {s.status === 'ready' && s.mapId
                    ? `${MAPS[s.mapId]?.nameLao ?? ''} • ${
                        s.savedAt ? new Date(s.savedAt).toLocaleString('en-GB') : ''
                      }`
                    : `ຊ່ອງທີ ${s.slot}`}
                </span>
              </MenuButton>
            </span>

            {s.status === 'ready' ? (
              <button
                type="button"
                onClick={() => handleExport(s.slot)}
                title={`ສຳຮອງ Save ຊ່ອງທີ ${s.slot} (.json)`}
                aria-label={`ສຳຮອງຊ່ອງທີ ${s.slot}`}
                className="w-10 h-10 shrink-0 rounded-xl bg-white/10 hover:bg-sky-600/80 border border-white/15 flex items-center justify-center text-sky-200 hover:text-white cursor-pointer transition"
              >
                <Download className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => triggerImport(s.slot)}
                title={`ນຳເຂົ້າ Save (.json) ໃສ່ຊ່ອງທີ ${s.slot}`}
                aria-label={`ນຳເຂົ້າຊ່ອງທີ ${s.slot}`}
                className="w-10 h-10 shrink-0 rounded-xl bg-white/10 hover:bg-emerald-600/80 border border-white/15 flex items-center justify-center text-emerald-200 hover:text-white cursor-pointer transition"
              >
                <Upload className="w-4 h-4" />
              </button>
            )}

            {s.status === 'none' ? (
              <span className="w-10 shrink-0" />
            ) : (
              <button
                type="button"
                onClick={() => remove(s.slot)}
                aria-label={
                  confirming === s.slot ? `ຢືນຢັນລຶບຊ່ອງທີ ${s.slot}` : `ລຶບຊ່ອງທີ ${s.slot}`
                }
                className="w-10 h-10 shrink-0 rounded-xl flex items-center justify-center cursor-pointer transition border border-white/25 text-white font-bold text-xs"
                style={{
                  backgroundColor: confirming === s.slot ? '#f43f5e' : 'rgba(159, 18, 57, 0.8)',
                }}
              >
                {confirming === s.slot ? 'ລຶບ?' : <X className="w-4 h-4" />}
              </button>
            )}
          </li>
        ))}
      </ul>

      <div className="mt-5 w-48 mx-auto">
        <MenuButton onClick={onBack}>ກັບຄືນ</MenuButton>
      </div>
    </div>
  );
};

export const TitleScreen: React.FC = () => {
  const screen = useUIStore((s) => s.screen);
  const setScreen = useUIStore((s) => s.setScreen);
  const [settings, setSettings] = useState(false);
  const [iosHint, setIosHint] = useState(false);
  const { isFullscreen, canToggle } = useFullscreenState();
  const { isTouch } = useMobileLayout();

  if (screen === 'game') return null;

  const latestSlot = getLatestReadySlot();

  const handleContinue = () => {
    if (!latestSlot) return;
    if (isTouch) void enterFullscreen();
    if (loadGame(latestSlot.slot)) {
      setScreen('game');
    } else {
      setScreen('slots');
    }
  };

  const handleFullscreenClick = async () => {
    if (isFullscreen) {
      await exitFullscreen();
      return;
    }
    const res = await enterFullscreen();
    if (res !== 'entered' && isIOSDevice()) {
      setIosHint((prev) => !prev);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950">
      <TitleArt />

      {canToggle && (
        <div
          className="fixed z-50 flex flex-col items-end gap-2"
          style={{
            top: 'max(0.75rem, var(--safe-top))',
            right: 'max(0.75rem, var(--safe-right))',
          }}
        >
          <button
            type="button"
            onClick={handleFullscreenClick}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-950/80 border border-white/25 text-white text-xs font-medium shadow-lg cursor-pointer hover:bg-slate-800"
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            <span>{isFullscreen ? 'ອອກເຕັມຈໍ' : 'ເຕັມຈໍ'}</span>
          </button>
          {iosHint && (
            <div className="max-w-[16rem] rounded-xl bg-slate-950/95 border border-amber-400/60 px-3 py-2 text-[11px] text-amber-100 shadow-xl leading-relaxed">
              📱 <b>iPhone / Safari:</b> ກົດປຸ່ມ <b>Share (↑)</b> ດ້ານລຸ່ມ → ເລືອກ <b>"Add to Home Screen"</b> ແລ້ວເປີດຈາກໜ້າຈໍຫຼັກ ເພື່ອຫຼິ້ນເຕັມຈໍ 100% ແບບບໍ່ມີແຖບ URL!
            </div>
          )}
        </div>
      )}

      <div className="relative w-full flex justify-center">
        {settings ? (
          <div className={panel}>
            <SettingsPanel onBack={() => setSettings(false)} />
          </div>
        ) : screen === 'slots' ? (
          <SaveSlots onBack={() => setScreen('title')} />
        ) : (
          <div className="flex flex-col items-center gap-4 sm:gap-7 w-64 sm:w-72">
            <h1 className="flex flex-col items-center text-center text-amber-100 drop-shadow-[0_4px_8px_rgb(0_0_0/0.8)]">
              <Flame className="w-14 h-14 sm:w-20 sm:h-20 text-amber-200" strokeWidth={1.5} />
              <span className="text-2xl sm:text-3xl tracking-[0.35em] font-semibold">VILLAGE</span>
              <span className="text-4xl sm:text-6xl font-black tracking-wide">SURVIVAL</span>
              <span className="mt-1 text-xs sm:text-sm tracking-[0.5em] text-orange-300">— 3D —</span>
            </h1>
            <div className="w-full flex flex-col gap-2.5 sm:gap-3.5">
              {latestSlot && (
                <MenuButton autoFocus tone="light" onClick={handleContinue}>
                  <span className="block text-base font-bold">▶ ຫຼິ້ນຕໍ່ (ຊ່ອງ {latestSlot.slot})</span>
                  <span className="block text-[11px] text-slate-600">
                    ມື້ {latestSlot.day} • {latestSlot.population} ຄົນ •{' '}
                    {latestSlot.mapId ? MAPS[latestSlot.mapId]?.nameLao : ''}
                  </span>
                </MenuButton>
              )}
              <MenuButton autoFocus={!latestSlot} onClick={() => setScreen('slots')}>
                {latestSlot ? 'ຊ່ອງບັນທຶກ / ເກມໃໝ່' : 'ເລີ່ມເກມ'}
              </MenuButton>
              <MenuButton onClick={() => setSettings(true)}>ຕັ້ງຄ່າ</MenuButton>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
