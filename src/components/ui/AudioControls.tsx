import React, { useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { useAudioSettings } from '../../utils/audioManager';

const Slider: React.FC<{ label: string; value: number; onChange: (v: number) => void }> = ({
  label,
  value,
  onChange,
}) => (
  <label className="flex items-center gap-2 text-xs text-slate-300">
    <span className="w-20">{label}</span>
    <input
      type="range"
      min={0}
      max={100}
      value={Math.round(value * 100)}
      onChange={(e) => onChange(Number(e.target.value) / 100)}
      className="w-28 accent-emerald-500 cursor-pointer"
    />
    <span className="w-8 text-right text-slate-400">{Math.round(value * 100)}</span>
  </label>
);

/** Speaker button in the top bar, opening the volume panel. */
export const AudioControls: React.FC = () => {
  const [open, setOpen] = useState(false);
  const { music, sfx, muted, change } = useAudioSettings();

  return (
    <div className="relative">
      <button
        onClick={() => setOpen(!open)}
        title="ປັບສຽງ"
        className="p-1.5 rounded-lg text-slate-300 hover:bg-slate-800 transition cursor-pointer"
      >
        {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4" />}
      </button>

      {open && (
        <div className="absolute right-0 top-9 z-40 flex flex-col gap-2 bg-slate-900/95 border border-slate-700 rounded-xl p-3 shadow-xl whitespace-nowrap">
          <Slider label="ເພງ" value={music} onChange={(v) => change({ music: v })} />
          <Slider label="ສຽງປະກອບ" value={sfx} onChange={(v) => change({ sfx: v })} />
          <button
            onClick={() => change({ muted: !muted })}
            className="text-xs font-semibold rounded-md px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
          >
            {muted ? 'ເປີດສຽງ' : 'ປິດສຽງທັງໝົດ'}
          </button>
        </div>
      )}
    </div>
  );
};
