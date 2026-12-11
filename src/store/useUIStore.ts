import { create } from 'zustand';
import type { GuideView } from '../data/guide';
import { BuildingCategory, BuildingType, JobType, RoadType } from '../types/game.types';

export type RoadBrush = RoadType | 'erase' | null;

interface UIState {
  activeBuildCategory: BuildingCategory | null;
  selectedBuildType: BuildingType | null;
  roadBrush: RoadBrush;
  buildRotation: number; // 0 or 90
  hoveredGridCell: [number, number] | null;
  selectedBuildingId: string | null;
  /** Remembered when drilling from a building into a villager, so Back returns there. */
  previousBuildingId: string | null;
  /** Remembered when drilling from the villager roster into a villager, so Back returns there. */
  returnToJobPanel: boolean;
  selectedNatureId: string | null;
  selectedVillagerId: string | null;
  selectedEnemyId: string | null;
  isSettingRallyPoint: boolean;
  rallySlot: 'A' | 'B';
  isJobPanelOpen: boolean;
  isBuildingsPanelOpen: boolean;
  isVoicesOpen: boolean;
  isChronicleOpen: boolean;
  isBuildOpen: boolean;
  isQuestOpen: boolean;
  screen: 'title' | 'slots' | 'game';
  /** The in-game menu; the game is paused while it is open. */
  menu: 'pause' | 'settings' | null;
  showGridLines: boolean;
  /** Low-power mobile rendering mode (disables dynamic shadows & caps DPR at 1). */
  batterySaver: boolean;
  /** Collapses top-left quest tracker card into a tiny corner pill (handy on phones). */
  questTrackerCollapsed: boolean;
  cameraTargetResetCounter: number;
  notifications: Notification[];
  /** The new-player walkthrough: on or off, and where it has got to. */
  guideEnabled: boolean;
  guide: GuideView | null;
  acknowledgedQuest: string | null;
  /** The job whose list of candidates is open in a building panel. */
  pickingJob: JobType | null;
  /** Which equipment slot tray is open in the villager inspector. */
  activeEquipSlot: 'hand' | 'body' | null;
  setGuideEnabled: (enabled: boolean) => void;
  setGuide: (guide: GuideView | null) => void;
  acknowledgeQuest: (questId: string) => void;
  setPickingJob: (job: JobType | null) => void;
  setActiveEquipSlot: (slot: 'hand' | 'body' | null) => void;

  setActiveBuildCategory: (cat: BuildingCategory | null) => void;
  selectBuildType: (type: BuildingType | null) => void;
  setRoadBrush: (brush: RoadBrush) => void;
  /** Turns the building being placed; defaults to a quarter turn clockwise. */
  rotateBuildPreview: (degrees?: number) => void;
  /** Where the building will go once confirmed. */
  pinnedCell: [number, number] | null;
  /** End point for straight-line wall building (PC drag or mobile 2-tap). */
  wallEndCell: [number, number] | null;
  setHoveredGridCell: (cell: [number, number] | null) => void;
  selectBuilding: (id: string | null) => void;
  selectNature: (id: string | null) => void;
  selectVillager: (id: string | null) => void;
  selectEnemy: (id: string | null) => void;
  setSettingRallyPoint: (active: boolean, slot?: 'A' | 'B') => void;
  toggleJobPanel: () => void;
  toggleBuildingsPanel: () => void;
  toggleVoices: () => void;
  toggleChronicle: () => void;
  toggleBuild: () => void;
  toggleQuests: () => void;
  setScreen: (screen: UIState['screen']) => void;
  setMenu: (menu: UIState['menu']) => void;
  toggleGridLines: () => void;
  setBatterySaver: (enabled: boolean) => void;
  toggleQuestTracker: () => void;
  resetCamera: () => void;
  /** Pops the topmost active overlay/mode (placement, brush, rally, or drawer). Returns true if closed something. */
  closeTopOverlay: () => boolean;
  showNotification: (msg: string) => void;
  dismissNotification: (id: number) => void;
}

export interface Notification {
  id: number;
  message: string;
  danger: boolean;
}

const GUIDE_KEY = 'village-survival-guide';
const BATTERY_SAVER_KEY = 'village-survival-battery-saver';
const QUEST_COLLAPSED_KEY = 'village-survival-quest-collapsed';

const loadGuideEnabled = (): boolean => {
  try {
    return localStorage.getItem(GUIDE_KEY) !== 'off';
  } catch {
    return true;
  }
};

const loadBatterySaver = (): boolean => {
  try {
    return localStorage.getItem(BATTERY_SAVER_KEY) === 'on';
  } catch {
    return false;
  }
};

