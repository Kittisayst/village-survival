import React from 'react';
import * as THREE from 'three';
import { BuildingEntity, BuildingType, Season } from '../../types/game.types';
import { MaterialTints } from './GltfModel';

/**
 * Harmonious Lao-medieval per-building roof palette (Lv.1 → Lv.2 → Lv.3).
 * Gives every building role a distinct, immediately readable hue from a top-down camera.
 */
const ROOF_COLORS: Partial<Record<BuildingType, string[]>> = {
  town_hall: ['#b52828', '#991b1b', '#7f1d1d'], // Royal Lao Crimson -> Imperial Deep Crimson
  house: ['#c86f3d', '#b4532a', '#9a3c1c'], // Warm Terracotta -> Rich Copper Clay
  gear_store: ['#2f5285', '#1e3a6d'], // Lao Indigo -> Deep Cobalt
  forager_hut: ['#4c8240', '#36692c'], // Leaf Sage Green -> Deep Forest Sage
  hunting_lodge: ['#6f4e32', '#543820'], // Woodland Bark -> Aged Leather Umber
  fishing_hut: ['#0e7a94', '#0b5f75'], // River Teal -> Deep Harbor Teal
  apothecary: ['#158c73', '#0e6e59'], // Emerald Herb -> Deep Jade
  woodcutter: ['#945d2c', '#78461d'], // Warm Teak -> Aged Teak
  workshop: ['#cc8e1e', '#ad7210'], // Golden Amber -> Artisan Gold
  tailor: ['#853868', '#692551'], // Mulberry Plum -> Royal Silk Plum
  toolsmith: ['#434954', '#2c313b'], // Charcoal Forge -> Tempered Steel
  quarry: ['#8d9299', '#6e737b'], // Pale Quarry Slate -> Cut Granite
  iron_mine: ['#48698c', '#335275'], // Steel Blue -> Deep Iron Blue
  barracks: ['#9e2424', '#7d1818'], // Martial Crimson -> Warlord Maroon
  watchtower: ['#a84632', '#873221'], // Copper Brick -> Deep Watch Copper
  pier: ['#2e7d9b', '#1e6280'], // River Canvas -> Deep Harbor Blue
  gate: ['#7d522e', '#64748b'], // Timber Gate -> Fortified Stone
};

const SNOW_WHITE = new THREE.Color('#eef6ff');
const _tmpColor = new THREE.Color();

/** Blends 48% snow into a building's roof hue in Winter so roofs look frosted yet remain recognizable. */
export function frostRoofColor(hex: string, season: Season): string {
  if (season !== 'winter') return hex;
  _tmpColor.set(hex).lerp(SNOW_WHITE, 0.48);
  return `#${_tmpColor.getHexString()}`;
}

export function roofColorFor(type: BuildingType, level: number, season: Season): string | undefined {
  const palette = ROOF_COLORS[type];
  if (!palette) return undefined;
  const base = palette[Math.min(palette.length - 1, Math.max(0, level - 1))];
  return frostRoofColor(base, season);
}

/** Computes GLB material tints per building type, level, and season. */
export function buildingTints(building: BuildingEntity, season: Season): MaterialTints {
  const tints: MaterialTints = {};

  const roof = roofColorFor(building.type, building.level, season);
  if (roof) {
    tints.Roof = roof;
    if (building.type === 'iron_mine') {
      tints.MineRoof = roof;
    }
  } else if (season === 'winter') {
    tints.Roof = '#e2ebf5';
  }

  if (building.type === 'farm') {
    if (season === 'winter') {
      tints.SoilRow = '#e2e8f0';
      tints.Soil = '#cbd5e1';
    } else if (season === 'autumn') {
      tints.Crop = '#eab308';
    } else {
      tints.Crop = building.level >= 2 ? '#84cc16' : '#65a30d';
    }
  }

  return tints;
}

/** Measured GLB roof peak heights (from public/models/buildings/*.glb) so 3D landmarks sit flush on the roof. */
const ROOF_PEAK_Y: Partial<Record<BuildingType, number[]>> = {
  town_hall: [2.52, 3.16, 3.98],
  house: [1.96, 2.31, 2.52],
  gear_store: [1.76, 2.13],
  forager_hut: [1.28, 1.52],
  hunting_lodge: [1.3, 1.85],
  apothecary: [2.05, 2.28],
  woodcutter: [1.28, 1.79],
  workshop: [1.28, 1.59],
  tailor: [1.34, 2.08],
  toolsmith: [2.28, 2.5],
  quarry: [1.16, 1.47],
  iron_mine: [1.2, 1.72],
  coal_mine: [0.82, 0.94],
  barracks: [1.82, 2.86],
  watchtower: [3.52, 4.16],
  pier: [1.92, 2.02],
};

