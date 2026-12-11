import React, { lazy, Suspense, useEffect } from 'react';
import { GameScene } from './components/canvas/GameScene';
import { Hud } from './components/ui/Hud';
import { BuildMenu } from './components/ui/BuildMenu';
import { Inspector } from './components/ui/Inspector';
import { JobPanel } from './components/ui/JobPanel';
import { BuildingsPanel } from './components/ui/BuildingsPanel';
import { GameOverModal } from './components/ui/GameOverModal';
import { TitleScreen } from './components/ui/menu/TitleScreen';
import { PauseMenu } from './components/ui/menu/PauseMenu';
import { Notifications } from './components/ui/Notifications';
import { Quests } from './components/ui/Quests';
import { VillagerVoices } from './components/ui/VillagerVoices';
import { TraderModal } from './components/ui/TraderModal';
import { ExpeditionModal } from './components/ui/ExpeditionModal';
import { VillageEventModal } from './components/ui/VillageEventModal';
import { ChroniclePanel } from './components/ui/ChroniclePanel';
import { Minimap } from './components/ui/Minimap';
import { AudioDirector } from './components/AudioDirector';
import { clearSave, saveGame } from './engine/SaveSystem';
import { useGameStore } from './store/useGameStore';
import { useUIStore } from './store/useUIStore';

// Left out of production builds entirely
const DebugPanel = import.meta.env.DEV
  ? lazy(() => import('./components/debug/DebugPanel'))
  : null;

export const App: React.FC = () => {
  const initNewGame = useGameStore((s) => s.initNewGame);
  const inGame = useUIStore((s) => s.screen === 'game');

  useEffect(() => {
    initNewGame();
  }, [initNewGame]);

  useEffect(() => {
    // Save when the player closes or switches away from the page
    const saveIfHidden = () => {
      if (document.visibilityState === 'hidden') saveGame();
    };
    document.addEventListener('visibilitychange', saveIfHidden);
    window.addEventListener('pagehide', saveGame);

    // A lost village cannot be resumed
    const unsubscribe = useGameStore.subscribe((state, previous) => {
      if (state.gameStatus === 'gameover' && previous.gameStatus !== 'gameover') clearSave();
    });

    // Global PC keyboard shortcuts & unified Escape screen stack
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      const ui = useUIStore.getState();
      const game = useGameStore.getState();
      if (ui.screen !== 'game' || ui.menu !== null) return;
      if (game.gameStatus === 'gameover' || game.gameStatus === 'victory') return;
      if (game.activeExpedition?.status === 'event' || game.activeVillageEvent) return;

      if (e.key === 'Escape') {
        if (!ui.closeTopOverlay()) {
          ui.setMenu('pause');
        }
        return;
      }

      const key = e.key.toLowerCase();
      if (e.code === 'Space') {
        e.preventDefault();
        game.setGameSpeed(game.gameSpeed === 0 ? 1 : 0);
      } else if (key === '1') {
        game.setGameSpeed(1);
      } else if (key === '2') {
        game.setGameSpeed(2);
      } else if (key === 'b') {
        ui.toggleBuild();
      } else if (key === 'q') {
        ui.toggleQuests();
      } else if (key === 'h') {
        ui.resetCamera();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.removeEventListener('visibilitychange', saveIfHidden);
      window.removeEventListener('pagehide', saveGame);
      window.removeEventListener('keydown', onKeyDown);
      unsubscribe();
    };
  }, []);

  return (
    <main className="relative w-[100dvw] h-[100dvh] overflow-hidden bg-slate-950 select-none">
      {inGame && (
        <>
          {/* Resources, time and the main actions */}
          <Hud />
          <Notifications />

          {/* What to do next */}
          <Quests />
          <VillagerVoices />

          {/* Left Villager Job Assignment & Live Roster Panel */}
          <JobPanel />

          {/* Quick-Select Buildings List Panel */}
          <BuildingsPanel />

          {/* Right Building/Nature/Villager Inspector */}
          <Inspector />

          {/* Placement banners and the build panel */}
          <BuildMenu />

          {/* Interactive Tactical Minimap & Raid Jump */}
          <Minimap />

          {/* River Trader Barter Modal & Docked Alert */}
          <TraderModal />

          {/* Interactive River Expedition Choice Modal */}
          <ExpeditionModal />

          {/* Interactive Random Village Dilemma Modal */}
          <VillageEventModal />

          {/* Village Chronicle Drawer */}
          <ChroniclePanel />

          {/* Victory / Game Over Modal */}
          <GameOverModal />

          <PauseMenu />

          {DebugPanel && (
            <Suspense fallback={null}>
              <DebugPanel />
            </Suspense>
          )}
        </>
      )}

      {/* Title screen and save slots */}
      <TitleScreen />

      <AudioDirector />

      {/* 3D WebGL Viewport */}
      <GameScene />
    </main>
  );
};

export default App;
