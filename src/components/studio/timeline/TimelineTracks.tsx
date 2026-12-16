import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  type MouseEvent as ReactMouseEvent,
} from "react";
import { clamp } from "@studio/core/math";
import { usePlaybackStore } from "@studio/store/playback-store";
import { useProjectStore } from "@studio/store/project-store";
import { studioRuntime } from "@studio/studio-runtime";
import type { AudioClip, SceneMarker } from "@studio/types";
import TimelineRuler, {
  TIMELINE_GUTTER_PX,
  TIMELINE_RIGHT_GUTTER_PX,
} from "./TimelineRuler";

const LANE_HEIGHT_PX = 42;

type ClipDragKind = "scene" | "audio";
type ClipDragMode = "move" | "resize-left" | "resize-right";

interface DraggableClip {
  id: string;
  startTime: number;
  duration: number;
  trackIndex: number;
}

type StartClipDragFn = (
  ev: ReactMouseEvent<HTMLDivElement>,
  kind: ClipDragKind,
  clip: DraggableClip,
  mode: ClipDragMode
) => void;

const SceneClipItem = memo(function SceneClipItem({
  marker,
  index,
  totalDuration,
  isSelected,
  hasVideoLoop,
  loopRatioPct,
  onStartDrag,
}: {
  marker: SceneMarker;
  index: number;
  totalDuration: number;
  isSelected: boolean;
  hasVideoLoop: boolean;
  loopRatioPct: number | null;
  onStartDrag: StartClipDragFn;
}) {
  const leftPct = (marker.startTime / totalDuration) * 100;
  const widthPct = Math.max(2.5, (marker.duration / totalDuration) * 100);

  return (
    <div
      data-marker-id={marker.id}
      role="button"
      tabIndex={0}
      aria-label={`Escena ${marker.label} inicio ${marker.startTime.toFixed(2)}s`}
      onMouseDown={(e) => onStartDrag(e, "scene", marker, "move")}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          studioRuntime.selectMarker(marker.id, true);
        } else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
          e.preventDefault();
          const delta = e.key === "ArrowRight" ? 0.1 : -0.1;
          studioRuntime.previewMarkerTimelineDrag(
            marker.id,
            Math.max(0, marker.startTime + delta),
            marker.duration,
            marker.trackIndex,
            "none"
          );
          studioRuntime.commitTimelineDrag();
        }
      }}
      className={`group absolute top-1 bottom-1 rounded border px-2 flex flex-col justify-center overflow-hidden cursor-grab active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-studio-accent ${
        isSelected
          ? "bg-studio-active border-white/75 z-20 shadow-md"
          : "bg-studio-surface border-white/15 hover:border-white/40 z-10"
      }`}
      style={{
        left: `${leftPct}%`,
        width: `${Math.min(widthPct, 100 - leftPct)}%`,
      }}
    >
      <div
        title="Ajustar inicio"
        onMouseDown={(e) => {
          e.stopPropagation();
          onStartDrag(e, "scene", marker, "resize-left");
        }}
        className="absolute left-0 top-0 bottom-0 w-1.5 cursor-ew-resize hover:bg-white/30 z-30"
      />
      <div
        title="Ajustar duración (estirar video activa loop al superar duración)"
        onMouseDown={(e) => {
          e.stopPropagation();
          onStartDrag(e, "scene", marker, "resize-right");
        }}
        className="absolute right-0 top-0 bottom-0 w-1.5 cursor-ew-resize hover:bg-white/30 z-30"
      />

      {hasVideoLoop && loopRatioPct !== null && (
        <div
          title="Punto donde el video comienza a repetirse en loop"
          className="absolute top-0 bottom-0 border-l border-dashed border-amber-400/90 pointer-events-none z-20"
          style={{ left: `${loopRatioPct}%` }}
        >
          <span className="ml-0.5 text-[9px] font-mono font-bold text-amber-300 bg-black/70 px-1 rounded-sm">
            LOOP
          </span>
        </div>
      )}

      <div
        className="h-0.5 w-full rounded-full mb-0.5 shrink-0"
        style={{ backgroundColor: marker.markerColor || "#FF4D2E" }}
      />
      <div className="flex items-center justify-between gap-1 text-2xs leading-none">
        <span className="font-semibold text-slate-100 truncate">
          {index + 1}. {marker.label}
        </span>
        <span className="font-mono tabular-nums text-slate-400 shrink-0">
          {marker.duration.toFixed(1)}s
        </span>
      </div>
    </div>
  );
});

