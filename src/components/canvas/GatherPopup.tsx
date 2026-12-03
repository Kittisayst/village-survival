import React, { useEffect, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { ResourceType, VillagerEntity } from '../../types/game.types';
import { RESOURCE_LABELS } from '../../utils/cost';

const SHOW_MS = 1800;

/** "+10 ໄມ້" floating above a villager the moment they pick something up. */
export const GatherPopup: React.FC<{ villager: VillagerEntity }> = ({ villager }) => {
  // Starts at what they already carry, so loading a save announces nothing
  const carried = useRef(villager.carryingAmount);
  const pouched = useRef(villager.pouchAmount ?? 0);
  const produced = useRef(villager.made?.count ?? 0);
  const count = useRef(0);
  const [gain, setGain] = useState<{ key: number; text: string } | null>(null);

  // The engine changes villagers in place, so the load is checked every frame
  useFrame(() => {
    const announce = (amount: number, resource: ResourceType) => {
      const { icon, name } = RESOURCE_LABELS[resource];
      setGain({ key: ++count.current, text: `+${amount} ${icon} ${name}` });
    };
    const hands = villager.carryingAmount;
    if (hands > carried.current && villager.carryingResource) {
      announce(hands - carried.current, villager.carryingResource);
    }
    carried.current = hands;

    const pouch = villager.pouchAmount ?? 0;
    if (pouch > pouched.current && villager.pouchResource) {
      announce(pouch - pouched.current, villager.pouchResource);
    }
    pouched.current = pouch;

    const made = villager.made;
    if (made && made.count > produced.current) announce(made.amount, made.resource);
    produced.current = made?.count ?? 0;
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
