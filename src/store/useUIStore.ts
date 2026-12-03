import { create } from 'zustand';
import type { GuideView } from '../data/guide';
import { BuildingCategory, BuildingType, JobType } from '../types/game.types';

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
  isBuildOpen: boolean;
  isQuestOpen: boolean;
  screen: 'title' | 'slots' | 'game';
  /** The in-game menu; the game is paused while it is open. */
  menu: 'pause' | 'settings' | null;
  showGridLines: boolean;
  cameraTargetResetCounter: number;
  notifications: Notification[];
  /** The new-player walkthrough: on or off, and where it has got to. */
  guideEnabled: boolean;
  guide: GuideView | null;
  acknowledgedQuest: string | null;
  /** The job whose list of candidates is open in a building panel. */
  pickingJob: JobType | null;
  setGuideEnabled: (enabled: boolean) => void;
  setGuide: (guide: GuideView | null) => void;
  acknowledgeQuest: (questId: string) => void;
  setPickingJob: (job: JobType | null) => void;

  setActiveBuildCategory: (cat: BuildingCategory | null) => void;
  selectBuildType: (type: BuildingType | null) => void;
  /** Turns the building being placed; defaults to a quarter turn clockwise. */
  rotateBuildPreview: (degrees?: number) => void;
  /** Where the building will go once confirmed. */
  pinnedCell: [number, number] | null;
  setHoveredGridCell: (cell: [number, number] | null) => void;
  selectBuilding: (id: string | null) => void;
  selectNature: (id: string | null) => void;
  selectVillager: (id: string | null) => void;
  selectEnemy: (id: string | null) => void;
  setSettingRallyPoint: (active: boolean) => void;
  toggleJobPanel: () => void;
  toggleBuild: () => void;
  toggleQuests: () => void;
  setScreen: (screen: UIState['screen']) => void;
  setMenu: (menu: UIState['menu']) => void;
  toggleGridLines: () => void;
  resetCamera: () => void;
  showNotification: (msg: string) => void;
  dismissNotification: (id: number) => void;
}

export interface Notification {
  id: number;
  message: string;
  danger: boolean;
}

const GUIDE_KEY = 'village-survival-guide';

const loadGuideEnabled = (): boolean => {
  try {
    return localStorage.getItem(GUIDE_KEY) !== 'off';
  } catch {
    return true;
  }
};

const MAX_NOTIFICATIONS = 4;
/** Messages starting with these report a threat or a loss. */
const DANGER_PREFIXES = ['🎺', '🏴', '👑', '⚠️', '💀', '💥', '🐺'];
let notificationId = 0;

