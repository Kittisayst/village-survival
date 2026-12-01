import React from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { useAudioSettings } from '../../utils/audioManager';

const Slider: React.FC<{ label: string; value: number; onChange: (v: number) => void }> = ({
  label,
  value,
  onChange,
}) => (
  <label className="flex items-center gap-2 text-xs text-slate-300">
    <span className="w-16">{label}</span>
    <input
      type="range"
      min={0}
      max={100}
      value={Math.round(value * 100)}
      onChange={(e) => onChange(Number(e.target.value) / 100)}
      className="w-20 accent-emerald-500 cursor-pointer"
    />
    <span className="w-8 text-right text-slate-400">{Math.round(value * 100)}</span>
  </label>
);

/** Volume sliders, shown inside the HUD menu. */
export const AudioSettingsPanel: React.FC = () => {
  const { music, sfx, muted, change } = useAudioSettings();

  return (
    <div className="flex flex-col gap-2 px-1 whitespace-nowrap">
      <Slider label="ເພງ" value={music} onChange={(v) => change({ music: v })} />
      <Slider label="ສຽງປະກອບ" value={sfx} onChange={(v) => change({ sfx: v })} />
      <button
        onClick={() => change({ muted: !muted })}
        className="flex items-center justify-center gap-2 min-h-8 text-xs font-semibold rounded-md px-2 bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
      >
        {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4" />}
        {muted ? 'ເປີດສຽງ' : 'ປິດສຽງທັງໝົດ'}
      </button>
    </div>
  );
};
