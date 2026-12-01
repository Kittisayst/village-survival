import React from 'react';
import {
  Trees,
  Mountain,
  Wheat,
  Flame,
  Shield,
  Users,
  Pause,
  Play,
  FastForward,
  Grid,
  Compass,
  Sun,
  Moon,
  Thermometer,
  Save,
} from 'lucide-react';
import { useGameStore } from '../../store/useGameStore';
import { useUIStore } from '../../store/useUIStore';
import { BUILDINGS_CONFIG, isVillageCenter } from '../../data/buildingsConfig';
import { saveGame } from '../../engine/SaveSystem';
import { Season } from '../../types/game.types';
import { AudioControls } from './AudioControls';

const SEASON_LABELS: Record<Season, { label: string; color: string }> = {
  spring: { label: '🌸 ລະດູໃບໄມ້ປົ່ງ', color: 'text-emerald-400' },
  summer: { label: '☀️ ລະດູຮ້ອນ', color: 'text-amber-400' },
  autumn: { label: '🍂 ລະດູໃບໄມ້ຫຼົ່ນ', color: 'text-orange-400' },
  winter: { label: '❄️ ລະດູໜາວ', color: 'text-sky-300' },
};

export const TopBar: React.FC = () => {
  const resources = useGameStore((s) => s.resources);
  const storageCapacity = useGameStore((s) => s.storageCapacity);
  const villagers = useGameStore((s) => s.villagers);
  const buildings = useGameStore((s) => s.buildings);
  const day = useGameStore((s) => s.day);
  const year = useGameStore((s) => s.year);
  const season = useGameStore((s) => s.season);
  const timeOfDay = useGameStore((s) => s.timeOfDay);
  const temperature = useGameStore((s) => s.temperature);
  const gameSpeed = useGameStore((s) => s.gameSpeed);
  const setGameSpeed = useGameStore((s) => s.setGameSpeed);

  const showGridLines = useUIStore((s) => s.showGridLines);
  const toggleGridLines = useUIStore((s) => s.toggleGridLines);
  const resetCamera = useUIStore((s) => s.resetCamera);
  const showNotification = useUIStore((s) => s.showNotification);

  const maxPopulation = buildings.reduce((acc, b) => {
    if (!b.isConstructed) return acc;
    const cfg = BUILDINGS_CONFIG[b.type];
    const lvl = cfg.levels.find((l) => l.level === b.level);
    return acc + (lvl?.housingCapacity ?? 0);
  }, 0);

  const seasonInfo = SEASON_LABELS[season];
  const hour = Math.floor(timeOfDay * 24);
  const isNight = hour < 6 || hour >= 19;
  const formattedHour = `${hour.toString().padStart(2, '0')}:00`;
  const dayInSeason = ((day - 1) % 5) + 1;

  return (
    <header className="fixed top-0 left-0 right-0 z-20 px-4 py-2.5 pointer-events-none flex flex-wrap items-center justify-between gap-3">
      {/* Left: Resources Bar */}
      <div className="pointer-events-auto flex items-center gap-3.5 bg-slate-900/90 backdrop-blur-md border border-slate-700/80 px-4 py-2 rounded-xl shadow-xl">
        <div className="flex items-center gap-1.5" title="ໄມ້ (Wood)">
          <Trees className="w-4 h-4 text-amber-500" />
          <span className="text-xs text-slate-400">ໄມ້:</span>
          <span className="font-bold text-sm text-amber-300">{resources.wood}</span>
        </div>

        <div className="h-4 w-px bg-slate-700" />

        <div className="flex items-center gap-1.5" title="ຫີນ (Stone)">
          <Mountain className="w-4 h-4 text-slate-300" />
          <span className="text-xs text-slate-400">ຫີນ:</span>
          <span className="font-bold text-sm text-slate-200">{resources.stone}</span>
        </div>

        <div className="h-4 w-px bg-slate-700" />

        <div className="flex items-center gap-1.5" title="ອາຫານ (Food)">
          <Wheat className="w-4 h-4 text-lime-400" />
          <span className="text-xs text-slate-400">ອາຫານ:</span>
          <span
            className={`font-bold text-sm ${
              resources.food < 20 ? 'text-rose-400 animate-pulse' : 'text-lime-300'
            }`}
          >
            {resources.food}
          </span>
        </div>

        <div className="h-4 w-px bg-slate-700" />

        <div className="flex items-center gap-1.5" title="ຟືນ (Firewood)">
          <Flame className="w-4 h-4 text-orange-500" />
          <span className="text-xs text-slate-400">ຟືນ:</span>
          <span
            className={`font-bold text-sm ${
              season === 'winter' && resources.firewood < 15
                ? 'text-rose-400 animate-pulse'
                : 'text-orange-300'
            }`}
          >
            {resources.firewood}
          </span>
        </div>

        <div className="h-4 w-px bg-slate-700" />

        <div className="flex items-center gap-1.5" title="ເຫຼັກ (Iron)">
          <Shield className="w-4 h-4 text-sky-400" />
          <span className="text-xs text-slate-400">ເຫຼັກ:</span>
          <span className="font-bold text-sm text-sky-300">{resources.iron}</span>
        </div>

        <div className="h-4 w-px bg-slate-700" />

        <div className="text-xs text-slate-400" title="ຄວາມຈຸສາງເກັບຂອງ">
          ສາງ: <span className="text-slate-200 font-medium">{storageCapacity}</span>
        </div>
      </div>

      {/* Center: Population, Season, Time & Temperature */}
      <div className="pointer-events-auto flex items-center gap-3.5 bg-slate-900/90 backdrop-blur-md border border-slate-700/80 px-4 py-2 rounded-xl shadow-xl">
        <div className="flex items-center gap-1.5">
          <Users className="w-4 h-4 text-emerald-400" />
          <span className="text-xs text-slate-300">ປະຊາກອນ:</span>
          <span className="text-sm font-bold text-emerald-300">
            {villagers.length} / {maxPopulation}
          </span>
        </div>

        <div className="h-4 w-px bg-slate-700" />

        <div className="flex items-center gap-2">
          {isNight ? (
            <Moon className="w-4 h-4 text-indigo-300" />
          ) : (
            <Sun className="w-4 h-4 text-amber-400" />
          )}
          <span className={`text-sm font-semibold ${seasonInfo.color}`}>
            {seasonInfo.label}
          </span>
          <span className="text-xs text-slate-300">
            ປີ {year} • ມື້ {dayInSeason}/5 ({formattedHour})
          </span>
        </div>

        <div className="h-4 w-px bg-slate-700" />

        <div className="flex items-center gap-1" title="ອຸນຫະພູມປັດຈຸບັນ">
          <Thermometer
            className={`w-4 h-4 ${
              temperature <= 0 ? 'text-sky-400' : 'text-amber-400'
            }`}
          />
          <span
            className={`text-xs font-bold ${
              temperature <= 0 ? 'text-sky-300' : 'text-amber-200'
            }`}
          >
            {temperature}°C
          </span>
        </div>
      </div>

      {/* Right: Camera & Game Speed Controls */}
      <div className="pointer-events-auto flex items-center gap-2 bg-slate-900/90 backdrop-blur-md border border-slate-700/80 px-3 py-1.5 rounded-xl shadow-xl">
        <button
          onClick={toggleGridLines}
          title="ເປີດ/ປິດ ເສັ້ນຕາຕະລາງ Grid"
          className={`p-1.5 rounded-lg transition cursor-pointer ${
            showGridLines
              ? 'bg-emerald-600/30 text-emerald-300 border border-emerald-500/50'
              : 'text-slate-400 hover:bg-slate-800'
          }`}
        >
          <Grid className="w-4 h-4" />
        </button>

        <button
          onClick={resetCamera}
          title="ກັບໄປຈຸດໃຈກາງໝູ່ບ້ານ"
          className="p-1.5 rounded-lg text-slate-300 hover:bg-slate-800 transition cursor-pointer"
        >
          <Compass className="w-4 h-4" />
        </button>

        <button
          onClick={() => {
            if (saveGame()) showNotification('💾 ບັນທຶກເກມແລ້ວ');
          }}
          disabled={!buildings.some(isVillageCenter)}
          title="ບັນທຶກເກມ"
          className="p-1.5 rounded-lg text-slate-300 hover:bg-slate-800 transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <Save className="w-4 h-4" />
        </button>

        <AudioControls />

        <div className="h-4 w-px bg-slate-700 mx-1" />

        <div className="flex items-center gap-1">
          <button
            onClick={() => setGameSpeed(0)}
            title="ຢຸດເວລາ (Pause)"
            className={`px-2 py-1 rounded-md text-xs font-semibold flex items-center gap-1 cursor-pointer transition ${
              gameSpeed === 0
                ? 'bg-amber-600 text-white'
                : 'text-slate-400 hover:bg-slate-800'
            }`}
          >
            <Pause className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setGameSpeed(1)}
            title="ຄວາມໄວປົກກະຕິ (1x)"
            className={`px-2 py-1 rounded-md text-xs font-semibold flex items-center gap-1 cursor-pointer transition ${
              gameSpeed === 1
                ? 'bg-emerald-600 text-white'
                : 'text-slate-400 hover:bg-slate-800'
            }`}
          >
            <Play className="w-3.5 h-3.5" />
            1x
          </button>
          <button
            onClick={() => setGameSpeed(2)}
            title="ເລັ່ງຄວາມໄວ (2x)"
            className={`px-2 py-1 rounded-md text-xs font-semibold flex items-center gap-1 cursor-pointer transition ${
              gameSpeed === 2
                ? 'bg-emerald-600 text-white'
                : 'text-slate-400 hover:bg-slate-800'
            }`}
          >
            <FastForward className="w-3.5 h-3.5" />
            2x
          </button>
        </div>
      </div>
    </header>
  );
};
