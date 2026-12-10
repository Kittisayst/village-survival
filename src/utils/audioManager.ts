import { Howl, Howler } from 'howler';
import { create } from 'zustand';

// The only module that talks to Howler. Sounds come from art/audio/make_sounds.py.

export type Sfx =
  | 'click'
  | 'place'
  | 'hammer'
  | 'complete'
  | 'chop'
  | 'mine'
  | 'sword'
  | 'bow'
  | 'wolf_howl'
  | 'raid_horn'
  | 'boar_grunt'
  | 'boat_bell'
  | 'trade_coin'
  | 'heal_chime'
  | 'gate_creak';

export type Track = 'music_village' | 'music_winter' | 'music_raid';
export type AmbientTrack = 'ambient_river' | 'ambient_winter';

/** Shortest gap in ms between two plays, so a crowd does not turn into noise. */
const MIN_GAP: Record<Sfx, number> = {
  click: 45,
  place: 100,
  hammer: 420,
  complete: 500,
  chop: 560,
  mine: 600,
  sword: 220,
  bow: 190,
  wolf_howl: 6000,
  raid_horn: 8000,
  boar_grunt: 950,
  boat_bell: 4000,
  trade_coin: 180,
  heal_chime: 650,
  gate_creak: 600,
};

/** Relative mix trim per SFX so subtle work loops sit below combat impacts and stingers. */
const SFX_TRIM: Record<Sfx, number> = {
  click: 0.42,
  place: 0.72,
  hammer: 0.48,
  complete: 0.82,
  chop: 0.5,
  mine: 0.52,
  sword: 0.72,
  bow: 0.66,
  wolf_howl: 0.88,
  raid_horn: 0.92,
  boar_grunt: 0.74,
  boat_bell: 0.84,
  trade_coin: 0.65,
  heal_chime: 0.72,
  gate_creak: 0.62,
};

/** Musical & UI sounds keep tight pitch variation so chimes stay in tune; impacts vary more. */
const TIGHT_PITCH_SFX = new Set<Sfx>(['click', 'complete', 'heal_chime', 'boat_bell', 'trade_coin']);

/** Dramatic one-shot stingers that gently duck the background music bus while they ring out. */
const STINGER_DUCK_MS: Partial<Record<Sfx, number>> = {
  raid_horn: 1900,
  wolf_howl: 1500,
  boat_bell: 1300,
  complete: 1100,
};

const FADE_MS = 1200;
const DUCK_ATTACK_MS = 110;
const DUCK_RELEASE_MS = 450;
const MAX_CONCURRENT_SFX = 10;
const AMBIENT_HEADROOM = 0.34;
const SETTINGS_KEY = 'village-survival-audio';

interface AudioSettings {
  music: number; // 0 to 1 perceptual slider
  sfx: number; // 0 to 1 perceptual slider
  ambience: number; // 0 to 1 perceptual slider
  muted: boolean;
}

const DEFAULTS: AudioSettings = { music: 0.65, sfx: 0.8, ambience: 0.55, muted: false };

const loadSettings = (): AudioSettings => {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}') };
  } catch {
    return DEFAULTS;
  }
};

/**
 * Perceptual slider-to-gain curve: squaring the 0..1 slider spreads audible loudness evenly
 * across the slider travel and guarantees true silence at 0.
 */
const sliderToGain = (v: number): number => {
  const c = Math.max(0, Math.min(1, v));
  return c <= 0 ? 0 : c * c;
};

export const useAudioSettings = create<
  AudioSettings & { change: (next: Partial<AudioSettings>) => void }
>((set, get) => ({
  ...loadSettings(),
  change: (next) => {
    set(next);
    const { music, sfx, ambience, muted } = get();
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify({ music, sfx, ambience, muted }));
    } catch {
      // Private windows may refuse storage; the settings still apply this session
    }
    applyBusVolumes(120);
  },
}));

// Music is compressed to Ogg; short effects stay as WAV
const url = (name: string) =>
  `${import.meta.env.BASE_URL}audio/${name}.${name.startsWith('music_') ? 'ogg' : 'wav'}`;

const effects = new Map<Sfx, Howl>();
const tracks = new Map<Track, Howl>();
const ambients = new Map<AmbientTrack, Howl>();
const lastPlayed = new Map<Sfx, number>();

let currentTrack: Track | null = null;
let currentAmbient: AmbientTrack | null = null;
let activeSfxVoices = 0;

// Dedicated MusicDuck state (never overwrites the player's Music slider!)
let pauseDuck = 1.0;
let stingerDuck = 1.0;
let stingerTimer: ReturnType<typeof setTimeout> | null = null;
let tabHidden = false;
let limiterInstalled = false;

/**
 * Installs a soft Web Audio DynamicsCompressor safety limiter on Howler's master bus
 * so stacked raid impacts + horns never clip past 0 dBFS on mobile speakers.
 */
function ensureMasterLimiter(): void {
  if (limiterInstalled) return;
  try {
    const ctx = Howler.ctx;
    const master = Howler.masterGain;
    if (!ctx || !master) return;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.setValueAtTime(-6, ctx.currentTime);
    limiter.knee.setValueAtTime(10, ctx.currentTime);
    limiter.ratio.setValueAtTime(8, ctx.currentTime);
    limiter.attack.setValueAtTime(0.003, ctx.currentTime);
    limiter.release.setValueAtTime(0.25, ctx.currentTime);
    master.disconnect();
    master.connect(limiter);
    limiter.connect(ctx.destination);
    limiterInstalled = true;
  } catch {
    // Fallback cleanly if browser uses HTML5 audio mode or disallows rewiring
  }
}

