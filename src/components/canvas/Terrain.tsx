import React, { Suspense, useEffect, useMemo } from 'react';
import { ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { GRID_SIZE, gridManager } from '../../engine/GridManager';
import { useUIStore } from '../../store/useUIStore';
import { useGameStore } from '../../store/useGameStore';
import { BUILDINGS_CONFIG } from '../../data/buildingsConfig';
import {
  MINING_PROXIMITY_RADIUS,
  REQUIRED_DEPOSIT_FOR_BUILDING,
} from '../../data/deposits';
import { Season } from '../../types/game.types';
import { buildingUrl, useModelClone } from './GltfModel';
import { confirmPlacement } from '../ui/confirmPlacement';

const SEASON_GROUND_COLORS: Record<Season, string> = {
  spring: '#3f6212',
  summer: '#4d7c0f',
  autumn: '#854d0e',
  winter: '#e2e8f0',
};

/** The building about to be placed, drawn see-through in green or red. */
const GhostModel: React.FC<{ url: string; color: string }> = ({ url, color }) => {
  const model = useModelClone(url);
  const material = useMemo(
    () => new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.45, depthWrite: false }),
    []
  );
  useEffect(() => () => material.dispose(), [material]);
  material.color.set(color);

  useMemo(() => {
    model.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.material = material;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
    });
  }, [model, material]);

  return <primitive object={model} />;
};

