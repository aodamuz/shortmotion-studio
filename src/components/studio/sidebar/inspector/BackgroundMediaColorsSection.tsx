import { memo, useMemo } from "react";
import { clamp } from "@studio/core/math";
import { useProjectStore } from "@studio/store/project-store";
import {
  bundledEntriesToSummaries,
  PROCEDURAL_CORE_SUMMARY,
} from "@studio/store/studio-helpers";
import { studioRuntime } from "@studio/studio-runtime";
import type {
  BackgroundWorld,
  BundledAssetEntry,
  SceneContent,
} from "@studio/types";
import RangeField from "./RangeField";

interface BackgroundMediaColorsSectionProps {
  content: SceneContent;
  initialAssets?: BundledAssetEntry[];
}

export default memo(function BackgroundMediaColorsSection({
  content,
  initialAssets,
}: BackgroundMediaColorsSectionProps) {
  const storeAssets = useProjectStore((s) => s.assets);
  const assetsHydrated = useProjectStore((s) => s.assetsHydrated);

  const assets = useMemo(() => {
    if (!assetsHydrated && initialAssets && initialAssets.length > 0) {
      return [PROCEDURAL_CORE_SUMMARY, ...bundledEntriesToSummaries(initialAssets)];
    }
    return storeAssets;
  }, [assetsHydrated, initialAssets, storeAssets]);

  const bgSpeed = Number.isFinite(content.bgSpeed)
    ? clamp(Number(content.bgSpeed), 0.2, 3)
    : 1;
  const bgMediaOpacity =
    typeof content.bgMediaOpacity === "number"
      ? clamp(content.bgMediaOpacity, 0, 1)
      : 0.75;

  const cardAssets = assets.filter((a) => a.kind !== "audio");
  const bgAssets = assets.filter(
    (a) => a.kind === "image" || a.kind === "video"
  );

  return (
    <details open className="group">
      <summary className="px-3 py-2 font-semibold text-slate-200 cursor-pointer select-none flex items-center justify-between hover:bg-white/5">
        <span>3. Background, Media &amp; Colors</span>
        <span className="text-slate-500 text-2xs group-open:rotate-180 transition-transform">
          ▾
        </span>
      </summary>
      <div className="px-3 pb-3 pt-1 grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-1">
          <span className="text-slate-400">Background World</span>
          <select
            value={content.bgWorld || "sonic-shockwave"}
            onChange={(e) =>
              studioRuntime.updateSelectedMarker({
                content: { bgWorld: e.target.value as BackgroundWorld },
              })
            }
            className="bg-studio-surface border border-white/10 rounded px-2 py-1.5 text-slate-100 focus:outline-none focus:border-studio-accent"
          >
            <option value="sonic-shockwave">Sonic Shockwave</option>
            <option value="acoustic-chamber">Acoustic Chamber</option>
            <option value="hyper-tunnel">Hyper-Tunnel 3D</option>
            <option value="aurora-stage">Aurora Stage</option>
            <option value="liquid-prism">Liquid Prism</option>
            <option value="cyber-matrix">Cyber Matrix</option>
            <option value="solar-flare">Solar Flare</option>
            <option value="starfield-warp">Starfield Warp</option>
            <option value="neon-equalizer">Neon Equalizer</option>
            <option value="vortex-spiral">Vortex Spiral</option>
            <option value="plasma-waves">Plasma Waves</option>
            <option value="retro-sunset">Retro Sunset</option>
            <option value="glitch-grid">Glitch Grid</option>
          </select>
        </label>

        <RangeField
          label="Shader Speed"
          valueText={`${bgSpeed.toFixed(1)}×`}
          value={bgSpeed}
          min={0.2}
          max={3}
          step={0.1}
          alignTop
          onChange={(val) =>
            studioRuntime.updateSelectedMarker({ content: { bgSpeed: val } })
          }
        />

        <div className="col-span-2 grid grid-cols-3 gap-2">
          <label className="flex flex-col gap-1">
            <span className="text-slate-400">Base Bg</span>
            <input
              type="color"
              value={content.bgColor || "#09060E"}
              onChange={(e) =>
                studioRuntime.updateSelectedMarker({
                  content: { bgColor: e.target.value },
                })
              }
              className="h-8 w-full bg-studio-surface border border-white/10 rounded p-0.5 cursor-pointer"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-slate-400">Accent</span>
            <input
              type="color"
              value={content.accentColor || "#FF4D2E"}
              onChange={(e) =>
                studioRuntime.updateSelectedMarker({
                  content: { accentColor: e.target.value },
                })
              }
              className="h-8 w-full bg-studio-surface border border-white/10 rounded p-0.5 cursor-pointer"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-slate-400">Secondary</span>
            <input
              type="color"
              value={content.secondaryColor || "#38BDF8"}
              onChange={(e) =>
                studioRuntime.updateSelectedMarker({
                  content: { secondaryColor: e.target.value },
                })
              }
              className="h-8 w-full bg-studio-surface border border-white/10 rounded p-0.5 cursor-pointer"
            />
          </label>
        </div>

        <label className="flex flex-col gap-1 col-span-2">
          <span className="text-slate-400">Card Media Asset</span>
          <select
            value={content.mediaId || ""}
            onChange={(e) =>
              studioRuntime.updateSelectedMarker({
                content: { mediaId: e.target.value },
              })
            }
            className="bg-studio-surface border border-white/10 rounded px-2 py-1.5 text-slate-100 focus:outline-none focus:border-studio-accent"
          >
            <option value="">None / Procedural Graphic</option>
            {cardAssets.map((asset) => (
              <option key={asset.id} value={asset.id}>
                {asset.category.toUpperCase()}: {asset.name}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1 col-span-2">
          <span className="text-slate-400">
            Background Media (Loop Video / Image)
          </span>
          <select
            value={content.bgMediaId || ""}
            onChange={(e) =>
              studioRuntime.updateSelectedMarker({
                content: { bgMediaId: e.target.value },
              })
            }
            className="bg-studio-surface border border-white/10 rounded px-2 py-1.5 text-slate-100 focus:outline-none focus:border-studio-accent"
          >
            <option value="">None (Shader / Color Only)</option>
            {bgAssets.map((asset) => (
              <option key={asset.id} value={asset.id}>
                {asset.kind === "video"
                  ? "VIDEO"
                  : asset.category === "backgrounds"
                    ? "BG"
                    : "IMG"}
                : {asset.name}
              </option>
            ))}
          </select>
        </label>

        <RangeField
          label="Background Media Opacity"
          valueText={`${Math.round(bgMediaOpacity * 100)}%`}
          value={bgMediaOpacity}
          min={0}
          max={1}
          step={0.05}
          colSpan2
          onChange={(val) =>
            studioRuntime.updateSelectedMarker({
              content: { bgMediaOpacity: val },
            })
          }
        />
      </div>
    </details>
  );
});