const loadQuestCollapsed = (): boolean => {
  try {
    return localStorage.getItem(QUEST_COLLAPSED_KEY) === 'on';
  } catch {
    return false;
  }
};

const MAX_NOTIFICATIONS = 4;
/** Messages starting with these report a threat or a loss. */
const DANGER_PREFIXES = ['🎺', '🏴', '👑', '⚠️', '💀', '💥', '🐺'];
let notificationId = 0;

/** Shared reset object so opening any drawer/selection always closes every other drawer (including Chronicle). */
const CLOSED_DRAWERS = {
  isBuildOpen: false,
  isQuestOpen: false,
  isJobPanelOpen: false,
  isBuildingsPanelOpen: false,
  isVoicesOpen: false,
  isChronicleOpen: false,
} as const;

export const useUIStore = create<UIState>((set, get) => ({
  activeBuildCategory: 'housing',
  selectedBuildType: null,
  roadBrush: null,
  buildRotation: 0,
  hoveredGridCell: null,
  selectedBuildingId: null,
  previousBuildingId: null,
  returnToJobPanel: false,
  selectedNatureId: null,
  selectedVillagerId: null,
  selectedEnemyId: null,
  isSettingRallyPoint: false,
  rallySlot: 'A',
  isJobPanelOpen: false,
  isBuildingsPanelOpen: false,
  isVoicesOpen: false,
  isChronicleOpen: false,
  isBuildOpen: false,
  isQuestOpen: false,
  guideEnabled: loadGuideEnabled(),
  guide: null,
  acknowledgedQuest: null,
  pickingJob: null,
  activeEquipSlot: null,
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
  setActiveEquipSlot: (slot) => set({ activeEquipSlot: slot }),
  toggleQuests: () =>
    set((state) =>
      state.isQuestOpen
        ? { isQuestOpen: false }
        : {
          ...CLOSED_DRAWERS,
          isQuestOpen: true,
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
      ...CLOSED_DRAWERS,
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
  batterySaver: loadBatterySaver(),
  questTrackerCollapsed: loadQuestCollapsed(),
  cameraTargetResetCounter: 0,
  notifications: [],

  setActiveBuildCategory: (cat) =>
    set({ activeBuildCategory: cat }),

  selectBuildType: (type) =>
    set({
      selectedBuildType: type,
      roadBrush: null,
      pinnedCell: null,
      wallEndCell: null,
      isSettingRallyPoint: false,
      selectedBuildingId: null,
      selectedNatureId: null,
      selectedVillagerId: null,
      selectedEnemyId: null,
    }),

  setRoadBrush: (brush) =>
    set({
      roadBrush: brush,
      selectedBuildType: null,
      pinnedCell: null,
      wallEndCell: null,
      isSettingRallyPoint: false,
      selectedBuildingId: null,
      selectedNatureId: null,
      selectedVillagerId: null,
      selectedEnemyId: null,
      ...(brush ? CLOSED_DRAWERS : {}),
    }),

  pinnedCell: null,
  wallEndCell: null,

  rotateBuildPreview: (degrees = 90) =>
    set((state) => ({
      buildRotation: (state.buildRotation + degrees + 360) % 360,
    })),

  setHoveredGridCell: (cell) => set({ hoveredGridCell: cell }),

  selectBuilding: (id) =>
    set({
      selectedBuildingId: id,
      previousBuildingId: null,
      returnToJobPanel: false,
      selectedNatureId: null,
      selectedVillagerId: null,
      selectedEnemyId: null,
      selectedBuildType: null,
      isSettingRallyPoint: false,
      ...(id ? CLOSED_DRAWERS : {}),
    }),

  selectNature: (id) =>
    set({
      selectedNatureId: id,
      selectedBuildingId: null,
      previousBuildingId: null,
      returnToJobPanel: false,
      selectedVillagerId: null,
      selectedEnemyId: null,
      selectedBuildType: null,
      isSettingRallyPoint: false,
      ...(id ? CLOSED_DRAWERS : {}),
    }),

  selectVillager: (id) =>
    set((state) => ({
      selectedVillagerId: id,
      previousBuildingId: id ? state.selectedBuildingId : null,
      returnToJobPanel: id ? state.isJobPanelOpen : false,
      selectedBuildingId: null,
      selectedNatureId: null,
      selectedEnemyId: null,
      selectedBuildType: null,
      isSettingRallyPoint: false,
      ...(id ? CLOSED_DRAWERS : {}),
    })),

  selectEnemy: (id) =>
    set({
      selectedEnemyId: id,
      selectedBuildingId: null,
      previousBuildingId: null,
      returnToJobPanel: false,
      selectedNatureId: null,
      selectedVillagerId: null,
      selectedBuildType: null,
      isSettingRallyPoint: false,
      ...(id ? CLOSED_DRAWERS : {}),
    }),

  setSettingRallyPoint: (active, slot = 'A') =>
    set({
      isSettingRallyPoint: active,
      rallySlot: slot,
      selectedBuildType: null,
    }),

  // Only one of the job panel, build menu and inspector is open at a time
  toggleJobPanel: () =>
    set((state) =>
      state.isJobPanelOpen
        ? { isJobPanelOpen: false }
        : {
          ...CLOSED_DRAWERS,
          isJobPanelOpen: true,
          selectedBuildType: null,
          selectedBuildingId: null,
          previousBuildingId: null,
          returnToJobPanel: false,
          selectedNatureId: null,
          selectedVillagerId: null,
          selectedEnemyId: null,
        }
    ),

  toggleBuildingsPanel: () =>
    set((state) =>
      state.isBuildingsPanelOpen
        ? { isBuildingsPanelOpen: false }
        : {
          ...CLOSED_DRAWERS,
          isBuildingsPanelOpen: true,
          selectedBuildType: null,
          selectedBuildingId: null,
          previousBuildingId: null,
          returnToJobPanel: false,
          selectedNatureId: null,
          selectedVillagerId: null,
          selectedEnemyId: null,
        }
    ),

  toggleVoices: () =>
    set((state) =>
      state.isVoicesOpen
        ? { isVoicesOpen: false }
        : {
          ...CLOSED_DRAWERS,
          isVoicesOpen: true,
          selectedBuildType: null,
          selectedBuildingId: null,
          previousBuildingId: null,
          returnToJobPanel: false,
          selectedNatureId: null,
          selectedVillagerId: null,
          selectedEnemyId: null,
        }
    ),

  toggleChronicle: () =>
    set((state) =>
      state.isChronicleOpen
        ? { isChronicleOpen: false }
        : {
          ...CLOSED_DRAWERS,
          isChronicleOpen: true,
          selectedBuildType: null,
          selectedBuildingId: null,
          previousBuildingId: null,
          returnToJobPanel: false,
          selectedNatureId: null,
          selectedVillagerId: null,
          selectedEnemyId: null,
        }
    ),

  // Closing the build menu also drops whatever was being placed
  toggleBuild: () =>
    set((state) =>
      state.isBuildOpen
        ? { isBuildOpen: false, selectedBuildType: null }
        : {
          ...CLOSED_DRAWERS,
          isBuildOpen: true,
          selectedBuildingId: null,
          selectedNatureId: null,
          selectedVillagerId: null,
          selectedEnemyId: null,
        }
    ),

  toggleGridLines: () =>
    set((state) => ({ showGridLines: !state.showGridLines })),

  setBatterySaver: (enabled) => {
    try {
      localStorage.setItem(BATTERY_SAVER_KEY, enabled ? 'on' : 'off');
    } catch {
      // Session-only fallback
    }
    set({ batterySaver: enabled });
  },

  toggleQuestTracker: () =>
    set((state) => {
      const next = !state.questTrackerCollapsed;
      try {
        localStorage.setItem(QUEST_COLLAPSED_KEY, next ? 'on' : 'off');
      } catch {
        // Session-only fallback
      }
      return { questTrackerCollapsed: next };
    }),

  resetCamera: () =>
    set((state) => ({
      cameraTargetResetCounter: state.cameraTargetResetCounter + 1,
    })),

  closeTopOverlay: () => {
    const s = get();
    if (s.selectedBuildType || s.roadBrush || s.isSettingRallyPoint) {
      set({
        selectedBuildType: null,
        pinnedCell: null,
        roadBrush: null,
        isSettingRallyPoint: false,
      });
      return true;
    }
    if (
      s.isBuildOpen ||
      s.isQuestOpen ||
      s.isJobPanelOpen ||
      s.isBuildingsPanelOpen ||
      s.isVoicesOpen ||
      s.isChronicleOpen ||
      s.selectedBuildingId ||
      s.selectedVillagerId ||
      s.selectedNatureId ||
      s.selectedEnemyId
    ) {
      set({
        ...CLOSED_DRAWERS,
        selectedBuildingId: null,
        previousBuildingId: null,
        returnToJobPanel: false,
        selectedVillagerId: null,
        selectedNatureId: null,
        selectedEnemyId: null,
      });
      return true;
    }
    return false;
  },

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
