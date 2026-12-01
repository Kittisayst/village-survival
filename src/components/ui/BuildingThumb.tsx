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
    <img
      src={`${import.meta.env.BASE_URL}images/buildings/${type}_${level}.png`}
      alt=""
      className="w-full h-full object-contain grayscale"
    />
  </span>
);
