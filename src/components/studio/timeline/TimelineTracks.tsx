import {
  type ChangeEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  memo,
  type MouseEvent as ReactMouseEvent,
  useEffect,
  useMemo,
  useRef,
} from "react";
import { clamp, computeRulerStep } from "@studio/core/math";
import {
  type PlaybackStoreState,
  usePlaybackStore,
} from "@studio/store/playback-store";
import {
  type ProjectStoreState,
  useProjectStore,
} from "@studio/store/project-store";
import { studioRuntime } from "@studio/studio-runtime";
import type { SceneMarker } from "@studio/types";

const TimelineRuler = memo(function TimelineRuler({
  duration,
}: {
  duration: number;
}) {
  const total = Math.max(1, duration);
  const ticks = useMemo(() => {
    const step = computeRulerStep(total);
    const list: number[] = [];
    for (let sec = 0; sec <= total; sec += step) {
      list.push(sec);
    }
    return list;
  }, [total]);

  return (
    <div className="h-7 border-b border-white/10 bg-studio-bar relative shrink-0">
      {ticks.map((sec: number) => (
        <div
          key={sec}
          className="absolute top-0 bottom-0 border-l border-white/15 pl-1 text-2xs font-mono tabular-nums text-slate-400 flex items-center pointer-events-none"
          style={{ left: `${(sec / total) * 100}%` }}
        >
          {sec}s
        </div>
      ))}
    </div>
  );
});

interface MarkerChipProps {
  marker: SceneMarker;
  index: number;
  totalDuration: number;
  isSelected: boolean;
  onStartDrag: (e: ReactMouseEvent<HTMLDivElement>, marker: SceneMarker) => void;
}

const TimelineMarkerChip = memo(function TimelineMarkerChip({
  marker,
  index,
  totalDuration,
  isSelected,
  onStartDrag,
}: MarkerChipProps) {
  const leftPct = (marker.startTime / totalDuration) * 100;
  const widthPct = Math.max(4, (marker.duration / totalDuration) * 100);

  return (
    <div
      data-marker-id={marker.id}
      role="button"
      tabIndex={0}
      aria-label={`Marker ${marker.label} at ${marker.startTime.toFixed(2)} seconds`}
      onMouseDown={(e: ReactMouseEvent<HTMLDivElement>) =>
        onStartDrag(e, marker)
      }
      onDoubleClick={() => studioRuntime.openSceneInspector(marker.id)}
      onKeyDown={(e: ReactKeyboardEvent<HTMLDivElement>) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          studioRuntime.selectMarker(marker.id, true);
        } else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
          e.preventDefault();
          const delta = e.key === "ArrowRight" ? 0.1 : -0.1;
          studioRuntime.previewMarkerStartTime(
            marker.id,
            marker.startTime + delta
          );
          studioRuntime.commitMarkerDrag();
        }
      }}
      className={`absolute top-1.5 bottom-1.5 rounded-md border px-2 flex flex-col justify-center overflow-hidden cursor-grab active:cursor-grabbing transition-shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-studio-accent ${
        isSelected
          ? "bg-studio-active border-white/60 z-20 shadow-lg"
          : "bg-studio-surface border-white/15 hover:border-white/35 z-10"
      }`}
      style={{
        left: `${leftPct}%`,
        width: `${Math.min(widthPct, 100 - leftPct)}%`,
      }}
    >
      <div
        className="h-1 w-full rounded-full mb-1 shrink-0"
        style={{ backgroundColor: marker.markerColor || "#FF4D2E" }}
      />
      <div className="flex items-center justify-between gap-1.5 text-xs-tight leading-none">
        <span className="font-semibold text-slate-100 truncate">
          {index + 1}. {marker.label}
        </span>
        <span className="font-mono tabular-nums text-slate-400 shrink-0">
          {marker.startTime.toFixed(2)}s
        </span>
      </div>
    </div>
  );
});

