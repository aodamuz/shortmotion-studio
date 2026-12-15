import { useStore } from "zustand";
import { createStore } from "zustand/vanilla";
import {
  createApparelPromoProjectScript,
  validateAndNormalizeProjectScript,
} from "@studio/core/presets";
import type {
  AssetCategory,
  PresetId,
  ProjectScript,
  SceneMarker,
  SidebarTab,
} from "@studio/types";
import {
  PROCEDURAL_CORE_SUMMARY,
  type MediaAssetSummary,
} from "./studio-helpers";

export interface AudioStatusState {
  text: string;
  hasAudio: boolean;
}

export interface MediaUploadStatusState {
  message: string;
  isError: boolean;
}

export interface ExportProgressState {
  open: boolean;
  subtitle: string;
  frameCounter: string;
  percent: number;
  detail: string;
}

export interface ProjectStoreState {
  activePreset: PresetId;
  script: ProjectScript;
  selectedMarkerId: string;
  sidebarTab: SidebarTab;
  activeAssetFilter: AssetCategory;
  assets: MediaAssetSummary[];
  assetsHydrated: boolean;
  audioStatus: AudioStatusState;
  mediaUploadStatus: MediaUploadStatusState | null;
  jsonModalOpen: boolean;
  exportMenuOpen: boolean;
  exportModeLabel: string;
  exportProgress: ExportProgressState;
  studioReady: boolean;

  setSidebarTab: (tab: SidebarTab) => void;
  setAssetFilter: (filter: AssetCategory) => void;
  setJsonModalOpen: (open: boolean) => void;
  setExportMenuOpen: (open: boolean) => void;
  setMediaUploadStatus: (status: MediaUploadStatusState | null) => void;
}

const initialScript = validateAndNormalizeProjectScript(
  createApparelPromoProjectScript()
);

export const projectStore = createStore<ProjectStoreState>()((set) => ({
  activePreset: "apparel",
  script: initialScript,
  selectedMarkerId: initialScript.markers[0].id,
  sidebarTab: "markers",
  activeAssetFilter: "all",
  assets: [PROCEDURAL_CORE_SUMMARY],
  assetsHydrated: false,
  audioStatus: {
    text: "Loading audio track...",
    hasAudio: false,
  },
  mediaUploadStatus: null,
  jsonModalOpen: false,
  exportMenuOpen: false,
  exportModeLabel: "WebM Offline",
  exportProgress: {
    open: false,
    subtitle: "Rendering deterministic 1080×1920 frames...",
    frameCounter: "Frame 0 / 360",
    percent: 0,
    detail: "Encoding pipeline active. Studio editing is locked until completion.",
  },
  studioReady: false,

  setSidebarTab: (sidebarTab) => set({ sidebarTab }),
  setAssetFilter: (activeAssetFilter) => set({ activeAssetFilter }),
  setJsonModalOpen: (jsonModalOpen) => set({ jsonModalOpen }),
  setExportMenuOpen: (exportMenuOpen) => set({ exportMenuOpen }),
  setMediaUploadStatus: (mediaUploadStatus) => set({ mediaUploadStatus }),
}));

export function useProjectStore<T>(
  selector: (state: ProjectStoreState) => T
): T {
  return useStore(projectStore, selector);
}

export function selectSelectedMarker(state: ProjectStoreState): SceneMarker {
  return (
    state.script.markers.find((m) => m.id === state.selectedMarkerId) ??
    state.script.markers[0]
  );
}
