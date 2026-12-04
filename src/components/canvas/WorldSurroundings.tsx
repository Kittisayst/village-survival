import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { GRID_SIZE } from '../../engine/GridManager';
import { useGameStore } from '../../store/useGameStore';
import { Season } from '../../types/game.types';

const HALF = GRID_SIZE / 2; // 25
const WORLD_EXTENT = 340;
const WATER_LEVEL = -1.05;

/** Deterministic smooth 2D trigonometric noise (fast, zero external deps). */
function fbm(x: number, z: number): number {
  const n1 = Math.sin(x * 0.055 + 0.4) * Math.cos(z * 0.052 - 0.7);
  const n2 = Math.sin(x * 0.11 - z * 0.09 + 1.3) * 0.5;
  const n3 = Math.cos(x * 0.21 + z * 0.19 - 0.5) * 0.25;
  return (n1 + n2 + n3) / 1.75;
}

/**
 * Computes natural Lao Highland River Valley elevation around the 50x50 playable valley:
 * - Inside [-24.5..24.5]: sits just beneath the playable meadow (y = -0.06) to avoid z-fighting
 * - North (z < -25) & West (x < -25): rises into layered mountain ridges (up to +20)
 * - South (z > 25) & East (x > 25): slopes down into a wide winding river channel (y = -3.2)
 *   then rises into scenic far-bank hills (> 46 units out)
 */
function valleyHeight(x: number, z: number): number {
  const wobble = fbm(x * 0.7, z * 0.7) * 2.2;
  const edgeX = Math.abs(x) - (HALF - 0.5);
  const edgeZ = Math.abs(z) - (HALF - 0.5);
  const outside = Math.max(edgeX, edgeZ);

  if (outside <= 0) {
    return -0.06;
  }

  // Smooth blend out from the playable meadow edge
  const blend = Math.min(1, outside / 4.5);

  // Grand winding Mekong-style river confluence:
  // South channel flows all the way from far West horizon -> East horizon
  // East channel flows all the way from far North horizon -> South horizon
  const riverCenterS = HALF + 13.5 + Math.sin(x * 0.038) * 5.2;
  const riverCenterE = HALF + 13.5 + Math.cos(z * 0.038) * 5.2;
  const riverHalfWidth = 17.5;

  let riverCut = 0;
  const distS = Math.abs(z - riverCenterS);
  if (distS < riverHalfWidth) {
    riverCut = Math.max(riverCut, Math.cos((distS / riverHalfWidth) * (Math.PI / 2)) ** 1.3 * 3.6);
  }
  const distE = Math.abs(x - riverCenterE);
  if (distE < riverHalfWidth) {
    riverCut = Math.max(riverCut, Math.cos((distE / riverHalfWidth) * (Math.PI / 2)) ** 1.3 * 3.6);
  }

  // Mountains rise on North (z < -25) & West (x < -25), and distant hills beyond the far riverbanks
  const northFactor = Math.max(0, (-z - HALF) / 34);
  const westFactor = Math.max(0, (-x - HALF) / 34);
  const farSouthFactor = Math.max(0, (z - (riverCenterS + riverHalfWidth - 2)) / 36);
  const farEastFactor = Math.max(0, (x - (riverCenterE + riverHalfWidth - 2)) / 36);

  const ridgeNoise = 0.55 + 0.45 * Math.abs(fbm(x * 0.9, z * 0.9));
  const detail = fbm(x * 2.0, z * 2.0) * 1.5;

  // Suppress mountain height inside the river channel so the river cuts cleanly to the horizon
  const channelClear = Math.max(0, 1 - riverCut / 1.4);
  const mountainH =
    ((Math.pow(Math.max(northFactor, westFactor), 1.2) * 21.0 * ridgeNoise) +
      (Math.pow(Math.max(farSouthFactor, farEastFactor), 1.15) * 13.5 * ridgeNoise) +
      Math.max(0, detail) * blend) *
    channelClear;

  const h = (mountainH - riverCut) * blend;
  return h;
}

const SEASON_SKIRT_COLORS: Record<
  Season,
  { grass: string; bank: string; rock: string; peak: string; foliage: string; fog: string }
