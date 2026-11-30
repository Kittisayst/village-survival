import React from 'react';
import { ThreeEvent } from '@react-three/fiber';
import { useGameStore } from '../../store/useGameStore';
import { useUIStore } from '../../store/useUIStore';
import { gridManager } from '../../engine/GridManager';
import { NatureNodeEntity, Season } from '../../types/game.types';

const SEASON_FOLIAGE: Record<Season, { lower: string; upper: string }> = {
  spring: { lower: '#15803d', upper: '#22c55e' },
  summer: { lower: '#166534', upper: '#15803d' },
  autumn: { lower: '#c2410c', upper: '#ea580c' },
  winter: { lower: '#cbd5e1', upper: '#f8fafc' },
};

const TreeMesh: React.FC<{
  node: NatureNodeEntity;
  season: Season;
  isSelected: boolean;
  onSelect: (e: ThreeEvent<MouseEvent>) => void;
}> = ({ node, season, isSelected, onSelect }) => {
  const [wx, wz] = gridManager.gridToWorldCenter(node.gridX, node.gridZ, 1, 1);
  const colors = SEASON_FOLIAGE[season];

  return (
    <group
      position={[wx, 0, wz]}
      scale={node.scale}
      rotation={[0, node.rotation, 0]}
      onClick={onSelect}
    >
      {isSelected && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]}>
          <ringGeometry args={[0.45, 0.58, 24]} />
          <meshBasicMaterial color="#38bdf8" />
        </mesh>
      )}
      {/* Trunk */}
      <mesh position={[0, 0.35, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.11, 0.15, 0.7, 7]} />
        <meshStandardMaterial color="#5c4033" roughness={0.9} />
      </mesh>
      {/* Lower Pine Cone */}
      <mesh position={[0, 0.95, 0]} castShadow receiveShadow>
        <coneGeometry args={[0.55, 1.1, 7]} />
        <meshStandardMaterial color={colors.lower} roughness={0.85} />
      </mesh>
      {/* Upper Pine Cone */}
      <mesh position={[0, 1.5, 0]} castShadow receiveShadow>
        <coneGeometry args={[0.4, 0.9, 7]} />
        <meshStandardMaterial color={colors.upper} roughness={0.85} />
      </mesh>
    </group>
  );
};

const RockMesh: React.FC<{
  node: NatureNodeEntity;
  isSelected: boolean;
  onSelect: (e: ThreeEvent<MouseEvent>) => void;
}> = ({ node, isSelected, onSelect }) => {
  const [wx, wz] = gridManager.gridToWorldCenter(node.gridX, node.gridZ, 1, 1);
  const isIron = node.type === 'iron_ore';

  return (
    <group
      position={[wx, 0, wz]}
      scale={node.scale}
      rotation={[0, node.rotation, 0]}
      onClick={onSelect}
    >
      {isSelected && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]}>
          <ringGeometry args={[0.45, 0.58, 24]} />
          <meshBasicMaterial color="#38bdf8" />
        </mesh>
      )}
      <mesh position={[0, 0.32, 0]} castShadow receiveShadow>
        <dodecahedronGeometry args={[0.42, 0]} />
        <meshStandardMaterial
          color={isIron ? '#7c2d12' : '#94a3b8'}
          roughness={0.75}
          metalness={isIron ? 0.45 : 0.1}
        />
      </mesh>
      {isIron && (
        <mesh position={[0.16, 0.45, 0.12]} castShadow>
          <dodecahedronGeometry args={[0.18, 0]} />
          <meshStandardMaterial color="#f97316" roughness={0.4} metalness={0.6} />
        </mesh>
      )}
    </group>
  );
};

const BerryMesh: React.FC<{
  node: NatureNodeEntity;
  season: Season;
  isSelected: boolean;
  onSelect: (e: ThreeEvent<MouseEvent>) => void;
}> = ({ node, season, isSelected, onSelect }) => {
  const [wx, wz] = gridManager.gridToWorldCenter(node.gridX, node.gridZ, 1, 1);
  const bushColor =
    season === 'winter' ? '#cbd5e1' : season === 'autumn' ? '#b45309' : '#15803d';

  return (
    <group
      position={[wx, 0, wz]}
      scale={node.scale}
      rotation={[0, node.rotation, 0]}
      onClick={onSelect}
    >
      {isSelected && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]}>
          <ringGeometry args={[0.4, 0.52, 24]} />
          <meshBasicMaterial color="#38bdf8" />
        </mesh>
      )}
      <mesh position={[0, 0.28, 0]} castShadow receiveShadow>
        <dodecahedronGeometry args={[0.34, 1]} />
        <meshStandardMaterial color={bushColor} roughness={0.85} />
      </mesh>
      {season !== 'winter' && (
        <>
          <mesh position={[0.15, 0.42, 0.12]}>
            <sphereGeometry args={[0.06, 8, 8]} />
            <meshStandardMaterial color="#e11d48" />
          </mesh>
          <mesh position={[-0.14, 0.36, 0.16]}>
            <sphereGeometry args={[0.06, 8, 8]} />
            <meshStandardMaterial color="#e11d48" />
          </mesh>
          <mesh position={[0.05, 0.46, -0.15]}>
            <sphereGeometry args={[0.06, 8, 8]} />
            <meshStandardMaterial color="#e11d48" />
          </mesh>
        </>
      )}
    </group>
  );
};

export const NatureLayer: React.FC = () => {
  const natureNodes = useGameStore((s) => s.natureNodes);
  const season = useGameStore((s) => s.season);
  const selectedNatureId = useUIStore((s) => s.selectedNatureId);
  const selectedBuildType = useUIStore((s) => s.selectedBuildType);
  const selectNature = useUIStore((s) => s.selectNature);

  return (
    <group>
      {natureNodes.map((node) => {
        const isSelected = selectedNatureId === node.id;
        const handleSelect = (e: ThreeEvent<MouseEvent>) => {
          if (selectedBuildType) return;
          e.stopPropagation();
          selectNature(node.id);
        };

        if (node.type === 'tree') {
          return (
            <TreeMesh
              key={node.id}
              node={node}
              season={season}
              isSelected={isSelected}
              onSelect={handleSelect}
            />
          );
        }
        if (node.type === 'berry') {
          return (
            <BerryMesh
              key={node.id}
              node={node}
              season={season}
              isSelected={isSelected}
              onSelect={handleSelect}
            />
          );
        }
        return (
          <RockMesh key={node.id} node={node} isSelected={isSelected} onSelect={handleSelect} />
        );
      })}
    </group>
  );
};
