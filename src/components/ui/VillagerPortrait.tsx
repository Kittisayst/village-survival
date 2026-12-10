import React from 'react';
import { JOBS_CONFIG } from '../../data/jobsConfig';
import { JobType } from '../../types/game.types';

/** 3D head-and-shoulders profile portrait (male & female variants for every job). */
export const VillagerPortrait: React.FC<{
  job: JobType;
  gender?: 'male' | 'female';
  size?: 'sm' | 'md';
  className?: string;
}> = ({ job, gender, size = 'sm', className = '' }) => {
  const color = JOBS_CONFIG[job].color;
  const dims = size === 'md' ? 'w-14 h-14 rounded-xl' : 'w-11 h-11 rounded-lg';
  const suffix = gender ? (gender === 'female' ? '_f' : '_m') : '';
  const portraitJob =
    job === 'mine_hauler' ? 'laborer' : job === 'fisher' ? 'forager' : job;

  return (
    <span
      className={`block shrink-0 overflow-hidden border bg-gradient-to-b from-slate-700/80 to-slate-900/90 ${dims} ${className}`}
      style={{ borderColor: `${color}99` }}
    >
      <img
        src={`${import.meta.env.BASE_URL}images/portraits/${portraitJob}${suffix}.png`}
        alt={JOBS_CONFIG[job].nameLao}
        className="w-full h-full object-cover"
      />
    </span>
  );
};