function peakYOf(type: BuildingType, level: number): number {
  const arr = ROOF_PEAK_Y[type];
  if (!arr) return 1.5;
  return arr[Math.min(arr.length - 1, Math.max(0, level - 1))];
}

// Shared lightweight geometries & materials for zero-bloat 3D rooftop silhouettes
const LANDMARK_MATS = {
  gold: new THREE.MeshStandardMaterial({ color: '#facc15', metalness: 0.72, roughness: 0.28 }),
  wood: new THREE.MeshStandardMaterial({ color: '#6b4423', roughness: 0.9 }),
  stone: new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.88 }),
  ivory: new THREE.MeshStandardMaterial({ color: '#f5f0e1', roughness: 0.72 }),
  crimson: new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.7 }),
  indigo: new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.7 }),
  emerald: new THREE.MeshStandardMaterial({ color: '#10b981', roughness: 0.55 }),
  white: new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.65 }),
  amber: new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.6 }),
  sky: new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.6 }),
  steel: new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.78, roughness: 0.3 }),
  ember: new THREE.MeshStandardMaterial({
    color: '#fb923c',
    emissive: '#f97316',
    emissiveIntensity: 1.6,
    roughness: 0.4,
  }),
  emeraldGlow: new THREE.MeshStandardMaterial({
    color: '#6ee7b7',
    emissive: '#10b981',
    emissiveIntensity: 1.2,
    roughness: 0.35,
  }),
  skyGlow: new THREE.MeshStandardMaterial({
    color: '#7dd3fc',
    emissive: '#0284c7',
    emissiveIntensity: 1.3,
    roughness: 0.35,
  }),
};

/** Golden ridge trim added to upgraded Lv.2 / Lv.3 buildings so upgraded structures shine from above. */
const GoldenRidgeTrim: React.FC<{ y: number; length?: number; rotateZ?: boolean }> = ({
  y,
  length = 1.25,
  rotateZ = false,
}) => (
  <group position={[0, y, 0]} rotation={[0, rotateZ ? Math.PI / 2 : 0, 0]}>
    <mesh material={LANDMARK_MATS.gold} castShadow>
      <boxGeometry args={[length, 0.08, 0.1]} />
    </mesh>
    <mesh position={[-length / 2, 0.1, 0]} material={LANDMARK_MATS.gold} castShadow>
      <coneGeometry args={[0.07, 0.22, 4]} />
    </mesh>
    <mesh position={[length / 2, 0.1, 0]} material={LANDMARK_MATS.gold} castShadow>
      <coneGeometry args={[0.07, 0.22, 4]} />
    </mesh>
  </group>
);

/**
 * Handcrafted, ultra-lightweight 3D rooftop landmarks that give each building
 * an unmistakable silhouette from a top-down / isometric camera.
 */
