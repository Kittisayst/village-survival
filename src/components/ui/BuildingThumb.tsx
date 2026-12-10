import React from 'react';
import { BuildingType } from '../../types/game.types';

/** Rendered by art/blender/thumbnails.py; shown in ink-like greyscale. */
export const BuildingThumb: React.FC<{
  type: BuildingType;
  level?: number;
  className?: string;
}> = ({ type, level = 1, className = '' }) => (
  <span
    className={`block shrink-0 w-20 h-20 border-2 border-white/80 bg-gradient-to-b from-slate-300 to-slate-600 ${className}`}
  >
    {type === 'bridge' ? (
      <svg viewBox="0 0 64 64" className="w-full h-full p-2">
        {/* Water ripples beneath */}
        <path d="M 6 50 Q 20 46 32 50 T 58 50" stroke="#334155" strokeWidth="2.5" fill="none" />
        <path d="M 10 56 Q 22 53 34 56 T 54 56" stroke="#475569" strokeWidth="2" fill="none" />
        {/* Bridge pilings */}
        <rect x="14" y="34" width="6" height="16" fill={level >= 2 ? '#475569' : '#334155'} />
        <rect x="44" y="34" width="6" height="16" fill={level >= 2 ? '#475569' : '#334155'} />
        {/* Bridge deck */}
        <rect
          x="6"
          y="28"
          width="52"
          height="9"
          rx="1.5"
          fill={level >= 2 ? '#94a3b8' : '#64748b'}
          stroke="#1e293b"
          strokeWidth="2"
        />
        {/* Railings / parapets */}
        <line x1="8" y1="20" x2="56" y2="20" stroke="#1e293b" strokeWidth="3" strokeLinecap="round" />
        <line x1="12" y1="20" x2="12" y2="28" stroke="#1e293b" strokeWidth="2.5" />
        <line x1="26" y1="20" x2="26" y2="28" stroke="#1e293b" strokeWidth="2.5" />
        <line x1="38" y1="20" x2="38" y2="28" stroke="#1e293b" strokeWidth="2.5" />
        <line x1="52" y1="20" x2="52" y2="28" stroke="#1e293b" strokeWidth="2.5" />
      </svg>
    ) : type === 'fishing_hut' ? (
      <svg viewBox="0 0 64 64" className="w-full h-full p-2">
        {/* Water waves */}
        <path d="M 6 52 Q 18 48 32 52 T 58 52" stroke="#0e7490" strokeWidth="2.5" fill="none" />
        {/* Wooden pier stilts */}
        <rect x="12" y="38" width="40" height="5" rx="1" fill="#64748b" stroke="#1e293b" strokeWidth="1.5" />
        <rect x="16" y="43" width="4" height="10" fill="#334155" />
        <rect x="44" y="43" width="4" height="10" fill="#334155" />
        {/* Hut roof & body */}
        <rect x="14" y="24" width="22" height="14" fill="#94a3b8" stroke="#1e293b" strokeWidth="1.8" />
        <polygon points="10,25 25,11 40,25" fill="#475569" stroke="#1e293b" strokeWidth="1.8" />
        {/* Fishing rod & fish */}
        <line x1="38" y1="36" x2="54" y2="16" stroke="#1e293b" strokeWidth="2.2" strokeLinecap="round" />
        <line x1="54" y1="16" x2="54" y2="42" stroke="#334155" strokeWidth="1.3" strokeDasharray="2 2" />
        <ellipse cx="51" cy="45" rx="5.5" ry="3" fill="#06b6d4" stroke="#1e293b" strokeWidth="1.3" />
      </svg>
    ) : type === 'ancient_altar' ? (
      <svg viewBox="0 0 64 64" className="w-full h-full p-2">
        {/* Terraced stone plinth */}
        <rect x="8" y="48" width="48" height="8" rx="1.5" fill="#64748b" stroke="#1e293b" strokeWidth="1.6" />
        <rect x="14" y="41" width="36" height="7" rx="1" fill="#94a3b8" stroke="#1e293b" strokeWidth="1.5" />
        {/* Side mini-stupas */}
        <polygon points="14,41 18,30 22,41" fill="#eab308" stroke="#1e293b" strokeWidth="1.4" />
        <polygon points="42,41 46,30 50,41" fill="#eab308" stroke="#1e293b" strokeWidth="1.4" />
        {/* Central golden stupa */}
        <rect x="23" y="31" width="18" height="10" fill="#d97706" stroke="#1e293b" strokeWidth="1.6" />
        <polygon points="24,31 32,12 40,31" fill="#facc15" stroke="#1e293b" strokeWidth="1.6" />
        {/* Sacred Relic gem */}
        <polygon points="32,4 36,9 32,14 28,9" fill="#38bdf8" stroke="#1e293b" strokeWidth="1.3" />
      </svg>
    ) : (
      <img
        src={`${import.meta.env.BASE_URL}images/buildings/${type}_${level}.png`}
        alt=""
        className="w-full h-full object-contain grayscale"
      />
    )}
  </span>
);
