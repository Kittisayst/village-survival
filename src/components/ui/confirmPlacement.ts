import { useGameStore } from '../../store/useGameStore';
import { useUIStore } from '../../store/useUIStore';

const MAX_WALL_LINE_LEN = 24;

/** Computes a straight horizontal or vertical line of grid cells from start to end (capped at 24). */
export function computeWallLine(
  start: [number, number],
  end: [number, number]
): Array<[number, number]> {
  const [x0, z0] = start;
  const [x1, z1] = end;
  const dx = x1 - x0;
  const dz = z1 - z0;
  const cells: Array<[number, number]> = [];

  if (Math.abs(dx) >= Math.abs(dz)) {
    const step = dx >= 0 ? 1 : -1;
    const len = Math.min(MAX_WALL_LINE_LEN, Math.abs(dx) + 1);
    for (let i = 0; i < len; i++) {
      cells.push([x0 + i * step, z0]);
    }
  } else {
    const step = dz >= 0 ? 1 : -1;
    const len = Math.min(MAX_WALL_LINE_LEN, Math.abs(dz) + 1);
    for (let i = 0; i < len; i++) {
      cells.push([x0, z0 + i * step]);
    }
  }
  return cells;
}

/** Builds at the pinned spot (or along a straight wall line). Walls stay selected for quick rows. */
export const confirmPlacement = (): void => {
  const ui = useUIStore.getState();
  const { selectedBuildType: type, pinnedCell, wallEndCell, buildRotation } = ui;
  if (!type || !pinnedCell) return;

  if (type === 'wall' && wallEndCell) {
    const cells = computeWallLine(pinnedCell, wallEndCell);
    const game = useGameStore.getState();
    let placed = 0;
    let lastReason: string | undefined;
    for (const [gx, gz] of cells) {
      if (!game.canPlaceBuilding('wall', gx, gz, buildRotation)) continue;
      const res = useGameStore.getState().placeBuilding('wall', gx, gz, buildRotation);
      if (res.ok) {
        placed++;
      } else {
        lastReason = res.reason;
        if (res.reason?.includes('ສູງສຸດ')) break;
      }
    }
    if (placed > 1) {
      ui.showNotification(`🧱 ວາງກຳແພງເປັນແຖວ ${placed} ຊ່ອງແລ້ວ!`);
    } else if (placed === 0 && lastReason) {
      ui.showNotification(lastReason);
    }
    useUIStore.setState({ pinnedCell: null, wallEndCell: null });
    return;
  }

  const result = useGameStore
    .getState()
    .placeBuilding(type, pinnedCell[0], pinnedCell[1], buildRotation);

  if (!result.ok) {
    if (result.reason) ui.showNotification(result.reason);
    return;
  }
  if (type === 'wall') {
    useUIStore.setState({ pinnedCell: null, wallEndCell: null });
  } else {
    ui.selectBuildType(null);
    useUIStore.setState({ isBuildOpen: false });
  }
};
