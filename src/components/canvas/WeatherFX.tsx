import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useGameStore } from '../../store/useGameStore';
import { GRID_HEIGHT, GRID_WIDTH } from '../../engine/GridManager';
import { useMobileLayout } from '../../hooks/useMobile';

export const WeatherFX: React.FC = () => {
  const season = useGameStore((s) => s.season);
  const activeNightEvent = useGameStore((s) => s.activeNightEvent);
  const gameSpeed = useGameStore((s) => s.gameSpeed);
  const { isCompact, isTouch } = useMobileLayout();
  const baseCount = isCompact || isTouch ? 220 : 550;
  const particleCount =
    activeNightEvent === 'blizzard' || activeNightEvent === 'monsoon'
      ? Math.round(baseCount * 1.45)
      : baseCount;
  const pointsRef = useRef<THREE.Points>(null);

  const mode: 'snow' | 'blizzard' | 'rain' | 'monsoon' | 'embers' | 'none' =
    activeNightEvent === 'blizzard'
      ? 'blizzard'
      : activeNightEvent === 'monsoon'
      ? 'monsoon'
      : activeNightEvent === 'blood_moon'
      ? 'embers'
      : season === 'winter'
      ? 'snow'
      : season === 'spring'
      ? 'rain'
      : 'none';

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
    if (!pointsRef.current || gameSpeed === 0 || mode === 'none') return;

    const dt = Math.min(delta, 0.1) * gameSpeed;
    const posAttr = pointsRef.current.geometry.attributes.position as THREE.BufferAttribute;
    const array = posAttr.array as Float32Array;

    const fallSpeed =
      mode === 'blizzard'
        ? 8.5
        : mode === 'snow'
        ? 4.2
        : mode === 'monsoon'
        ? 18.5
        : mode === 'rain'
        ? 13.5
        : -2.6; // Blood moon crimson embers drift upward!
    const windDrift =
      mode === 'blizzard' ? 4.2 : mode === 'monsoon' ? 2.4 : mode === 'snow' ? 1.2 : 0.55;

    for (let i = 0; i < particleCount; i++) {
      const idx = i * 3;
      array[idx + 1] -= fallSpeed * dt;
      array[idx] += Math.sin(i + array[idx + 1] * 0.5) * windDrift * dt;

      if (fallSpeed > 0 && array[idx + 1] < 0.2) {
        array[idx + 1] = 24;
        array[idx] = (Math.random() - 0.5) * GRID_WIDTH;
        array[idx + 2] = (Math.random() - 0.5) * GRID_HEIGHT;
      } else if (fallSpeed < 0 && array[idx + 1] > 24) {
        array[idx + 1] = 0.4;
        array[idx] = (Math.random() - 0.5) * GRID_WIDTH;
        array[idx + 2] = (Math.random() - 0.5) * GRID_HEIGHT;
      }
    }

    posAttr.needsUpdate = true;
  });

  if (mode === 'none') {
    return null;
  }

  const color =
    mode === 'embers'
      ? '#fb7185'
      : mode === 'blizzard' || mode === 'snow'
      ? '#f8fafc'
      : mode === 'monsoon'
      ? '#60a5fa'
      : '#7dd3fc';
  const size =
    mode === 'blizzard'
      ? 0.34
      : mode === 'snow'
      ? 0.28
      : mode === 'embers'
      ? 0.22
      : mode === 'monsoon'
      ? 0.19
      : 0.14;
  const opacity =
    mode === 'blizzard'
      ? 0.92
      : mode === 'snow'
      ? 0.85
      : mode === 'monsoon'
      ? 0.65
      : mode === 'embers'
      ? 0.78
      : 0.45;

  return (
    <points key={`${particleCount}_${mode}`} ref={pointsRef} raycast={() => null}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial color={color} size={size} transparent opacity={opacity} />
    </points>
  );
};
