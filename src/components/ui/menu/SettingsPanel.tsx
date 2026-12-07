import React from 'react';
import { useUIStore } from '../../../store/useUIStore';
import { AudioSettingsPanel } from '../AudioControls';
import { MenuButton } from './MenuButton';

/** Sound and display options, reached from the title screen or the pause menu. */
export const SettingsPanel: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  const showGridLines = useUIStore((s) => s.showGridLines);
  const toggleGridLines = useUIStore((s) => s.toggleGridLines);
  const guideEnabled = useUIStore((s) => s.guideEnabled);
  const setGuideEnabled = useUIStore((s) => s.setGuideEnabled);
  const batterySaver = useUIStore((s) => s.batterySaver);
  const setBatterySaver = useUIStore((s) => s.setBatterySaver);

  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-2xl font-light text-center">ຕັ້ງຄ່າ</h2>
      <div className="border-b-2 border-white/70" />

      <section className="flex flex-col gap-2 items-center">
        <h3 className="text-sm text-slate-300">ສຽງ</h3>
        <AudioSettingsPanel />
      </section>

      <div className="w-fit mx-auto flex flex-col gap-1.5">
        <label className="flex items-center gap-3 min-h-10 text-sm cursor-pointer">
          <input
            type="checkbox"
            checked={showGridLines}
            onChange={toggleGridLines}
            className="w-5 h-5 accent-emerald-500 cursor-pointer shrink-0"
          />
          <span>ສະແດງເສັ້ນຕາຕະລາງ</span>
        </label>

        <label className="flex items-center gap-3 min-h-10 text-sm cursor-pointer">
          <input
            type="checkbox"
            checked={guideEnabled}
            onChange={(e) => setGuideEnabled(e.target.checked)}
            className="w-5 h-5 accent-emerald-500 cursor-pointer shrink-0"
          />
          <span>ແນະນຳຜູ້ຫຼິ້ນໃໝ່</span>
        </label>

        <label className="flex items-center gap-3 min-h-10 text-sm cursor-pointer">
          <input
            type="checkbox"
            checked={batterySaver}
            onChange={(e) => setBatterySaver(e.target.checked)}
            className="w-5 h-5 accent-emerald-500 cursor-pointer shrink-0"
          />
          <span>ໂໝດປະຢັດແບັດ (ປິດເງົາ)</span>
        </label>
      </div>

      <MenuButton autoFocus onClick={onBack}>
        ກັບຄືນ
      </MenuButton>
    </div>
  );
};
