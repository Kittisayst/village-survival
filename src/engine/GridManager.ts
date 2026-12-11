import EasyStar from 'easystarjs';
import {
  BuildingEntity,
  CellOccupantType,
  GridCell,
  MapId,
  NatureNodeEntity,
  RoadType,
} from '../types/game.types';
import {
  getInnerRiverSpan,
  GRID_HEIGHT,
  GRID_SIZE,
  GRID_WIDTH,
  isInnerRiverCell,
  MAP2_COAL_MINESHAFT_GRID,
  MAP2_IRON_MINESHAFT_GRID,
  MAPS,
} from '../data/maps';

export { GRID_WIDTH, GRID_HEIGHT, GRID_SIZE };
// An enemy walks up to this many extra cells to an opening before breaking a wall instead
const ENEMY_WALL_COST = 30;
// Tile codes for EasyStar: 0 = grass, 1 = blocked/wall, 2 = dirt road, 3 = stone road, 4 = impassable water
const TILE_GRASS = 0;
const TILE_BLOCKED = 1;
const TILE_DIRT_ROAD = 2;
const TILE_STONE_ROAD = 3;
const TILE_WATER = 4;
type StepMode = 'enemy' | 'villager';

export class GridManager {
  public readonly width: number = GRID_WIDTH;
  public readonly height: number = GRID_HEIGHT;
  public readonly size: number = GRID_HEIGHT;
  public mapId: MapId = 'twin_banks';
  private cells: GridCell[][] = [];
  private stoneBridges = new Set<string>();
  private easystar: EasyStar.js;
  private stepFinders: Record<StepMode, EasyStar.js> = {
    enemy: new EasyStar.js(),
    villager: new EasyStar.js(),
  };
  private stepCache = new Map<string, [number, number] | null>();
  private eastBankReachableCache: boolean | null = null;
  /** Connected-component label per cell (0 = not walkable); rebuilt lazily after any grid change. */
  private componentLabels: Int32Array | null = null;
  /** Shared read-only reachability masks, one per walkable component. */
  private reachByLabel = new Map<number, Uint8Array>();

  constructor() {
    // 4-directional on purpose: moving between side-by-side cells can never slip past a corner
    // Include dirt/stone roads & stone bridges so enemies can walk on paved village roads!
    this.stepFinders.enemy.setAcceptableTiles([
      TILE_GRASS,
      TILE_DIRT_ROAD,
      TILE_STONE_ROAD,
      TILE_BLOCKED,
    ]);
    this.stepFinders.enemy.setTileCost(TILE_GRASS, 10);
    this.stepFinders.enemy.setTileCost(TILE_DIRT_ROAD, 9);
    this.stepFinders.enemy.setTileCost(TILE_STONE_ROAD, 8);
    this.stepFinders.enemy.setTileCost(TILE_BLOCKED, ENEMY_WALL_COST * 10);
    this.stepFinders.enemy.enableSync();
    this.stepFinders.villager.setAcceptableTiles([TILE_GRASS, TILE_DIRT_ROAD, TILE_STONE_ROAD]);
    this.stepFinders.villager.setTileCost(TILE_GRASS, 10);
    this.stepFinders.villager.setTileCost(TILE_DIRT_ROAD, 6);
    this.stepFinders.villager.setTileCost(TILE_STONE_ROAD, 4);
    this.stepFinders.villager.enableSync();
    this.easystar = new EasyStar.js();
    this.easystar.setAcceptableTiles([TILE_GRASS, TILE_DIRT_ROAD, TILE_STONE_ROAD]);
    this.easystar.setTileCost(TILE_GRASS, 10);
    this.easystar.setTileCost(TILE_DIRT_ROAD, 6);
    this.easystar.setTileCost(TILE_STONE_ROAD, 4);
    this.easystar.enableDiagonals();
    this.easystar.disableCornerCutting();
    this.easystar.enableSync();
    this.resetGrid();
  }

  public resetGrid(mapId: MapId = 'twin_banks'): void {
    this.mapId = mapId;
    this.stoneBridges.clear();
    this.cells = [];
    for (let z = 0; z < this.height; z++) {
      const row: GridCell[] = [];
      for (let x = 0; x < this.width; x++) {
        const isWater = isInnerRiverCell(mapId, x, z);
        row.push({
          x,
          z,
          terrain: isWater ? 'water' : 'land',
          occupantType: isWater ? 'water' : 'empty',
          walkable: !isWater,
        });
      }
      this.cells.push(row);
    }
    this.syncPathfinderGrid();
  }