const AudioClipItem = memo(function AudioClipItem({
  clip,
  totalDuration,
  isSelected,
  onStartDrag,
}: {
  clip: AudioClip;
  totalDuration: number;
  isSelected: boolean;
  onStartDrag: StartClipDragFn;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioDecodeVersion = useProjectStore((s) => s.audioDecodeVersion);
  const leftPct = (clip.startTime / totalDuration) * 100;
  const widthPct = Math.max(2.5, (clip.duration / totalDuration) * 100);
  const fadeInPct =
    clip.fadeIn > 0.01 ? Math.min(45, (clip.fadeIn / clip.duration) * 100) : 0;
  const fadeOutPct =
    clip.fadeOut > 0.01 ? Math.min(45, (clip.fadeOut / clip.duration) * 100) : 0;

  useEffect(() => {
    studioRuntime
      .getAudioManager()
      .drawClipWaveform(canvasRef.current, clip.assetId, clip.color || "#38BDF8");
  }, [clip.assetId, clip.duration, clip.color, totalDuration, audioDecodeVersion]);

  return (
    <div
      data-audio-clip-id={clip.id}
      role="button"
      tabIndex={0}
      aria-label={`Pista de audio ${clip.label}`}
      onMouseDown={(e) => onStartDrag(e, "audio", clip, "move")}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          studioRuntime.selectAudioClip(clip.id);
        }
      }}
      className={`group absolute top-1 bottom-1 rounded border px-2 flex flex-col justify-center overflow-hidden cursor-grab active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
        clip.muted
          ? "bg-studio-bg/80 border-white/10 opacity-55"
          : isSelected
            ? "bg-sky-950/75 border-sky-400 z-20 shadow-md"
            : "bg-sky-950/40 border-sky-500/30 hover:border-sky-400/60 z-10"
      }`}
      style={{
        left: `${leftPct}%`,
        width: `${Math.min(widthPct, 100 - leftPct)}%`,
      }}
    >
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full pointer-events-none opacity-65"
      />

      {fadeInPct > 0 && (
        <div
          className="absolute left-0 top-0 bottom-0 bg-gradient-to-r from-black/65 to-transparent pointer-events-none"
          style={{ width: `${fadeInPct}%` }}
        />
      )}
      {fadeOutPct > 0 && (
        <div
          className="absolute right-0 top-0 bottom-0 bg-gradient-to-l from-black/65 to-transparent pointer-events-none"
          style={{ width: `${fadeOutPct}%` }}
        />
      )}

      <div
        title="Ajustar inicio de audio"
        onMouseDown={(e) => {
          e.stopPropagation();
          onStartDrag(e, "audio", clip, "resize-left");
        }}
        className="absolute left-0 top-0 bottom-0 w-1.5 cursor-ew-resize hover:bg-sky-300/40 z-30"
      />
      <div
        title="Ajustar duración de audio"
        onMouseDown={(e) => {
          e.stopPropagation();
          onStartDrag(e, "audio", clip, "resize-right");
        }}
        className="absolute right-0 top-0 bottom-0 w-1.5 cursor-ew-resize hover:bg-sky-300/40 z-30"
      />

      <div className="relative z-10 flex items-center justify-between gap-1 text-2xs leading-none">
        <span className="font-semibold text-sky-100 truncate drop-shadow">
          {clip.label}
        </span>
        <span className="font-mono tabular-nums text-sky-200/80 shrink-0">
          {clip.duration.toFixed(1)}s
        </span>
      </div>
    </div>
  );
});

