import React, { Suspense, useCallback, useMemo } from 'react';
import { ThreeEvent, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { Html, useGLTF } from '@react-three/drei';
import { useGameStore } from '../../store/useGameStore';
import { useUIStore } from '../../store/useUIStore';
import { BUILDINGS_CONFIG, BUILDING_LIST } from '../../data/buildingsConfig';
import { homeCapacity, needsHouse } from '../../data/housing';
import { isMineBuilding, mineStockCapacity } from '../../data/deposits';
import { gridManager } from '../../engine/GridManager';
import { seasonManager } from '../../engine/SeasonManager';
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
    const timeOfDay = seasonManager.getLiveTimeOfDay();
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

// Preload starter models immediately, then drip-feed remaining building levels during browser idle time
// (prevents 85+ concurrent HTTP requests & main-thread parse stalls on startup / GitHub Pages)
useGLTF.preload(SCAFFOLD_URL);
['house', 'woodcutter', 'forager_hut', 'farm', 'town_hall'].forEach((type) =>
  useGLTF.preload(buildingUrl(type, 1))
);
if (typeof window !== 'undefined') {
  const deferredUrls: string[] = [];
  for (const config of BUILDING_LIST) {
    if (config.type === 'campfire' || config.type === 'bridge') continue;
    for (const { level } of config.levels) {
      deferredUrls.push(buildingUrl(config.type, level));
    }
  }
  let idx = 0;
  const preloadNextBatch = () => {
    const batchEnd = Math.min(idx + 3, deferredUrls.length);
    for (; idx < batchEnd; idx++) {
      useGLTF.preload(deferredUrls[idx]);
    }
    if (idx < deferredUrls.length) {
      const ric = (
        window as Window & {
          requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => void;
        }
      ).requestIdleCallback;
      if (ric) {
        ric(preloadNextBatch, { timeout: 2500 });
      } else {
        globalThis.setTimeout(preloadNextBatch, 600);
      }
    }
  };
  window.setTimeout(preloadNextBatch, 1800);
}

// Shared BridgeMesh geometries (reused across all bridge tiles so 20 bridge tiles don't duplicate 260 geometries)
const BRIDGE_GEOS = {
  stonePiling: new THREE.CylinderGeometry(0.11, 0.14, 2.35, 6),
  woodPiling: new THREE.CylinderGeometry(0.075, 0.09, 2.35, 6),
  brace: new THREE.BoxGeometry(0.88, 0.08, 0.08),
  stringer: new THREE.BoxGeometry(1.02, 0.08, 0.1),
  stoneDeck: new THREE.BoxGeometry(1.02, 0.11, 0.96),
  woodPlank: new THREE.BoxGeometry(0.13, 0.07, 0.94),
  stoneRail: new THREE.BoxGeometry(1.0, 0.16, 0.1),
  woodRail: new THREE.BoxGeometry(1.0, 0.06, 0.06),
  woodPost: new THREE.BoxGeometry(0.06, 0.22, 0.06),
};

/** Stylized 3D Bridge tile (Lv.1 hand-painted timber planks, Lv.2 cobblestone & masonry stone bridge). */
const BridgeMesh: React.FC<{ level: number; season: Season }> = React.memo(({ level, season }) => {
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
        <mesh
          key={idx}
          geometry={isStone ? BRIDGE_GEOS.stonePiling : BRIDGE_GEOS.woodPiling}
          position={[px, -0.95, pz]}
          receiveShadow
        >
          <meshStandardMaterial
            map={isStone ? stoneMasonryTex : woodTex}
            color={beamColor}
            roughness={0.9}
            flatShading
          />
        </mesh>
      ))}

      {/* Underwater/waterline cross-bracing beams between bridge pilings */}
      <mesh geometry={BRIDGE_GEOS.brace} position={[0, -0.42, -0.4]}>
        <meshStandardMaterial map={isStone ? stoneMasonryTex : woodTex} color={beamColor} roughness={0.92} />
      </mesh>
      <mesh geometry={BRIDGE_GEOS.brace} position={[0, -0.42, 0.4]}>
        <meshStandardMaterial map={isStone ? stoneMasonryTex : woodTex} color={beamColor} roughness={0.92} />
      </mesh>

      {/* Under-deck support stringers */}
      <mesh geometry={BRIDGE_GEOS.stringer} position={[0, 0.12, -0.34]}>
        <meshStandardMaterial map={isStone ? stoneMasonryTex : woodTex} color={beamColor} roughness={0.9} />
      </mesh>
      <mesh geometry={BRIDGE_GEOS.stringer} position={[0, 0.12, 0.34]}>
        <meshStandardMaterial map={isStone ? stoneMasonryTex : woodTex} color={beamColor} roughness={0.9} />
      </mesh>

      {/* Main bridge deck (timber planks or stone cobble slab) */}
      {isStone ? (
        <mesh geometry={BRIDGE_GEOS.stoneDeck} position={[0, 0.19, 0]} castShadow receiveShadow>
          <meshStandardMaterial map={stoneDeckTex} color={deckColor} roughness={0.85} flatShading />
        </mesh>
      ) : (
        [-0.38, -0.22, -0.07, 0.08, 0.23, 0.38].map((px, i) => (
          <mesh key={i} geometry={BRIDGE_GEOS.woodPlank} position={[px, 0.18, 0]} castShadow receiveShadow>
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
          <mesh geometry={isStone ? BRIDGE_GEOS.stoneRail : BRIDGE_GEOS.woodRail} position={[0, isStone ? 0.32 : 0.36, 0]} castShadow>
            <meshStandardMaterial
              map={isStone ? stoneMasonryTex : woodTex}
              color={railColor}
              roughness={0.88}
            />
          </mesh>
          {!isStone && (
            <>
              <mesh geometry={BRIDGE_GEOS.woodPost} position={[-0.38, 0.28, 0]}>
                <meshStandardMaterial map={woodTex} color={beamColor} roughness={0.9} />
              </mesh>
              <mesh geometry={BRIDGE_GEOS.woodPost} position={[0.38, 0.28, 0]}>
                <meshStandardMaterial map={woodTex} color={beamColor} roughness={0.9} />
              </mesh>
            </>
          )}
        </group>
      ))}
    </group>
  );
});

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

