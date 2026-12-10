import React, { useMemo } from 'react';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GameTextureKey, getGameTexture } from '../../utils/textures';

export const modelUrl = (path: string): string => `${import.meta.env.BASE_URL}models/${path}`;

/** Each file is built in art/blender/<type>.blend; the campfire has no levels. */
export const buildingUrl = (type: string, level: number): string =>
  modelUrl(type === 'campfire' ? 'buildings/campfire.glb' : `buildings/${type}_lv${level}.glb`);

/** Recolours every material whose name starts with the key, e.g. { Roof: '#f1f5f9' }. */
export type MaterialTints = Record<string, string>;

// Shared window/lantern material whose emissive intensity rises smoothly at dusk/night
export const nightWindowMaterial = new THREE.MeshStandardMaterial({
  color: '#f6c667',
  emissive: '#ffaa33',
  emissiveIntensity: 0.08,
  roughness: 0.35,
  metalness: 0.05,
});

/** Smooth 0..1 night-glow factor: ramps up 17:30->19:30, stays lit overnight, fades 05:00->06:30. */
export function nightGlowFactor(timeOfDay: number): number {
  const hour = timeOfDay * 24;
  if (hour >= 19.5 || hour < 5.0) return 1;
  if (hour >= 17.5) return (hour - 17.5) / 2.0;
  if (hour < 6.5) return 1 - (hour - 5.0) / 1.5;
  return 0;
}

const isWindowMaterial = (name: string) =>
  name.startsWith('Glass') || name.startsWith('LanternGlow');

type TextureBucket =
  | 'wood_planks'
  | 'roof_thatch'
  | 'roof_tiles'
  | 'stone_masonry'
  | 'wall_plaster'
  | 'cliff_rock'
  | 'farm_soil'
  | 'road_dirt';

interface BucketConfig {
  texture: GameTextureKey;
  uvScale: number;
  roughness: number;
  lift: number;
  whiteBlend: number;
}

const BUCKET_CONFIGS: Record<TextureBucket, BucketConfig> = {
  wood_planks: { texture: 'wood_planks', uvScale: 0.85, roughness: 0.88, lift: 1.34, whiteBlend: 0.24 },
  roof_thatch: { texture: 'roof_thatch', uvScale: 0.78, roughness: 0.92, lift: 1.32, whiteBlend: 0.28 },
  roof_tiles: { texture: 'roof_tiles', uvScale: 1.05, roughness: 0.84, lift: 1.32, whiteBlend: 0.08 },
  stone_masonry: { texture: 'stone_masonry', uvScale: 0.75, roughness: 0.88, lift: 1.38, whiteBlend: 0.1 },
  wall_plaster: { texture: 'wall_plaster', uvScale: 0.65, roughness: 0.9, lift: 1.08, whiteBlend: 0.0 },
  cliff_rock: { texture: 'cliff_rock', uvScale: 0.28, roughness: 0.92, lift: 1.52, whiteBlend: 0.22 },
  farm_soil: { texture: 'farm_soil', uvScale: 0.72, roughness: 0.95, lift: 1.62, whiteBlend: 0.3 },
  road_dirt: { texture: 'road_dirt', uvScale: 0.65, roughness: 0.94, lift: 1.34, whiteBlend: 0.22 },
};

const bucketMaterials = new Map<TextureBucket, THREE.MeshStandardMaterial>();
function getBucketMaterial(bucket: TextureBucket): THREE.MeshStandardMaterial {
  let mat = bucketMaterials.get(bucket);
  if (!mat) {
    const cfg = BUCKET_CONFIGS[bucket];
    mat = new THREE.MeshStandardMaterial({
      map: getGameTexture(cfg.texture, 1, 1),
      vertexColors: true,
      roughness: cfg.roughness,
      metalness: 0.03,
    });
    bucketMaterials.set(bucket, mat);
  }
  return mat;
}

