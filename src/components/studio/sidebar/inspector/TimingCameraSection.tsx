import { memo, useEffect, useState } from "react";
import { parseRoundedTime } from "@studio/store/studio-helpers";
import { studioRuntime } from "@studio/studio-runtime";
import type { SceneMarker } from "@studio/types";

interface TimingCameraSectionProps {
  marker: SceneMarker;
}

export default memo(function TimingCameraSection({
  marker,
}: TimingCameraSectionProps) {
  const [labelDraft, setLabelDraft] = useState(marker.label);
  const [startDraft, setStartDraft] = useState(String(marker.startTime));
  const [durationDraft, setDurationDraft] = useState(String(marker.duration));

  useEffect(() => {
    setLabelDraft(marker.label);
  }, [marker.id, marker.label]);

  useEffect(() => {
    setStartDraft(String(marker.startTime));
  }, [marker.id, marker.startTime]);

  useEffect(() => {
    setDurationDraft(String(marker.duration));
  }, [marker.id, marker.duration]);

  const commitLabel = () => {
    const trimmed = labelDraft.trim() || "Scene";
    setLabelDraft(trimmed);
    if (trimmed !== marker.label) {
      studioRuntime.updateSelectedMarker({ label: trimmed });
    }
  };

  const commitStart = () => {
    const next = parseRoundedTime(startDraft, marker.startTime, 0);
    setStartDraft(String(next));
    if (next !== marker.startTime) {
      studioRuntime.updateSelectedMarker({ startTime: next });
    }
  };

  const commitDuration = () => {
    const next = parseRoundedTime(durationDraft, marker.duration, 0.4);
    setDurationDraft(String(next));
    if (next !== marker.duration) {
      studioRuntime.updateSelectedMarker({ duration: next });
    }
  };

  return (
    <details open className="group">
      <summary className="px-3 py-2 font-semibold text-slate-200 cursor-pointer select-none flex items-center justify-between hover:bg-white/5">
        <span>1. Timing &amp; Camera</span>
        <span className="text-slate-500 text-2xs group-open:rotate-180 transition-transform">
          ▾
        </span>
      </summary>
      <div className="px-3 pb-3 pt-1 grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-1 col-span-2">
          <span className="text-slate-400">Label</span>
          <input
            type="text"
            value={labelDraft}
            onChange={(e) => setLabelDraft(e.target.value)}
            onBlur={commitLabel}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                commitLabel();
              }
            }}
            className="bg-studio-surface border border-white/10 rounded px-2.5 py-1.5 text-slate-100 focus:outline-none focus:border-studio-accent"
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-slate-400">Start (s)</span>
          <input
            type="number"
            step="0.05"
            min="0"
            value={startDraft}
            onChange={(e) => setStartDraft(e.target.value)}
            onBlur={commitStart}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                commitStart();
              }
            }}
            className="bg-studio-surface border border-white/10 rounded px-2 py-1.5 font-mono tabular-nums text-slate-100 focus:outline-none focus:border-studio-accent"
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-slate-400">Duration (s)</span>
          <input
            type="number"
            step="0.1"
            min="0.4"
            value={durationDraft}
            onChange={(e) => setDurationDraft(e.target.value)}
            onBlur={commitDuration}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                commitDuration();
              }
            }}
            className="bg-studio-surface border border-white/10 rounded px-2 py-1.5 font-mono tabular-nums text-slate-100 focus:outline-none focus:border-studio-accent"
          />
        </label>

        <label className="flex flex-col gap-1 col-span-2">
          <span className="text-slate-400">Scene Layout</span>
          <select
            value={marker.type}
            onChange={(e) =>
              studioRuntime.updateSelectedMarker({ type: e.target.value })
            }
            className="bg-studio-surface border border-white/10 rounded px-2 py-1.5 text-slate-100 focus:outline-none focus:border-studio-accent"
          >
            <option value="kinetic-hook">Kinetic Typography</option>
            <option value="product-showcase">Product / Media 2.5D</option>
            <option value="portal-climax">Portal Grid Climax</option>
            <option value="cta-closer">Dynamic CTA Closer</option>
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-slate-400">Transition In</span>
          <select
            value={marker.transition}
            onChange={(e) =>
              studioRuntime.updateSelectedMarker({ transition: e.target.value })
            }
            className="bg-studio-surface border border-white/10 rounded px-2 py-1.5 text-slate-100 focus:outline-none focus:border-studio-accent"
          >
            <option value="slam-cut">Slam Cut</option>
            <option value="impact-zoom">Impact Zoom</option>
            <option value="portal-x1000">Portal Zoom x1000</option>
            <option value="whip-slide">Whip Horizontal</option>
            <option value="whip-vertical">Whip Vertical</option>
            <option value="flash-cut">Flash Cut</option>
            <option value="spin-zoom">Spin Zoom</option>
            <option value="iris-reveal">Iris Reveal</option>
            <option value="cross-dissolve">Cross Dissolve</option>
            <option value="zoom-blur-out">Zoom Blur Out</option>
            <option value="diamond-wipe">Diamond Wipe</option>
            <option value="glitch-cut">Glitch Cut</option>
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-slate-400">Camera Rig</span>
          <select
            value={marker.camera}
            onChange={(e) =>
              studioRuntime.updateSelectedMarker({ camera: e.target.value })
            }
            className="bg-studio-surface border border-white/10 rounded px-2 py-1.5 text-slate-100 focus:outline-none focus:border-studio-accent"
          >
            <option value="shake-impact">Impact Shake</option>
            <option value="float-orbit">2.5D Float Orbit</option>
            <option value="rush-zoom">Rush Zoom</option>
            <option value="punch-hold">Punch &amp; Hold</option>
            <option value="dutch-swing">Dutch Swing</option>
            <option value="pulse-bounce">Pulse Bounce</option>
            <option value="slow-drift">Slow Drift</option>
            <option value="pendulum">Pendulum Swing</option>
            <option value="zoom-out-reveal">Zoom Out Reveal</option>
            <option value="handheld">Handheld Drift</option>
            <option value="snap-tilt">Snap Tilt</option>
          </select>
        </label>
      </div>
    </details>
  );
});
