import React, { useEffect, useRef } from 'react';
import { isVillageCenter } from '../../../data/buildingsConfig';
import { saveGame } from '../../../engine/SaveSystem';
import { DAYS_PER_YEAR } from '../../../engine/SeasonManager';
import { useGameStore } from '../../../store/useGameStore';
import { useUIStore } from '../../../store/useUIStore';
import { MenuButton } from './MenuButton';
import { SettingsPanel } from './SettingsPanel';
import {
  enterFullscreen,
  exitFullscreen,
  isIOSDevice,
  useFullscreenState,
} from '../../../utils/fullscreen';

/** The in-game menu. Time stands still while it is open. */
export const PauseMenu: React.FC = () => {
  const menu = useUIStore((s) => s.menu);
  const setMenu = useUIStore((s) => s.setMenu);
  const setScreen = useUIStore((s) => s.setScreen);
  const resetCamera = useUIStore((s) => s.resetCamera);
  const showNotification = useUIStore((s) => s.showNotification);
  const founded = useGameStore((s) => s.buildings.some(isVillageCenter));
  const day = useGameStore((s) => (s.year - 1) * DAYS_PER_YEAR + s.day);
  const population = useGameStore((s) => s.villagers.length);
  const initNewGame = useGameStore((s) => s.initNewGame);
  const { isFullscreen, canToggle } = useFullscreenState();

  const open = menu !== null;
  const speedBefore = useRef(useGameStore.getState().gameSpeed);
  useEffect(() => {
    if (!open) return;
    speedBefore.current = useGameStore.getState().gameSpeed;
    useGameStore.setState({ gameSpeed: 0 });
  }, [open]);

  const resume = () => {
    useGameStore.setState({ gameSpeed: speedBefore.current });
    setMenu(null);
  };

  useEffect(() => {
    if (!open) return;
    // Capture first, so the game underneath does not also react to Escape
    const onEscape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopImmediatePropagation();
      if (menu === 'settings') setMenu('pause');
      else resume();
    };
    window.addEventListener('keydown', onEscape, true);
    return () => window.removeEventListener('keydown', onEscape, true);
  });

  if (!open) return null;

  const quit = () => {
    saveGame();
    initNewGame();
    setScreen('title');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="ເມນູເກມ"
      className="fixed inset-0 z-[45] flex justify-center bg-slate-950/60"
    >
      <div
        className={`w-full ${
          menu === 'settings' ? 'max-w-md px-5 sm:px-7' : 'max-w-sm px-8'
        } max-h-full my-auto overflow-y-auto flex flex-col gap-4 py-6 bg-slate-900/95 backdrop-blur-md text-white shadow-2xl border border-white/10 sm:rounded-2xl`}
      >
        {menu === 'settings' ? (
          <SettingsPanel onBack={() => setMenu('pause')} />
        ) : (
          <>
            <h2 className="text-2xl font-light text-center">
              ໝູ່ບ້ານ • ມື້ {day} • {population} ຄົນ
            </h2>
            <div className="border-b-2 border-white/70 mb-2" />
            <MenuButton autoFocus onClick={resume}>
              ຫຼິ້ນຕໍ່
            </MenuButton>
            <MenuButton
              disabled={!founded}
              onClick={() => {
                if (saveGame()) showNotification('💾 ບັນທຶກເກມແລ້ວ');
                resume();
              }}
            >
              ບັນທຶກ
            </MenuButton>
            <MenuButton onClick={() => setMenu('settings')}>ຕັ້ງຄ່າ</MenuButton>
            {canToggle && (
              <MenuButton
                onClick={async () => {
                  if (isFullscreen) {
                    await exitFullscreen();
                  } else {
                    const res = await enterFullscreen();
                    if (res !== 'entered') {
                      showNotification(
                        isIOSDevice()
                          ? '📱 ເທິງ iPhone: ກົດ Share (↑) → "Add to Home Screen" ເພື່ອຫຼິ້ນເຕັມຈໍບໍ່ມີແຖບ URL!'
                          : '📱 ກົດ Add to Home Screen ເພື່ອຫຼິ້ນເຕັມຈໍ'
                      );
                    }
                  }
                }}
              >
                {isFullscreen ? 'ອອກຈາກເຕັມຈໍ' : 'ເປີດເຕັມຈໍ'}
              </MenuButton>
            )}
            <MenuButton
              onClick={() => {
                resetCamera();
                resume();
              }}
            >
              ກັບໄປກາງໝູ່ບ້ານ
            </MenuButton>
            <MenuButton onClick={quit}>{founded ? 'ບັນທຶກ ແລະ ອອກ' : 'ອອກ'}</MenuButton>
          </>
        )}
      </div>
    </div>
  );
};