/** Visible 3D ore mound piled beside a quarry / iron mine / coal mine awaiting a collector. */
const MineOrePile: React.FC<{ building: BuildingEntity }> = ({ building }) => {
  const stock = building.oreStock ?? 0;
  if (stock <= 0 || !isMineBuilding(building.type)) return null;
  const fill = Math.min(1, stock / mineStockCapacity(building));
  const s = 0.55 + fill * 0.65;
  const color =
    building.type === 'quarry'
      ? '#a8a29e'
      : building.type === 'iron_mine'
      ? '#38bdf8'
      : '#1e293b';
  const accent =
    building.type === 'quarry'
      ? '#d6d3d1'
      : building.type === 'iron_mine'
      ? '#c2410c'
      : '#334155';
  const metalness = building.type === 'iron_mine' ? 0.65 : 0.1;

  return (
    <group position={[0.72, 0, 0.72]} scale={s}>
      <mesh position={[0, 0.12, 0]} rotation={[0.2, 0.5, 0.1]} castShadow>
        <dodecahedronGeometry args={[0.22, 0]} />
        <meshStandardMaterial color={color} metalness={metalness} roughness={0.65} flatShading />
      </mesh>
      {fill >= 0.3 && (
        <mesh position={[-0.18, 0.09, 0.12]} rotation={[0.6, 0.2, 0.4]} castShadow>
          <dodecahedronGeometry args={[0.16, 0]} />
          <meshStandardMaterial color={accent} metalness={metalness} roughness={0.7} flatShading />
        </mesh>
      )}
      {fill >= 0.65 && (
        <mesh position={[0.14, 0.16, -0.1]} rotation={[0.3, 1.1, 0.2]} castShadow>
          <dodecahedronGeometry args={[0.15, 0]} />
          <meshStandardMaterial color={color} metalness={metalness} roughness={0.6} flatShading />
        </mesh>
      )}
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
  onSelectId: (id: string, e: ThreeEvent<MouseEvent>) => void;
}> = React.memo(({ building, season, day, isUnmannedTower, houseVacancy, isSelected, onSelectId }) => {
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
    <group position={[wx, 0, wz]} onClick={(e) => onSelectId(building.id, e)}>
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
          {isMineBuilding(building.type) && <MineOrePile building={building} />}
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
});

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
  const season = useGameStore((s) => s.season);
  const day = useGameStore((s) => s.day);
  // Subscribe only to a compact occupancy signature so 0.35s villager AI ticks do NOT re-render all 30-60 buildings!
  const occupancySig = useGameStore((s) => {
    let sig = '';
    let homeless = 0;
    for (const v of s.villagers) {
      if (v.homeId) sig += `H:${v.homeId};`;
      if (v.job === 'archer' && v.workplaceId) sig += `A:${v.workplaceId};`;
      if (needsHouse(v.job) && !v.homeId) homeless = 1;
    }
    return `${homeless}|${sig}`;
  });
  const selectedBuildingId = useUIStore((s) => s.selectedBuildingId);
  const selectBuilding = useUIStore((s) => s.selectBuilding);
  const target = useUIStore((s) => s.guide?.target);
  const pointed = buildings.find((b) => target === `building:${b.id}`);

  const { mannedTowerIds, hasHomeless, residentCounts } = useMemo(() => {
    const villagers = useGameStore.getState().villagers;
    const towers = new Set<string>();
    const resMap = new Map<string, number>();
    let homeless = false;
    for (const v of villagers) {
      if (v.job === 'archer' && v.workplaceId) towers.add(v.workplaceId);
      if (v.homeId) resMap.set(v.homeId, (resMap.get(v.homeId) ?? 0) + 1);
      if (needsHouse(v.job) && !v.homeId) homeless = true;
    }
    return { mannedTowerIds: towers, hasHomeless: homeless, residentCounts: resMap };
  }, [occupancySig]);

  const handleSelectBuilding = useCallback(
    (id: string, e: ThreeEvent<MouseEvent>) => {
      if (e.delta > 10 || useUIStore.getState().selectedBuildType) return;
      e.stopPropagation();
      selectBuilding(id);
    },
    [selectBuilding]
  );

  return (
    <group>
      <NightWindowGlowController />
      {pointed && <GuideArrow building={pointed} onClick={() => selectBuilding(pointed.id)} />}
      {buildings.map((b) => {
        const cap = b.type === 'house' ? homeCapacity(b) : 0;
        const residents = cap > 0 ? residentCounts.get(b.id) ?? 0 : 0;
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
            onSelectId={handleSelectBuilding}
          />
        );
      })}
    </group>
  );
};
