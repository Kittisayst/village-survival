import React, { useEffect } from 'react';
import { GameScene } from './components/canvas/GameScene';
import { TopBar } from './components/ui/TopBar';
import { BuildMenu } from './components/ui/BuildMenu';
import { Inspector } from './components/ui/Inspector';
import { JobPanel } from './components/ui/JobPanel';
import { GameOverModal } from './components/ui/GameOverModal';
import { useGameStore } from './store/useGameStore';
import { useUIStore } from './store/useUIStore';

export const App: React.FC = () => {
  const initNewGame = useGameStore((s) => s.initNewGame);
  const notification = useUIStore((s) => s.notification);

  useEffect(() => {
    initNewGame();
  }, [initNewGame]);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-slate-950 select-none">
      {/* Top Resource & Season Bar */}
      <TopBar />

      {/* Center Toast Notification */}
      {notification && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-30 bg-slate-900/95 border border-amber-400/70 text-amber-200 px-4 py-2 rounded-xl shadow-2xl text-xs font-medium animate-bounce">
          {notification}
        </div>
      )}

      {/* Left Villager Job Assignment & Live Roster Panel */}
      <JobPanel />

      {/* Right Building/Nature/Villager Inspector */}
      <Inspector />

      {/* Bottom Build Category & Placement Menu */}
      <BuildMenu />

      {/* Victory / Game Over Modal */}
      <GameOverModal />

      {/* 3D WebGL Viewport */}
      <GameScene />
    </main>
  );
};

export default App;
