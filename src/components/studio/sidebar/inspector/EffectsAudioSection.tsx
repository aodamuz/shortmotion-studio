import { memo } from "react";
import { clamp } from "@studio/core/math";
import { useProjectStore } from "@studio/store/project-store";
import { studioRuntime } from "@studio/studio-runtime";
import type { SceneContent } from "@studio/types";
import RangeField from "./RangeField";

interface EffectsAudioSectionProps {
  content: SceneContent;
}

export default memo(function EffectsAudioSection({
  content,
}: EffectsAudioSectionProps) {
  const globalAudioReactivity = useProjectStore(
    (s) => s.script.audioReactivity
  );

  const fxIntensity = Number.isFinite(content.sceneEffectIntensity)
    ? clamp(Number(content.sceneEffectIntensity), 0, 2)
    : 1;
  const particleDensity = Number.isFinite(content.particleDensity)
    ? clamp(Number(content.particleDensity), 0, 2)
    : 1;

  return (
    <details className="group">
      <summary className="px-3 py-2 font-semibold text-slate-200 cursor-pointer select-none flex items-center justify-between hover:bg-white/5">
        <span>4. Effects, Particles &amp; Audio</span>
        <span className="text-slate-500 text-2xs group-open:rotate-180 transition-transform">
          ▾
        </span>
      </summary>
      <div className="px-3 pb-3 pt-1 grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-1 col-span-2">
          <span className="text-slate-400">Scene Overlay Effect</span>
          <select
            value={content.sceneEffect || "none"}
            onChange={(e) =>
              studioRuntime.updateSelectedMarker({
                content: { sceneEffect: e.target.value },
              })
            }
            className="bg-studio-surface border border-white/10 rounded px-2 py-1.5 text-slate-100 focus:outline-none focus:border-studio-accent"
          >
            <option value="none">None</option>
            <option value="vignette-heavy">Cinematic Vignette</option>
            <option value="scanlines">CRT Scanlines</option>
            <option value="chromatic-pulse">Beat Flash Pulse</option>
            <option value="letterbox">Cinema Letterbox</option>
            <option value="film-grain">Film Grain</option>
            <option value="glow-bloom">Soft Accent Bloom</option>
            <option value="hud-brackets">HUD Viewfinder</option>
            <option value="speed-lines">Action Speed Lines</option>
            <option value="spotlight">Stage Spotlight</option>
            <option value="prism-border">Prism Neon Border</option>
            <option value="halftone-dots">Pop Halftone Dots</option>
            <option value="glitch-bars">Glitch Tear Bars</option>
          </select>
        </label>

        <RangeField
          label="Overlay Intensity"
          valueText={`${Math.round(fxIntensity * 100)}%`}
          value={fxIntensity}
          min={0}
          max={2}
          step={0.1}
          colSpan2
          onChange={(val) =>
            studioRuntime.updateSelectedMarker({
              content: { sceneEffectIntensity: val },
            })
          }
        />

        <label className="flex flex-col gap-1">
          <span className="text-slate-400">Particles</span>
          <select
            value={content.particleStyle || "default"}
            onChange={(e) =>
              studioRuntime.updateSelectedMarker({
                content: { particleStyle: e.target.value },
              })
            }
            className="bg-studio-surface border border-white/10 rounded px-2 py-1.5 text-slate-100 focus:outline-none focus:border-studio-accent"
          >
            <option value="default">Ambient + Bursts</option>
            <option value="sparks">Fast Sparks</option>
            <option value="bokeh">Soft Bokeh</option>
            <option value="snow">Falling Snow</option>
            <option value="none">None</option>
          </select>
        </label>

        <RangeField
          label="Density"
          valueText={`${Math.round(particleDensity * 100)}%`}
          value={particleDensity}
          min={0}
          max={2}
          step={0.1}
          alignTop
          onChange={(val) =>
            studioRuntime.updateSelectedMarker({
              content: { particleDensity: val },
            })
          }
        />

        <label className="flex flex-col gap-1">
          <span className="text-slate-400">Master Reactivity</span>
          <select
            value={String(globalAudioReactivity ?? 1)}
            onChange={(e) =>
              studioRuntime.updateSelectedMarker(
                {},
                Number.parseFloat(e.target.value)
              )
            }
            className="bg-studio-surface border border-white/10 rounded px-2 py-1.5 text-slate-100 focus:outline-none focus:border-studio-accent"
          >
            <option value="0">0% Off</option>
            <option value="0.55">55% Subtle</option>
            <option value="1">100% Dynamic</option>
            <option value="1.5">150% Intense</option>
            <option value="2">200% Max</option>
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-slate-400">Scene Reactivity</span>
          <select
            value={
              typeof content.audioReactivity === "number"
                ? String(content.audioReactivity)
                : ""
            }
            onChange={(e) => {
              const raw = e.target.value;
              if (raw === "") {
                studioRuntime.updateSelectedMarker({
                  content: { clearAudioReactivity: true },
                });
              } else {
                const parsed = Number.parseFloat(raw);
                if (Number.isFinite(parsed)) {
                  studioRuntime.updateSelectedMarker({
                    content: { audioReactivity: clamp(parsed, 0, 2) },
                  });
                }
              }
            }}
            className="bg-studio-surface border border-white/10 rounded px-2 py-1.5 text-slate-100 focus:outline-none focus:border-studio-accent"
          >
            <option value="">Use Master</option>
            <option value="0">0% Calm</option>
            <option value="0.5">50% Subtle</option>
            <option value="1">100% Dynamic</option>
            <option value="1.5">150% Intense</option>
            <option value="2">200% Max</option>
          </select>
        </label>
      </div>
    </details>
  );
});