> = {
  spring: {
    grass: '#456b1e',
    bank: '#bfa375',
    rock: '#6e7378',
    peak: '#94a3b8',
    foliage: '#166534',
    fog: '#7da2b8',
  },
  summer: {
    grass: '#477219',
    bank: '#c4a878',
    rock: '#6b7075',
    peak: '#8f9aa6',
    foliage: '#14532d',
    fog: '#89b0c7',
  },
  autumn: {
    grass: '#855c22',
    bank: '#b8986b',
    rock: '#6f6c68',
    peak: '#9c968e',
    foliage: '#b45309',
    fog: '#a89179',
  },
  winter: {
    grass: '#d5e0ec',
    bank: '#cbd5e1',
    rock: '#7a8796',
    peak: '#f8fafc',
    foliage: '#cbd5e1',
    fog: '#cbd5e1',
  },
};

/** Continuous sculpted valley terrain skirt with seasonal vertex-colored mountains & sandy riverbanks. */
const ValleySkirt: React.FC<{ season: Season }> = ({ season }) => {
  const geometry = useMemo(() => {
    const segs = 92;
    const plane = new THREE.PlaneGeometry(WORLD_EXTENT, WORLD_EXTENT, segs, segs);
    plane.rotateX(-Math.PI / 2);

    const pos = plane.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      pos.setY(i, valleyHeight(x, z));
    }

    const geo = plane.toNonIndexed();
    geo.computeVertexNormals();
    return geo;
  }, []);

  useEffect(() => () => geometry.dispose(), [geometry]);

  // Recolor vertices per season (sandy bank -> meadow grass -> rocky cliff -> snow/mist peak)
  useLayoutEffect(() => {
    const pos = geometry.attributes.position;
    const pal = SEASON_SKIRT_COLORS[season];
    const cGrass = new THREE.Color(pal.grass);
    const cBank = new THREE.Color(pal.bank);
    const cRock = new THREE.Color(pal.rock);
    const cPeak = new THREE.Color(pal.peak);
    const col = new THREE.Color();

    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      if (y < -0.35) {
        col.copy(cBank).lerp(cRock, Math.min(1, (-y - 0.35) / 2.2));
      } else if (y < 2.2) {
        col.copy(cGrass);
      } else if (y < 9.5) {
        col.copy(cGrass).lerp(cRock, (y - 2.2) / 7.3);
      } else {
        col.copy(cRock).lerp(cPeak, Math.min(1, (y - 9.5) / 6.5));
      }
      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  }, [geometry, season]);

  return (
    <mesh geometry={geometry} receiveShadow raycast={() => null}>
      <meshStandardMaterial vertexColors roughness={0.94} metalness={0.02} flatShading />
    </mesh>
  );
};