const effectiveMusicVolume = (): number => {
  const { music, muted } = useAudioSettings.getState();
  if (muted || tabHidden) return 0;
  return sliderToGain(music) * pauseDuck * stingerDuck;
};

const effectiveAmbientVolume = (): number => {
  const { ambience, muted } = useAudioSettings.getState();
  if (muted || tabHidden) return 0;
  return sliderToGain(ambience) * AMBIENT_HEADROOM * (pauseDuck < 1 ? 0.6 : 1);
};

function applyBusVolumes(rampMs = 0): void {
  if (currentTrack) {
    const t = tracks.get(currentTrack);
    if (t) {
      const target = effectiveMusicVolume();
      if (rampMs > 0) {
        t.fade(t.volume(), target, rampMs);
      } else {
        t.volume(target);
      }
    }
  }
  if (currentAmbient) {
    const a = ambients.get(currentAmbient);
    if (a) {
      const target = effectiveAmbientVolume();
      if (rampMs > 0) {
        a.fade(a.volume(), target, rampMs);
      } else {
        a.volume(target);
      }
    }
  }
}

/** Gently ducks background music & ambience while Pause / Event modal is open. */
export function setMusicPauseDuck(paused: boolean): void {
  const next = paused ? 0.55 : 1.0;
  if (pauseDuck === next) return;
  pauseDuck = next;
  applyBusVolumes(paused ? 220 : 380);
}

/** Suspends music & ambience gracefully when the browser tab or mobile app goes to background. */
export function setAudioTabHidden(hidden: boolean): void {
  if (tabHidden === hidden) return;
  tabHidden = hidden;
  applyBusVolumes(hidden ? 180 : 420);
}

/** Briefly ducks the Music bus under dramatic stingers (raid horn, wolf howl, boat bell, complete). */
function duckMusicForStinger(durationMs: number): void {
  stingerDuck = 0.42;
  applyBusVolumes(DUCK_ATTACK_MS);
  if (stingerTimer !== null) {
    clearTimeout(stingerTimer);
  }
  stingerTimer = setTimeout(() => {
    stingerTimer = null;
    stingerDuck = 1.0;
    applyBusVolumes(DUCK_RELEASE_MS);
  }, durationMs);
}

export const playSfx = (name: Sfx): void => {
  const { sfx, muted } = useAudioSettings.getState();
  if (muted || tabHidden || sfx <= 0) return;

  const now = performance.now();
  if (now - (lastPlayed.get(name) ?? -Infinity) < MIN_GAP[name]) return;

  const isStinger = STINGER_DUCK_MS[name] !== undefined;
  // Cap simultaneous low-priority work/hit voices; stingers & UI clicks always pass through
  if (!isStinger && name !== 'click' && activeSfxVoices >= MAX_CONCURRENT_SFX) return;

  lastPlayed.set(name, now);
  ensureMasterLimiter();

  let howl = effects.get(name);
  if (!howl) {
    howl = new Howl({ src: [url(name)] });
    effects.set(name, howl);
  }

  const baseGain = sliderToGain(sfx) * SFX_TRIM[name];
  // Subtle ±1.2 dB volume jitter + pitch variation prevents mechanical "machine-gun" repetition
  const volJitter = TIGHT_PITCH_SFX.has(name) ? 0.96 + Math.random() * 0.08 : 0.88 + Math.random() * 0.16;
  const pitchJitter = TIGHT_PITCH_SFX.has(name)
    ? 0.975 + Math.random() * 0.05
    : 0.93 + Math.random() * 0.14;

  const id = howl.play();
  howl.volume(Math.min(1, baseGain * volJitter), id);
  howl.rate(pitchJitter, id);

  activeSfxVoices++;
  let released = false;
  const release = () => {
    if (released) return;
    released = true;
    activeSfxVoices = Math.max(0, activeSfxVoices - 1);
  };
  howl.once('end', release, id);
  howl.once('stop', release, id);
  setTimeout(release, 3500);

  if (isStinger) {
    duckMusicForStinger(STINGER_DUCK_MS[name]!);
  }
};

/** Crossfades to a looping track; does nothing if it is already playing. */
export const playMusic = (name: Track): void => {
  if (currentTrack === name) return;
  ensureMasterLimiter();

  const previous = currentTrack ? tracks.get(currentTrack) : undefined;
  if (previous) {
    previous.fade(previous.volume(), 0, FADE_MS);
    previous.once('fade', () => {
      if (tracks.get(currentTrack as Track) !== previous) previous.stop();
    });
  }

  currentTrack = name;
  let next = tracks.get(name);
  if (!next) {
    next = new Howl({ src: [url(name)], loop: true, volume: 0 });
    tracks.set(name, next);
  }
  next.off('fade');
  if (!next.playing()) next.play();
  next.fade(0, effectiveMusicVolume(), FADE_MS);
};

/** Crossfades seasonal ambient nature soundscape (river water / winter wind). */
export const playAmbient = (name: AmbientTrack): void => {
  if (currentAmbient === name) return;
  ensureMasterLimiter();

  const previous = currentAmbient ? ambients.get(currentAmbient) : undefined;
  if (previous) {
    previous.fade(previous.volume(), 0, FADE_MS);
    previous.once('fade', () => {
      if (ambients.get(currentAmbient as AmbientTrack) !== previous) previous.stop();
    });
  }

  currentAmbient = name;
  let next = ambients.get(name);
  if (!next) {
    next = new Howl({ src: [url(name)], loop: true, volume: 0 });
    ambients.set(name, next);
  }
  next.off('fade');
  if (!next.playing()) next.play();
  next.fade(0, effectiveAmbientVolume(), FADE_MS);
};
