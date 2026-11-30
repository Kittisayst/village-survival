import React, { useRef } from 'react';
import { ThreeEvent, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { Html } from '@react-three/drei';
import { useGameStore } from '../../store/useGameStore';
import { useUIStore } from '../../store/useUIStore';
import { BUILDINGS_CONFIG } from '../../data/buildingsConfig';
import { gridManager } from '../../engine/GridManager';
import { BuildingEntity } from '../../types/game.types';

const ConstructionScaffolding: React.FC<{
  w: number;
  d: number;
  h: number;
  progress: number;
  nameLao: string;
}> = ({ w, d, h, progress, nameLao }) => {
  const currentHeight = Math.max(0.25, (progress / 100) * h);

  return (
    <group>
      {/* Partial Building Core */}
      <mesh position={[0, currentHeight / 2 + 0.1, 0]} castShadow receiveShadow>
        <boxGeometry args={[w * 0.76, currentHeight, d * 0.76]} />
        <meshStandardMaterial color="#a16207" roughness={0.9} transparent opacity={0.85} />
      </mesh>

      {/* Wireframe Wooden Scaffolding Frame */}
      <mesh position={[0, h / 2 + 0.1, 0]}>
        <boxGeometry args={[w * 0.88, h, d * 0.88]} />
        <meshStandardMaterial color="#f59e0b" wireframe />
      </mesh>

      {/* Corner Wooden Posts */}
      {[
        [-w * 0.42, -d * 0.42],
        [w * 0.42, -d * 0.42],
        [-w * 0.42, d * 0.42],
        [w * 0.42, d * 0.42],
      ].map(([px, pz], idx) => (
        <mesh key={idx} position={[px, h / 2 + 0.1, pz]} castShadow>
          <cylinderGeometry args={[0.05, 0.05, h + 0.1, 6]} />
          <meshStandardMaterial color="#78350f" />
        </mesh>
      ))}

      {/* Floating Construction Progress Bar */}
      <Html position={[0, h + 0.8, 0]} center distanceFactor={24}>
        <div className="px-2 py-1 rounded-lg bg-slate-900/95 border border-amber-500/70 text-amber-200 text-[10px] font-semibold whitespace-nowrap shadow-md pointer-events-none flex flex-col items-center gap-0.5">
          <span>🔨 {nameLao} ({progress}%)</span>
          <div className="w-20 h-1.5 bg-slate-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-amber-400 transition-all duration-300"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      </Html>
    </group>
  );
};

const CampfireMesh: React.FC = () => {
  const flameRef = useRef<THREE.Group>(null);

  useFrame(({ clock }) => {
    if (!flameRef.current) return;
    const t = clock.getElapsedTime();
    flameRef.current.scale.y = 1 + Math.sin(t * 9) * 0.12 + Math.sin(t * 23) * 0.06;
  });

  return (
    <group>
      {/* Trampled earth around the fire */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]} receiveShadow>
        <circleGeometry args={[1.45, 32]} />
        <meshStandardMaterial color="#57432b" roughness={1} />
      </mesh>

      {/* Stone ring */}
      {Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2;
        return (
          <mesh key={i} position={[Math.cos(a) * 0.45, 0.08, Math.sin(a) * 0.45]} castShadow>
            <dodecahedronGeometry args={[0.12, 0]} />
            <meshStandardMaterial color="#78716c" roughness={0.9} />
          </mesh>
        );
      })}

      {/* Crossed logs */}
      {[0, Math.PI / 3, -Math.PI / 3].map((angle) => (
        <mesh key={angle} position={[0, 0.12, 0]} rotation={[Math.PI / 2, 0, angle]} castShadow>
          <cylinderGeometry args={[0.07, 0.07, 0.7, 6]} />
          <meshStandardMaterial color="#78350f" roughness={0.9} />
        </mesh>
      ))}

      <group ref={flameRef} position={[0, 0.15, 0]}>
        <mesh position={[0, 0.3, 0]}>
          <coneGeometry args={[0.25, 0.65, 8]} />
          <meshBasicMaterial color="#f97316" />
        </mesh>
        <mesh position={[0, 0.22, 0.08]}>
          <coneGeometry args={[0.14, 0.42, 8]} />
          <meshBasicMaterial color="#fde047" />
        </mesh>
      </group>

      <pointLight position={[0, 1, 0]} color="#fb923c" intensity={6} distance={9} />
    </group>
  );
};