export const BuildingRooftopLandmark: React.FC<{ building: BuildingEntity }> = React.memo(
  ({ building }) => {
    const y = peakYOf(building.type, building.level);
    const up = building.level >= 2;

    switch (building.type) {
      case 'town_hall':
        return (
          <group raycast={() => null}>
            {/* Golden Lao Chofa-style spire & twin village banners */}
            <GoldenRidgeTrim y={y + 0.02} length={1.65} />
            <mesh position={[0, y + 0.35, 0]} material={LANDMARK_MATS.gold} castShadow>
              <coneGeometry args={[0.16, 0.65, 6]} />
            </mesh>
            {[-0.92, 0.92].map((px, i) => (
              <group key={i} position={[px, y - 0.1, 0.62]}>
                <mesh position={[0, 0.45, 0]} material={LANDMARK_MATS.wood} castShadow>
                  <cylinderGeometry args={[0.03, 0.035, 0.9, 6]} />
                </mesh>
                <mesh position={[0.18, 0.72, 0]} material={LANDMARK_MATS.crimson} castShadow>
                  <boxGeometry args={[0.36, 0.24, 0.03]} />
                </mesh>
                <mesh position={[0.18, 0.72, 0.02]} material={LANDMARK_MATS.gold}>
                  <boxGeometry args={[0.14, 0.1, 0.02]} />
                </mesh>
              </group>
            ))}
          </group>
        );

      case 'house':
        return (
          <group raycast={() => null}>
            {/* Cozy clay chimney + golden trim on upgraded Lv.2/3 homes */}
            <mesh position={[0.45, y - 0.12, -0.45]} material={LANDMARK_MATS.stone} castShadow>
              <boxGeometry args={[0.24, 0.45, 0.24]} />
            </mesh>
            {up && <GoldenRidgeTrim y={y + 0.02} length={building.level >= 3 ? 1.45 : 1.15} />}
          </group>
        );

      case 'gear_store':
        return (
          <group raycast={() => null}>
            {/* Indigo-Gold Warehouse Banner + Hoist Beam */}
            <group position={[0.92, y - 0.25, 0.45]}>
              <mesh position={[0, 0.52, 0]} material={LANDMARK_MATS.wood} castShadow>
                <cylinderGeometry args={[0.03, 0.035, 1.05, 6]} />
              </mesh>
              <mesh position={[0.22, 0.84, 0]} material={LANDMARK_MATS.indigo} castShadow>
                <boxGeometry args={[0.44, 0.28, 0.035]} />
              </mesh>
              <mesh position={[0.22, 0.84, 0.02]} material={LANDMARK_MATS.gold}>
                <boxGeometry args={[0.2, 0.12, 0.02]} />
              </mesh>
            </group>
            {up && <GoldenRidgeTrim y={y + 0.02} length={1.65} />}
          </group>
        );

      case 'forager_hut':
        return (
          <group raycast={() => null}>
            {/* Green herb/leaf canopy crest + bright red forest berries on eave */}
            <group position={[-0.1, y + 0.04, 0]}>
              <mesh position={[-0.22, 0, 0.08]} material={LANDMARK_MATS.emerald} castShadow>
                <dodecahedronGeometry args={[0.17, 0]} />
              </mesh>
              <mesh position={[0.18, 0.02, -0.06]} material={LANDMARK_MATS.emerald} castShadow>
                <dodecahedronGeometry args={[0.15, 0]} />
              </mesh>
              <mesh position={[0, 0.1, 0.05]} material={LANDMARK_MATS.crimson}>
                <sphereGeometry args={[0.09, 6, 5]} />
              </mesh>
              <mesh position={[-0.14, 0.08, -0.05]} material={LANDMARK_MATS.crimson}>
                <sphereGeometry args={[0.07, 6, 5]} />
              </mesh>
            </group>
            {up && <GoldenRidgeTrim y={y + 0.02} length={1.05} />}
          </group>
        );

      case 'hunting_lodge':
        return (
          <group raycast={() => null}>
            {/* Ivory twin deer antler trophy crest visible right from above */}
            <group position={[0, y + 0.06, 0.22]}>
              <mesh position={[0, 0, 0]} material={LANDMARK_MATS.wood} castShadow>
                <boxGeometry args={[0.26, 0.16, 0.14]} />
              </mesh>
              <mesh
                position={[-0.24, 0.16, 0]}
                rotation={[0, 0, 0.55]}
                material={LANDMARK_MATS.ivory}
                castShadow
              >
                <cylinderGeometry args={[0.028, 0.04, 0.48, 5]} />
              </mesh>
              <mesh
                position={[0.24, 0.16, 0]}
                rotation={[0, 0, -0.55]}
                material={LANDMARK_MATS.ivory}
                castShadow
              >
                <cylinderGeometry args={[0.028, 0.04, 0.48, 5]} />
              </mesh>
              <mesh
                position={[-0.36, 0.28, 0.06]}
                rotation={[0.3, 0, 0.15]}
                material={LANDMARK_MATS.ivory}
              >
                <cylinderGeometry args={[0.018, 0.025, 0.24, 5]} />
              </mesh>
              <mesh
                position={[0.36, 0.28, 0.06]}
                rotation={[0.3, 0, -0.15]}
                material={LANDMARK_MATS.ivory}
              >
                <cylinderGeometry args={[0.018, 0.025, 0.24, 5]} />
              </mesh>
            </group>
            {up && <GoldenRidgeTrim y={y + 0.02} length={1.1} />}
          </group>
        );

      case 'apothecary':
        return (
          <group raycast={() => null}>
            {/* Crisp Emerald & White Healer Cross emblem atop the roof + soft green herb glow */}
            <group position={[0, y + 0.22, 0]}>
              <mesh material={LANDMARK_MATS.white} castShadow>
                <boxGeometry args={[0.42, 0.14, 0.14]} />
              </mesh>
              <mesh material={LANDMARK_MATS.white} castShadow>
                <boxGeometry args={[0.14, 0.42, 0.14]} />
              </mesh>
              <mesh position={[0, 0, 0.08]} material={LANDMARK_MATS.emeraldGlow}>
                <boxGeometry args={[0.3, 0.08, 0.03]} />
              </mesh>
              <mesh position={[0, 0, 0.08]} material={LANDMARK_MATS.emeraldGlow}>
                <boxGeometry args={[0.08, 0.3, 0.03]} />
              </mesh>
            </group>
            {up && <GoldenRidgeTrim y={y + 0.02} length={1.2} />}
          </group>
        );

      case 'woodcutter':
        return (
          <group raycast={() => null}>
            {/* Stacked timber log beam & steel woodcutter axe silhouette on roof side */}
            <group position={[0, y + 0.05, 0]}>
              <mesh rotation={[0, 0, Math.PI / 2]} material={LANDMARK_MATS.wood} castShadow>
                <cylinderGeometry args={[0.09, 0.09, 1.15, 7]} />
              </mesh>
              {/* Raised axe blade sticking out clearly from above */}
              <mesh position={[0.25, 0.22, 0]} rotation={[0, 0, -0.35]} material={LANDMARK_MATS.wood}>
                <cylinderGeometry args={[0.025, 0.025, 0.5, 5]} />
              </mesh>
              <mesh position={[0.18, 0.36, 0]} rotation={[0, 0, -0.35]} material={LANDMARK_MATS.steel} castShadow>
                <boxGeometry args={[0.22, 0.14, 0.05]} />
              </mesh>
            </group>
            {up && <GoldenRidgeTrim y={y + 0.02} length={1.1} />}
          </group>
        );

      case 'workshop':
        return (
          <group raycast={() => null}>
            {/* Golden Artisan Workshop Pennant + Builder Mallet Emblem */}
            <group position={[0.48, y - 0.1, 0.32]}>
              <mesh position={[0, 0.48, 0]} material={LANDMARK_MATS.wood} castShadow>
                <cylinderGeometry args={[0.028, 0.032, 0.95, 6]} />
              </mesh>
              <mesh position={[0.2, 0.78, 0]} material={LANDMARK_MATS.amber} castShadow>
                <boxGeometry args={[0.4, 0.24, 0.03]} />
              </mesh>
              <mesh position={[0.2, 0.78, 0.02]} material={LANDMARK_MATS.wood}>
                <boxGeometry args={[0.16, 0.08, 0.02]} />
              </mesh>
            </group>
            {up && <GoldenRidgeTrim y={y + 0.02} length={1.15} />}
          </group>
        );

      case 'tailor':
        return (
          <group raycast={() => null}>
            {/* Colorful tri-stripe silk awning ribbons draped along the roof ridge */}
            <group position={[0, y + 0.04, 0]}>
              <mesh position={[-0.32, 0, 0.14]} rotation={[0.45, 0, 0]} material={LANDMARK_MATS.crimson} castShadow>
                <boxGeometry args={[0.28, 0.05, 0.48]} />
              </mesh>
              <mesh position={[0, 0, 0.14]} rotation={[0.45, 0, 0]} material={LANDMARK_MATS.amber} castShadow>
                <boxGeometry args={[0.28, 0.05, 0.48]} />
              </mesh>
              <mesh position={[0.32, 0, 0.14]} rotation={[0.45, 0, 0]} material={LANDMARK_MATS.indigo} castShadow>
                <boxGeometry args={[0.28, 0.05, 0.48]} />
              </mesh>
            </group>
            {up && <GoldenRidgeTrim y={y + 0.04} length={1.15} />}
          </group>
        );

      case 'toolsmith':
        return (
          <group raycast={() => null}>
            {/* Stone Blacksmith Forge Chimney with Glowing Orange Embers visible from top-down */}
            <group position={[-0.36, y - 0.18, -0.22]}>
              <mesh position={[0, 0.32, 0]} material={LANDMARK_MATS.stone} castShadow>
                <boxGeometry args={[0.42, 0.68, 0.42]} />
              </mesh>
              <mesh position={[0, 0.69, 0]} material={LANDMARK_MATS.ember}>
                <boxGeometry args={[0.3, 0.08, 0.3]} />
              </mesh>
            </group>
            {up && <GoldenRidgeTrim y={y + 0.02} length={1.25} />}
          </group>
        );

      case 'quarry':
      case 'iron_mine':
      case 'coal_mine': {
        const glowMat =
          building.type === 'iron_mine'
            ? LANDMARK_MATS.skyGlow
            : building.type === 'coal_mine'
            ? LANDMARK_MATS.ember
            : LANDMARK_MATS.white;
        return (
          <group raycast={() => null}>
            {/* Timber Mine Hoist Crane Beam + Color-Coded Ore Lantern */}
            <group position={[0.42, y - 0.05, -0.22]}>
              <mesh position={[0, 0.45, 0]} material={LANDMARK_MATS.wood} castShadow>
                <cylinderGeometry args={[0.045, 0.055, 0.95, 6]} />
              </mesh>
              <mesh position={[-0.28, 0.85, 0]} rotation={[0, 0, 0.28]} material={LANDMARK_MATS.wood} castShadow>
                <boxGeometry args={[0.78, 0.08, 0.08]} />
              </mesh>
              <mesh position={[-0.58, 0.68, 0]} material={glowMat}>
                <octahedronGeometry args={[0.14, 0]} />
              </mesh>
            </group>
          </group>
        );
      }

      case 'barracks':
        return (
          <group raycast={() => null}>
            {/* Tall Crimson War Banner + Golden Shield Crest on Barracks Roof */}
            <group position={[0, y + 0.06, 0]}>
              <mesh position={[0, 0.1, 0.16]} material={LANDMARK_MATS.gold} castShadow>
                <cylinderGeometry args={[0.24, 0.24, 0.07, 6]} />
              </mesh>
              <mesh position={[0, 0.13, 0.18]} material={LANDMARK_MATS.crimson}>
                <cylinderGeometry args={[0.14, 0.14, 0.07, 6]} />
              </mesh>
            </group>
            <group position={[-0.95, y - 0.15, 0.35]}>
              <mesh position={[0, 0.55, 0]} material={LANDMARK_MATS.wood} castShadow>
                <cylinderGeometry args={[0.032, 0.038, 1.1, 6]} />
              </mesh>
              <mesh position={[0.24, 0.88, 0]} material={LANDMARK_MATS.crimson} castShadow>
                <boxGeometry args={[0.48, 0.3, 0.035]} />
              </mesh>
              <mesh position={[0.24, 0.88, 0.02]} material={LANDMARK_MATS.gold}>
                <boxGeometry args={[0.14, 0.14, 0.02]} />
              </mesh>
            </group>
            {up && <GoldenRidgeTrim y={y + 0.02} length={1.8} />}
          </group>
        );

      case 'watchtower':
        return (
          <group raycast={() => null}>
            {/* High Watchtower Red-Gold Pennant Flag */}
            <group position={[0.32, y - 0.08, 0.32]}>
              <mesh position={[0, 0.38, 0]} material={LANDMARK_MATS.wood} castShadow>
                <cylinderGeometry args={[0.022, 0.026, 0.78, 5]} />
              </mesh>
              <mesh position={[0.17, 0.62, 0]} material={LANDMARK_MATS.crimson} castShadow>
                <boxGeometry args={[0.34, 0.2, 0.03]} />
              </mesh>
              {up && (
                <mesh position={[0, 0.78, 0]} material={LANDMARK_MATS.ember}>
                  <sphereGeometry args={[0.08, 6, 5]} />
                </mesh>
              )}
            </group>
          </group>
        );

      case 'pier':
        return (
          <group raycast={() => null}>
            {/* Harbor Mast with Sky-Blue & White Pennant */}
            <group position={[0.62, y - 0.15, 0.65]}>
              <mesh position={[0, 0.55, 0]} material={LANDMARK_MATS.wood} castShadow>
                <cylinderGeometry args={[0.03, 0.036, 1.15, 6]} />
              </mesh>
              <mesh position={[0.24, 0.9, 0]} material={LANDMARK_MATS.sky} castShadow>
                <boxGeometry args={[0.48, 0.28, 0.03]} />
              </mesh>
              <mesh position={[0.24, 0.9, 0.02]} material={LANDMARK_MATS.white}>
                <boxGeometry args={[0.48, 0.09, 0.02]} />
              </mesh>
            </group>
          </group>
        );

      default:
        return null;
    }
  }
);