export const useUIStore = create<UIState>((set, get) => ({
  activeBuildCategory: 'housing',
  selectedBuildType: null,
  buildRotation: 0,
  hoveredGridCell: null,
  selectedBuildingId: null,
  selectedNatureId: null,
  selectedVillagerId: null,
  selectedEnemyId: null,
  isSettingRallyPoint: false,
  isJobPanelOpen: false,
  isBuildOpen: false,
  isQuestOpen: false,
  guideEnabled: loadGuideEnabled(),
  guide: null,
  acknowledgedQuest: null,
  pickingJob: null,
  setGuideEnabled: (enabled) => {
    try {
      localStorage.setItem(GUIDE_KEY, enabled ? 'on' : 'off');
    } catch {
      // The choice still holds for this session
    }
    set({ guideEnabled: enabled });
  },
  setGuide: (guide) => set({ guide }),
  acknowledgeQuest: (questId) => set({ acknowledgedQuest: questId }),
  setPickingJob: (job) => set({ pickingJob: job }),
  toggleQuests: () =>
    set((state) =>
      state.isQuestOpen
        ? { isQuestOpen: false }
        : {
            isQuestOpen: true,
            isBuildOpen: false,
            isJobPanelOpen: false,
            selectedBuildType: null,
            selectedBuildingId: null,
            selectedNatureId: null,
            selectedVillagerId: null,
            selectedEnemyId: null,
          }
    ),
  screen: 'title',
  menu: null,
  setScreen: (screen) =>
    set({
      screen,
      menu: null,
      isBuildOpen: false,
      isQuestOpen: false,
      isJobPanelOpen: false,
      selectedBuildType: null,
      pinnedCell: null,
      selectedBuildingId: null,
      selectedNatureId: null,
      selectedVillagerId: null,
      selectedEnemyId: null,
      isSettingRallyPoint: false,
      notifications: [],
      guide: null,
      acknowledgedQuest: null,
      pickingJob: null,
    }),
  setMenu: (menu) => set({ menu }),
  showGridLines: true,
  cameraTargetResetCounter: 0,
  notifications: [],

  setActiveBuildCategory: (cat) =>
    set({ activeBuildCategory: cat }),

  selectBuildType: (type) =>
    set({
      selectedBuildType: type,
      pinnedCell: null,
      isSettingRallyPoint: false,
      selectedBuildingId: null,
      selectedNatureId: null,
      selectedVillagerId: null,
      selectedEnemyId: null,
    }),

  pinnedCell: null,

  rotateBuildPreview: (degrees = 90) =>
    set((state) => ({
      buildRotation: (state.buildRotation + degrees + 360) % 360,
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
      ...(id ? { isBuildOpen: false, isQuestOpen: false } : {}),
    }),

  selectNature: (id) =>
    set({
      selectedNatureId: id,
      selectedBuildingId: null,
      selectedVillagerId: null,
      selectedEnemyId: null,
      selectedBuildType: null,
      isSettingRallyPoint: false,
      ...(id ? { isBuildOpen: false, isQuestOpen: false } : {}),
    }),

  selectVillager: (id) =>
    set({
      selectedVillagerId: id,
      selectedBuildingId: null,
      selectedNatureId: null,
      selectedEnemyId: null,
      selectedBuildType: null,
      isSettingRallyPoint: false,
      ...(id ? { isBuildOpen: false, isQuestOpen: false } : {}),
    }),

  selectEnemy: (id) =>
    set({
      selectedEnemyId: id,
      selectedBuildingId: null,
      selectedNatureId: null,
      selectedVillagerId: null,
      selectedBuildType: null,
      isSettingRallyPoint: false,
      ...(id ? { isBuildOpen: false, isQuestOpen: false } : {}),
    }),

  setSettingRallyPoint: (active) =>
    set({
      isSettingRallyPoint: active,
      selectedBuildType: null,
    }),

  // Only one of the job panel, build menu and inspector is open at a time
  toggleJobPanel: () =>
    set((state) =>
      state.isJobPanelOpen
        ? { isJobPanelOpen: false }
        : {
            isJobPanelOpen: true,
            isBuildOpen: false,
            isQuestOpen: false,
            selectedBuildType: null,
          }
    ),

  // Closing the build menu also drops whatever was being placed
  toggleBuild: () =>
    set((state) =>
      state.isBuildOpen
        ? { isBuildOpen: false, selectedBuildType: null }
        : {
            isBuildOpen: true,
            isQuestOpen: false,
            isJobPanelOpen: false,
            selectedBuildingId: null,
            selectedNatureId: null,
            selectedVillagerId: null,
            selectedEnemyId: null,
          }
    ),

  toggleGridLines: () =>
    set((state) => ({ showGridLines: !state.showGridLines })),

  resetCamera: () =>
    set((state) => ({
      cameraTargetResetCounter: state.cameraTargetResetCounter + 1,
    })),

  showNotification: (message) => {
    const id = ++notificationId;
    const danger = DANGER_PREFIXES.some((prefix) => message.startsWith(prefix));
    set((state) => ({
      // A repeated message moves to the bottom instead of stacking twice
      notifications: [
        ...state.notifications.filter((n) => n.message !== message),
        { id, message, danger },
      ].slice(-MAX_NOTIFICATIONS),
    }));
    setTimeout(() => get().dismissNotification(id), danger ? 9000 : 3500);
  },

  dismissNotification: (id) =>
    set((state) => ({ notifications: state.notifications.filter((n) => n.id !== id) })),
}));
