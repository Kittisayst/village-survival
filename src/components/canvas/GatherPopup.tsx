import React, { useEffect, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { VillagerEntity } from '../../types/game.types';
import { RESOURCE_LABELS } from '../../utils/cost';

const SHOW_MS = 1800;

/** "+10 ໄມ້" floating above a villager the moment they pick something up. */
export const GatherPopup: React.FC<{ villager: VillagerEntity }> = ({ villager }) => {
  // Starts at what they already carry, so loading a save announces nothing
  const carried = useRef(villager.carryingAmount);
  const count = useRef(0);
  const [gain, setGain] = useState<{ key: number; text: string } | null>(null);

  // The engine changes villagers in place, so the load is checked every frame
  useFrame(() => {
    const now = villager.carryingAmount;
    if (now > carried.current && villager.carryingResource) {
      const { icon, name } = RESOURCE_LABELS[villager.carryingResource];
      setGain({ key: ++count.current, text: `+${now - carried.current} ${icon} ${name}` });
    }
    carried.current = now;
  });

  useEffect(() => {
    if (!gain) return;
    const timer = window.setTimeout(() => setGain(null), SHOW_MS);
    return () => window.clearTimeout(timer);
  }, [gain]);

  if (!gain) return null;

  return (
    <Html position={[0, 1.7, 0]} center zIndexRange={[5, 0]}>
      <div key={gain.key} className="gather-popup">
        {gain.text}
      </div>
    </Html>
  );
};
