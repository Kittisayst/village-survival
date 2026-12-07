import React from 'react';
import { X } from 'lucide-react';
import { useUIStore } from '../../store/useUIStore';
import { useMobileLayout } from '../../hooks/useMobile';

/** Stacked messages under the top bar; threats are red and stay longer. */
export const Notifications: React.FC = () => {
  const notifications = useUIStore((s) => s.notifications);
  const dismiss = useUIStore((s) => s.dismissNotification);
  const { isCompact } = useMobileLayout();

  return (
    <div
      aria-live="polite"
      className="fixed left-1/2 -translate-x-1/2 z-40 flex flex-col items-center gap-1.5 pointer-events-none w-max max-w-[min(32rem,92vw)]"
      style={
        isCompact
          ? { bottom: 'calc(6.05rem + var(--safe-bottom))' }
          : { top: 'var(--hud-top, 5rem)' }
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
