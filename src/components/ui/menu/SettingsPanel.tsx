import React from 'react';
import {
  BatteryCharging,
  Compass,
  Grid3X3,
  Maximize2,
  Minimize2,
  SlidersHorizontal,
} from 'lucide-react';
import { useUIStore } from '../../../store/useUIStore';
import {
  enterFullscreen,
  exitFullscreen,
  isIOSDevice,
  useFullscreenState,
} from '../../../utils/fullscreen';
import { AudioSettingsPanel } from '../AudioControls';
import { MenuButton } from './MenuButton';

interface SettingSwitchRowProps {
  icon: React.ReactNode;
  iconTone: string;
  label: string;
  description: string;
  checked: boolean;
  onToggle: () => void;
}

const SettingSwitchRow: React.FC<SettingSwitchRowProps> = ({
  icon,
  iconTone,
  label,
  description,
  checked,
  onToggle,
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    onClick={onToggle}
    className="w-full min-h-[56px] flex items-center justify-between gap-3 px-3.5 py-2.5 text-left hover:bg-white/[0.05] active:bg-white/[0.08] transition-colors duration-150 cursor-pointer"
  >
    <div className="flex items-center gap-3 min-w-0">
      <span
        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${iconTone}`}
      >
        {icon}
      </span>
      <div className="min-w-0">
        <div className="text-sm font-medium text-slate-100 leading-snug">{label}</div>
        <div className="text-[11px] text-slate-400 leading-snug">{description}</div>
      </div>
    </div>

    <span
      className={`relative w-11 h-6 rounded-full shrink-0 transition-colors duration-200 ${
        checked ? 'bg-emerald-500' : 'bg-slate-700'
      }`}
    >
      <span
        className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform duration-200 ${
          checked ? 'translate-x-5' : 'translate-x-0'
        }`}
      />
    </span>
  </button>
);

/** Sound, display, and mobile performance settings — structured with tactile switches & clear visual hierarchy. */
export const SettingsPanel: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  const showGridLines = useUIStore((s) => s.showGridLines);
  const toggleGridLines = useUIStore((s) => s.toggleGridLines);
  const guideEnabled = useUIStore((s) => s.guideEnabled);
  const setGuideEnabled = useUIStore((s) => s.setGuideEnabled);
  const batterySaver = useUIStore((s) => s.batterySaver);
  const setBatterySaver = useUIStore((s) => s.setBatterySaver);
  const showNotification = useUIStore((s) => s.showNotification);
  const { isFullscreen, canToggle } = useFullscreenState();

  const handleFullscreenToggle = async () => {
    if (isFullscreen) {
      await exitFullscreen();
      return;
    }
    const res = await enterFullscreen();
    if (res !== 'entered') {
      showNotification(
        isIOSDevice()
          ? '📱 ເທິງ iPhone: ກົດ Share (↑) → "Add to Home Screen" ເພື່ອຫຼິ້ນເຕັມຈໍບໍ່ມີແຖບ URL!'
          : '📱 ກົດ Add to Home Screen ເພື່ອຫຼິ້ນເຕັມຈໍ'
      );
    }
  };

  return (
    <div className="flex flex-col gap-4 w-full text-slate-100">
      {/* Header */}
      <header className="flex items-center gap-3 pb-3 border-b border-white/15">
        <span className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-400/35 flex items-center justify-center text-amber-300 shrink-0">
          <SlidersHorizontal className="w-5 h-5" />
        </span>
        <div className="min-w-0">
          <h2 className="text-xl font-semibold text-white leading-tight">ຕັ້ງຄ່າ</h2>
          <p className="text-xs text-slate-400">ສຽງ, ການສະແດງຜົນ ແລະ ປະສິດທິພາບ</p>
        </div>
      </header>

      {/* Audio Group Card */}
      <section aria-label="ການຕັ້ງຄ່າສຽງ" className="space-y-2">
        <h3 className="px-1 text-[11px] font-semibold uppercase text-amber-300/90">ສຽງ</h3>
        <div className="rounded-2xl bg-slate-950/60 border border-white/10 p-3">
          <AudioSettingsPanel />
        </div>
      </section>

      {/* Display & Performance Group Card */}
      <section aria-label="ການສະແດງຜົນ ແລະ ປະສິດທິພາບ" className="space-y-2">
        <h3 className="px-1 text-[11px] font-semibold uppercase text-amber-300/90">
          ການສະແດງຜົນ & ປະສິດທິພາບ
        </h3>
        <div className="rounded-2xl bg-slate-950/60 border border-white/10 divide-y divide-white/8 overflow-hidden">
          <SettingSwitchRow
            icon={<Grid3X3 className="w-4 h-4" />}
            iconTone="bg-sky-500/15 text-sky-300 border-sky-400/30"
            label="ສະແດງເສັ້ນຕາຕະລາງ"
            description="ເຫັນຊ່ອງ Grid ຕອນວາງອາຄານ ຫຼື ປູທາງ"
            checked={showGridLines}
            onToggle={toggleGridLines}
          />
          <SettingSwitchRow
            icon={<Compass className="w-4 h-4" />}
            iconTone="bg-amber-500/15 text-amber-300 border-amber-400/30"
            label="ແນະນຳຜູ້ຫຼິ້ນໃໝ່"
            description="ສະແດງລູກສອນ ແລະ ຂັ້ນຕອນພາລະກິດແນະນຳ"
            checked={guideEnabled}
            onToggle={() => setGuideEnabled(!guideEnabled)}
          />
          <SettingSwitchRow
            icon={<BatteryCharging className="w-4 h-4" />}
            iconTone="bg-emerald-500/15 text-emerald-300 border-emerald-400/30"
            label="ໂໝດປະຢັດແບັດ"
            description="ປິດເງົາ ແລະ ຫຼຸດຄວາມລະອຽດ ເພື່ອໃຫ້ມືຖືລື່ນຂຶ້ນ"
            checked={batterySaver}
            onToggle={() => setBatterySaver(!batterySaver)}
          />
          {canToggle && (
            <SettingSwitchRow
              icon={isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              iconTone="bg-violet-500/15 text-violet-300 border-violet-400/30"
              label="ໂໝດເຕັມຈໍ"
              description="ຊ່ອນແຖບ URL ຂອງ Browser ເພື່ອພື້ນທີ່ຈໍກວ້າງຂຶ້ນ"
              checked={isFullscreen}
              onToggle={handleFullscreenToggle}
            />
          )}
        </div>
      </section>

      <div className="pt-1">
        <MenuButton autoFocus onClick={onBack}>
          ກັບຄືນ
        </MenuButton>
      </div>
    </div>
  );
};
