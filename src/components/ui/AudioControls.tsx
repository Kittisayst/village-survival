import React from 'react';
import { Music, Sparkles, Volume2, VolumeX, Wind } from 'lucide-react';
import { useAudioSettings } from '../../utils/audioManager';

const VolumeSlider: React.FC<{
  id: string;
  label: string;
  icon: React.ReactNode;
  value: number;
  disabled?: boolean;
  onChange: (v: number) => void;
}> = ({ id, label, icon, value, disabled, onChange }) => {
  const pct = Math.round(value * 100);
  return (
    <div className={`space-y-1.5 transition-opacity duration-200 ${disabled ? 'opacity-45' : ''}`}>
      <div className="flex items-center justify-between gap-2 text-xs">
        <label htmlFor={id} className="flex items-center gap-2 font-medium text-slate-200">
          <span className="text-amber-300/90">{icon}</span>
          <span>{label}</span>
        </label>
        <span className="tabular-nums font-semibold text-amber-200 min-w-[2.5rem] text-right">
          {pct}%
        </span>
      </div>
      <div className="relative flex items-center h-8">
        <div className="w-full h-2 rounded-full bg-slate-800 border border-white/10 overflow-hidden pointer-events-none">
          <div
            className="h-full rounded-full bg-gradient-to-r from-amber-500 to-amber-300 transition-[width] duration-75"
            style={{ width: `${pct}%` }}
          />
        </div>
        <input
          id={id}
          type="range"
          min={0}
          max={100}
          value={pct}
          disabled={disabled}
          onChange={(e) => onChange(Number(e.target.value) / 100)}
          aria-label={label}
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-5 h-5 rounded-full bg-white border-2 border-amber-400 shadow-md transition-[left] duration-75"
          style={{ left: `clamp(10px, ${pct}%, calc(100% - 10px))` }}
        />
      </div>
    </div>
  );
};

/** Full-width tactile audio controls designed for both mobile touch and desktop. */
export const AudioSettingsPanel: React.FC = () => {
  const { music, sfx, ambience, muted, change } = useAudioSettings();

  return (
    <div className="w-full flex flex-col gap-3">
      {/* Master sound switch row */}
      <button
        type="button"
        role="switch"
        aria-checked={!muted}
        onClick={() => change({ muted: !muted })}
        className="w-full min-h-[48px] flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 transition-colors duration-150 cursor-pointer active:scale-[0.99]"
      >
        <div className="flex items-center gap-3 min-w-0 text-left">
          <span
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
              muted
                ? 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                : 'bg-amber-500/15 text-amber-300 border border-amber-400/30'
            }`}
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </span>
          <div className="min-w-0">
            <div className="text-sm font-medium text-slate-100">ສຽງໃນເກມ</div>
            <div className="text-[11px] text-slate-400">
              {muted ? 'ປິດສຽງທັງໝົດຢູ່' : 'ເປີດສຽງເພງ ແລະ ສຽງປະກອບ'}
            </div>
          </div>
        </div>
        <span
          className={`relative w-11 h-6 rounded-full shrink-0 transition-colors duration-200 ${
            muted ? 'bg-slate-700' : 'bg-emerald-500'
          }`}
        >
          <span
            className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform duration-200 ${
              muted ? 'translate-x-0' : 'translate-x-5'
            }`}
          />
        </span>
      </button>

      {/* Sliders */}
      <div className="space-y-3 px-1">
        <VolumeSlider
          id="settings-music-volume"
          label="ເພງພື້ນຫຼັງ"
          icon={<Music className="w-3.5 h-3.5" />}
          value={music}
          disabled={muted}
          onChange={(v) => change({ music: v })}
        />
        <VolumeSlider
          id="settings-sfx-volume"
          label="ສຽງປະກອບ (SFX)"
          icon={<Sparkles className="w-3.5 h-3.5" />}
          value={sfx}
          disabled={muted}
          onChange={(v) => change({ sfx: v })}
        />
        <VolumeSlider
          id="settings-ambience-volume"
          label="ສຽງທຳມະຊາດ (Ambience)"
          icon={<Wind className="w-3.5 h-3.5" />}
          value={ambience}
          disabled={muted}
          onChange={(v) => change({ ambience: v })}
        />
      </div>
    </div>
  );
};