  public isWaterCell(x: number, z: number): boolean {
    return this.getCell(x, z)?.terrain === 'water';
  }

  public isWaterWorld(worldX: number, worldZ: number): boolean {
    const [gx, gz] = this.worldToGrid(worldX, worldZ);
    return this.isWaterCell(gx, gz);
  }

  /** True when footprint [gridX..gridX+w-1, gridZ..gridZ+d-1] borders the South main river or inner river. */
  public isNearRiver(gridX: number, gridZ: number, w: number, d: number): boolean {
    if (gridZ + d >= this.height - 2) return true;
    for (let dz = -1; dz <= d; dz++) {
      for (let dx = -1; dx <= w; dx++) {
        if (dx >= 0 && dx < w && dz >= 0 && dz < d) continue;
        if (this.isWaterCell(gridX + dx, gridZ + dz)) return true;
      }
    }
    return false;
  }

  /**
   * Returns the building rotation (0, 90, 180, 270) so local +Z points directly out over the adjacent river.
   * Used by Fishing Hut so its overhanging wooden jetty always juts into the water automatically.
   */
  public waterFacingRotation(gridX: number, gridZ: number, w: number, d: number): number {
    // South main river or water along the South edge -> local +Z = South (0 deg)
    if (gridZ + d >= this.height - 2) return 0;
    let south = 0;
    let north = 0;
    let east = 0;
    let west = 0;
    for (let dx = 0; dx < w; dx++) {
      if (this.isWaterCell(gridX + dx, gridZ + d)) south++;
      if (this.isWaterCell(gridX + dx, gridZ - 1)) north++;
    }
    for (let dz = 0; dz < d; dz++) {
      if (this.isWaterCell(gridX + w, gridZ + dz)) east++;
      if (this.isWaterCell(gridX - 1, gridZ + dz)) west++;
    }
    const best = Math.max(south, east, west, north);
    if (best === 0) return 0;
    if (south === best) return 0;
    if (east === best) return 270;
    if (west === best) return 90;
    return 180;
  }

  /**
   * Computes a full horizontal bridge span across the river at row `gridZ` when hovering/clicking
   * a water tile (or an adjacent riverbank tile). Returns null if the row cannot be bridged cleanly.
   */
  public getBridgeSpan(
    gridX: number,
    gridZ: number
  ): { gridX: number; gridZ: number; length: number } | null {
    if (gridZ < 2 || gridZ > this.height - 4) return null;

    let seedX = gridX;
    const center = this.getCell(gridX, gridZ);
    if (!center || center.terrain !== 'water') {
      const east = this.getCell(gridX + 1, gridZ);
      const west = this.getCell(gridX - 1, gridZ);
      if (east?.terrain === 'water') seedX = gridX + 1;
      else if (west?.terrain === 'water') seedX = gridX - 1;
      else return null;
    }

    let minX = seedX;
    let maxX = seedX;
    while (this.getCell(minX - 1, gridZ)?.terrain === 'water') minX--;
    while (this.getCell(maxX + 1, gridZ)?.terrain === 'water') maxX++;

    const length = maxX - minX + 1;
    if (length < 2 || length > 10) return null;

    // Both landing shores must be dry land
    const westShore = this.getCell(minX - 1, gridZ);
    const eastShore = this.getCell(maxX + 1, gridZ);
    if (!westShore || westShore.terrain !== 'land' || !eastShore || eastShore.terrain !== 'land') {
      return null;
    }

    // Every water cell in the span must be unoccupied (no overlapping existing bridge)
    for (let x = minX; x <= maxX; x++) {
      const c = this.getCell(x, gridZ);
      if (!c || c.terrain !== 'water' || c.occupantType !== 'water') return null;
    }

    return { gridX: minX, gridZ, length };
  }

  public canPlaceBridge(gridX: number, gridZ: number): boolean {
    return this.getBridgeSpan(gridX, gridZ) !== null;
  }

  private syncPathfinderGrid(): void {
    this.easystar.setGrid(this.getWalkableMatrix());
    this.stepCache.clear();
    this.eastBankReachableCache = null;
    this.componentLabels = null;
    this.reachByLabel.clear();
  }

  private isWallCell(x: number, z: number): boolean {
    return this.getCell(x, z)?.occupantId?.startsWith('building_wall_') ?? false;
  }

