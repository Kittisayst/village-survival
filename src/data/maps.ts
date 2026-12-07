import { MapId } from '../types/game.types';

export const GRID_WIDTH = 104; // 50 (Map 1) + 4 (Dividing River) + 50 (Map 2)
export const GRID_HEIGHT = 50; // 50 cells North→South
export const GRID_SIZE = GRID_HEIGHT; // Legacy alias for vertical bounds

export interface MapDefinition {
  id: MapId;
  nameLao: string;
  nameEn: string;
  difficultyLao: string;
  descriptionLao: string;
  /** Default starting grid coordinate [gx, gz] for initial villagers. */
  startGrid: [number, number];
  hasInnerRiver: boolean;
}

export const MAPS: Record<MapId, MapDefinition> = {
  river_valley: {
    id: 'river_valley',
    nameLao: 'ຮ່ອມພູແຄມນ້ຳ',
    nameEn: 'River Valley',
    difficultyLao: 'ປົກກະຕິ',
    descriptionLao: 'ພື້ນທີ່ເປີດກວ້າງອ້ອມດ້ວຍພູຜາ ແລະ ແມ່ນ້ຳຂອບໃຕ້ ເໝາະສຳລັບຕັ້ງໝູ່ບ້ານໄດ້ອິດສະຫຼະ.',
    startGrid: [52, 25],
    hasInnerRiver: false,
  },
  twin_banks: {
    id: 'twin_banks',
    nameLao: 'ສອງຝັ່ງນ້ຳ',
    nameEn: 'Twin Banks',
    difficultyLao: 'ທ້າທາຍ',
    descriptionLao: 'ແຜນທີ່ກວ້າງ x2 (104×50) ມີພູອ້ອມ 3 ດ້ານ ແລະ ແມ່ນ້ຳນ້ຳຕົກຂັ້ນກາງແບ່ງເປັນ Map 1 ແລະ Map 2: ເລີ່ມຕົ້ນ Map 1 ແລ້ວສ້າງຂົວຂ້າມໄປ Map 2.',
    startGrid: [25, 25],
    hasInnerRiver: true,
  },
};

export const MAP_LIST: MapDefinition[] = [MAPS.river_valley, MAPS.twin_banks];

/**
 * Continuous center X (in grid coordinates 0..GRID_WIDTH-1) of the inner dividing river
 * between Map 1 (0..49) and Map 2 (54..103), gently winding North→South down the middle.
 */
export function innerRiverCenterGridX(gz: number): number {
  return (
    GRID_WIDTH / 2 -
    0.5 +
    Math.sin(gz * 0.115 + 0.4) * 1.9 +
    Math.cos(gz * 0.055) * 0.65
  );
}

/**
 * Continuous half-width (in grid cells) of the inner dividing river (~4 tiles wide).
 */
export function innerRiverHalfWidth(gz: number): number {
  return 1.95 + 0.25 * Math.sin(gz * 0.09 - 0.4);
}

/**
 * Inclusive [minX, maxX] grid columns occupied by water at row `gz` on `twin_banks`.
 */
export function getInnerRiverSpan(gz: number): [number, number] {
  const c = innerRiverCenterGridX(gz);
  const mouthT = smoothstep(GRID_HEIGHT - 7, GRID_HEIGHT, gz);
  const hw = innerRiverHalfWidth(gz) + mouthT * mouthT * 3.2;
  const minX = Math.max(8, Math.floor(c - hw));
  const maxX = Math.min(GRID_WIDTH - 9, Math.ceil(c + hw));
  return [minX, maxX];
}

/** True if grid cell (gx, gz) is part of the playable inner river on `mapId`. */
export function isInnerRiverCell(mapId: MapId, gx: number, gz: number): boolean {
  if (mapId !== 'twin_banks') return false;
  if (gx < 0 || gz < 0 || gx >= GRID_WIDTH || gz >= GRID_HEIGHT) return false;
  const [minX, maxX] = getInnerRiverSpan(gz);
  return gx >= minX && gx <= maxX;
}

/** Fixed grid top-left coordinates [gx, gz] for Map 2's mountain-embedded mineshaft portals (2x2). */
export const MAP2_IRON_MINESHAFT_GRID: [number, number] = [69, 0]; // North mountain wall of Map 2 (faces South)
export const MAP2_COAL_MINESHAFT_GRID: [number, number] = [GRID_WIDTH - 2, 30]; // East mountain wall of Map 2 (faces West)

/** Unified world-space water surface height shared by the South main river and inner tributary. */
export const WATER_LEVEL = -1.05;

/** World-space (x, z) helper matching `innerRiverCenterGridX` for 3D rendering. */
export function innerRiverCenterWorldX(worldZ: number): number {
  const halfH = GRID_HEIGHT / 2;
  const clampedZ = Math.max(-halfH, Math.min(halfH, worldZ));
  const gz = clampedZ + halfH - 0.5;
  return innerRiverCenterGridX(gz) - GRID_WIDTH / 2 + 0.5;
}

export function innerRiverHalfWidthWorld(worldZ: number): number {
  const halfH = GRID_HEIGHT / 2;
  const clampedZ = Math.max(-halfH, Math.min(halfH, worldZ));
  const gz = clampedZ + halfH - 0.5;
  return innerRiverHalfWidth(gz) + 0.35;
}

function smoothstep(e0: number, e1: number, x: number): number {
  const u = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return u * u * (3 - 2 * u);
}

/**
 * Shared 3D carved riverbed elevation for the inner dividing tributary on `twin_banks`:
 * - Flat dry land (0) on Map 1 (West) & Map 2 (East)
 * - Slopes gently down across a sandy bank into a recessed riverbed (-2.45) below WATER_LEVEL (-1.05)
 * - Smoothly flares into a wide rounded confluence estuary as z approaches the South main river
 */
export function innerRiverCarveDepth(worldX: number, worldZ: number): number {
  const halfH = GRID_HEIGHT / 2;
  if (worldZ < -halfH - 6 || worldZ > halfH + 20) return 0;

  const cx = innerRiverCenterWorldX(worldZ);
  const mouthT = smoothstep(halfH - 7.0, halfH + 9.0, worldZ);
  const flare = mouthT * mouthT * 5.6;
  const hw = innerRiverHalfWidthWorld(worldZ) + flare;
  const bankSlope = 1.45 + mouthT * 1.1;

  const dist = Math.abs(worldX - cx);
  if (dist >= hw + bankSlope) return 0;

  const across = 1 - dist / (hw + bankSlope);
  const profile = Math.pow(smoothstep(0, 1, across), 1.1);
  const northFade = smoothstep(-halfH - 6.0, -halfH - 2.0, worldZ);
  return profile * northFade * 2.45;
}

export function innerRiverGroundY(worldX: number, worldZ: number): number {
  return -innerRiverCarveDepth(worldX, worldZ);
}
