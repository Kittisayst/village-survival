import React, { useMemo } from 'react';
import { ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { GRID_SIZE, gridManager } from '../../engine/GridManager';
import { useUIStore } from '../../store/useUIStore';
import { useGameStore } from '../../store/useGameStore';
import { BUILDINGS_CONFIG } from '../../data/buildingsConfig';
import { Season } from '../../types/game.types';

const SEASON_GROUND_COLORS: Record<Season, string> = {
  spring: '#3f6212',
  summer: '#4d7c0f',
  autumn: '#854d0e',
  winter: '#e2e8f0',
};

export const Terrain: React.FC = () => {
  const selectedBuildType = useUIStore((s) => s.selectedBuildType);
  const isSettingRallyPoint = useUIStore((s) => s.isSettingRallyPoint);
  const setSettingRallyPoint = useUIStore((s) => s.setSettingRallyPoint);
  const buildRotation = useUIStore((s) => s.buildRotation);
  const hoveredGridCell = useUIStore((s) => s.hoveredGridCell);
  const showGridLines = useUIStore((s) => s.showGridLines);
  const setHoveredGridCell = useUIStore((s) => s.setHoveredGridCell);
  const selectBuilding = useUIStore((s) => s.selectBuilding);
  const selectBuildType = useUIStore((s) => s.selectBuildType);
  const selectNature = useUIStore((s) => s.selectNature);
  const selectVillager = useUIStore((s) => s.selectVillager);
  const selectEnemy = useUIStore((s) => s.selectEnemy);
  const showNotification = useUIStore((s) => s.showNotification);

  const season = useGameStore((s) => s.season);
  const setRallyPoint = useGameStore((s) => s.setRallyPoint);
  const canPlaceBuilding = useGameStore((s) => s.canPlaceBuilding);
  const canAfford = useGameStore((s) => s.canAfford);
  const getEffectiveSize = useGameStore((s) => s.getEffectiveSize);
  const placeBuilding = useGameStore((s) => s.placeBuilding);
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
      const result = placeBuilding(selectedBuildType, gx, gz, buildRotation);
      if (!result.ok && result.reason) {
        showNotification(result.reason);
      } else if (selectedBuildType === 'campfire') {
        selectBuildType(null);
      }
    } else {
      selectBuilding(null);
      selectNature(null);
      selectVillager(null);
      selectEnemy(null);
    }
  };

  const ghostData = useMemo(() => {
    if (!selectedBuildType || !hoveredGridCell) return null;
    const [gx, gz] = hoveredGridCell;
    const config = BUILDINGS_CONFIG[selectedBuildType];
    const [w, d] = getEffectiveSize(selectedBuildType, buildRotation);
    const [wx, wz] = gridManager.gridToWorldCenter(gx, gz, w, d);
    const spaceFree = canPlaceBuilding(selectedBuildType, gx, gz, buildRotation);
    const affordable = canAfford(config.levels[0].cost);
    const isValid = spaceFree && affordable;

    return {
      wx,
      wz,
      w,
      d,
      height: config.height,
      isValid,
      config,
    };
  }, [
    selectedBuildType,
    hoveredGridCell,
    buildRotation,
    getEffectiveSize,
    canPlaceBuilding,
    canAfford,
    gridVersion,
  ]);

  const hoverCursorPos = useMemo(() => {
    if (selectedBuildType || !hoveredGridCell) return null;
    const [wx, wz] = gridManager.gridToWorldCenter(hoveredGridCell[0], hoveredGridCell[1], 1, 1);
    return [wx, wz] as [number, number];
  }, [selectedBuildType, hoveredGridCell]);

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

          <mesh position={[0, ghostData.height / 2 + 0.05, 0]}>
            <boxGeometry args={[ghostData.w * 0.85, ghostData.height, ghostData.d * 0.85]} />
            <meshStandardMaterial
              color={ghostData.isValid ? '#4ade80' : '#f87171'}
              emissive={ghostData.isValid ? '#16a34a' : '#dc2626'}
              emissiveIntensity={0.35}
              transparent
              opacity={0.55}
            />
          </mesh>
        </group>
      )}
    </group>
  );
};