  private isEnemyBarrierCell(x: number, z: number): boolean {
    const id = this.getCell(x, z)?.occupantId;
    return Boolean(id && (id.startsWith('building_wall_') || id.startsWith('building_gate_')));
  }

  public isWalkableWorld(worldX: number, worldZ: number): boolean {
    const [gx, gz] = this.worldToGrid(worldX, worldZ);
    return this.cells[gz][gx].walkable;
  }

  /**
   * Id of the first wall crossed by the straight line between two world points.
   * Diagonal cell changes also check both side cells so nothing slips between corners.
   */
  public findWallOnLine(
    x0: number,
    z0: number,
    x1: number,
    z1: number,
    includeGates = false
  ): string | null {
    const dx = x1 - x0;
    const dz = z1 - z0;
    const dist = Math.hypot(dx, dz);
    if (dist === 0) return null;

    let [prevX, prevZ] = this.worldToGrid(x0, z0);

    for (let travelled = 0.1; travelled <= dist; travelled += 0.1) {
      const [gx, gz] = this.worldToGrid(
        x0 + (dx / dist) * travelled,
        z0 + (dz / dist) * travelled
      );
      if (gx === prevX && gz === prevZ) continue;

      const crossed: Array<[number, number]> =
        gx !== prevX && gz !== prevZ
          ? [[gx, prevZ], [prevX, gz], [gx, gz]]
          : [[gx, gz]];

      for (const [cx, cz] of crossed) {
        const blocked = includeGates ? this.isEnemyBarrierCell(cx, cz) : this.isWallCell(cx, cz);
        if (blocked) return this.cells[cz][cx].occupantId!;
      }

      prevX = gx;
      prevZ = gz;
    }
    return null;
  }

  /** True if the straight line between two world points crosses any unwalkable water cell. */
  public hasWaterOnLine(x0: number, z0: number, x1: number, z1: number): boolean {
    const dx = x1 - x0;
    const dz = z1 - z0;
    const dist = Math.hypot(dx, dz);
    if (dist === 0) return false;
    for (let travelled = 0.25; travelled <= dist; travelled += 0.35) {
      const [gx, gz] = this.worldToGrid(
        x0 + (dx / dist) * travelled,
        z0 + (dz / dist) * travelled
      );
      const cell = this.cells[gz]?.[gx];
      if (cell && cell.terrain === 'water' && !cell.walkable) return true;
    }
    return false;
  }

  /**
   * True when a villager at (fromX, fromZ) can walk across the inner river to the East bank
   * (always true on maps without an inner river).
   */
  public isEastBankReachable(fromX: number, fromZ: number): boolean {
    if (this.mapId !== 'twin_banks') return true;
    const reach = this.getReachable(fromX, fromZ);
    // Check clear Map 2 (East valley) cells
    for (const gz of [14, 25, 36]) {
      for (const gx of [62, 76, 90]) {
        if (reach[gz * this.width + gx] === 1) return true;
      }
    }
    return false;
  }

  /**
   * Cached O(1) check whether Map 2 (East bank) is genuinely walkable from Map 1's starting valley.
   * Automatically invalidated whenever any building, bridge, tree, or road updates the grid.
   */
  public isEastBankReachableFromStart(): boolean {
    if (this.mapId !== 'twin_banks') return true;
    if (this.eastBankReachableCache !== null) return this.eastBankReachableCache;
    const [startGX, startGZ] = MAPS.twin_banks.startGrid;
    const [wx, wz] = this.gridToWorldCenter(startGX, startGZ);
    const ok = this.isEastBankReachable(wx, wz);
    this.eastBankReachableCache = ok;
    return ok;
  }

