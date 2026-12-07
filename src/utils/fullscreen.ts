import { useEffect, useState } from 'react';

type FullscreenDoc = Document & {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
};

type FullscreenEl = HTMLElement & {
  webkitRequestFullscreen?: (options?: FullscreenOptions) => Promise<void> | void;
};

/** True when launched from Home Screen (PWA standalone/fullscreen — URL bar already hidden). */
export function isStandalonePWA(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    nav.standalone === true ||
    window.matchMedia('(display-mode: fullscreen)').matches ||
    window.matchMedia('(display-mode: standalone)').matches
  );
}

export function isIOSDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

export function isFullscreenSupported(): boolean {
  if (typeof document === 'undefined') return false;
  const el = document.documentElement as FullscreenEl;
  return Boolean(el.requestFullscreen || el.webkitRequestFullscreen);
}

export function isInFullscreen(): boolean {
  if (typeof document === 'undefined') return false;
  const doc = document as FullscreenDoc;
  return Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
}

/**
 * Requests browser fullscreen (hides mobile Chrome URL + nav bars).
 * Must be called inside a user gesture handler; returns 'entered' | 'unsupported' | 'failed'.
 */
export async function enterFullscreen(): Promise<'entered' | 'unsupported' | 'failed'> {
  if (isStandalonePWA() || isInFullscreen()) return 'entered';
  const el = document.documentElement as FullscreenEl;
  const req = el.requestFullscreen ?? el.webkitRequestFullscreen;
  if (!req) return 'unsupported';
  try {
    await req.call(el, { navigationUI: 'hide' });
    return 'entered';
  } catch {
    try {
      await req.call(el);
      return 'entered';
    } catch {
      return 'failed';
    }
  }
}

export async function exitFullscreen(): Promise<void> {
  const doc = document as FullscreenDoc;
  const exit = doc.exitFullscreen ?? doc.webkitExitFullscreen;
  if (!exit || !isInFullscreen()) return;
  try {
    await exit.call(doc);
  } catch {
    // Ignore browser rejection
  }
}

/** Reactive hook tracking whether the game is currently fullscreen (or PWA standalone). */
export function useFullscreenState(): {
  isFullscreen: boolean;
  isStandalone: boolean;
  canToggle: boolean;
} {
  const [fs, setFs] = useState(isInFullscreen);
  const standalone = isStandalonePWA();

  useEffect(() => {
    const sync = () => setFs(isInFullscreen());
    document.addEventListener('fullscreenchange', sync);
    document.addEventListener('webkitfullscreenchange', sync);
    return () => {
      document.removeEventListener('fullscreenchange', sync);
      document.removeEventListener('webkitfullscreenchange', sync);
    };
  }, []);

  return {
    isFullscreen: fs || standalone,
    isStandalone: standalone,
    canToggle: !standalone && (isFullscreenSupported() || isIOSDevice()),
  };
}
