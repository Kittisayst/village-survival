import React, { useState } from 'react';
import { Flame, Maximize2, Minimize2, X } from 'lucide-react';
import {
  clearSave,
  getSlotSummary,
  loadGame,
  setActiveSlot,
  SLOT_COUNT,
  SlotSummary,
} from '../../../engine/SaveSystem';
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
  'w-full max-w-md max-h-[90dvh] overflow-y-auto bg-slate-950/85 border border-white/10 rounded-2xl p-5 sm:p-6 shadow-2xl text-white';

const SaveSlots: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  const [slots, setSlots] = useState(readSlots);
  const [confirming, setConfirming] = useState<number | null>(null);
  const setScreen = useUIStore((s) => s.setScreen);
  const initNewGame = useGameStore((s) => s.initNewGame);
  const { isTouch } = useMobileLayout();

  const open = ({ slot, status }: SlotSummary) => {
    // Automatically request fullscreen on touch devices (hides mobile Chrome URL bar!)
    if (isTouch) void enterFullscreen();
    if (status === 'ready') {
      if (loadGame(slot)) setScreen('game');
      else setSlots(readSlots());
      return;
    }
    setActiveSlot(slot);
    initNewGame('twin_banks');
    setScreen('game');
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

  return (
    <div className={panel}>
      <h2 className="text-2xl font-light text-center mb-4">ຊ່ອງບັນທຶກ</h2>

      <ul className="space-y-3">
        {slots.map((s) => (
          <li key={s.slot} className="flex items-center gap-2">
            <span className="flex-1 min-w-0">
              <MenuButton
                tone="light"
                // A damaged slot has to be deleted before it can be used again
                disabled={s.status === 'unreadable'}
                onClick={() => open(s)}
              >
                <span className="block text-base">
                  {s.status === 'ready' && `ໝູ່ບ້ານ • ມື້ ${s.day} • ${s.population} ຄົນ`}
                  {s.status === 'none' && 'ເລີ່ມເກມໃໝ່'}
                  {s.status === 'unreadable' && 'ອ່ານ save ນີ້ບໍ່ໄດ້'}
                </span>
                <span className="block text-xs text-slate-600">
                  {s.savedAt ? new Date(s.savedAt).toLocaleString('en-GB') : `ຊ່ອງທີ ${s.slot}`}
                </span>
              </MenuButton>
            </span>

            {s.status === 'none' ? (
              <span className="w-12" />
            ) : (
              <button
                onClick={() => remove(s.slot)}
                aria-label={
                  confirming === s.slot ? `ຢືນຢັນລຶບຊ່ອງທີ ${s.slot}` : `ລຶບຊ່ອງທີ ${s.slot}`
                }
                className="w-12 h-12 shrink-0 flex items-center justify-center cursor-pointer relative"
              >
                <span
                  className={`absolute inset-2 rotate-45 border-2 border-white ${
                    confirming === s.slot ? 'bg-rose-500' : 'bg-rose-800/80'
                  }`}
                />
                <span className="relative text-xs font-bold">
                  {confirming === s.slot ? 'ລຶບ?' : <X className="w-4 h-4" />}
                </span>
              </button>
            )}
          </li>
        ))}
      </ul>

      <div className="mt-6 w-48 mx-auto">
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

  if (screen === 'game') return null;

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
          <div className="flex flex-col items-center gap-5 sm:gap-8 w-64 sm:w-72">
            <h1 className="flex flex-col items-center text-center text-amber-100 drop-shadow-[0_4px_8px_rgb(0_0_0/0.8)]">
              <Flame className="w-14 h-14 sm:w-20 sm:h-20 text-amber-200" strokeWidth={1.5} />
              <span className="text-2xl sm:text-3xl tracking-[0.35em] font-semibold">VILLAGE</span>
              <span className="text-4xl sm:text-6xl font-black tracking-wide">SURVIVAL</span>
              <span className="mt-1 text-xs sm:text-sm tracking-[0.5em] text-orange-300">— 3D —</span>
            </h1>
            <div className="w-full flex flex-col gap-3 sm:gap-4">
              <MenuButton autoFocus onClick={() => setScreen('slots')}>
                ເລີ່ມເກມ
              </MenuButton>
              <MenuButton onClick={() => setSettings(true)}>ຕັ້ງຄ່າ</MenuButton>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