const TimelineMarkersTrack = memo(function TimelineMarkersTrack() {
  const markers = useProjectStore((s: ProjectStoreState) => s.script.markers);
  const duration = useProjectStore(
    (s: ProjectStoreState) => s.script.duration
  );
  const selectedMarkerId = useProjectStore(
    (s: ProjectStoreState) => s.selectedMarkerId
  );
  const trackRef = useRef<HTMLDivElement>(null);

  const total = Math.max(1, duration);

  const handleStartDrag = (
    ev: ReactMouseEvent<HTMLDivElement>,
    marker: SceneMarker
  ) => {
    ev.stopPropagation();
    studioRuntime.selectMarker(marker.id, false);

    const trackEl = trackRef.current;
    if (!trackEl) return;

    const startX = ev.clientX;
    const origStart = marker.startTime;
    const trackWidth = Math.max(1, trackEl.getBoundingClientRect().width);
    let dragRaf = 0;
    let pendingTime = origStart;

    const onMove = (moveEv: MouseEvent) => {
      const dx = moveEv.clientX - startX;
      const dt = (dx / trackWidth) * total;
      let newTime = Math.max(0, Math.round((origStart + dt) * 1000) / 1000);
      newTime = Math.min(newTime, Math.max(0, duration - 0.4));
      pendingTime = newTime;

      if (!dragRaf) {
        dragRaf = window.requestAnimationFrame(() => {
          dragRaf = 0;
          studioRuntime.previewMarkerStartTime(marker.id, pendingTime);
        });
      }
    };

    const onUp = () => {
      if (dragRaf) {
        window.cancelAnimationFrame(dragRaf);
        dragRaf = 0;
        studioRuntime.previewMarkerStartTime(marker.id, pendingTime);
      }
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      studioRuntime.commitMarkerDrag();
    };

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  return (
    <div
      ref={trackRef}
      className="h-14 border-b border-white/10 bg-studio-track relative shrink-0"
    >
      {markers.map((m: SceneMarker, idx: number) => (
        <TimelineMarkerChip
          key={m.id}
          marker={m}
          index={idx}
          totalDuration={total}
          isSelected={m.id === selectedMarkerId}
          onStartDrag={handleStartDrag}
        />
      ))}
    </div>
  );
});

const WaveformTrack = memo(function WaveformTrack() {
  const hasAudio = useProjectStore(
    (s: ProjectStoreState) => s.audioStatus.hasAudio
  );
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    studioRuntime.attachWaveformCanvas(canvasRef.current);
    const handleResize = () => studioRuntime.redrawWaveform();
    window.addEventListener("resize", handleResize);
    return () => {
      window.removeEventListener("resize", handleResize);
      studioRuntime.attachWaveformCanvas(null);
    };
  }, []);

  return (
    <div className="flex-1 min-h-0 bg-studio-bg relative flex items-center justify-center">
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full pointer-events-none"
      />
      {!hasAudio && (
        <div className="relative z-10 flex items-center gap-2 text-xs text-slate-500">
          <span>No audio loaded — silent timeline</span>
          <button
            type="button"
            onClick={() => studioRuntime.loadDemoBeat()}
            className="px-2.5 py-1 rounded bg-studio-elevated hover:bg-studio-hover text-slate-200 border border-white/10 transition-colors cursor-pointer"
          >
            Demo Beat
          </button>
          <button
            type="button"
            onClick={() => {
              studioRuntime.switchSidebarTab("media");
              audioInputRef.current?.click();
            }}
            className="px-2.5 py-1 rounded bg-studio-surface hover:bg-studio-elevated text-slate-300 border border-white/10 transition-colors cursor-pointer"
          >
            Load Audio
          </button>
          <input
            ref={audioInputRef}
            type="file"
            accept="audio/*,.mp3,.wav,.m4a,.ogg,.aac,.flac"
            className="hidden"
            onChange={(e: ChangeEvent<HTMLInputElement>) => {
              const file = e.target.files?.[0];
              if (file) {
                void studioRuntime.uploadAudioFile(file);
              }
              e.target.value = "";
            }}
          />
        </div>
      )}
    </div>
  );
});

const TimelinePlayhead = memo(function TimelinePlayhead() {
  const currentTime = usePlaybackStore(
    (s: PlaybackStoreState) => s.currentTime
  );
  const duration = useProjectStore(
    (s: ProjectStoreState) => s.script.duration
  );
  const pct = clamp((currentTime / Math.max(0.01, duration)) * 100, 0, 100);

  return (
    <div
      className="absolute top-0 bottom-0 w-px bg-studio-accent pointer-events-none z-30"
      style={{ left: `${pct}%` }}
    >
      <div className="w-3 h-3 bg-studio-accent -translate-x-1/2 rotate-45 -mt-1 rounded-px" />
    </div>
  );
});

export default function TimelineTracks() {
  const duration = useProjectStore(
    (s: ProjectStoreState) => s.script.duration
  );
  const areaRef = useRef<HTMLDivElement>(null);

  const handleAreaMouseDown = (ev: ReactMouseEvent<HTMLDivElement>) => {
    const target = ev.target as HTMLElement | null;
    if (target?.closest("[data-marker-id]") || target?.closest("button")) {
      return;
    }
    const area = areaRef.current;
    if (!area) return;

    const scrubFromClientX = (clientX: number) => {
      const rect = area.getBoundingClientRect();
      const ratio = clamp(
        (clientX - rect.left) / Math.max(1, rect.width),
        0,
        1
      );
      studioRuntime.scrubToRatio(ratio);
    };

    scrubFromClientX(ev.clientX);

    const onMove = (moveEv: MouseEvent) => {
      scrubFromClientX(moveEv.clientX);
    };
    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  return (
    <div
      ref={areaRef}
      onMouseDown={handleAreaMouseDown}
      className="relative flex-1 min-h-0 flex flex-col overflow-hidden cursor-ew-resize"
    >
      <TimelineRuler duration={duration} />
      <TimelineMarkersTrack />
      <WaveformTrack />
      <TimelinePlayhead />
    </div>
  );
}
