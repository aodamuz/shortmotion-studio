import { memo } from "react";
import {
  type PlaybackStoreState,
  usePlaybackStore,
} from "@studio/store/playback-store";
import {
  type ProjectStoreState,
  useProjectStore,
} from "@studio/store/project-store";
import { studioRuntime } from "@studio/studio-runtime";

const AudioSpectrumMeters = memo(function AudioSpectrumMeters() {
  const bassPct = usePlaybackStore((s: PlaybackStoreState) => s.bassPct);
  const midPct = usePlaybackStore((s: PlaybackStoreState) => s.midPct);
  const highPct = usePlaybackStore((s: PlaybackStoreState) => s.highPct);

  return (
    <div
      className="hidden sm:flex items-center gap-2 font-mono text-2xs"
      aria-label="Audio reactive spectrum bands"
    >
      <span className="text-slate-400">BASS</span>
      <span className="w-10 h-1.5 bg-studio-bg rounded-full overflow-hidden border border-white/10">
        <span
          className="block h-full bg-studio-accent transition-none"
          style={{ width: `${bassPct}%` }}
        />
      </span>
      <span className="text-slate-400">MID</span>
      <span className="w-10 h-1.5 bg-studio-bg rounded-full overflow-hidden border border-white/10">
        <span
          className="block h-full bg-sky-400 transition-none"
          style={{ width: `${midPct}%` }}
        />
      </span>
      <span className="text-slate-400">HIGH</span>
      <span className="w-10 h-1.5 bg-studio-bg rounded-full overflow-hidden border border-white/10">
        <span
          className="block h-full bg-amber-400 transition-none"
          style={{ width: `${highPct}%` }}
        />
      </span>
    </div>
  );
});

const MuteButton = memo(function MuteButton() {
  const isMuted = usePlaybackStore((s: PlaybackStoreState) => s.isMuted);
  return (
    <button
      type="button"
      aria-pressed={isMuted}
      onClick={() => studioRuntime.toggleMute()}
      className="px-2 py-0.5 rounded bg-studio-surface hover:bg-studio-elevated text-slate-200 border border-white/10 text-2xs font-medium cursor-pointer"
    >
      {isMuted ? "Muted" : "Audio On"}
    </button>
  );
});

export default function TimelineHeaderControls() {
  const duration = useProjectStore(
    (s: ProjectStoreState) => s.script.duration
  );

  return (
    <div className="flex items-center gap-4 shrink-0">
      <AudioSpectrumMeters />
      <MuteButton />
      <div className="font-mono tabular-nums text-slate-400">
        Total {duration.toFixed(3)}s
      </div>
    </div>
  );
}
