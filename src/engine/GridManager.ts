import EasyStar from 'easystarjs';
import { CellOccupantType, GridCell, NatureNodeEntity } from '../types/game.types';

export const GRID_SIZE = 50; // 50x50 cells (from 0 to 49)

export class GridManager {
  public readonly size: number = GRID_SIZE;
  private cells: GridCell[][] = [];
  private easystar: EasyStar.js;

  constructor() {
    this.easystar = new EasyStar.js();
    this.easystar.setAcceptableTiles([0]);
    this.easystar.enableDiagonals();
    this.easystar.disableCornerCutting();
    this.easystar.enableSync();
    this.resetGrid();
  }

  public resetGrid(): void {
    this.cells = [];
    for (let z = 0; z < this.size; z++) {
      const row: GridCell[] = [];
      for (let x = 0; x < this.size; x++) {
        row.push({
          x,
          z,
          occupantType: 'empty',
          walkable: true,
        });
      }
      this.cells.push(row);
    }
    this.syncPathfinderGrid();
  }

  private syncPathfinderGrid(): void {
    this.easystar.setGrid(this.getWalkableMatrix());
  }

  public isInBounds(x: number, z: number): boolean {
    return x >= 0 && x < this.size && z >= 0 && z < this.size;
  }

  public getCell(x: number, z: number): GridCell | null {
    if (!this.isInBounds(x, z)) return null;
    return this.cells[z][x];
  }

  public canPlaceRect(gridX: number, gridZ: number, width: number, depth: number): boolean {
    for (let dz = 0; dz < depth; dz++) {
      for (let dx = 0; dx < width; dx++) {
        const cell = this.getCell(gridX + dx, gridZ + dz);
        if (!cell || cell.occupantType !== 'empty') {
          return false;
        }
      }
    }
    return true;
  }

  public occupyRect(
    gridX: number,
    gridZ: number,
    width: number,
    depth: number,
    occupantType: CellOccupantType,
    occupantId?: string,
    walkable = false
  ): void {
    for (let dz = 0; dz < depth; dz++) {
      for (let dx = 0; dx < width; dx++) {
        const cell = this.getCell(gridX + dx, gridZ + dz);
        if (cell) {
          cell.occupantType = occupantType;
          cell.occupantId = occupantId;
          cell.walkable = walkable;
        }
      }
    }
    this.syncPathfinderGrid();
  }

  public clearRect(gridX: number, gridZ: number, width: number, depth: number): void {
    this.occupyRect(gridX, gridZ, width, depth, 'empty', undefined, true);
  }

  public getWalkableMatrix(): number[][] {
    return this.cells.map((row) => row.map((cell) => (cell.walkable ? 0 : 1)));
  }

  /**
   * Convert world position (centered at 0,0) to grid coordinates [0..49]
   */
  public worldToGrid(worldX: number, worldZ: number): [number, number] {
    const gx = Math.max(0, Math.min(this.size - 1, Math.floor(worldX + this.size / 2)));
    const gz = Math.max(0, Math.min(this.size - 1, Math.floor(worldZ + this.size / 2)));
    return [gx, gz];
  }

  /**
   * Convert top-left grid cell + building footprint to centered world coordinates
   */
  public gridToWorldCenter(gridX: number, gridZ: number, width = 1, depth = 1): [number, number] {
    const wx = gridX - this.size / 2 + width / 2;
    const wz = gridZ - this.size / 2 + depth / 2;
    return [wx, wz];
  }

  /**
   * Find closest walkable tile adjacent to a rectangular footprint (building or resource node)
   */
  public findAdjacentWalkableCell(
    startGridX: number,
    startGridZ: number,
    targetGridX: number,
    targetGridZ: number,
    width = 1,
    depth = 1
  ): [number, number] | null {
    const candidates: Array<[number, number]> = [];

    for (let dx = -1; dx <= width; dx++) {
      for (let dz = -1; dz <= depth; dz++) {
        const isInside = dx >= 0 && dx < width && dz >= 0 && dz < depth;
        if (isInside) continue;
        const cx = targetGridX + dx;
        const cz = targetGridZ + dz;
        const cell = this.getCell(cx, cz);
        if (cell && cell.walkable) {
          candidates.push([cx, cz]);
        }
      }
    }

    // Also allow the target tile itself if it is walkable (e.g., berry bush or farm)
    const centerCell = this.getCell(targetGridX, targetGridZ);
    if (centerCell && centerCell.walkable) {
      candidates.push([targetGridX, targetGridZ]);
    }

    if (candidates.length === 0) return null;

    candidates.sort(
      (a, b) =>
        Math.hypot(a[0] - startGridX, a[1] - startGridZ) -
        Math.hypot(b[0] - startGridX, b[1] - startGridZ)
    );

    return candidates[0];
  }