/** Maps a Blender material name + linear color into a hand-painted texture bucket (or null for flat vertex color). */
function resolveTextureBucket(
  matName: string,
  baseColor: THREE.Color,
  finalColor: THREE.Color
): TextureBucket | null {
  const isSnowTint = finalColor.r > 0.78 && finalColor.g > 0.78 && finalColor.b > 0.82;

  if (matName.startsWith('RoofThatch') || matName.startsWith('Straw')) {
    return isSnowTint ? 'wall_plaster' : 'roof_thatch';
  }
  if (matName.startsWith('Roof') || matName.startsWith('MineRoof')) {
    if (isSnowTint) return 'wall_plaster';
    // When an explicit per-building roof tint is applied, use crisp roof tiles so hues stay distinct from top-down
    const wasTinted = !baseColor.equals(finalColor);
    if (wasTinted) return 'roof_tiles';
    // Detect golden straw thatch on untinted Lv.1 buildings
    const isGoldenThatch =
      baseColor.r > 0.35 &&
      baseColor.g > 0.2 &&
      baseColor.b < 0.16 &&
      baseColor.r > baseColor.g &&
      baseColor.g > baseColor.b * 1.55;
    return isGoldenThatch ? 'roof_thatch' : 'roof_tiles';
  }
  if (matName.startsWith('Soil')) {
    return isSnowTint ? 'wall_plaster' : 'farm_soil';
  }
  if (matName.startsWith('Earth') || matName.startsWith('QuarryDust')) {
    return isSnowTint ? 'wall_plaster' : 'road_dirt';
  }
  if (
    matName.startsWith('CliffRock') ||
    matName.startsWith('ColumnStone') ||
    matName.startsWith('WetSlate') ||
    matName.startsWith('IronRock') ||
    matName.startsWith('RiverStone') ||
    matName.startsWith('PaleBoulder') ||
    matName.startsWith('StoneMain') ||
    matName.startsWith('StoneLight') ||
    matName.startsWith('MountainRock')
  ) {
    return 'cliff_rock';
  }
  if (matName.startsWith('Stone') || matName.startsWith('Terracotta')) {
    return 'stone_masonry';
  }
  if (matName === 'Wall' || matName.startsWith('Plaster') || matName.startsWith('Stucco')) {
    const isLightPlaster = baseColor.r > 0.48 && baseColor.g > 0.42 && baseColor.b > 0.28;
    return isLightPlaster ? 'wall_plaster' : 'wood_planks';
  }
  if (
    matName.startsWith('Wood') ||
    matName.startsWith('Timber') ||
    matName.startsWith('DoorWood') ||
    matName.startsWith('BoatHull') ||
    matName.startsWith('TripodWood') ||
    matName.startsWith('WetStake') ||
    matName.startsWith('TradeCrate') ||
    matName.startsWith('WovenBamboo')
  ) {
    return 'wood_planks';
  }
  return null;
}

// Fallback shared materials for non-textured parts (villagers, foliage, cloth, metals)
const painted = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.84, metalness: 0.04 });
const paintedMetal = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.34,
  metalness: 0.74,
});

/** Prepared models, shared by every instance with the same colours. */
const templates = new WeakMap<THREE.Object3D, Map<string, THREE.Object3D>>();

const isUntransformed = (o: THREE.Object3D) =>
  o.position.lengthSq() === 0 &&
  o.quaternion.x === 0 &&
  o.quaternion.y === 0 &&
  o.quaternion.z === 0 &&
  o.scale.x === 1 &&
  o.scale.y === 1 &&
  o.scale.z === 1;

/**
 * The loader turns each material of a Blender object into its own mesh. This
 * folds siblings into shared textured/flat buckets with box-projected UVs,
 * keeping draw calls tiny while applying hand-painted textures across all GLBs.
 */
