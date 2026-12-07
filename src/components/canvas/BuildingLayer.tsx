import React, { Suspense } from 'react';
import { ThreeEvent, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { Html, useGLTF } from '@react-three/drei';
import { useGameStore } from '../../store/useGameStore';
import { useUIStore } from '../../store/useUIStore';
import { BUILDINGS_CONFIG, BUILDING_LIST } from '../../data/buildingsConfig';
import { homeCapacity, needsHouse, residentsOf } from '../../data/housing';
import { gridManager } from '../../engine/GridManager';
import { BuildingEntity, BuildingType, Season } from '../../types/game.types';
import { deliveryPercent, materialsComplete } from '../../data/construction';
import { CampfireModel } from './CampfireModel';
import {
  buildingUrl,
  GltfModel,
  MaterialTints,
  modelUrl,
  nightGlowFactor,
  nightWindowMaterial,
} from './GltfModel';
import { getGameTexture } from '../../utils/textures';

const LIT_BUILDINGS = new Set<BuildingType>([
  'house',
  'town_hall',
  'workshop',
  'apothecary',
  'tailor',
  'toolsmith',
  'forager_hut',
  'woodcutter',
  'hunting_lodge',
  'gear_store',
  'barracks',
  'watchtower',
  'coal_mine',
  'gate',
  'pier',
]);

/** Soft radial golden glow texture for warm window light spilling onto the ground at night. */
function makeWindowSpillMaterial(): THREE.MeshBasicMaterial {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(255, 196, 92, 0.72)');
    g.addColorStop(0.45, 'rgba(255, 165, 64, 0.28)');
    g.addColorStop(1, 'rgba(255, 140, 40, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  return new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

const windowSpillMaterial = makeWindowSpillMaterial();

/** Updates shared window emissive + soft ground light spill once per frame (O(1) cost). */
const NightWindowGlowController: React.FC = () => {
  useFrame(({ clock }) => {
    const timeOfDay = useGameStore.getState().timeOfDay;
    const night = nightGlowFactor(timeOfDay);
    const flicker = 1 + Math.sin(clock.getElapsedTime() * 5.2) * 0.05;
    nightWindowMaterial.emissiveIntensity = (0.06 + night * 1.65) * flicker;
    windowSpillMaterial.opacity = night * 0.58 * flicker;
  });
  return null;
};

const SCAFFOLD_URL = modelUrl('buildings/construction.glb');

/** Floating bar over a site: materials first, then the building work. */
const SiteBar: React.FC<{ building: BuildingEntity; name: string; y: number }> = ({
  building,
  name,
  y,
}) => {
  const hauling = !materialsComplete(building);
  const percent = hauling ? deliveryPercent(building) : building.constructionProgress;

  return (
    <Html position={[0, y, 0]} center distanceFactor={24} zIndexRange={[5, 0]}>
      <div className="px-2 py-1 rounded-lg bg-slate-900/95 border border-white/30 text-white text-[10px] font-semibold whitespace-nowrap shadow-md pointer-events-none flex flex-col items-center gap-0.5">
        <span>
          {hauling ? '📦' : '🔨'} {name} {hauling ? 'ວັດສະດຸ' : 'ກໍ່ສ້າງ'} {percent}%
        </span>
        <div className="w-24 h-1.5 bg-slate-700 rounded-full overflow-hidden">
          <div
            className={`h-full transition-all duration-300 ${
              hauling ? 'bg-sky-400' : 'bg-amber-400'
            }`}
            style={{ width: `${percent}%` }}
          />
        </div>
      </div>
    </Html>
  );
};

const ConstructionScaffolding: React.FC<{
  w: number;
  d: number;
  h: number;
  progress: number;
  children: React.ReactNode;
}> = ({ w, d, h, progress, children }) => (
  <group>
    {/* The finished building rises inside the scaffold */}
    <group scale={[1, Math.max(0.12, progress / 100), 1]}>{children}</group>
    <group position={[0, 0.1, 0]} scale={[w * 0.92, h, d * 0.92]}>
      <Suspense fallback={null}>
        <GltfModel url={SCAFFOLD_URL} />
      </Suspense>
    </group>

  </group>
);

const CampfireMesh: React.FC<{ lit: boolean }> = ({ lit: built }) => {
  // A finished fire still needs its wood each night
  const lit = useGameStore((s) => s.fireLit) && built;
  return (
  <group>
    <Suspense fallback={null}>
      <CampfireModel lit={lit} />
    </Suspense>
    {lit && <pointLight position={[0, 1, 0]} color="#fb923c" intensity={6} distance={9} />}
  </group>
  );
};

BUILDING_LIST.filter((config) => config.type !== 'campfire' && config.type !== 'bridge').forEach((config) =>
  config.levels.forEach(({ level }) => useGLTF.preload(buildingUrl(config.type, level)))
);
useGLTF.preload(SCAFFOLD_URL);

/** Stylized 3D Bridge tile (Lv.1 hand-painted timber planks, Lv.2 cobblestone & masonry stone bridge). */
const BridgeMesh: React.FC<{ level: number; season: Season }> = ({ level, season }) => {
  const isStone = level >= 2;
  const woodTex = getGameTexture('wood_planks', 1, 1);
  const stoneDeckTex = getGameTexture('road_stone', 1, 1);
  const stoneMasonryTex = getGameTexture('stone_masonry', 1, 1);

  const deckColor = isStone
    ? season === 'winter'
      ? '#e2ebf5'
      : '#dce2e8'
    : season === 'winter'
      ? '#ddd6cf'
      : '#f0dec6';
  const beamColor = isStone ? '#aeb8c4' : '#9c7856';
  const railColor = isStone ? '#ccd4de' : '#c9a37a';

  return (
    <group>
      {/* 4 tall corner pilings extending down through the recessed river water into the riverbed */}
      {[
        [-0.4, -0.4],
        [0.4, -0.4],
        [-0.4, 0.4],
        [0.4, 0.4],
      ].map(([px, pz], idx) => (
        <mesh key={idx} position={[px, -0.95, pz]} castShadow receiveShadow>
          <cylinderGeometry args={[isStone ? 0.11 : 0.075, isStone ? 0.14 : 0.09, 2.35, 6]} />
          <meshStandardMaterial
            map={isStone ? stoneMasonryTex : woodTex}
            color={beamColor}
            roughness={0.9}
            flatShading
          />
        </mesh>
      ))}

      {/* Underwater/waterline cross-bracing beams between bridge pilings */}
      <mesh position={[0, -0.42, -0.4]} castShadow>
        <boxGeometry args={[0.88, 0.08, 0.08]} />
        <meshStandardMaterial map={isStone ? stoneMasonryTex : woodTex} color={beamColor} roughness={0.92} />
      </mesh>
      <mesh position={[0, -0.42, 0.4]} castShadow>
        <boxGeometry args={[0.88, 0.08, 0.08]} />
        <meshStandardMaterial map={isStone ? stoneMasonryTex : woodTex} color={beamColor} roughness={0.92} />
      </mesh>

      {/* Under-deck support stringers */}
      <mesh position={[0, 0.12, -0.34]} castShadow>
        <boxGeometry args={[1.02, 0.08, 0.1]} />
        <meshStandardMaterial map={isStone ? stoneMasonryTex : woodTex} color={beamColor} roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.12, 0.34]} castShadow>
        <boxGeometry args={[1.02, 0.08, 0.1]} />
        <meshStandardMaterial map={isStone ? stoneMasonryTex : woodTex} color={beamColor} roughness={0.9} />
      </mesh>

      {/* Main bridge deck (timber planks or stone cobble slab) */}
      {isStone ? (
        <mesh position={[0, 0.19, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.02, 0.11, 0.96]} />
          <meshStandardMaterial map={stoneDeckTex} color={deckColor} roughness={0.85} flatShading />
        </mesh>
      ) : (
        [-0.38, -0.22, -0.07, 0.08, 0.23, 0.38].map((px, i) => (
          <mesh key={i} position={[px, 0.18, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.13, 0.07, 0.94]} />
            <meshStandardMaterial
              map={woodTex}
              color={i % 2 === 0 ? deckColor : '#d9be9c'}
              roughness={0.9}
            />
          </mesh>
        ))
      )}

      {/* Low side railings / stone parapets along North & South edges */}
      {[-0.44, 0.44].map((rz, idx) => (
        <group key={idx} position={[0, 0, rz]}>
          <mesh position={[0, isStone ? 0.32 : 0.36, 0]} castShadow>
            <boxGeometry args={[1.0, isStone ? 0.16 : 0.06, isStone ? 0.1 : 0.06]} />
            <meshStandardMaterial
              map={isStone ? stoneMasonryTex : woodTex}
              color={railColor}
              roughness={0.88}
            />
          </mesh>
          {!isStone && (
            <>
              <mesh position={[-0.38, 0.28, 0]} castShadow>
                <boxGeometry args={[0.06, 0.22, 0.06]} />
                <meshStandardMaterial map={woodTex} color={beamColor} roughness={0.9} />
              </mesh>
              <mesh position={[0.38, 0.28, 0]} castShadow>
                <boxGeometry args={[0.06, 0.22, 0.06]} />
                <meshStandardMaterial map={woodTex} color={beamColor} roughness={0.9} />
              </mesh>
            </>
          )}
        </group>
      ))}
    </group>
  );
};

/** Winter snow on roofs and fields; crops change colour with the season. */
const seasonTints = (building: BuildingEntity, season: Season): MaterialTints => {
  if (season === 'winter') return { Roof: '#f1f5f9', SoilRow: '#e2e8f0', Soil: '#cbd5e1' };
  if (building.type !== 'farm') return {};
  if (season === 'autumn') return { Crop: '#eab308' };
  return { Crop: building.level >= 2 ? '#84cc16' : '#65a30d' };
};

/** 3-stage seasonal farm crop overlay (1: sprouts, 2: lush stalks, 3: golden harvest). */
const FarmCropOverlay: React.FC<{ season: Season; day: number; w: number; d: number }> = ({
  season,
  day,
  w,
  d,
}) => {
  if (season === 'winter') return null;
  // Day within season (0..4): gives smooth growth within spring/summer/autumn
  const seasonDay = (day - 1) % 5;
  const stage: 1 | 2 | 3 =
    season === 'autumn' ? 3 : season === 'summer' ? (seasonDay >= 3 ? 3 : 2) : seasonDay >= 3 ? 2 : 1;
  const cropH = stage === 1 ? 0.14 : stage === 2 ? 0.30 : 0.44;
  const color = stage === 1 ? '#86efac' : stage === 2 ? '#22c55e' : '#eab308';

  const rows = [-0.32, 0, 0.32];
  return (
    <group position={[0, 0.06, 0]} raycast={() => null}>
      {rows.map((rz, idx) => (
        <mesh key={idx} position={[0, cropH / 2, rz * d]} castShadow>
          <boxGeometry args={[w * 0.72, cropH, 0.22]} />
          <meshStandardMaterial color={color} roughness={0.88} flatShading />
        </mesh>
      ))}
    </group>
  );
};

const BuildingMesh: React.FC<{
  building: BuildingEntity;
  season: Season;
  day: number;
  isUnmannedTower: boolean;
  houseVacancy?: { residents: number; capacity: number; hasHomeless: boolean };
  isSelected: boolean;
  onSelect: (e: ThreeEvent<MouseEvent>) => void;
}> = ({ building, season, day, isUnmannedTower, houseVacancy, isSelected, onSelect }) => {
  const config = BUILDINGS_CONFIG[building.type];
  const [w, d] = building.size;
  const [wx, wz] = gridManager.gridToWorldCenter(building.gridX, building.gridZ, w, d);

  const levelScale = 1 + (building.level - 1) * 0.18;
  const h = config.height * levelScale;

  const model =
    building.type === 'bridge' ? (
      <group rotation={[0, -THREE.MathUtils.degToRad(building.rotation), 0]}>
        <BridgeMesh level={building.level} season={season} />
      </group>
    ) : building.type !== 'campfire' ? (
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
    ) : null;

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
            <SiteBar building={building} name={config.nameLao} y={2} />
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
        >
          {model}
        </ConstructionScaffolding>
      ) : (
        <>
          {model}
          {building.type === 'farm' && (
            <FarmCropOverlay season={season} day={day} w={w} d={d} />
          )}
          {LIT_BUILDINGS.has(building.type) && (
            <mesh
              rotation={[-Math.PI / 2, 0, 0]}
              position={[0, 0.03, 0]}
              material={windowSpillMaterial}
            >
              <planeGeometry args={[w + 2.4, d + 2.4]} />
            </mesh>
          )}
        </>
      )}

      {!building.isConstructed && building.type !== 'campfire' && (
        <SiteBar building={building} name={config.nameLao} y={h + 0.8} />
      )}

      {/* Warning badge over constructed Watchtower with no assigned Archer */}
      {isUnmannedTower && !isSelected && (
        <Html position={[0, h + 1.15, 0]} center distanceFactor={26}>
          <div className="px-2 py-0.5 rounded-full bg-amber-950/90 border border-amber-400/80 text-amber-200 text-[10px] font-bold whitespace-nowrap shadow pointer-events-none">
            ⚠️ ຂາດທະຫານທະນູ
          </div>
        </Html>
      )}

      {/* Vacancy badge over constructed House that is not yet full of residents */}
      {houseVacancy && !isSelected && (
        <Html position={[0, h + 1.05, 0]} center distanceFactor={26}>
          <div
            className={`px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap shadow pointer-events-none border ${
              houseVacancy.hasHomeless
                ? 'bg-sky-950/90 border-sky-400/85 text-sky-200'
                : 'bg-slate-900/85 border-slate-400/60 text-slate-200'
            }`}
          >
            🏠 ຜູ້ອາໄສ {houseVacancy.residents}/{houseVacancy.capacity}
          </div>
        </Html>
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

/** A bouncing pointer over the building the walkthrough wants clicked. */
const GuideArrow: React.FC<{ building: BuildingEntity; onClick: () => void }> = ({
  building,
  onClick,
}) => {
  const [x, z] = gridManager.gridToWorldCenter(
    building.gridX,
    building.gridZ,
    building.size[0],
    building.size[1]
  );
  return (
    <Html position={[x, 2.6, z]} center zIndexRange={[15, 0]}>
      <button
        onPointerDown={(e) => e.stopPropagation()}
        onClick={onClick}
        aria-label={`ກົດ ${BUILDINGS_CONFIG[building.type].nameLao}`}
        className="guide-glow !rounded-full w-11 h-11 bg-amber-400 border-2 border-white text-xl cursor-pointer"
      >
        <span className="block animate-bounce">👇</span>
      </button>
    </Html>
  );
};

export const BuildingLayer: React.FC = () => {
  const buildings = useGameStore((s) => s.buildings);
  const villagers = useGameStore((s) => s.villagers);
  const season = useGameStore((s) => s.season);
  const day = useGameStore((s) => s.day);
  const selectedBuildingId = useUIStore((s) => s.selectedBuildingId);
  const selectedBuildType = useUIStore((s) => s.selectedBuildType);
  const selectBuilding = useUIStore((s) => s.selectBuilding);
  const target = useUIStore((s) => s.guide?.target);
  const pointed = buildings.find((b) => target === `building:${b.id}`);

  const mannedTowerIds = new Set(
    villagers
      .filter((v) => v.job === 'archer' && v.workplaceId)
      .map((v) => v.workplaceId!)
  );
  const hasHomeless = villagers.some((v) => needsHouse(v.job) && !v.homeId);

  return (
    <group>
      <NightWindowGlowController />
      {pointed && <GuideArrow building={pointed} onClick={() => selectBuilding(pointed.id)} />}
      {buildings.map((b) => {
        const cap = b.type === 'house' ? homeCapacity(b) : 0;
        const residents = cap > 0 ? residentsOf(villagers, b.id).length : 0;
        const houseVacancy =
          cap > 0 && residents < cap ? { residents, capacity: cap, hasHomeless } : undefined;
        return (
          <BuildingMesh
            key={b.id}
            building={b}
            season={season}
            day={day}
            isUnmannedTower={
              b.type === 'watchtower' && b.isConstructed && !mannedTowerIds.has(b.id)
            }
            houseVacancy={houseVacancy}
            isSelected={selectedBuildingId === b.id}
            onSelect={(e) => {
              if (e.delta > 10 || selectedBuildType) return;
              e.stopPropagation();
              selectBuilding(b.id);
            }}
          />
        );
      })}
    </group>
  );
};
