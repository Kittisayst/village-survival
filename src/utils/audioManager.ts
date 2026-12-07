import { Howl } from 'howler';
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
  click: 40,
  place: 100,
  hammer: 380,
  complete: 500,
  chop: 520,
  mine: 560,
  sword: 220,
  bow: 180,
  wolf_howl: 6000,
  raid_horn: 8000,
  boar_grunt: 900,
  boat_bell: 4000,
  trade_coin: 180,
  heal_chime: 600,
  gate_creak: 600,
};

const FADE_MS = 1200;
const SETTINGS_KEY = 'village-survival-audio';

interface AudioSettings {
  music: number; // 0 to 1
  sfx: number; // 0 to 1
  muted: boolean;
}

const DEFAULTS: AudioSettings = { music: 0.45, sfx: 0.7, muted: false };

const loadSettings = (): AudioSettings => {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}') };
  } catch {
    return DEFAULTS;
  }
};

export const useAudioSettings = create<
  AudioSettings & { change: (next: Partial<AudioSettings>) => void }
>((set, get) => ({
  ...loadSettings(),
  change: (next) => {
    set(next);
    const { music, sfx, muted } = get();
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify({ music, sfx, muted }));
    } catch {
      // Private windows may refuse storage; the settings still apply this session
    }
    applyMusicVolume();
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

const musicVolume = () => {
  const { music, muted } = useAudioSettings.getState();
  return muted ? 0 : music;
};

const ambientVolume = () => {
  const { sfx, muted } = useAudioSettings.getState();
  return muted ? 0 : sfx * 0.14;
};

function applyMusicVolume(): void {
  if (currentTrack) tracks.get(currentTrack)?.volume(musicVolume());
  if (currentAmbient) ambients.get(currentAmbient)?.volume(ambientVolume());
}

export const playSfx = (name: Sfx): void => {
  const { sfx, muted } = useAudioSettings.getState();
  if (muted || sfx === 0) return;

  const now = performance.now();
  if (now - (lastPlayed.get(name) ?? -Infinity) < MIN_GAP[name]) return;
  lastPlayed.set(name, now);

  let howl = effects.get(name);
  if (!howl) {
    howl = new Howl({ src: [url(name)] });
    effects.set(name, howl);
  }
  const id = howl.play();
  howl.volume(sfx, id);
  // A little pitch variation keeps repeated hits from sounding mechanical
  howl.rate(0.93 + Math.random() * 0.14, id);
};

/** Crossfades to a looping track; does nothing if it is already playing. */
export const playMusic = (name: Track): void => {
  if (currentTrack === name) return;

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
  next.fade(0, musicVolume(), FADE_MS);
};

/** Crossfades seasonal ambient nature soundscape (river water / winter wind). */
export const playAmbient = (name: AmbientTrack): void => {
  if (currentAmbient === name) return;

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
  next.fade(0, ambientVolume(), FADE_MS);
};
