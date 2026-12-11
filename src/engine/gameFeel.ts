/**
 * Lightweight, simulation-safe Game Feel & Camera Focus bus:
 * - Trauma² camera shake (decays in real time, respects prefers-reduced-motion)
 * - Floating 3D combat / crit / heal / level-up numbers (capped at 12)
 * - Smooth camera glide target (frame-rate-independent exponential smoothing)
 * - Newly completed building pop-in timestamps (eased squash-and-stretch)
 */

export type FloatingPopTone = 'damage' | 'crit' | 'enemy_hit' | 'heal' | 'level';

export interface FloatingPop {
  id: number;
  x: number;
  y: number;
  z: number;
  text: string;
  tone: FloatingPopTone;
  createdAt: number;
}

const MAX_POPS = 12;
const POP_LIFETIME_MS = 1050;
const SHAKE_DECAY = 1.45; // trauma lost per real second

let trauma = 0;
let shakeClock = 0;
let nextPopId = 0;
let pops: FloatingPop[] = [];
const popListeners = new Set<() => void>();

let cameraFocusGoal: [number, number] | null = null;
let liveCameraTarget: [number, number] = [0, 0];
const completedBuildings = new Map<string, number>();

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/** Adds trauma (0..1) to the camera shake rig; heavy hits stack smoothly without snapping. */
export function addCameraTrauma(amount: number): void {
  if (prefersReducedMotion()) return;
  trauma = Math.min(1, Math.max(0, trauma + amount));
}

/** Advances trauma decay in REAL time and returns visual-only [dx, dy, dz] shake offset. */
export function tickCameraShake(realDt: number): [number, number, number] {
  if (trauma <= 0) return [0, 0, 0];
  trauma = Math.max(0, trauma - SHAKE_DECAY * realDt);
  if (trauma <= 0) return [0, 0, 0];

  shakeClock += realDt * 28;
  const s = trauma * trauma;
  const maxXZ = 0.55;
  const maxY = 0.32;
  return [
    maxXZ * s * Math.sin(shakeClock * 1.7),
    maxY * s * Math.sin(shakeClock * 2.3),
    maxXZ * s * Math.sin(shakeClock * 1.3),
  ];
}

function notifyPops(): void {
  for (const fn of popListeners) fn();
}

export function spawnFloatingPop(
  x: number,
  y: number,
  z: number,
  text: string,
  tone: FloatingPopTone
): void {
  const now = performance.now();
  const jitterX = (Math.random() - 0.5) * 0.45;
  const jitterZ = (Math.random() - 0.5) * 0.45;
  pops = [
    ...pops.filter((p) => now - p.createdAt < POP_LIFETIME_MS),
    { id: ++nextPopId, x: x + jitterX, y, z: z + jitterZ, text, tone, createdAt: now },
  ].slice(-MAX_POPS);
  notifyPops();
}

export function getActiveFloatingPops(): FloatingPop[] {
  const now = performance.now();
  if (pops.some((p) => now - p.createdAt >= POP_LIFETIME_MS)) {
    pops = pops.filter((p) => now - p.createdAt < POP_LIFETIME_MS);
  }
  return pops;
}

export function subscribeFloatingPops(listener: () => void): () => void {
  popListeners.add(listener);
  return () => popListeners.delete(listener);
}

/** Requests a smooth exponential camera glide to world (x, z). */
export function focusCameraAt(x: number, z: number): void {
  cameraFocusGoal = [x, z];
}

export function peekCameraFocusGoal(): [number, number] | null {
  return cameraFocusGoal;
}

export function clearCameraFocusGoal(): void {
  cameraFocusGoal = null;
}

export function setLiveCameraTarget(x: number, z: number): void {
  liveCameraTarget[0] = x;
  liveCameraTarget[1] = z;
}

export function getLiveCameraTarget(): [number, number] {
  return liveCameraTarget;
}

/** Records a building's completion timestamp so its 3D mesh plays an eased pop-in animation. */
export function markBuildingCompleted(buildingId: string): void {
  if (prefersReducedMotion()) return;
  completedBuildings.set(buildingId, performance.now());
}

/** Returns 0..1 animation progress for a newly finished building, or null once settled. */
export function getBuildingPopProgress(buildingId: string, durationMs = 340): number | null {
  const start = completedBuildings.get(buildingId);
  if (start === undefined) return null;
  const t = (performance.now() - start) / durationMs;
  if (t >= 1) {
    completedBuildings.delete(buildingId);
    return null;
  }
  return Math.max(0, t);
}
