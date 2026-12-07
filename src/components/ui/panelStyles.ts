import { useMobileLayout } from '../../hooks/useMobile';

/**
 * Unified responsive positioning for all 7 in-game side panels:
 * - Portrait mobile: bottom sheet leaving top ~40% of the 3D village visible
 * - Landscape mobile (short height): compact right slide-over drawer
 * - Desktop: classic right-32 side drawer beside the vertical ResourceColumn
 */
export function useDrawerClass(wide = false): string {
  const { isCompact, isLandscapeShort } = useMobileLayout();

  if (!isCompact) {
    return `fixed right-32 top-3 bottom-28 z-20 ${wide ? 'w-96' : 'w-80'} rounded-xl`;
  }
  if (isLandscapeShort) {
    return 'fixed right-[max(0.5rem,var(--safe-right))] left-auto top-[calc(3.15rem+var(--safe-top))] bottom-[calc(4.75rem+var(--safe-bottom))] w-[min(24.5rem,52vw)] z-20 rounded-xl';
  }
  return 'fixed inset-x-2 bottom-[calc(5.9rem+var(--safe-bottom))] top-auto max-h-[55dvh] z-20 rounded-2xl';
}
