import { useStore } from "zustand";
import { createStore } from "zustand/vanilla";
import {
  createBlankProjectScript,
  validateAndNormalizeProjectScript,
} from "@studio/core/presets";
import type {
  AssetCategory,
  AssetSource,
  AudioClip,
  BundledAssetEntry,
  InspectorFocus,
  MediaAsset,
  ProjectScript,
  SceneLayerType,
  SceneMarker,
  SidebarTab,
} from "@studio/types";

export interface MediaAssetSummary {
  id: string;
  name: string;
  fileName?: string;
  kind: MediaAsset["kind"];
  category: Exclude<AssetCategory, "all">;
  source: AssetSource;
  url: string;
  objectUrl?: string;
  relativePath?: string;
  mtimeMs?: number;
  duration?: number;
  uploaded: boolean;
}

export const PROCEDURAL_CORE_SUMMARY: MediaAssetSummary = {
  id: "procedural-core",
  name: "Gráficos 3D en Vivo",
  kind: "procedural",
  category: "procedural",
  source: "procedural",
  url: "",
  uploaded: false,
};

export function bundledEntriesToSummaries(
  entries: ReadonlyArray<BundledAssetEntry>
): MediaAssetSummary[] {
  return entries.map((entry) => ({
    id: entry.id,
    name: entry.name,
    fileName: entry.fileName,
    kind: entry.kind,
    category: entry.category,
    source: entry.source,
    url: entry.url,
    relativePath: entry.relativePath,
    mtimeMs: entry.mtimeMs,
    uploaded: false,
  }));
}

export function toMediaAssetSummaries(
  assets: Iterable<MediaAsset>
): MediaAssetSummary[] {
  const out: MediaAssetSummary[] = [];
  for (const asset of assets) {
    out.push({
      id: asset.id,
      name: asset.name,
      fileName: asset.fileName,
      kind: asset.kind,
      category: asset.category,
      source: asset.source,
      url: asset.url,
      objectUrl: asset.objectUrl,
      relativePath: asset.relativePath,
      mtimeMs: asset.mtimeMs,
      duration: asset.duration,
      uploaded: Boolean(asset.uploaded || asset.source === "uploaded"),
    });
  }
  return out;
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

export interface MediaPickerTarget {
  mode: "background" | "video" | "image" | "audio-clip";
  markerId?: string;
  clipId?: string;
}

export interface ProjectStoreState {
  isDemoLoaded: boolean;
  script: ProjectScript;
  selectedMarkerId: string;
  selectedAudioClipId: string | null;
  selectedLayer: SceneLayerType;
  inspectorFocus: InspectorFocus;
  sceneChannelCount: number;
  audioChannelCount: number;
  snapEnabled: boolean;
  snapGuideTime: number | null;
  mediaPickerTarget: MediaPickerTarget | null;
  sidebarTab: SidebarTab;
  activeAssetFilter: AssetCategory;
  assets: MediaAssetSummary[];
  assetsHydrated: boolean;
  mediaUploadStatus: MediaUploadStatusState | null;
  jsonModalOpen: boolean;
  exportMenuOpen: boolean;
  exportProgress: ExportProgressState;
  studioReady: boolean;
  audioDecodeVersion: number;

  hydrateInitialAssets: (entries: ReadonlyArray<BundledAssetEntry>) => void;
  setSidebarTab: (tab: SidebarTab) => void;
  setAssetFilter: (filter: AssetCategory) => void;
  setJsonModalOpen: (open: boolean) => void;
  setExportMenuOpen: (open: boolean) => void;
  setMediaUploadStatus: (status: MediaUploadStatusState | null) => void;
  setInspectorFocus: (focus: InspectorFocus) => void;
  setSelectedLayer: (layer: SceneLayerType) => void;
  setMediaPickerTarget: (target: MediaPickerTarget | null) => void;
  setSnapEnabled: (enabled: boolean) => void;
  setSnapGuideTime: (time: number | null) => void;
  addSceneChannel: () => void;
  addAudioChannel: () => void;
  bumpAudioDecodeVersion: () => void;
}

const initialScript = validateAndNormalizeProjectScript(
  createBlankProjectScript()
);

export const projectStore = createStore<ProjectStoreState>()((set, get) => ({
  isDemoLoaded: false,
  script: initialScript,
  selectedMarkerId: initialScript.markers[0].id,
  selectedAudioClipId: null,
  selectedLayer: "text",
  inspectorFocus: "text",
  sceneChannelCount: 1,
  audioChannelCount: 1,
  snapEnabled: true,
  snapGuideTime: null,
  mediaPickerTarget: null,
  sidebarTab: "scenes",
  activeAssetFilter: "all",
  assets: [PROCEDURAL_CORE_SUMMARY],
  assetsHydrated: false,
  mediaUploadStatus: null,
  jsonModalOpen: false,
  exportMenuOpen: false,
  exportProgress: {
    open: false,
    subtitle: "Rendering deterministic 1080×1920 frames...",
    frameCounter: "Frame 0 / 180",
    percent: 0,
    detail: "Encoding pipeline active. Studio editing is locked until completion.",
  },
  studioReady: false,
  audioDecodeVersion: 0,

  hydrateInitialAssets: (entries) => {
    if (get().assetsHydrated || entries.length === 0) return;
    set({
      assets: [PROCEDURAL_CORE_SUMMARY, ...bundledEntriesToSummaries(entries)],
    });
  },
  setSidebarTab: (sidebarTab) => set({ sidebarTab }),
  setAssetFilter: (activeAssetFilter) => set({ activeAssetFilter }),
  setJsonModalOpen: (jsonModalOpen) => set({ jsonModalOpen }),
  setExportMenuOpen: (exportMenuOpen) => set({ exportMenuOpen }),
  setMediaUploadStatus: (mediaUploadStatus) => set({ mediaUploadStatus }),
  setInspectorFocus: (inspectorFocus) => set({ inspectorFocus }),
  setSelectedLayer: (selectedLayer) =>
    set({ selectedLayer, inspectorFocus: selectedLayer }),
  setMediaPickerTarget: (mediaPickerTarget) => set({ mediaPickerTarget }),
  setSnapEnabled: (snapEnabled) => set({ snapEnabled }),
  setSnapGuideTime: (snapGuideTime) => set({ snapGuideTime }),
  addSceneChannel: () =>
    set((s) => ({ sceneChannelCount: s.sceneChannelCount + 1 })),
  addAudioChannel: () =>
    set((s) => ({ audioChannelCount: s.audioChannelCount + 1 })),
  bumpAudioDecodeVersion: () =>
    set((s) => ({ audioDecodeVersion: s.audioDecodeVersion + 1 })),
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

export function selectSelectedAudioClip(
  state: ProjectStoreState
): AudioClip | null {
  if (!state.selectedAudioClipId) return null;
  return (
    state.script.audioTracks.find((c) => c.id === state.selectedAudioClipId) ??
    null
  );
}
