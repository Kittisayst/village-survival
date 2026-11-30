import { create } from 'zustand';
import { BuildingCategory, BuildingType } from '../types/game.types';

interface UIState {
  activeBuildCategory: BuildingCategory | null;
  selectedBuildType: BuildingType | null;
  buildRotation: number; // 0 or 90
  hoveredGridCell: [number, number] | null;
  selectedBuildingId: string | null;
  selectedNatureId: string | null;
  selectedVillagerId: string | null;
  selectedEnemyId: string | null;
  isSettingRallyPoint: boolean;
  isJobPanelOpen: boolean;
  showGridLines: boolean;
  cameraTargetResetCounter: number;
  notification: string | null;

  setActiveBuildCategory: (cat: BuildingCategory | null) => void;
  selectBuildType: (type: BuildingType | null) => void;
  rotateBuildPreview: () => void;
  setHoveredGridCell: (cell: [number, number] | null) => void;
  selectBuilding: (id: string | null) => void;
  selectNature: (id: string | null) => void;
  selectVillager: (id: string | null) => void;
  selectEnemy: (id: string | null) => void;
  setSettingRallyPoint: (active: boolean) => void;
  toggleJobPanel: () => void;
  toggleGridLines: () => void;
  resetCamera: () => void;
  showNotification: (msg: string) => void;
}

export const useUIStore = create<UIState>((set) => ({
  activeBuildCategory: 'housing',
  selectedBuildType: null,
  buildRotation: 0,
  hoveredGridCell: null,
  selectedBuildingId: null,
  selectedNatureId: null,
  selectedVillagerId: null,
  selectedEnemyId: null,
  isSettingRallyPoint: false,
  isJobPanelOpen: true,
  showGridLines: true,
  cameraTargetResetCounter: 0,
  notification: null,

  setActiveBuildCategory: (cat) =>
    set((state) => ({
      activeBuildCategory: state.activeBuildCategory === cat ? null : cat,
    })),

  selectBuildType: (type) =>
    set({
      selectedBuildType: type,
      isSettingRallyPoint: false,
      selectedBuildingId: null,
      selectedNatureId: null,
      selectedVillagerId: null,
      selectedEnemyId: null,
    }),

  rotateBuildPreview: () =>
    set((state) => ({
      buildRotation: state.buildRotation === 0 ? 90 : 0,
    })),

  setHoveredGridCell: (cell) => set({ hoveredGridCell: cell }),

  selectBuilding: (id) =>
    set({
      selectedBuildingId: id,
      selectedNatureId: null,
      selectedVillagerId: null,
      selectedEnemyId: null,
      selectedBuildType: null,
      isSettingRallyPoint: false,
    }),

  selectNature: (id) =>
    set({
      selectedNatureId: id,
      selectedBuildingId: null,
      selectedVillagerId: null,
      selectedEnemyId: null,
      selectedBuildType: null,
      isSettingRallyPoint: false,
    }),

  selectVillager: (id) =>
    set({
      selectedVillagerId: id,
      selectedBuildingId: null,
      selectedNatureId: null,
      selectedEnemyId: null,
      selectedBuildType: null,
      isSettingRallyPoint: false,
    }),

  selectEnemy: (id) =>
    set({
      selectedEnemyId: id,
      selectedBuildingId: null,
      selectedNatureId: null,
      selectedVillagerId: null,
      selectedBuildType: null,
      isSettingRallyPoint: false,
    }),

  setSettingRallyPoint: (active) =>
    set({
      isSettingRallyPoint: active,
      selectedBuildType: null,
    }),

  toggleJobPanel: () =>
    set((state) => ({ isJobPanelOpen: !state.isJobPanelOpen })),

  toggleGridLines: () =>
    set((state) => ({ showGridLines: !state.showGridLines })),

  resetCamera: () =>
    set((state) => ({
      cameraTargetResetCounter: state.cameraTargetResetCounter + 1,
    })),

  showNotification: (msg) => {
    set({ notification: msg });
    setTimeout(() => {
      set((state) => (state.notification === msg ? { notification: null } : state));
    }, 3500);
  },
}));
