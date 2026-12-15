import { useStore } from "zustand";
import { createStore } from "zustand/vanilla";

import { projectStore } from "./project-store";
import { formatActiveSceneLabel } from "./studio-helpers";

export interface PlaybackStoreState {
  currentTime: number;
  isPlaying: boolean;
  loopEnabled: boolean;
  isMuted: boolean;
  activeSceneIndex: number;
  activeSceneLabel: string;
  bassPct: number;
  midPct: number;
  highPct: number;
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
  bassPct: 0,
  midPct: 0,
  highPct: 0,
}));

export function usePlaybackStore<T>(
  selector: (state: PlaybackStoreState) => T
): T {
  return useStore(playbackStore, selector);
}