  /**
   * Clears any non-infinite trees sitting on the dry-land bridgehead apron (within 2 cells
   * of any land tile adjacent to a bridge) so villagers can always step off bridges onto Map 2.
   * Returns the remaining natureNodes array (same reference if nothing needed clearing).
   */
  public clearBridgeheadTrees(
    buildings: BuildingEntity[],
    natureNodes: NatureNodeEntity[]
  ): NatureNodeEntity[] {
    if (this.mapId !== 'twin_banks') return natureNodes;
    const bridges = buildings.filter((b) => b.type === 'bridge');
    if (bridges.length === 0) return natureNodes;

    const removedIds = new Set<string>();
    for (const b of bridges) {
      const [bw, bd] = b.size;
      const shoreCandidates: Array<[number, number]> = [];
      for (let dz = 0; dz < bd; dz++) {
        shoreCandidates.push([b.gridX - 1, b.gridZ + dz]);
        shoreCandidates.push([b.gridX + bw, b.gridZ + dz]);
      }
      for (let dx = 0; dx < bw; dx++) {
        shoreCandidates.push([b.gridX + dx, b.gridZ - 1]);
        shoreCandidates.push([b.gridX + dx, b.gridZ + bd]);
      }
      for (const [lx, lz] of shoreCandidates) {
        const shore = this.getCell(lx, lz);
        if (!shore || shore.terrain !== 'land') continue;
        // Clear any blocking trees within a 2-tile landing apron around this shore bridgehead
        for (let oz = -2; oz <= 2; oz++) {
          for (let ox = -2; ox <= 2; ox++) {
            const c = this.getCell(lx + ox, lz + oz);
            if (!c || c.terrain !== 'land' || c.occupantType !== 'tree' || !c.occupantId) continue;
            removedIds.add(c.occupantId);
            this.clearRect(c.x, c.z, 1, 1);
          }
        }
      }
    }

    if (removedIds.size === 0) return natureNodes;
    return natureNodes.filter((n) => !removedIds.has(n.id));
  }

  /**
   * World centre of the next cell on the way to a target, for chasing around walls.
   * Enemies only care about walls and may choose to go through one (high cost);
   * villagers can never enter an unwalkable cell. Returns null if there is no way.
   */
  public findStepWorld(
    fromX: number,
    fromZ: number,
    toX: number,
    toZ: number,
    mode: StepMode
  ): [number, number] | null {
    const [sx, sz] = this.worldToGrid(fromX, fromZ);
    const [tx, tz] = this.worldToGrid(toX, toZ);
    const key = `${mode}:${sx},${sz}>${tx},${tz}`;
    const cached = this.stepCache.get(key);
    if (cached !== undefined) return cached;

    const matrix = this.cells.map((row, z) =>
      row.map((cell, x) => {
        if (mode === 'enemy') {
          if (cell.terrain === 'water' && !cell.walkable) return TILE_WATER;
          return this.isEnemyBarrierCell(x, z) ? TILE_BLOCKED : TILE_GRASS;
        }
        return cell.walkable ? TILE_GRASS : TILE_BLOCKED;
      })
    );
    if (mode === 'villager') {
      // Both ends may be inside a footprint, but a wall is never a destination
      matrix[sz][sx] = 0;
      matrix[tz][tx] = this.isWallCell(tx, tz) ? 1 : 0;
    }

    let step: [number, number] | null = null;
    const finder = this.stepFinders[mode];
    finder.setGrid(matrix);
    finder.findPath(sx, sz, tx, tz, (path) => {
      if (path && path.length > 1) step = this.gridToWorldCenter(path[1].x, path[1].y);
    });
    finder.calculate();

    this.stepCache.set(key, step);
    return step;
  }

