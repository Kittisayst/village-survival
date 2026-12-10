import React from 'react';
import { X } from 'lucide-react';
import { useUIStore } from '../../store/useUIStore';
import { useGameStore } from '../../store/useGameStore';
import { DAYS_PER_YEAR } from '../../engine/SeasonManager';
import { useMobileLayout } from '../../hooks/useMobile';

/** Stacked messages; shifts cleanly below WorldEventStrip on desktop and avoids overlapping bottom sheets on mobile. */
export const Notifications: React.FC = () => {
  const notifications = useUIStore((s) => s.notifications);
  const dismiss = useUIStore((s) => s.dismissNotification);
  const hasBottomObstruction = useUIStore(
    (s) =>
      s.isBuildOpen ||
      s.isQuestOpen ||
      s.isJobPanelOpen ||
      s.isBuildingsPanelOpen ||
      s.isVoicesOpen ||
      s.isChronicleOpen ||
      s.selectedBuildingId !== null ||
      s.selectedVillagerId !== null ||
      s.selectedNatureId !== null ||
      s.selectedEnemyId !== null ||
      s.roadBrush !== null ||
      s.isSettingRallyPoint
  );
  const hasTopEventBanner = useGameStore((s) => {
    const now = (s.year - 1) * DAYS_PER_YEAR + s.day + s.timeOfDay;
    return (
      s.activeNightEvent !== 'none' ||
      s.upcomingNightEvent !== 'none' ||
      s.bonfireOverdriveUntilDay > now ||
      s.feastBuffUntilDay > now ||
      (s.activeExpedition !== null && s.activeExpedition.status !== 'event')
    );
  });
  const { isCompact } = useMobileLayout();

  return (
    <div
      aria-live="polite"
      className="fixed left-1/2 -translate-x-1/2 z-40 flex flex-col items-center gap-1.5 pointer-events-none w-max max-w-[min(32rem,92vw)]"
      style={
        isCompact
          ? hasBottomObstruction
            ? { top: 'calc(5.2rem + var(--safe-top))' }
            : { bottom: 'calc(6.15rem + var(--safe-bottom))' }
          : { top: hasTopEventBanner ? '3.35rem' : '1rem' }
      }
    >
      {notifications.map((n) => (
        <button
          key={n.id}
          onClick={() => dismiss(n.id)}
          title="ກົດເພື່ອປິດ"
          className={`pointer-events-auto flex items-center gap-2 px-4 py-2 rounded-xl border shadow-2xl text-xs font-medium text-left cursor-pointer ${
            n.danger
              ? 'bg-rose-950/95 border-rose-500 text-rose-100'
              : 'bg-slate-900/95 border-amber-400/70 text-amber-200'
          }`}
        >
          <span>{n.message}</span>
          <X className="w-3 h-3 shrink-0 opacity-60" />
        </button>
      ))}
    </div>
  );
};