const mergeByColour = (scene: THREE.Object3D, tints: MaterialTints, hidden?: string) => {
  const template = scene.clone(true);
  const entries = Object.entries(tints);
  const parents: THREE.Object3D[] = [];
  template.traverse((o) => parents.push(o));

  for (const parent of parents) {
    const pieces = parent.children.filter((child): child is THREE.Mesh => {
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh || mesh.children.length > 0 || !isUntransformed(mesh)) return false;
      // Named parts and glowing surfaces stay separate
      if (
        mesh.name.startsWith('Tool_') ||
        mesh.name.startsWith('Hat_') ||
        mesh.name.startsWith('Gear_') ||
        mesh.name.startsWith('Flame_')
      )
        return false;
      const mat = mesh.material as THREE.MeshStandardMaterial;
      if (isWindowMaterial(mat.name)) {
        mesh.material = nightWindowMaterial;
        return false;
      }
      const emissive = mat.emissive;
      return !emissive || emissive.r + emissive.g + emissive.b === 0;
    });
    if (pieces.length === 0) continue;

    const matteGeos: THREE.BufferGeometry[] = [];
    const metalGeos: THREE.BufferGeometry[] = [];
    const texturedGeos = new Map<TextureBucket, THREE.BufferGeometry[]>();

    for (const mesh of pieces) {
      parent.remove(mesh);
      const material = mesh.material as THREE.MeshStandardMaterial;
      if (hidden && material.name.startsWith(hidden)) continue;

      const tint = entries.find(([prefix]) => material.name.startsWith(prefix));
      const colour = tint ? new THREE.Color(tint[1]) : material.color;
      const isMetal = (material.metalness ?? 0) >= 0.35;
      const bucket = isMetal ? null : resolveTextureBucket(material.name, material.color, colour);

      const geometry = new THREE.BufferGeometry();
      const posAttr = mesh.geometry.getAttribute('position');
      const normAttr = mesh.geometry.getAttribute('normal');
      const srcColor = mesh.geometry.getAttribute('color');
      geometry.setIndex(mesh.geometry.getIndex());
      geometry.setAttribute('position', posAttr);
      geometry.setAttribute('normal', normAttr);

      const count = posAttr.count;
      const colours = new Float32Array(count * 3);
      const bucketCfg = bucket ? BUCKET_CONFIGS[bucket] : null;
      const uvs = bucketCfg ? new Float32Array(count * 2) : null;

      // Gently lift & normalize vertex colour for textured surfaces so map * vertexColor stays vibrant
      let rBase = colour.r;
      let gBase = colour.g;
      let bBase = colour.b;
      if (bucketCfg) {
        const wb = bucketCfg.whiteBlend;
        rBase = Math.min(1, (rBase * (1 - wb) + wb) * bucketCfg.lift);
        gBase = Math.min(1, (gBase * (1 - wb) + wb) * bucketCfg.lift);
        bBase = Math.min(1, (bBase * (1 - wb) + wb) * bucketCfg.lift);
      }

      for (let i = 0; i < count; i++) {
        const x = posAttr.getX(i);
        const y = posAttr.getY(i);
        const z = posAttr.getZ(i);
        const nx = normAttr ? normAttr.getX(i) : 0;
        const ny = normAttr ? normAttr.getY(i) : 1;
        const nz = normAttr ? normAttr.getZ(i) : 0;

        if (uvs && bucketCfg) {
          const ax = Math.abs(nx);
          const ay = Math.abs(ny);
          const az = Math.abs(nz);
          const s = bucketCfg.uvScale;
          if (ay > ax * 1.15 && ay > az * 1.15) {
            uvs[i * 2] = x * s;
            uvs[i * 2 + 1] = z * s;
          } else if (ax >= az) {
            uvs[i * 2] = z * s;
            uvs[i * 2 + 1] = y * s;
          } else {
            uvs[i * 2] = x * s;
            uvs[i * 2 + 1] = y * s;
          }
        }

        if (srcColor) {
          colours[i * 3] = Math.min(1, rBase * srcColor.getX(i));
          colours[i * 3 + 1] = Math.min(1, gBase * srcColor.getY(i));
          colours[i * 3 + 2] = Math.min(1, bBase * srcColor.getZ(i));
          continue;
        }
        // Procedural contact AO & directional sky-bounce shading when no baked vertex colour exists
        const groundAO = 0.78 + 0.22 * Math.min(1, Math.max(0, y / 0.85));
        const skyBounce = ny > 0.35 ? 1.0 + 0.08 * ny : ny < -0.25 ? 0.84 : 1.0;
        const ao = groundAO * skyBounce;
        colours[i * 3] = Math.min(1, rBase * ao);
        colours[i * 3 + 1] = Math.min(1, gBase * ao);
        colours[i * 3 + 2] = Math.min(1, bBase * ao);
      }
      geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
      if (uvs) {
        geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      }

      if (isMetal) {
        metalGeos.push(geometry);
      } else if (bucket) {
        let list = texturedGeos.get(bucket);
        if (!list) texturedGeos.set(bucket, (list = []));
        list.push(geometry);
      } else {
        matteGeos.push(geometry);
      }
    }

    if (matteGeos.length > 0) {
      const merged = new THREE.Mesh(mergeGeometries(matteGeos), painted);
      merged.name = `${parent.name}_merged`;
      parent.add(merged);
    }
    if (metalGeos.length > 0) {
      const mergedMetal = new THREE.Mesh(mergeGeometries(metalGeos), paintedMetal);
      mergedMetal.name = `${parent.name}_merged_metal`;
      parent.add(mergedMetal);
    }
    for (const [bucket, geos] of texturedGeos.entries()) {
      const mergedTex = new THREE.Mesh(mergeGeometries(geos), getBucketMaterial(bucket));
      mergedTex.name = `${parent.name}_merged_${bucket}`;
      parent.add(mergedTex);
    }
  }

  template.traverse((o) => {
    if (!(o as THREE.Mesh).isMesh) return;
    o.castShadow = true;
    o.receiveShadow = true;
  });
  return template;
};

/** A private copy of a loaded model, with shadows on and optional material tints. */
export const useModelClone = (
  url: string,
  tints?: MaterialTints,
  hidden?: string
): THREE.Object3D => {
  const { scene } = useGLTF(url);
  const tintKey = JSON.stringify(tints ?? {});

  return useMemo(() => {
    let variants = templates.get(scene);
    if (!variants) templates.set(scene, (variants = new Map()));
    const key = `${tintKey}|${hidden ?? ''}`;
    let template = variants.get(key);
    if (!template) {
      template = mergeByColour(scene, JSON.parse(tintKey) as MaterialTints, hidden);
      variants.set(key, template);
    }
    // Clones share geometry and material, so they cost little memory
    return template.clone(true);
  }, [scene, tintKey, hidden]);
};

/** Isolates failed GLB network loads so one missing file never unmounts the 3D scene. */
class ModelErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch() {
    // Graceful skip on transient asset fetch failure
  }
  render() {
    return this.state.hasError ? null : this.props.children;
  }
}

const GltfModelInner: React.FC<{
  url: string;
  tints?: MaterialTints;
  hidden?: string;
}> = ({ url, tints, hidden }) => {
  const model = useModelClone(url, tints, hidden);
  return <primitive object={model} />;
};

export const GltfModel: React.FC<{
  url: string;
  tints?: MaterialTints;
  /** Meshes whose material name starts with this are not drawn. */
  hidden?: string;
}> = (props) => (
  <ModelErrorBoundary>
    <GltfModelInner {...props} />
  </ModelErrorBoundary>
);
