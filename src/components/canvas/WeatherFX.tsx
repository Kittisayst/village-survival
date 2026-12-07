import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useGameStore } from '../../store/useGameStore';
import { GRID_HEIGHT, GRID_WIDTH } from '../../engine/GridManager';
import { useMobileLayout } from '../../hooks/useMobile';

export const WeatherFX: React.FC = () => {
  const season = useGameStore((s) => s.season);
  const gameSpeed = useGameStore((s) => s.gameSpeed);
  const { isCompact, isTouch } = useMobileLayout();
  const particleCount = isCompact || isTouch ? 220 : 550;
  const pointsRef = useRef<THREE.Points>(null);

  const positions = useMemo(() => {
    const arr = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      arr[i * 3] = (Math.random() - 0.5) * GRID_WIDTH;
      arr[i * 3 + 1] = Math.random() * 24 + 1;
      arr[i * 3 + 2] = (Math.random() - 0.5) * GRID_HEIGHT;
    }
    return arr;
  }, [particleCount]);

  useFrame((_, delta) => {
    if (!pointsRef.current || gameSpeed === 0) return;
    if (season !== 'winter' && season !== 'spring') return;

    const dt = Math.min(delta, 0.1) * gameSpeed;
    const posAttr = pointsRef.current.geometry.attributes.position as THREE.BufferAttribute;
    const array = posAttr.array as Float32Array;

    const fallSpeed = season === 'winter' ? 4.2 : 13.5;
    const windDrift = season === 'winter' ? 1.2 : 0.4;

    for (let i = 0; i < particleCount; i++) {
      const idx = i * 3;
      array[idx + 1] -= fallSpeed * dt;
      array[idx] += Math.sin(i + array[idx + 1] * 0.5) * windDrift * dt;

      if (array[idx + 1] < 0.2) {
        array[idx + 1] = 24;
        array[idx] = (Math.random() - 0.5) * GRID_WIDTH;
        array[idx + 2] = (Math.random() - 0.5) * GRID_HEIGHT;
      }
    }

    posAttr.needsUpdate = true;
  });

  if (season !== 'winter' && season !== 'spring') {
    return null;
  }

  const isWinter = season === 'winter';

  return (
    <points key={particleCount} ref={pointsRef} raycast={() => null}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial
        color={isWinter ? '#f8fafc' : '#7dd3fc'}
        size={isWinter ? 0.28 : 0.14}
        transparent
        opacity={isWinter ? 0.85 : 0.45}
      />
    </points>
  );
};