  /**
   * Compute A* path between world positions and return world coordinate waypoints
   */
  public findPathWorld(
    startWorldX: number,
    startWorldZ: number,
    targetGridX: number,
    targetGridZ: number,
    targetWidth = 1,
    targetDepth = 1
  ): Array<[number, number]> {
    const [startGX, startGZ] = this.worldToGrid(startWorldX, startWorldZ);
    const destCell = this.findAdjacentWalkableCell(
      startGX,
      startGZ,
      targetGridX,
      targetGridZ,
      targetWidth,
      targetDepth
    );

    if (!destCell) {
      const [fallbackWX, fallbackWZ] = this.gridToWorldCenter(
        targetGridX,
        targetGridZ,
        targetWidth,
        targetDepth
      );
      return [[fallbackWX, fallbackWZ]];
    }

    const [destGX, destGZ] = destCell;
    if (startGX === destGX && startGZ === destGZ) {
      return [this.gridToWorldCenter(destGX, destGZ, 1, 1)];
    }

    let computedPath: Array<[number, number]> = [];

    // Temporarily ensure start tile is walkable in matrix if villager stood on a newly placed footprint
    const matrix = this.getWalkableMatrix();
    matrix[startGZ][startGX] = 0;
    matrix[destGZ][destGX] = 0;
    this.easystar.setGrid(matrix);

    this.easystar.findPath(startGX, startGZ, destGX, destGZ, (path) => {
      if (path && path.length > 0) {
        // Skip first node (current cell)
        const nodes = path.length > 1 ? path.slice(1) : path;
        computedPath = nodes.map((p) => this.gridToWorldCenter(p.x, p.y, 1, 1));
      } else {
        computedPath = [this.gridToWorldCenter(destGX, destGZ, 1, 1)];
      }
    });

    this.easystar.calculate();
    return computedPath;
  }

  /**
   * Generate initial forest, rock clusters, iron ore, and berry bushes around the village center
   */
  public generateNatureNodes(): NatureNodeEntity[] {
    const nodes: NatureNodeEntity[] = [];
    const center = Math.floor(this.size / 2); // 25
    const clearingRadius = 6;

    let seed = 1337;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let z = 1; z < this.size - 1; z++) {
      for (let x = 1; x < this.size - 1; x++) {
        const distFromCenter = Math.hypot(x - center, z - center);
        if (distFromCenter < clearingRadius) continue;

        if (!this.canPlaceRect(x, z, 1, 1)) continue;

        const r = rand();
        const forestDensity = distFromCenter > 15 ? 0.22 : 0.11;

        if (r < forestDensity) {
          const id = `tree_${x}_${z}`;
          const scale = 0.85 + rand() * 0.45;
          nodes.push({
            id,
            type: 'tree',
            gridX: x,
            gridZ: z,
            amount: 60,
            maxAmount: 60,
            scale,
            rotation: rand() * Math.PI * 2,
          });
          this.occupyRect(x, z, 1, 1, 'tree', id, false);
        } else if (r < forestDensity + 0.025) {
          const id = `rock_${x}_${z}`;
          const scale = 0.8 + rand() * 0.5;
          nodes.push({
            id,
            type: 'rock',
            gridX: x,
            gridZ: z,
            amount: 80,
            maxAmount: 80,
            scale,
            rotation: rand() * Math.PI * 2,
          });
          this.occupyRect(x, z, 1, 1, 'rock', id, false);
        } else if (distFromCenter > 16 && r < forestDensity + 0.033) {
          const id = `iron_${x}_${z}`;
          const scale = 0.85 + rand() * 0.35;
          nodes.push({
            id,
            type: 'iron_ore',
            gridX: x,
            gridZ: z,
            amount: 100,
            maxAmount: 100,
            scale,
            rotation: rand() * Math.PI * 2,
          });
          this.occupyRect(x, z, 1, 1, 'iron_ore', id, false);
        } else if (
          distFromCenter >= clearingRadius &&
          distFromCenter < 14 &&
          r < forestDensity + 0.045
        ) {
          const id = `berry_${x}_${z}`;
          nodes.push({
            id,
            type: 'berry',
            gridX: x,
            gridZ: z,
            amount: 50,
            maxAmount: 50,
            scale: 0.9 + rand() * 0.25,
            rotation: rand() * Math.PI * 2,
          });
          this.occupyRect(x, z, 1, 1, 'berry', id, true);
        }
      }
    }

    return nodes;
  }
}

export const gridManager = new GridManager();