const BuildingMesh: React.FC<{
  building: BuildingEntity;
  season: 'spring' | 'summer' | 'autumn' | 'winter';
  isSelected: boolean;
  onSelect: (e: ThreeEvent<MouseEvent>) => void;
}> = ({ building, season, isSelected, onSelect }) => {
  const config = BUILDINGS_CONFIG[building.type];
  const [w, d] = building.size;
  const [wx, wz] = gridManager.gridToWorldCenter(building.gridX, building.gridZ, w, d);

  const levelScale = 1 + (building.level - 1) * 0.18;
  const h = config.height * levelScale;
  const isWinter = season === 'winter';

  return (
    <group position={[wx, 0, wz]} onClick={onSelect}>
      {/* Selection Highlight Border */}
      {isSelected && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]}>
          <planeGeometry args={[w + 0.15, d + 0.15]} />
          <meshBasicMaterial color="#fbbf24" transparent opacity={0.55} />
        </mesh>
      )}

      {/* Stone Foundation Plinth */}
      {building.type !== 'campfire' && (
        <mesh position={[0, 0.08, 0]} castShadow receiveShadow>
          <boxGeometry args={[w * 0.94, 0.16, d * 0.94]} />
          <meshStandardMaterial color="#57534e" roughness={0.9} />
        </mesh>
      )}

      {/* If Under Construction -> Show Scaffolding Site */}
      {building.type === 'campfire' ? (
        <group>
          <CampfireMesh />
          {building.hallProgress !== undefined && (
            <Html position={[0, 2, 0]} center distanceFactor={24}>
              <div className="px-2 py-1 rounded-lg bg-slate-900/95 border border-amber-500/70 text-amber-200 text-[10px] font-semibold whitespace-nowrap pointer-events-none">
                🔨 {BUILDINGS_CONFIG.town_hall.nameLao} ({building.hallProgress}%)
              </div>
            </Html>
          )}
        </group>
      ) : !building.isConstructed ? (
        <ConstructionScaffolding
          w={w}
          d={d}
          h={h}
          progress={building.constructionProgress}
          nameLao={config.nameLao}
        />
      ) : building.type === 'farm' ? (
        <group position={[0, 0.16, 0]}>
          <mesh position={[0, 0.05, 0]} receiveShadow>
            <boxGeometry args={[w * 0.88, 0.1, d * 0.88]} />
            <meshStandardMaterial color={isWinter ? '#cbd5e1' : '#422006'} roughness={0.95} />
          </mesh>
          {!isWinter &&
            [-0.8, -0.25, 0.25, 0.8].map((zOffset, idx) => (
              <mesh key={idx} position={[0, 0.18, zOffset]} castShadow>
                <boxGeometry args={[w * 0.78, 0.2, 0.28]} />
                <meshStandardMaterial
                  color={
                    season === 'autumn'
                      ? '#eab308'
                      : building.level >= 2
                      ? '#84cc16'
                      : '#65a30d'
                  }
                  roughness={0.8}
                />
              </mesh>
            ))}
        </group>
      ) : building.type === 'wall' ? (
        <mesh position={[0, h / 2 + 0.1, 0]} castShadow receiveShadow>
          <boxGeometry args={[w * 0.92, h, d * 0.92]} />
          <meshStandardMaterial
            color={building.level >= 2 ? '#94a3b8' : '#854d0e'}
            roughness={0.85}
          />
        </mesh>
      ) : building.type === 'watchtower' ? (
        <group>
          <mesh position={[0, h * 0.45, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.7, h * 0.85, 0.7]} />
            <meshStandardMaterial color={config.color} roughness={0.8} />
          </mesh>
          <mesh position={[0, h * 0.88, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.95, 0.25, 0.95]} />
            <meshStandardMaterial color={config.accentColor} roughness={0.8} />
          </mesh>
          <mesh position={[0, h * 1.12, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
            <coneGeometry args={[0.75, 0.7, 4]} />
            <meshStandardMaterial color="#7f1d1d" roughness={0.75} />
          </mesh>
        </group>
      ) : (
        <group>
          <mesh position={[0, h / 2 + 0.12, 0]} castShadow receiveShadow>
            <boxGeometry args={[w * 0.82, h, d * 0.82]} />
            <meshStandardMaterial color={config.color} roughness={0.8} />
          </mesh>

          <mesh
            position={[0, h + 0.12 + 0.45 * levelScale, 0]}
            rotation={[0, Math.PI / 4, 0]}
            castShadow
            receiveShadow
          >
            <coneGeometry args={[Math.max(w, d) * 0.66, 0.9 * levelScale, 4]} />
            <meshStandardMaterial
              color={
                isWinter
                  ? '#f1f5f9'
                  : building.level === 3
                  ? '#1d4ed8'
                  : config.accentColor
              }
              roughness={0.75}
            />
          </mesh>
        </group>
      )}

      {/* Floating Badge when selected */}
      {isSelected && building.isConstructed && (
        <Html position={[0, h + 1.4, 0]} center distanceFactor={25}>
          <div className="px-2.5 py-1 rounded-full bg-slate-900/90 border border-amber-400/70 text-amber-300 text-xs font-semibold whitespace-nowrap shadow-lg pointer-events-none">
            {config.nameLao} (Lv.{building.level})
          </div>
        </Html>
      )}
    </group>
  );
};

export const BuildingLayer: React.FC = () => {
  const buildings = useGameStore((s) => s.buildings);
  const season = useGameStore((s) => s.season);
  const selectedBuildingId = useUIStore((s) => s.selectedBuildingId);
  const selectedBuildType = useUIStore((s) => s.selectedBuildType);
  const selectBuilding = useUIStore((s) => s.selectBuilding);

  return (
    <group>
      {buildings.map((b) => (
        <BuildingMesh
          key={b.id}
          building={b}
          season={season}
          isSelected={selectedBuildingId === b.id}
          onSelect={(e) => {
            if (selectedBuildType) return;
            e.stopPropagation();
            selectBuilding(b.id);
          }}
        />
      ))}
    </group>
  );
};
