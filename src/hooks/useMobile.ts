import { useEffect, useState } from 'react';

export interface MobileLayoutState {
  /** Narrow screen (< 768px) or short phone landscape (height <= 500px). */
  isCompact: boolean;
  /** Portrait narrow phone (< 768px). */
  isMobile: boolean;
  /** Short landscape viewport (e.g. phone rotated sideways, height <= 500px). */
  isLandscapeShort: boolean;
  /** Primary pointer is coarse (touchscreen). */
  isTouch: boolean;
}

function readState(): MobileLayoutState {
  if (typeof window === 'undefined' || !window.matchMedia) {
    return { isCompact: false, isMobile: false, isLandscapeShort: false, isTouch: false };
  }
  const isMobile = window.matchMedia('(max-width: 767px)').matches;
  const isLandscapeShort = window.matchMedia('(max-height: 500px) and (min-width: 500px)').matches;
  const isTouch = window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
  return {
    isCompact: isMobile || isLandscapeShort,
    isMobile,
    isLandscapeShort,
    isTouch,
  };
}

/** Reactive viewport & pointer capability hook for adapting 3D controls and HUD layout on phones/tablets. */
export function useMobileLayout(): MobileLayoutState {
  const [state, setState] = useState<MobileLayoutState>(readState);

  useEffect(() => {
    const queries = [
      window.matchMedia('(max-width: 767px)'),
      window.matchMedia('(max-height: 500px) and (min-width: 500px)'),
      window.matchMedia('(pointer: coarse)'),
    ];
    const update = () => setState(readState());
    queries.forEach((q) => q.addEventListener('change', update));
    window.addEventListener('resize', update);
    return () => {
      queries.forEach((q) => q.removeEventListener('change', update));
      window.removeEventListener('resize', update);
    };
  }, []);

  return state;
}