  /** The cell itself if walkable, otherwise a close walkable one (unit was built over). */
  private nearestWalkableCell(gx: number, gz: number): [number, number] {
    for (let r = 0; r <= 4; r++) {
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          if (this.getCell(gx + dx, gz + dz)?.walkable) return [gx + dx, gz + dz];
        }
      }
    }
    return [gx, gz];
  }

  /**
   * Labels every 4-connected walkable region once per grid change. A villager's reachable
   * set is then a lookup instead of a fresh flood fill (this ran ~1,400 times per game day
   * before, allocating a tuple per neighbour). Diagonal moves require both side cells to be
   * walkable, so 4-connected regions are exact.
   */
  private ensureComponents(): Int32Array {
    if (this.componentLabels) return this.componentLabels;
    const w = this.width;
    const total = w * this.height;
    const labels = new Int32Array(total);
    const stack = new Int32Array(total);
    let next = 0;

    for (let start = 0; start < total; start++) {
      if (labels[start] !== 0 || !this.cells[(start / w) | 0][start % w].walkable) continue;
      next++;
      let top = 0;
      stack[top++] = start;
      labels[start] = next;
      while (top > 0) {
        const idx = stack[--top];
        const x = idx % w;
        const z = (idx / w) | 0;
        if (x + 1 < w && this.claim(idx + 1, next, labels)) stack[top++] = idx + 1;
        if (x > 0 && this.claim(idx - 1, next, labels)) stack[top++] = idx - 1;
        if (z + 1 < this.height && this.claim(idx + w, next, labels)) stack[top++] = idx + w;
        if (z > 0 && this.claim(idx - w, next, labels)) stack[top++] = idx - w;
      }
    }
    this.componentLabels = labels;
    return labels;
  }

  /** Labels one walkable, unlabelled cell; true when it was newly claimed. */
  private claim(idx: number, label: number, labels: Int32Array): boolean {
    if (labels[idx] !== 0 || !this.cells[(idx / this.width) | 0][idx % this.width].walkable) {
      return false;
    }
    labels[idx] = label;
    return true;
  }

  /**
   * Mask of the cells a villager can walk to from a world position. The returned array is
   * shared between callers and must be treated as read-only.
   */
  public getReachable(worldX: number, worldZ: number): Uint8Array {
    const [sx, sz] = this.nearestWalkableCell(...this.worldToGrid(worldX, worldZ));
    const labels = this.ensureComponents();
    const label = labels[sz * this.width + sx];

    if (label === 0) {
      // Start cell itself is blocked (unit built over): it only reaches its own cell
      const lone = new Uint8Array(this.width * this.height);
      lone[sz * this.width + sx] = 1;
      return lone;
    }

    let mask = this.reachByLabel.get(label);
    if (!mask) {
      mask = new Uint8Array(labels.length);
      for (let i = 0; i < labels.length; i++) if (labels[i] === label) mask[i] = 1;
      this.reachByLabel.set(label, mask);
    }
    return mask;
  }

  public canReach(
    reach: Uint8Array,
    targetGridX: number,
    targetGridZ: number,
    width = 1,
    depth = 1
  ): boolean {
    return this.getApproachCells(targetGridX, targetGridZ, width, depth).some(
      ([x, z]) => reach[z * this.width + x] === 1
    );
  }

  public isInBounds(x: number, z: number): boolean {
    return x >= 0 && x < this.width && z >= 0 && z < this.height;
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

  /** Marks a building's footprint. Farms, gates, and constructed bridges are walkable; campfire blocks center. */
  public occupyBuilding(b: BuildingEntity): void {
    const [w, d] = b.size;
    if (b.type === 'bridge') {
      for (let dz = 0; dz < d; dz++) {
        for (let dx = 0; dx < w; dx++) {
          const key = `${b.gridX + dx},${b.gridZ + dz}`;
          if (b.isConstructed && b.level >= 2) this.stoneBridges.add(key);
          else this.stoneBridges.delete(key);
        }
      }
      this.occupyRect(b.gridX, b.gridZ, w, d, 'building', b.id, b.isConstructed);
      return;
    }
    const walkable = b.type === 'farm' || b.type === 'campfire' || b.type === 'gate';
    this.occupyRect(b.gridX, b.gridZ, w, d, 'building', b.id, walkable);
    if (b.type === 'campfire') {
      this.occupyRect(b.gridX + 1, b.gridZ + 1, 1, 1, 'building', b.id, false);
    }
  }

  public clearRect(gridX: number, gridZ: number, width: number, depth: number): void {
    for (let dz = 0; dz < depth; dz++) {
      for (let dx = 0; dx < width; dx++) {
        const cell = this.getCell(gridX + dx, gridZ + dz);
        if (!cell) continue;
        this.stoneBridges.delete(`${cell.x},${cell.z}`);
        if (cell.terrain === 'water') {
          cell.occupantType = 'water';
          cell.occupantId = undefined;
          cell.walkable = false;
        } else {
          cell.occupantType = 'empty';
          cell.occupantId = undefined;
          cell.walkable = true;
        }
      }
    }
    this.syncPathfinderGrid();
  }

  public setRoad(gx: number, gz: number, road: RoadType | null): void {
    const cell = this.getCell(gx, gz);
    if (!cell) return;
    cell.road = road ?? undefined;
    this.syncPathfinderGrid();
  }

  public syncRoads(roads: Record<string, RoadType>): void {
    for (let z = 0; z < this.height; z++) {
      for (let x = 0; x < this.width; x++) {
        this.cells[z][x].road = roads[`${x},${z}`];
      }
    }
    this.syncPathfinderGrid();
  }

  public getRoad(gx: number, gz: number): RoadType | undefined {
    return this.getCell(gx, gz)?.road;
  }

  /** Speed multiplier for villagers walking on roads or stone bridges: +25% dirt, +35% stone bridge, +45% stone road. */
  public getRoadSpeedMultiplier(worldX: number, worldZ: number): number {
    const [gx, gz] = this.worldToGrid(worldX, worldZ);
    if (this.stoneBridges.has(`${gx},${gz}`)) return 1.35;
    const road = this.cells[gz]?.[gx]?.road;
    if (road === 'stone') return 1.45;
    if (road === 'dirt') return 1.25;
    return 1.0;
  }

  public getWalkableMatrix(): number[][] {
    return this.cells.map((row) =>
      row.map((cell) => {
        if (!cell.walkable) return cell.terrain === 'water' ? TILE_WATER : TILE_BLOCKED;
        if (cell.road === 'stone' || this.stoneBridges.has(`${cell.x},${cell.z}`)) return TILE_STONE_ROAD;
        if (cell.road === 'dirt') return TILE_DIRT_ROAD;
        return TILE_GRASS;
      })
    );
  }

  /**
   * Convert world position (centered at 0,0) to grid coordinates [0..width-1, 0..height-1]
   */
  public worldToGrid(worldX: number, worldZ: number): [number, number] {
    const gx = Math.max(0, Math.min(this.width - 1, Math.floor(worldX + this.width / 2)));
    const gz = Math.max(0, Math.min(this.height - 1, Math.floor(worldZ + this.height / 2)));
    return [gx, gz];
  }

  /**
   * Convert top-left grid cell + building footprint to centered world coordinates
   */
  public gridToWorldCenter(gridX: number, gridZ: number, width = 1, depth = 1): [number, number] {
    const wx = gridX - this.width / 2 + width / 2;
    const wz = gridZ - this.height / 2 + depth / 2;
    return [wx, wz];
  }

  /** Walkable tiles from which a rectangular footprint (building or resource) can be used. */
  private getApproachCells(
    targetGridX: number,
    targetGridZ: number,
    width: number,
    depth: number
  ): Array<[number, number]> {
    const candidates: Array<[number, number]> = [];

    for (let dx = -1; dx <= width; dx++) {
      for (let dz = -1; dz <= depth; dz++) {
        const isInside = dx >= 0 && dx < width && dz >= 0 && dz < depth;
        if (isInside) continue;
        const cx = targetGridX + dx;
        const cz = targetGridZ + dz;
        if (this.getCell(cx, cz)?.walkable) candidates.push([cx, cz]);
      }
    }

    // Also allow the target tile itself if it is walkable (e.g., berry bush or farm)
    if (this.getCell(targetGridX, targetGridZ)?.walkable) {
      candidates.push([targetGridX, targetGridZ]);
    }

    return candidates;
  }

  /**
   * Compute A* path between world positions and return world coordinate waypoints.
   * Returns null when the target cannot be reached.
   */
  public findPathWorld(
    startWorldX: number,
    startWorldZ: number,
    targetGridX: number,
    targetGridZ: number,
    targetWidth = 1,
    targetDepth = 1
  ): Array<[number, number]> | null {
    const [rawX, rawZ] = this.worldToGrid(startWorldX, startWorldZ);
    const [startGX, startGZ] = this.nearestWalkableCell(rawX, rawZ);
    const reach = this.getReachable(startWorldX, startWorldZ);

    const candidates = this.getApproachCells(targetGridX, targetGridZ, targetWidth, targetDepth)
      .filter(([x, z]) => reach[z * this.width + x] === 1)
      .sort(
        (a, b) =>
          Math.hypot(a[0] - startGX, a[1] - startGZ) -
          Math.hypot(b[0] - startGX, b[1] - startGZ)
      );
    if (candidates.length === 0) return null;

    const [destGX, destGZ] = candidates[0];
    if (startGX === destGX && startGZ === destGZ) {
      return [this.gridToWorldCenter(destGX, destGZ)];
    }

    // A unit that was built over first steps out to the walkable cell
    const exit: Array<[number, number]> =
      startGX === rawX && startGZ === rawZ ? [] : [this.gridToWorldCenter(startGX, startGZ)];

    let computedPath: Array<[number, number]> | null = null;
    this.easystar.findPath(startGX, startGZ, destGX, destGZ, (path) => {
      if (path && path.length > 1) {
        // Skip first node (current cell)
        computedPath = [...exit, ...path.slice(1).map((p) => this.gridToWorldCenter(p.x, p.y))];
      }
    });
    this.easystar.calculate();
    return computedPath;
  }

  /**
   * Generate initial forest, rock clusters, iron ore, and berry bushes around the village center
   */
  public generateNatureNodes(mapId: MapId = this.mapId): NatureNodeEntity[] {
    const nodes: NatureNodeEntity[] = [];
    const [startGX, startGZ] = MAPS[mapId].startGrid;
    const clearingRadius = 6;

    let seed = mapId === 'twin_banks' ? 2026 : 1337;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    const tryCommitDeposit = (
      type: 'rock' | 'iron_ore' | 'coal_ore',
      gx: number,
      gz: number,
      idx: number
    ): boolean => {
      if (gx < 3 || gz < 3 || gx > this.width - 5 || gz > this.height - 5) return false;
      // Leave a 1-tile walkable land ring around the 2×2 deposit so miners can always reach it
      if (!this.canPlaceRect(gx - 1, gz - 1, 4, 4)) return false;

      const prefix =
        type === 'rock' ? 'stone_deposit' : type === 'iron_ore' ? 'iron_deposit' : 'coal_deposit';
      const id = `${prefix}_${idx}_${gx}_${gz}`;
      nodes.push({
        id,
        type,
        gridX: gx,
        gridZ: gz,
        size: [2, 2],
        infinite: true,
        amount: 9999,
        maxAmount: 9999,
        scale: 1.0,
        rotation: rand() * Math.PI * 2,
      });
      this.occupyRect(gx, gz, 2, 2, type, id, false);
      return true;
    };

    const placeDepositInBox = (
      type: 'rock' | 'iron_ore' | 'coal_ore',
      minX: number,
      maxX: number,
      minZ: number,
      maxZ: number,
      idx: number
    ) => {
      for (let attempt = 0; attempt < 80; attempt++) {
        const gx = minX + Math.floor(rand() * (maxX - minX + 1));
        const gz = minZ + Math.floor(rand() * (maxZ - minZ + 1));
        if (tryCommitDeposit(type, gx, gz, idx)) return;
      }
    };

    const placeDeposit = (
      type: 'rock' | 'iron_ore' | 'coal_ore',
      angle: number,
      minDist: number,
      maxDist: number,
      idx: number
    ) => {
      for (let attempt = 0; attempt < 50; attempt++) {
        const a = angle + (rand() - 0.5) * 0.34;
        const dist = minDist + rand() * (maxDist - minDist);
        const gx = Math.round(startGX + Math.cos(a) * dist) - 1;
        const gz = Math.round(startGZ + Math.sin(a) * dist) - 1;
        if (tryCommitDeposit(type, gx, gz, idx)) return;
      }
    };

    const placeWallMineshaft = (
      type: 'iron_ore' | 'coal_ore',
      gx: number,
      gz: number,
      rotation: number
    ) => {
      const prefix = type === 'iron_ore' ? 'iron_deposit' : 'coal_deposit';
      const id = `${prefix}_1_${gx}_${gz}`;
      nodes.push({
        id,
        type,
        gridX: gx,
        gridZ: gz,
        size: [2, 2],
        infinite: true,
        amount: 9999,
        maxAmount: 9999,
        scale: 1.0,
        rotation,
      });
      this.occupyRect(gx, gz, 2, 2, type, id, false);
    };

    if (mapId === 'twin_banks') {
      // Map 1 (West 50x50 valley): 1 Stone deposit in NW foothill so players can quarry & upgrade bridges early
      placeDepositInBox('rock', 6, 22, 5, 16, 1);
      // Map 2 (East 50x50 valley): 2nd Stone deposit (kept well inland from the East shore) + mountain-embedded Iron & Coal mineshafts!
      placeDepositInBox('rock', 61, 68, 6, 16, 2);
      const [ironGX, ironGZ] = MAP2_IRON_MINESHAFT_GRID;
      const [coalGX, coalGZ] = MAP2_COAL_MINESHAFT_GRID;
      // Iron mineshaft embedded in North mountain wall (rotation = 0 → tunnel opens South into Map 2)
      placeWallMineshaft('iron_ore', ironGX, ironGZ, 0);
      // Coal mineshaft embedded in East mountain wall (rotation = -PI/2 → tunnel opens West into Map 2)
      placeWallMineshaft('coal_ore', coalGX, coalGZ, -Math.PI / 2);
    } else {
      // North (-PI/2) & West (-PI) mountain belt angles, separated cleanly by tier
      placeDeposit('rock', -0.46 * Math.PI, 10, 14, 1); // North-Northeast foothill
      placeDeposit('rock', -1.02 * Math.PI, 10, 14, 2); // West foothill
      placeDeposit('iron_ore', -0.68 * Math.PI, 14, 18, 1); // North-Northwest mid-mountain
      placeDeposit('coal_ore', -0.88 * Math.PI, 17, 21, 1); // Deep West-Northwest mountain rim
    }

    let initialBerries = 0;
    const MAX_INITIAL_BERRIES = 10;

    for (let z = 1; z < this.height - 1; z++) {
      for (let x = 1; x < this.width - 1; x++) {
        const distFromStart = Math.hypot(x - startGX, z - startGZ);
        if (distFromStart < clearingRadius) continue;
        // Keep clear walkable forecourts in front of Map 2's North Iron & East Coal mineshaft tunnels
        // and a 2-tile sandy corridor along both inner riverbanks so every bridge landing is walkable
        if (mapId === 'twin_banks') {
          const [riverMinX, riverMaxX] = getInnerRiverSpan(z);
          if (x >= riverMinX - 2 && x <= riverMaxX + 2) continue;
          const [ironGX, ironGZ] = MAP2_IRON_MINESHAFT_GRID;
          const [coalGX, coalGZ] = MAP2_COAL_MINESHAFT_GRID;
          if (Math.hypot(x - (ironGX + 0.5), z - (ironGZ + 3.0)) < 3.6) continue;
          if (Math.hypot(x - (coalGX - 2.0), z - (coalGZ + 0.5)) < 3.6) continue;
        }

        if (!this.canPlaceRect(x, z, 1, 1)) continue;

        // Also keep a cozy forest clearing feel on Map 2 around its center so it feels inviting
        const map2CenterDist = Math.hypot(x - 79, z - 25);
        const r = rand();
        const forestDensity = distFromStart > 15 && map2CenterDist > 10 ? 0.21 : 0.11;

        if (r < forestDensity) {
          const id = `tree_${x}_${z}`;
          const scale = 0.75 + rand() * 0.6; // 0.75 (small) .. 1.35 (large)
          const woodAmount = Math.round(10 + ((scale - 0.75) / 0.6) * 10); // 10..20 wood by tree size
          nodes.push({
            id,
            type: 'tree',
            gridX: x,
            gridZ: z,
            amount: woodAmount,
            maxAmount: woodAmount,
            scale,
            rotation: rand() * Math.PI * 2,
          });
          this.occupyRect(x, z, 1, 1, 'tree', id, false);
        } else if (
          initialBerries < MAX_INITIAL_BERRIES &&
          distFromStart >= clearingRadius &&
          distFromStart < 14 &&
          r < forestDensity + 0.02
        ) {
          const id = `berry_${x}_${z}`;
          const scale = 0.85 + rand() * 0.3; // 0.85..1.15
          const berryAmount = Math.round(10 + ((scale - 0.85) / 0.3) * 6); // 10..16 berries by bush size
          nodes.push({
            id,
            type: 'berry',
            gridX: x,
            gridZ: z,
            amount: berryAmount,
            maxAmount: berryAmount,
            scale,
            rotation: rand() * Math.PI * 2,
          });
          this.occupyRect(x, z, 1, 1, 'berry', id, true);
          initialBerries++;
        } else if (
          distFromStart >= clearingRadius + 1 &&
          distFromStart < 17 &&
          r < forestDensity + 0.032
        ) {
          const id = `herb_${x}_${z}`;
          nodes.push({
            id,
            type: 'herb',
            gridX: x,
            gridZ: z,
            amount: 30,
            maxAmount: 30,
            scale: 0.9 + rand() * 0.2,
            rotation: rand() * Math.PI * 2,
          });
          this.occupyRect(x, z, 1, 1, 'herb', id, true);
        } else if (
          distFromStart >= clearingRadius + 2 &&
          distFromStart < 18 &&
          r < forestDensity + 0.038
        ) {
          const id = `mushroom_${x}_${z}`;
          nodes.push({
            id,
            type: 'mushroom',
            gridX: x,
            gridZ: z,
            amount: 40,
            maxAmount: 40,
            scale: 0.9 + rand() * 0.25,
            rotation: rand() * Math.PI * 2,
          });
          this.occupyRect(x, z, 1, 1, 'mushroom', id, true);
        }
      }
    }

    return nodes;
  }
}

export const gridManager = new GridManager();
