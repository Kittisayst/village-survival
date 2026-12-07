import * as THREE from 'three';

export type GameTextureKey =
  | 'grass_meadow'
  | 'mountain_slope'
  | 'riverbank_sand'
  | 'road_dirt'
  | 'road_stone'
  | 'wood_planks'
  | 'roof_thatch'
  | 'roof_tiles'
  | 'stone_masonry'
  | 'wall_plaster'
  | 'cliff_rock'
  | 'farm_soil';

const loader = new THREE.TextureLoader();
const baseCache = new Map<GameTextureKey, THREE.Texture>();
const repeatCache = new Map<string, THREE.Texture>();

export const textureUrl = (key: GameTextureKey): string =>
  `${import.meta.env.BASE_URL}textures/${key}.jpg`;

/**
 * Loads and caches a seamless tileable hand-painted game texture.
 * Pass optional repeatX/repeatY to get a cached clone with custom UV tiling.
 */
export function getGameTexture(
  key: GameTextureKey,
  repeatX = 1,
  repeatY = 1
): THREE.Texture {
  if (repeatX === 1 && repeatY === 1) {
    let base = baseCache.get(key);
    if (!base) {
      base = loader.load(textureUrl(key));
      base.wrapS = THREE.RepeatWrapping;
      base.wrapT = THREE.RepeatWrapping;
      base.colorSpace = THREE.SRGBColorSpace;
      base.anisotropy = 4;
      baseCache.set(key, base);
    }
    return base;
  }

  const rKey = `${key}:${repeatX}x${repeatY}`;
  let tiled = repeatCache.get(rKey);
  if (!tiled) {
    tiled = loader.load(textureUrl(key));
    tiled.wrapS = THREE.RepeatWrapping;
    tiled.wrapT = THREE.RepeatWrapping;
    tiled.repeat.set(repeatX, repeatY);
    tiled.colorSpace = THREE.SRGBColorSpace;
    tiled.anisotropy = 4;
    repeatCache.set(rKey, tiled);
  }
  return tiled;
}
