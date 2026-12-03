import { useEffect, useRef } from 'react';
import { guideFor, GuideView, pausesTime } from '../../data/guide';
import { useGameStore } from '../../store/useGameStore';
import { useUIStore } from '../../store/useUIStore';

const CHECK_MS = 200;

type Phase = 'action' | 'read' | 'run';

const phaseOf = (view: GuideView | null, acknowledged: string | null): Phase => {
  if (!view || !pausesTime(view.questId)) return 'run';
  if (view.action) return 'action';
  return view.needsAck && acknowledged !== view.questId ? 'read' : 'run';
};

/**
 * Keeps the walkthrough up to date, and stops time while a new player still has
 * something to read or click. Time is only touched when that changes, so the
 * player's own pause and speed buttons keep working.
 */
export const GuideDirector: React.FC = () => {
  const previous = useRef<{ key: string; phase: Phase } | null>(null);

  useEffect(() => {
    const check = () => {
      const ui = useUIStore.getState();
      const game = useGameStore.getState();
      // The pause menu owns the clock while it is open
      if (ui.menu !== null || game.gameStatus === 'gameover') return;
      // A quest that has just been met waits to be ticked off before the next one
      const view = ui.guideEnabled ? guideFor(game, ui) : null;
      if (JSON.stringify(view) !== JSON.stringify(ui.guide)) ui.setGuide(view);

      const phase = phaseOf(view, ui.acknowledgedQuest);
      const key = `${view?.questId ?? ''}:${phase}`;
      const last = previous.current;
      if (last?.key === key) return;
      previous.current = { key, phase };

      if (phase !== 'run') useGameStore.setState({ gameSpeed: 0 });
      // Only restart a clock this walkthrough stopped, never a freshly loaded game
      else if (last && last.phase !== 'run' && game.gameSpeed === 0) game.setGameSpeed(1);
    };
    check();
    const timer = window.setInterval(check, CHECK_MS);
    return () => {
      window.clearInterval(timer);
      useUIStore.getState().setGuide(null);
    };
  }, []);

  return null;
};