const TimelinePlayhead = memo(function TimelinePlayhead() {
  const currentTime = usePlaybackStore((s) => s.currentTime);
  const duration = useProjectStore((s) => s.script.duration);
  const pct = clamp((currentTime / Math.max(0.01, duration)) * 100, 0, 100);

  return (
    <div
      className="absolute top-0 bottom-0 w-px bg-studio-accent pointer-events-none z-30"
      style={{ left: `${pct}%` }}
    >
      <div className="w-2.5 h-2.5 bg-studio-accent -translate-x-1/2 rotate-45 -mt-1 rounded-px" />
    </div>
  );
});

const SnapGuideLine = memo(function SnapGuideLine() {
  const snapGuideTime = useProjectStore((s) => s.snapGuideTime);
  const duration = useProjectStore((s) => s.script.duration);
  if (snapGuideTime === null) return null;
  const pct = clamp((snapGuideTime / Math.max(0.01, duration)) * 100, 0, 100);
  return (
    <div
      className="absolute top-0 bottom-0 w-px border-l border-dashed border-amber-400 pointer-events-none z-40"
      style={{ left: `${pct}%` }}
    />
  );
});

export default function TimelineTracks() {
  const markers = useProjectStore((s) => s.script.markers);
  const audioTracks = useProjectStore((s) => s.script.audioTracks);
  const duration = useProjectStore((s) => s.script.duration);
  const selectedMarkerId = useProjectStore((s) => s.selectedMarkerId);
  const selectedAudioClipId = useProjectStore((s) => s.selectedAudioClipId);
  const sceneChannelCount = useProjectStore((s) => s.sceneChannelCount);
  const audioChannelCount = useProjectStore((s) => s.audioChannelCount);
  const assets = useProjectStore((s) => s.assets);

  const trackAreaRef = useRef<HTMLDivElement>(null);
  const railRef = useRef<HTMLDivElement>(null);
  const total = Math.max(1, duration);
  const totalRef = useRef(total);
  totalRef.current = total;

  const getRailBounds = useCallback(() => {
    const railEl = railRef.current;
    if (railEl) {
      const r = railEl.getBoundingClientRect();
      return { left: r.left, width: Math.max(1, r.width) };
    }
    const areaEl = trackAreaRef.current;
    if (!areaEl) return { left: TIMELINE_GUTTER_PX, width: 1 };
    const r = areaEl.getBoundingClientRect();
    return {
      left: r.left + TIMELINE_GUTTER_PX,
      width: Math.max(
        1,
        r.width - TIMELINE_GUTTER_PX - TIMELINE_RIGHT_GUTTER_PX
      ),
    };
  }, []);

  const sceneRows = useMemo(() => {
    const maxMarkerTrack = markers.reduce(
      (max, m) => Math.max(max, m.trackIndex),
      0
    );
    const rowCount = Math.max(sceneChannelCount, maxMarkerTrack + 1);
    const rows: Array<Array<{ marker: SceneMarker; globalIdx: number }>> =
      Array.from({ length: rowCount }, () => []);
    for (let i = 0; i < markers.length; i++) {
      const m = markers[i];
      if (rows[m.trackIndex]) {
        rows[m.trackIndex].push({ marker: m, globalIdx: i });
      }
    }
    return rows;
  }, [markers, sceneChannelCount]);

  const audioRows = useMemo(() => {
    const maxAudioTrack = audioTracks.reduce(
      (max, c) => Math.max(max, c.trackIndex),
      0
    );
    const rowCount = Math.max(audioChannelCount, maxAudioTrack + 1);
    const rows: AudioClip[][] = Array.from({ length: rowCount }, () => []);
    for (const clip of audioTracks) {
      if (rows[clip.trackIndex]) {
        rows[clip.trackIndex].push(clip);
      }
    }
    return rows;
  }, [audioTracks, audioChannelCount]);

  const assetDurMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const a of assets) {
      if (a.duration && a.duration > 0) map.set(a.id, a.duration);
    }
    return map;
  }, [assets]);

  const startClipDrag = useCallback<StartClipDragFn>(
    (ev, kind, clip, mode) => {
      ev.stopPropagation();
      if (kind === "scene") {
        studioRuntime.selectMarker(clip.id, false);
      } else {
        studioRuntime.selectAudioClip(clip.id);
      }

      const { width: laneWidth } = getRailBounds();
      const startX = ev.clientX;
      const startY = ev.clientY;
      const origStart = clip.startTime;
      const origDur = clip.duration;
      const origTrack = clip.trackIndex;

      let raf = 0;
      let lastStart = origStart;
      let lastDur = origDur;
      let lastTrack = origTrack;

      const onMove = (moveEv: MouseEvent) => {
        const dx = moveEv.clientX - startX;
        const dt = (dx / laneWidth) * totalRef.current;

        if (mode === "move") {
          lastStart = Math.max(0, origStart + dt);
          const dy = moveEv.clientY - startY;
          lastTrack = Math.max(0, origTrack + Math.round(dy / LANE_HEIGHT_PX));
        } else if (mode === "resize-right") {
          lastDur = Math.max(0.25, origDur + dt);
        } else {
          const origEnd = origStart + origDur;
          lastStart = clamp(origStart + dt, 0, origEnd - 0.25);
          lastDur = Math.max(0.25, origEnd - lastStart);
        }

        if (!raf) {
          raf = window.requestAnimationFrame(() => {
            raf = 0;
            if (kind === "scene") {
              studioRuntime.previewMarkerTimelineDrag(
                clip.id,
                lastStart,
                lastDur,
                lastTrack,
                mode
              );
            } else {
              studioRuntime.previewAudioClipDrag(
                clip.id,
                lastStart,
                lastDur,
                lastTrack,
                mode
              );
            }
          });
        }
      };

      const onUp = () => {
        if (raf) {
          window.cancelAnimationFrame(raf);
          raf = 0;
        }
        window.removeEventListener("mousemove", onMove);
        window.removeEventListener("mouseup", onUp);
        studioRuntime.commitTimelineDrag();
      };

      window.addEventListener("mousemove", onMove);
      window.addEventListener("mouseup", onUp);
    },
    [getRailBounds]
  );

  const handleScrubDown = useCallback(
    (ev: ReactMouseEvent<HTMLDivElement>) => {
      const target = ev.target as HTMLElement | null;
      if (
        target?.closest("[data-marker-id]") ||
        target?.closest("[data-audio-clip-id]") ||
        target?.closest("button")
      ) {
        return;
      }
      const scrubFromClientX = (clientX: number) => {
        const { left, width } = getRailBounds();
        const xInTrack = clientX - left;
        if (xInTrack < 0) return;
        const ratio = clamp(xInTrack / width, 0, 1);
        studioRuntime.scrubToRatio(ratio);
      };

      scrubFromClientX(ev.clientX);
      const onMove = (mEv: MouseEvent) => scrubFromClientX(mEv.clientX);
      const onUp = () => {
        window.removeEventListener("mousemove", onMove);
        window.removeEventListener("mouseup", onUp);
      };
      window.addEventListener("mousemove", onMove);
      window.addEventListener("mouseup", onUp);
    },
    [getRailBounds]
  );

  return (
    <div
      ref={trackAreaRef}
      onMouseDown={handleScrubDown}
      className="relative flex-1 min-h-0 flex flex-col overflow-hidden cursor-ew-resize"
    >
      <TimelineRuler duration={duration} railRef={railRef} />

      <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden relative">
        <div className="relative flex flex-col">
          {sceneRows.map((channelMarkers, chIdx) => (
            <div
              key={`scene-ch-${chIdx}`}
              className="flex border-b border-white/10 bg-studio-track shrink-0"
              style={{ height: `${LANE_HEIGHT_PX}px` }}
            >
              <div
                className="shrink-0 border-r border-white/10 px-2 flex items-center justify-between bg-studio-bar/60 text-2xs"
                style={{ width: `${TIMELINE_GUTTER_PX}px` }}
              >
                <span className="font-medium text-slate-300 truncate">
                  Escena {chIdx + 1}
                </span>
                <button
                  type="button"
                  title={`Añadir escena en canal ${chIdx + 1}`}
                  onClick={() => studioRuntime.addMarker(chIdx)}
                  className="text-slate-400 hover:text-white px-1 rounded hover:bg-white/10 cursor-pointer"
                >
                  +
                </button>
              </div>
              <div
                className="flex-1 relative min-w-0 border-r border-white/10"
                style={{ marginRight: `${TIMELINE_RIGHT_GUTTER_PX}px` }}
              >
                {channelMarkers.map(({ marker: m, globalIdx }) => {
                  const vidId = m.layers.video.mediaId;
                  const natDur =
                    m.layers.video.naturalDuration ??
                    (vidId ? assetDurMap.get(vidId) : undefined);
                  const hasVideoLoop = Boolean(
                    vidId && natDur && m.duration > natDur + 0.02
                  );
                  const loopRatioPct =
                    hasVideoLoop && natDur
                      ? clamp((natDur / m.duration) * 100, 5, 95)
                      : null;

                  return (
                    <SceneClipItem
                      key={m.id}
                      marker={m}
                      index={globalIdx}
                      totalDuration={total}
                      isSelected={m.id === selectedMarkerId && !selectedAudioClipId}
                      hasVideoLoop={hasVideoLoop}
                      loopRatioPct={loopRatioPct}
                      onStartDrag={startClipDrag}
                    />
                  );
                })}
              </div>
            </div>
          ))}

          {audioRows.map((channelAudio, chIdx) => (
            <div
              key={`audio-ch-${chIdx}`}
              className="flex border-b border-white/10 bg-studio-bg shrink-0"
              style={{ height: `${LANE_HEIGHT_PX}px` }}
            >
              <div
                className="shrink-0 border-r border-white/10 px-2 flex items-center justify-between bg-studio-bar/40 text-2xs"
                style={{ width: `${TIMELINE_GUTTER_PX}px` }}
              >
                <span className="font-medium text-sky-300 truncate">
                  Audio {chIdx + 1}
                </span>
                <button
                  type="button"
                  title={`Añadir pista de audio en canal ${chIdx + 1}`}
                  onClick={() =>
                    studioRuntime.openMediaPicker({ mode: "audio-clip" })
                  }
                  className="text-sky-400 hover:text-white px-1 rounded hover:bg-white/10 cursor-pointer"
                >
                  +
                </button>
              </div>
              <div
                className="flex-1 relative min-w-0 border-r border-white/10"
                style={{ marginRight: `${TIMELINE_RIGHT_GUTTER_PX}px` }}
              >
                {channelAudio.length === 0 && chIdx === 0 && (
                  <div className="absolute inset-0 flex items-center px-3 pointer-events-none text-2xs text-slate-500">
                    Canal de audio vacío — añade pistas en cualquier posición o superpuestas
                  </div>
                )}
                {channelAudio.map((clip) => (
                  <AudioClipItem
                    key={clip.id}
                    clip={clip}
                    totalDuration={total}
                    isSelected={clip.id === selectedAudioClipId}
                    onStartDrag={startClipDrag}
                  />
                ))}
              </div>
            </div>
          ))}

          <div
            className="pointer-events-none absolute top-0 bottom-0"
            style={{
              left: `${TIMELINE_GUTTER_PX}px`,
              right: `${TIMELINE_RIGHT_GUTTER_PX}px`,
            }}
          >
            <SnapGuideLine />
            <TimelinePlayhead />
          </div>
        </div>
      </div>

      <div
        className="pointer-events-none absolute top-0 h-6"
        style={{
          left: `${TIMELINE_GUTTER_PX}px`,
          right: `${TIMELINE_RIGHT_GUTTER_PX}px`,
        }}
      >
        <TimelinePlayhead />
      </div>
    </div>
  );
}