/** Stylized Low-Poly Animated GLSL River Water (waves, shoreline foam, freezes to ice in winter). */
const StylizedRiverWater: React.FC<{ season: Season }> = ({ season }) => {
  const matRef = useRef<THREE.ShaderMaterial>(null);

  const geometry = useMemo(() => {
    const plane = new THREE.PlaneGeometry(WORLD_EXTENT - 4, WORLD_EXTENT - 4, 68, 68);
    plane.rotateX(-Math.PI / 2);
    const geo = plane.toNonIndexed();
    geo.computeVertexNormals();
    return geo;
  }, []);

  useEffect(() => () => geometry.dispose(), [geometry]);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uFrozen: { value: 0 },
      uDeepColor: { value: new THREE.Color('#13557a') },
      uShallowColor: { value: new THREE.Color('#34b3c8') },
      uFoamColor: { value: new THREE.Color('#eef9ff') },
      uIceColor: { value: new THREE.Color('#cfe6f5') },
    }),
    []
  );

  useFrame((_, delta) => {
    const mat = matRef.current;
    if (!mat) return;
    const speed = useGameStore.getState().gameSpeed;
    const targetFrozen = season === 'winter' ? 1 : 0;
    mat.uniforms.uFrozen.value += (targetFrozen - mat.uniforms.uFrozen.value) * Math.min(1, delta * 3);
    if (speed > 0) {
      mat.uniforms.uTime.value += delta * Math.max(0.6, speed * 0.9) * (1 - mat.uniforms.uFrozen.value * 0.95);
    }
  });

  return (
    <mesh geometry={geometry} position={[0, WATER_LEVEL, 0]} raycast={() => null}>
      <shaderMaterial
        ref={matRef}
        uniforms={uniforms}
        transparent
        vertexShader={`
          uniform float uTime;
          uniform float uFrozen;
          varying float vWave;
          varying vec2 vWorldXZ;

          void main() {
            vec3 p = position;
            float flow = sin(p.x * 0.35 - uTime * 1.4) * cos(p.z * 0.35 - uTime * 1.1) * 0.14;
            float ripple = sin((p.x + p.z) * 0.75 - uTime * 2.2) * 0.05;
            float wave = (flow + ripple) * (1.0 - uFrozen);
            p.y += wave;
            vWave = wave;
            vWorldXZ = p.xz;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
          }
        `}
        fragmentShader={`
          uniform float uTime;
          uniform float uFrozen;
          uniform vec3 uDeepColor;
          uniform vec3 uShallowColor;
          uniform vec3 uFoamColor;
          uniform vec3 uIceColor;
          varying float vWave;
          varying vec2 vWorldXZ;

          void main() {
            // Subtle shallow-to-deep river gradient + animated wave crest sparkles
            float t = smoothstep(-0.14, 0.15, vWave);
            vec3 water = mix(uDeepColor, uShallowColor, t);

            // Stylized animated foam lines moving downstream
            float foamWave = sin(vWorldXZ.x * 0.55 - uTime * 1.6) * sin(vWorldXZ.y * 0.55 - uTime * 1.3);
            float crestFoam = smoothstep(0.11, 0.17, vWave) * 0.55;
            float shimmer = smoothstep(0.86, 0.98, foamWave) * 0.25;
            water = mix(water, uFoamColor, clamp(crestFoam + shimmer, 0.0, 0.75));

            // Winter frozen river ice sheen
            vec3 ice = mix(uIceColor, vec3(0.95, 0.98, 1.0), smoothstep(-0.2, 0.9, foamWave) * 0.4);
            vec3 col = mix(water, ice, uFrozen);
            float alpha = mix(0.88, 0.96, uFrozen);

            gl_FragColor = vec4(col, alpha);
          }
        `}
      />
    </mesh>
  );
};

/** Scenic outer forest skirt + riverbank boulders outside the 50x50 playable boundary (3 draw calls). */
const OuterNatureSkirt: React.FC<{ season: Season }> = ({ season }) => {
  const trunkRef = useRef<THREE.InstancedMesh>(null);
  const canopyRef = useRef<THREE.InstancedMesh>(null);
  const rockRef = useRef<THREE.InstancedMesh>(null);

  const trunkGeo = useMemo(() => new THREE.CylinderGeometry(0.14, 0.22, 1.4, 5), []);
  const canopyGeo = useMemo(() => new THREE.ConeGeometry(1.15, 3.1, 6), []);
  const rockGeo = useMemo(() => new THREE.DodecahedronGeometry(0.75, 0), []);
  useEffect(
    () => () => {
      trunkGeo.dispose();
      canopyGeo.dispose();
      rockGeo.dispose();
    },
    [trunkGeo, canopyGeo, rockGeo]
  );

  const { trees, rocks } = useMemo(() => {
    let seed = 88213;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const tList: Array<{ x: number; y: number; z: number; s: number; rot: number }> = [];
    for (let i = 0; i < 650 && tList.length < 360; i++) {
      const x = (rand() - 0.5) * 140;
      const z = (rand() - 0.5) * 140;
      if (Math.abs(x) < HALF + 1.8 && Math.abs(z) < HALF + 1.8) continue;
      const y = valleyHeight(x, z);
      if (y < 0.05 || y > 10.5) continue; // Skip river water & highest rocky peaks
      tList.push({ x, y, z, s: 0.85 + rand() * 0.95, rot: rand() * Math.PI * 2 });
    }

    const rList: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number; rot: number }> = [];
    for (let i = 0; i < 240 && rList.length < 85; i++) {
      const x = (rand() - 0.5) * 120;
      const z = (rand() - 0.5) * 120;
      if (Math.abs(x) < HALF + 0.8 && Math.abs(z) < HALF + 0.8) continue;
      const y = valleyHeight(x, z);
      if (y < WATER_LEVEL - 0.2 || y > 1.2) continue; // Along riverbanks & foothills
      rList.push({
        x,
        y: y + 0.15,
        z,
        sx: 0.7 + rand() * 1.1,
        sy: 0.45 + rand() * 0.65,
        sz: 0.7 + rand() * 1.1,
        rot: rand() * Math.PI * 2,
      });
    }
    return { trees: tList, rocks: rList };
  }, []);

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    if (trunkRef.current && canopyRef.current) {
      trees.forEach((t, i) => {
        dummy.position.set(t.x, t.y + 0.65 * t.s, t.z);
        dummy.rotation.set(0, t.rot, 0);
        dummy.scale.setScalar(t.s);
        dummy.updateMatrix();
        trunkRef.current!.setMatrixAt(i, dummy.matrix);

        dummy.position.set(t.x, t.y + 2.35 * t.s, t.z);
        dummy.updateMatrix();
        canopyRef.current!.setMatrixAt(i, dummy.matrix);
      });
      trunkRef.current.count = trees.length;
      canopyRef.current.count = trees.length;
      trunkRef.current.instanceMatrix.needsUpdate = true;
      canopyRef.current.instanceMatrix.needsUpdate = true;
    }

    if (rockRef.current) {
      rocks.forEach((r, i) => {
        dummy.position.set(r.x, r.y, r.z);
        dummy.rotation.set(0, r.rot, 0);
        dummy.scale.set(r.sx, r.sy, r.sz);
        dummy.updateMatrix();
        rockRef.current!.setMatrixAt(i, dummy.matrix);
      });
      rockRef.current.count = rocks.length;
      rockRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [trees, rocks]);

  const foliageColor = SEASON_SKIRT_COLORS[season].foliage;

  return (
    <>
      <instancedMesh ref={trunkRef} args={[trunkGeo, undefined, 360]} raycast={() => null}>
        <meshStandardMaterial color="#5c3a21" roughness={0.92} flatShading />
      </instancedMesh>
      <instancedMesh ref={canopyRef} args={[canopyGeo, undefined, 360]} raycast={() => null}>
        <meshStandardMaterial color={foliageColor} roughness={0.88} flatShading />
      </instancedMesh>
      <instancedMesh ref={rockRef} args={[rockGeo, undefined, 85]} raycast={() => null}>
        <meshStandardMaterial color="#7b8085" roughness={0.9} flatShading />
      </instancedMesh>
    </>
  );
};

