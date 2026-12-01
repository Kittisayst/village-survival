import React, { Suspense } from 'react';
import { ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { Html, useGLTF } from '@react-three/drei';
import { useGameStore } from '../../store/useGameStore';
import { useUIStore } from '../../store/useUIStore';
import { BUILDINGS_CONFIG, BUILDING_LIST } from '../../data/buildingsConfig';
import { gridManager } from '../../engine/GridManager';
import { BuildingEntity, Season } from '../../types/game.types';
import { CampfireModel } from './CampfireModel';
import { buildingUrl, GltfModel, MaterialTints, modelUrl } from './GltfModel';

const SCAFFOLD_URL = modelUrl('buildings/construction.glb');

const ConstructionScaffolding: React.FC<{
  w: number;
  d: number;
  h: number;
  progress: number;
  nameLao: string;
  children: React.ReactNode;
}> = ({ w, d, h, progress, nameLao, children }) => (
  <group>
    {/* The finished building rises inside the scaffold */}
    <group scale={[1, Math.max(0.12, progress / 100), 1]}>{children}</group>
    <group position={[0, 0.1, 0]} scale={[w * 0.92, h, d * 0.92]}>
      <Suspense fallback={null}>
        <GltfModel url={SCAFFOLD_URL} />
      </Suspense>
    </group>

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

const CampfireMesh: React.FC<{ lit: boolean }> = ({ lit }) => (
  <group>
    <Suspense fallback={null}>
      <CampfireModel lit={lit} />
    </Suspense>
    {lit && <pointLight position={[0, 1, 0]} color="#fb923c" intensity={6} distance={9} />}
  </group>
);

BUILDING_LIST.filter((config) => config.type !== 'campfire').forEach((config) =>
  config.levels.forEach(({ level }) => useGLTF.preload(buildingUrl(config.type, level)))
);
useGLTF.preload(SCAFFOLD_URL);

/** Winter snow on roofs and fields; crops change colour with the season. */
const seasonTints = (building: BuildingEntity, season: Season): MaterialTints => {
  if (season === 'winter') return { Roof: '#f1f5f9', SoilRow: '#e2e8f0', Soil: '#cbd5e1' };
  if (building.type !== 'farm') return {};
  if (season === 'autumn') return { Crop: '#eab308' };
  return { Crop: building.level >= 2 ? '#84cc16' : '#65a30d' };
};

const BuildingMesh: React.FC<{
  building: BuildingEntity;
  season: Season;
  isSelected: boolean;
  onSelect: (e: ThreeEvent<MouseEvent>) => void;
}> = ({ building, season, isSelected, onSelect }) => {
  const config = BUILDINGS_CONFIG[building.type];
  const [w, d] = building.size;
  const [wx, wz] = gridManager.gridToWorldCenter(building.gridX, building.gridZ, w, d);

  const levelScale = 1 + (building.level - 1) * 0.18;
  const h = config.height * levelScale;

  const model = building.type !== 'campfire' && (
    // The footprint is already swapped for rotated buildings; turn the model to match
    <group rotation={[0, -THREE.MathUtils.degToRad(building.rotation), 0]}>
      <Suspense fallback={null}>
        <GltfModel
          url={buildingUrl(building.type, building.level)}
          tints={seasonTints(building, season)}
          hidden={season === 'winter' ? 'Crop' : undefined}
        />
      </Suspense>
    </group>
  );

  return (
    <group position={[wx, 0, wz]} onClick={onSelect}>
      {/* Selection Highlight Border */}
      {isSelected && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]}>
          <planeGeometry args={[w + 0.15, d + 0.15]} />
          <meshBasicMaterial color="#fbbf24" transparent opacity={0.55} />
        </mesh>
      )}

      {/* If Under Construction -> Show Scaffolding Site */}
      {building.type === 'campfire' ? (
        <group>
          <CampfireMesh lit={building.isConstructed} />
          {!building.isConstructed && (
            <Html position={[0, 2, 0]} center distanceFactor={24}>
              <div className="px-2 py-1 rounded-lg bg-slate-900/95 border border-amber-500/70 text-amber-200 text-[10px] font-semibold whitespace-nowrap pointer-events-none">
                🔨 {config.nameLao} ({building.constructionProgress}%)
              </div>
            </Html>
          )}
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
        >
          {model}
        </ConstructionScaffolding>
      ) : (
        model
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
