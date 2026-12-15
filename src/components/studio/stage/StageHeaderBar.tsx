import { memo } from "react";
import { getStageDimensions } from "@studio/core/math";
import {
  type PlaybackStoreState,
  usePlaybackStore,
} from "@studio/store/playback-store";
import {
  type ProjectStoreState,
  useProjectStore,
} from "@studio/store/project-store";
import { studioRuntime } from "@studio/studio-runtime";

const ASPECT_BASE_CLASS =
  "px-2.5 py-1 text-xs-tight font-semibold rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ";
const ASPECT_ACTIVE_CLASS = `${ASPECT_BASE_CLASS}bg-studio-elevated text-white`;
const ASPECT_IDLE_CLASS = `${ASPECT_BASE_CLASS}text-slate-400 hover:text-white`;

const ActiveSceneIndicator = memo(function ActiveSceneIndicator() {
  const activeSceneLabel = usePlaybackStore(
    (s: PlaybackStoreState) => s.activeSceneLabel
  );
  return (
    <span className="font-medium text-slate-200 truncate">
      {activeSceneLabel}
    </span>
  );
});

const StageErrorBanner = memo(function StageErrorBanner() {
  const status = useProjectStore((s: ProjectStoreState) => s.mediaUploadStatus);
  const setStatus = useProjectStore(
    (s: ProjectStoreState) => s.setMediaUploadStatus
  );

  if (!status?.isError) return null;

  return (
    <div
      role="alert"
      className="w-full px-2.5 py-1 mb-1.5 rounded-md bg-rose-950/80 border border-rose-500/40 text-rose-200 text-xs-tight flex items-center justify-between gap-2 shrink-0"
    >
      <span className="truncate">{status.message}</span>
      <button
        type="button"
        aria-label="Dismiss error"
        onClick={() => setStatus(null)}
        className="text-rose-300 hover:text-white font-semibold px-1 cursor-pointer shrink-0"
      >
        ×
      </button>
    </div>
  );
});

export default function StageHeaderBar() {
  const aspectRatio = useProjectStore(
    (s: ProjectStoreState) => s.script.aspectRatio
  );
  const duration = useProjectStore(
    (s: ProjectStoreState) => s.script.duration
  );
  const dims = getStageDimensions(aspectRatio);
  const isWide = dims.aspectRatio === "16:9";

  return (
    <div className="w-full flex flex-col shrink-0">
      <div className="w-full flex items-center justify-between gap-3 px-2 pb-2 text-xs text-slate-400 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <ActiveSceneIndicator />
          <span aria-hidden="true" className="text-slate-600">
            ·
          </span>
          <span className="font-mono text-slate-400 whitespace-nowrap tabular-nums">
            {dims.label}
          </span>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div
            role="group"
            aria-label="Video aspect ratio"
            className="flex items-center gap-1 p-0.5 bg-studio-panel border border-white/10 rounded-md"
          >
            <button
              type="button"
              aria-pressed={!isWide}
              onClick={() => studioRuntime.setAspectRatio("9:16")}
              className={!isWide ? ASPECT_ACTIVE_CLASS : ASPECT_IDLE_CLASS}
            >
              9:16
            </button>
            <button
              type="button"
              aria-pressed={isWide}
              onClick={() => studioRuntime.setAspectRatio("16:9")}
              className={isWide ? ASPECT_ACTIVE_CLASS : ASPECT_IDLE_CLASS}
            >
              16:9
            </button>
          </div>

          <div className="text-xs text-slate-400 whitespace-nowrap tabular-nums hidden sm:block">
            {duration.toFixed(2)}s Master
          </div>
        </div>
      </div>

      <StageErrorBanner />
    </div>
  );
}
