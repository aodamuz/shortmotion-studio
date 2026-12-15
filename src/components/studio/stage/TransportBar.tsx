import { memo, useEffect } from "react";
import {
  playbackStore,
  type PlaybackStoreState,
  usePlaybackStore,
} from "@studio/store/playback-store";
import {
  projectStore,
  type ProjectStoreState,
  useProjectStore,
} from "@studio/store/project-store";
import { formatTimecodeRange } from "@studio/store/studio-helpers";
import { studioRuntime } from "@studio/studio-runtime";

const LOOP_BASE_CLASS =
  "px-2.5 py-1 rounded text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ";
const LOOP_ON_CLASS = `${LOOP_BASE_CLASS}bg-studio-elevated text-studio-accent border-studio-accent/30`;
const LOOP_OFF_CLASS = `${LOOP_BASE_CLASS}bg-studio-surface text-slate-400 border-white/10`;

const TimecodeDisplay = memo(function TimecodeDisplay() {
  const duration = useProjectStore(
    (s: ProjectStoreState) => s.script.duration
  );
  const currentTime = usePlaybackStore(
    (s: PlaybackStoreState) => s.currentTime
  );

  return (
    <div className="font-mono text-xs sm:text-sm text-slate-100 tabular-nums tracking-tight whitespace-nowrap">
      {formatTimecodeRange(currentTime, duration)}
    </div>
  );
});

function isInteractiveElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  return Boolean(
    target.closest(
      "input, textarea, select, button, a, summary, [role='button'], [role='menuitem'], [role='dialog']"
    )
  );
}

export default function TransportBar() {
  const isPlaying = usePlaybackStore((s: PlaybackStoreState) => s.isPlaying);
  const loopEnabled = usePlaybackStore(
    (s: PlaybackStoreState) => s.loopEnabled
  );

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const { jsonModalOpen, exportProgress } = projectStore.getState();
      if (jsonModalOpen || exportProgress.open) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (isInteractiveElement(e.target)) return;

      if (e.code === "Space") {
        e.preventDefault();
        studioRuntime.togglePlay();
      } else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        const step = e.shiftKey ? 1 : 0.25;
        const delta = e.key === "ArrowRight" ? step : -step;
        const nextTime = playbackStore.getState().currentTime + delta;
        if (playbackStore.getState().isPlaying) {
          studioRuntime.pause();
        }
        studioRuntime.renderAtTime(nextTime);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  return (
    <div className="mt-2 sm:mt-3 px-2.5 sm:px-4 py-1.5 sm:py-2 rounded-lg bg-studio-panel border border-white/10 flex items-center justify-center flex-wrap sm:flex-nowrap gap-2 sm:gap-4 shrink-0 max-w-full">
      <button
        type="button"
        aria-label="Jump to start"
        title="Jump to start"
        onClick={() => studioRuntime.jumpToStart()}
        className="p-1.5 rounded hover:bg-white/10 text-slate-300 hover:text-white transition-colors cursor-pointer"
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden="true"
        >
          <path d="M6 6h2v12H6zm3.5 6l8.5 6V6z" />
        </svg>
      </button>

      <button
        type="button"
        aria-label={isPlaying ? "Pause preview" : "Play preview"}
        onClick={() => studioRuntime.togglePlay()}
        className="px-4 py-1.5 rounded-md bg-studio-elevated hover:bg-studio-hover text-white text-xs font-semibold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        {isPlaying ? (
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="currentColor"
            aria-hidden="true"
          >
            <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" />
          </svg>
        ) : (
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="currentColor"
            aria-hidden="true"
          >
            <path d="M8 5v14l11-7z" />
          </svg>
        )}
        <span>{isPlaying ? "Pause" : "Play"}</span>
      </button>

      <TimecodeDisplay />

      <button
        type="button"
        aria-pressed={loopEnabled}
        onClick={() => studioRuntime.toggleLoop()}
        className={loopEnabled ? LOOP_ON_CLASS : LOOP_OFF_CLASS}
      >
        {loopEnabled ? "Loop On" : "Loop Off"}
      </button>
    </div>
  );
}