export const Terrain: React.FC = () => {
  const selectedBuildType = useUIStore((s) => s.selectedBuildType);
  const isSettingRallyPoint = useUIStore((s) => s.isSettingRallyPoint);
  const setSettingRallyPoint = useUIStore((s) => s.setSettingRallyPoint);
  const buildRotation = useUIStore((s) => s.buildRotation);
  const hoveredGridCell = useUIStore((s) => s.hoveredGridCell);
  const pinnedCell = useUIStore((s) => s.pinnedCell);
  const showGridLines = useUIStore((s) => s.showGridLines);
  const setHoveredGridCell = useUIStore((s) => s.setHoveredGridCell);
  const selectBuilding = useUIStore((s) => s.selectBuilding);
  const selectNature = useUIStore((s) => s.selectNature);
  const selectVillager = useUIStore((s) => s.selectVillager);
  const selectEnemy = useUIStore((s) => s.selectEnemy);
  const showNotification = useUIStore((s) => s.showNotification);

  const season = useGameStore((s) => s.season);
  const setRallyPoint = useGameStore((s) => s.setRallyPoint);
  const canPlaceBuilding = useGameStore((s) => s.canPlaceBuilding);
  const getEffectiveSize = useGameStore((s) => s.getEffectiveSize);
  const gridVersion = useGameStore((s) => s.gridVersion);

  const handlePointerMove = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    const [gx, gz] = gridManager.worldToGrid(e.point.x, e.point.z);
    if (gridManager.isInBounds(gx, gz)) {
      if (!hoveredGridCell || hoveredGridCell[0] !== gx || hoveredGridCell[1] !== gz) {
        setHoveredGridCell([gx, gz]);
      }
    } else {
      setHoveredGridCell(null);
    }
  };

  const handlePointerOut = () => {
    setHoveredGridCell(null);
  };

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.button !== 0) return;

    const [gx, gz] = gridManager.worldToGrid(e.point.x, e.point.z);
    if (!gridManager.isInBounds(gx, gz)) return;

    if (isSettingRallyPoint) {
      const [wx, wz] = gridManager.gridToWorldCenter(gx, gz, 1, 1);
      setRallyPoint([wx, wz]);
      setSettingRallyPoint(false);
      showNotification(`🚩 ຕັ້ງຈຸດລວມພົນທະຫານຢູ່ພິກັດ (${gx}, ${gz}) ແລ້ວ!`);
      return;
    }

    if (selectedBuildType) {
      // First click chooses the spot; clicking it again confirms
      if (pinnedCell && pinnedCell[0] === gx && pinnedCell[1] === gz) confirmPlacement();
      else useUIStore.setState({ pinnedCell: [gx, gz] });
    } else {
      selectBuilding(null);
      selectNature(null);
      selectVillager(null);
      selectEnemy(null);
    }
  };

  const ghostData = useMemo(() => {
    const cell = pinnedCell ?? hoveredGridCell;
    if (!selectedBuildType || !cell) return null;
    const [gx, gz] = cell;
    const config = BUILDINGS_CONFIG[selectedBuildType];
    const [w, d] = getEffectiveSize(selectedBuildType, buildRotation);
    const [wx, wz] = gridManager.gridToWorldCenter(gx, gz, w, d);
    const isValid = canPlaceBuilding(selectedBuildType, gx, gz, buildRotation);

    return {
      wx,
      wz,
      w,
      d,
      isValid,
      config,
    };
  }, [
    selectedBuildType,
    hoveredGridCell,
    pinnedCell,
    buildRotation,
    getEffectiveSize,
    canPlaceBuilding,
    gridVersion,
  ]);

  const hoverCursorPos = useMemo(() => {
    if (selectedBuildType || !hoveredGridCell) return null;
    const [wx, wz] = gridManager.gridToWorldCenter(hoveredGridCell[0], hoveredGridCell[1], 1, 1);
    return [wx, wz] as [number, number];
  }, [selectedBuildType, hoveredGridCell]);

  const natureNodes = useGameStore((s) => s.natureNodes);
  const depositRings = useMemo(() => {
    if (!selectedBuildType) return [];
    const req = REQUIRED_DEPOSIT_FOR_BUILDING[selectedBuildType];
    if (!req) return [];
    const color =
      req === 'iron_ore' ? '#38bdf8' : req === 'coal_ore' ? '#f97316' : '#34d399';
    return natureNodes
      .filter((n) => n.type === req)
      .map((n) => {
        const [w, d] = n.size ?? [1, 1];
        const [wx, wz] = gridManager.gridToWorldCenter(n.gridX, n.gridZ, w, d);
        return { id: n.id, wx, wz, color };
      });
  }, [selectedBuildType, natureNodes]);

  const groundColor = SEASON_GROUND_COLORS[season];

  return (
    <group>
      {/* Main Ground Plane (50x50) */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0, 0]}
        receiveShadow
        onPointerMove={handlePointerMove}
        onPointerOut={handlePointerOut}
        onClick={handleClick}
      >
        <planeGeometry args={[GRID_SIZE, GRID_SIZE]} />
        <meshStandardMaterial color={groundColor} roughness={0.92} metalness={0.05} />
      </mesh>

      {/* Outer Earth Base Frame */}
      <mesh position={[0, -0.55, 0]} receiveShadow>
        <boxGeometry args={[GRID_SIZE + 0.6, 1, GRID_SIZE + 0.6]} />
        <meshStandardMaterial color="#3b2f2f" roughness={1} />
      </mesh>

      {/* Grid Overlay Lines */}
      {showGridLines && (
        <gridHelper
          args={[
            GRID_SIZE,
            GRID_SIZE,
            season === 'winter' ? '#64748b' : '#1a2e05',
            season === 'winter' ? '#94a3b8' : '#2ec4b6',
          ]}
          position={[0, 0.015, 0]}
          material-opacity={0.18}
          material-transparent={true}
        />
      )}

      {/* Single Cell Hover Highlight */}
      {hoverCursorPos && (
        <mesh
          rotation={[-Math.PI / 2, 0, 0]}
          position={[hoverCursorPos[0], 0.025, hoverCursorPos[1]]}
        >
          <planeGeometry args={[0.96, 0.96]} />
          <meshBasicMaterial
            color="#fde047"
            transparent
            opacity={0.25}
            side={THREE.DoubleSide}
          />
        </mesh>
      )}

      {/* Deposit Proximity Rings when placing Quarry / Iron Mine */}
      {depositRings.map((ring) => (
        <group key={ring.id} position={[ring.wx, 0.03, ring.wz]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry
              args={[MINING_PROXIMITY_RADIUS - 0.18, MINING_PROXIMITY_RADIUS + 0.08, 40]}
            />
            <meshBasicMaterial
              color={ring.color}
              transparent
              opacity={0.75}
              side={THREE.DoubleSide}
            />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.005, 0]}>
            <circleGeometry args={[MINING_PROXIMITY_RADIUS - 0.18, 40]} />
            <meshBasicMaterial
              color={ring.color}
              transparent
              opacity={0.12}
              side={THREE.DoubleSide}
            />
          </mesh>
        </group>
      ))}

      {/* Building Ghost Preview */}
      {ghostData && (
        <group position={[ghostData.wx, 0, ghostData.wz]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]}>
            <planeGeometry args={[ghostData.w - 0.08, ghostData.d - 0.08]} />
            <meshBasicMaterial
              color={ghostData.isValid ? '#22c55e' : '#ef4444'}
              transparent
              opacity={0.45}
              side={THREE.DoubleSide}
            />
          </mesh>

          <group rotation={[0, -THREE.MathUtils.degToRad(buildRotation), 0]}>
            <Suspense fallback={null}>
              <GhostModel
                url={buildingUrl(ghostData.config.type, 1)}
                color={ghostData.isValid ? '#4ade80' : '#f87171'}
              />
            </Suspense>
          </group>
        </group>
      )}
    </group>
  );
};
