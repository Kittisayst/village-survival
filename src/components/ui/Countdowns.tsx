import React from 'react';
import { useGameStore } from '../../store/useGameStore';
import { FIRST_RAID_DAY, isRaidDay } from '../../data/wavesConfig';
import { DAYS_PER_YEAR, seasonManager } from '../../engine/SeasonManager';

/** How many days ahead a threat starts being counted down. */
const WARN_DAYS = 2;

const daysUntilWinter = (day: number): number | null => {
  for (let ahead = 1; ahead <= WARN_DAYS; ahead++) {
    const next = ((day - 1 + ahead) % DAYS_PER_YEAR) + 1;
    if (seasonManager.getSeasonForDay(next) === 'winter') return ahead;
  }
  return null;
};

const daysUntilRaid = (year: number, day: number): number | null => {
  const elapsed = (year - 1) * DAYS_PER_YEAR + day;
  for (let ahead = 1; ahead <= WARN_DAYS; ahead++) {
    if (isRaidDay(elapsed + ahead)) return ahead;
  }
  return null;
};

const Chip: React.FC<{ className: string; children: React.ReactNode }> = ({
  className,
  children,
}) => (
  <span className={`px-2 py-0.5 rounded-full border text-xs font-semibold ${className}`}>
    {children}
  </span>
);

export const Countdowns: React.FC = () => {
  const day = useGameStore((s) => s.day);
  const year = useGameStore((s) => s.year);
  const season = useGameStore((s) => s.season);

  const winter = season === 'winter' ? null : daysUntilWinter(day);
  const raid = daysUntilRaid(year, day);
  const wolf = raid !== null && (year - 1) * DAYS_PER_YEAR + day + raid === FIRST_RAID_DAY;

  return (
    <>
      {winter !== null && (
        <Chip className="bg-sky-950 border-sky-500 text-sky-200">❄️ ໜາວໃນອີກ {winter} ມື້</Chip>
      )}
      {raid !== null && (
        <Chip className="bg-rose-950 border-rose-500 text-rose-200">{wolf ? '🐺 ໝາປ່າ' : '🏴‍☠️ ໂຈນບຸກ'}ໃນອີກ {raid} ມື້</Chip>
      )}
    </>
  );
};
