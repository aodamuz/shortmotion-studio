import { useStore } from "zustand";
import { createStore } from "zustand/vanilla";
import type { SceneMarker } from "@studio/types";
import { projectStore } from "./project-store";

export interface PlaybackStoreState {
  currentTime: number;
  isPlaying: boolean;
  loopEnabled: boolean;
  isMuted: boolean;
  activeSceneIndex: number;
  activeSceneLabel: string;
}

export function formatActiveSceneLabel(
  index: number,
  marker: SceneMarker | undefined
): string {
  if (!marker) return "";
  const num = String(index + 1).padStart(2, "0");
  return `${num}. ${marker.label}`;
}

const initialActiveSceneLabel = formatActiveSceneLabel(
  0,
  projectStore.getState().script.markers[0]
);

export const playbackStore = createStore<PlaybackStoreState>()(() => ({
  currentTime: 0,
  isPlaying: false,
  loopEnabled: false,
  isMuted: false,
  activeSceneIndex: 0,
  activeSceneLabel: initialActiveSceneLabel,
}));

export function usePlaybackStore<T>(
  selector: (state: PlaybackStoreState) => T
): T {
  return useStore(playbackStore, selector);
}
