import React, { Suspense, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { acceptWanderer, declineWanderer } from '../../engine/Wanderers';
import { useGameStore } from '../../store/useGameStore';
import { useUIStore } from '../../store/useUIStore';
import { WandererEntity } from '../../types/game.types';
import { CharacterModel, Pose } from './CharacterModel';

const answer = 'flex-1 min-h-9 px-3 rounded-lg text-xs font-bold cursor-pointer';

/** A stranger from the forest, with a raised hand to click once they are waiting. */
const WandererMesh: React.FC<{
  wanderer: WandererEntity;
  asking: boolean;
  /** Another stranger's question is open, so this hand stays out of its way. */
  covered: boolean;
  onToggle: () => void;
}> = ({ wanderer, asking, covered, onToggle }) => {
  const groupRef = useRef<THREE.Group>(null);
  const poseRef = useRef<Pose>('walk');
  const showNotification = useUIStore((s) => s.showNotification);
  const glow = useUIStore((s) => s.guide?.target === 'wanderer');

  useFrame(() => {
    if (!groupRef.current) return;
    poseRef.current = wanderer.path.length > 0 ? 'walk' : 'idle';
    groupRef.current.position.set(wanderer.x, 0, wanderer.z);
    groupRef.current.rotation.y = wanderer.rotationY;
  });

  const accept = () => {
    const res = acceptWanderer(wanderer.id);
    if (res.ok) showNotification(`🎉 ${wanderer.name} ເຂົ້າມາຢູ່ໃນໝູ່ບ້ານແລ້ວ`);
    else if (res.reason) showNotification(res.reason);
  };

  return (
    <group ref={groupRef} position={[wanderer.x, 0, wanderer.z]}>
      <Suspense fallback={null}>
        <CharacterModel
          kind="villager"
          // Grey travelling clothes set them apart from villagers
          tints={{ Tunic: '#a8a29e' }}
          job="laborer"
          getPose={() => poseRef.current}
        />
      </Suspense>

      {wanderer.status !== 'leaving' && !covered && (
        <Html position={[0, 1.7, 0]} center zIndexRange={[15, 0]}>
          <div
            onPointerDown={(e) => e.stopPropagation()}
            className="flex flex-col items-center gap-1 whitespace-nowrap"
          >
            {asking && (
              <div className="w-56 p-2 rounded-xl bg-slate-950/95 border border-amber-400/70 text-white shadow-xl space-y-2">
                <p className="text-xs text-center whitespace-normal">
                  <b>{wanderer.name}</b> ຂໍຢູ່ນຳໝູ່ບ້ານ
                </p>
                <div className="flex gap-2">
                  <button
                    onClick={accept}
                    className={`${answer} bg-emerald-600 hover:bg-emerald-500 ${
                      glow ? 'guide-glow' : ''
                    }`}
                  >
                    ຮັບ
                  </button>
                  <button
                    onClick={() => declineWanderer(wanderer.id)}
                    className={`${answer} bg-rose-900 hover:bg-rose-800`}
                  >
                    ປະຕິເສດ
                  </button>
                </div>
              </div>
            )}
            <button
              onClick={onToggle}
              aria-label={`${wanderer.name} ຂໍຢູ່ນຳ`}
              aria-expanded={asking}
              className={`w-9 h-9 rounded-full bg-amber-400 border-2 border-white text-lg shadow-lg cursor-pointer ${
                glow && !asking ? 'guide-glow !rounded-full' : 'animate-bounce'
              }`}
            >
              🙋
            </button>
          </div>
        </Html>
      )}
    </group>
  );
};

export const WandererLayer: React.FC = () => {
  const wanderers = useGameStore((s) => s.wanderers);
  const [open, setOpen] = useState<string | null>(null);
  // Someone answered or gone no longer covers the others
  const asking = wanderers.find((w) => w.id === open && w.status !== 'leaving')?.id;

  return (
    <>
      {wanderers.map((w) => (
        <WandererMesh
          key={w.id}
          wanderer={w}
          asking={asking === w.id}
          covered={!!asking && asking !== w.id}
          onToggle={() => setOpen(asking === w.id ? null : w.id)}
        />
      ))}
    </>
  );
};
