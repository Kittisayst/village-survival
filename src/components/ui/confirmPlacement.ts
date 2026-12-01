import { useGameStore } from '../../store/useGameStore';
import { useUIStore } from '../../store/useUIStore';

/** Builds at the pinned spot. Walls stay selected, because they go down in rows. */
export const confirmPlacement = (): void => {
  const ui = useUIStore.getState();
  const { selectedBuildType: type, pinnedCell, buildRotation } = ui;
  if (!type || !pinnedCell) return;

  const result = useGameStore
    .getState()
    .placeBuilding(type, pinnedCell[0], pinnedCell[1], buildRotation);

  if (!result.ok) {
    if (result.reason) ui.showNotification(result.reason);
    return;
  }
  if (type === 'wall') {
    useUIStore.setState({ pinnedCell: null });
  } else {
    ui.selectBuildType(null);
    useUIStore.setState({ isBuildOpen: false });
  }
};