/** Small decorative Lao wooden riverside pier + moored wooden boat on the South bank (ready for future river trading). */
const RiversidePier: React.FC = () => (
  <group position={[4, -0.35, HALF + 5.8]} raycast={() => null}>
    {/* Planks */}
    <mesh position={[0, 0.12, 0]} receiveShadow>
      <boxGeometry args={[2.2, 0.12, 5.2]} />
      <meshStandardMaterial color="#8c5a32" roughness={0.9} />
    </mesh>
    {/* Support posts */}
    {[-0.9, 0.9].map((px) =>
      [-2.0, 0, 2.0].map((pz) => (
        <mesh key={`${px}_${pz}`} position={[px, -0.55, pz]}>
          <cylinderGeometry args={[0.1, 0.11, 1.6, 6]} />
          <meshStandardMaterial color="#5a3418" roughness={0.92} />
        </mesh>
      ))
    )}
    {/* Moored stylized Lao wooden river boat */}
    <group position={[2.2, -0.62, 1.8]} rotation={[0, 0.25, 0]}>
      <mesh>
        <boxGeometry args={[1.1, 0.36, 3.4]} />
        <meshStandardMaterial color="#6b3e1e" roughness={0.88} />
      </mesh>
      <mesh position={[0, 0.14, 0]}>
        <boxGeometry args={[0.88, 0.14, 2.8]} />
        <meshStandardMaterial color="#9c6a3e" roughness={0.9} />
      </mesh>
      {/* Woven bamboo canopy */}
      <mesh position={[0, 0.56, -0.25]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.56, 0.56, 1.35, 6, 1, false, 0, Math.PI]} />
        <meshStandardMaterial color="#c49a52" roughness={0.9} side={THREE.DoubleSide} />
      </mesh>
    </group>
  </group>
);

export const WorldSurroundings: React.FC = () => {
  const season = useGameStore((s) => s.season);
  return (
    <group>
      <ValleySkirt season={season} />
      <StylizedRiverWater season={season} />
      <OuterNatureSkirt season={season} />
      <RiversidePier />
    </group>
  );
};
