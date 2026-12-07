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
    ) : (
      <img
        src={`${import.meta.env.BASE_URL}images/buildings/${type}_${level}.png`}
        alt=""
        className="w-full h-full object-contain grayscale"
      />
    )}
  </span>
);
