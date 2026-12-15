import { memo, useMemo } from "react";
import { clampFinite } from "@studio/core/math";
import { BG_WORLD_OPTIONS } from "@studio/core/options";
import type { MediaAssetSummary } from "@studio/store/studio-helpers";
import { studioRuntime } from "@studio/studio-runtime";
import type { BackgroundWorld, SceneContent } from "@studio/types";
import { useStudioAssets } from "../useStudioAssets";
import {
  InspectorAccordion,
  InspectorColorInput,
  InspectorSelect,
} from "./InspectorControls";
import RangeField from "./RangeField";

interface BackgroundMediaColorsSectionProps {
  content: SceneContent;
  isOpen?: boolean;
  onToggle?: () => void;
}

export default memo(function BackgroundMediaColorsSection({
  content,
  isOpen,
  onToggle,
}: BackgroundMediaColorsSectionProps) {
  const assets = useStudioAssets();

  const bgSpeed = clampFinite(content.bgSpeed, 0.2, 3, 1);
  const bgMediaOpacity = clampFinite(content.bgMediaOpacity, 0, 1, 0.75);

  const cardOptions = useMemo(
    () => [
      { value: "", label: "None / Procedural Graphic" },
      ...assets
        .filter((a: MediaAssetSummary) => a.kind !== "audio")
        .map((a: MediaAssetSummary) => ({
          value: a.id,
          label: `${a.category.toUpperCase()}: ${a.name}`,
        })),
    ],
    [assets]
  );

  const bgMediaOptions = useMemo(
    () => [
      { value: "", label: "None (Shader / Color Only)" },
      ...assets
        .filter(
          (a: MediaAssetSummary) => a.kind === "image" || a.kind === "video"
        )
        .map((a: MediaAssetSummary) => ({
          value: a.id,
          label: `${
            a.kind === "video"
              ? "VIDEO"
              : a.category === "backgrounds"
                ? "BG"
                : "IMG"
          }: ${a.name}`,
        })),
    ],
    [assets]
  );

  const hasCardOrCutoutMedia =
    Boolean(content.mediaId) && content.mediaId !== "procedural-core";
  const isFrameless = Boolean(content.mediaFrameless);

  return (
    <InspectorAccordion
      title="3. Background, Media & Colors"
      isOpen={isOpen}
      onToggle={onToggle}
      defaultOpen
    >
      <div className="px-3 pb-3 pt-1 grid grid-cols-2 gap-2">
        <InspectorSelect
          label="Background World"
          value={content.bgWorld || "sonic-shockwave"}
          options={BG_WORLD_OPTIONS}
          onChange={(val: string) =>
            studioRuntime.updateSelectedMarker({
              content: { bgWorld: val as BackgroundWorld },
            })
          }
        />

        <RangeField
          label="Shader Speed"
          valueText={`${bgSpeed.toFixed(1)}×`}
          value={bgSpeed}
          min={0.2}
          max={3}
          step={0.1}
          alignTop
          onChange={(val: number) =>
            studioRuntime.updateSelectedMarker({ content: { bgSpeed: val } })
          }
        />

        <div className="col-span-2 grid grid-cols-3 gap-2">
          <InspectorColorInput
            label="Base Bg"
            value={content.bgColor || "#09060E"}
            onChange={(val: string) =>
              studioRuntime.updateSelectedMarker({ content: { bgColor: val } })
            }
          />
          <InspectorColorInput
            label="Accent"
            value={content.accentColor || "#FF4D2E"}
            onChange={(val: string) =>
              studioRuntime.updateSelectedMarker({
                content: { accentColor: val },
              })
            }
          />
          <InspectorColorInput
            label="Secondary"
            value={content.secondaryColor || "#38BDF8"}
            onChange={(val: string) =>
              studioRuntime.updateSelectedMarker({
                content: { secondaryColor: val },
              })
            }
          />
        </div>

        <InspectorSelect
          label="Scene Media (Image / Video)"
          value={content.mediaId || ""}
          options={cardOptions}
          colSpan2
          onChange={(val: string) =>
            studioRuntime.updateSelectedMarker({
              content: { mediaId: val },
            })
          }
        />

        {hasCardOrCutoutMedia && (
          <div className="col-span-2 flex flex-col gap-1">
            <span className="text-slate-400">Media Presentation</span>
            <div className="grid grid-cols-2 gap-1 p-1 rounded-md bg-studio-surface border border-white/10">
              <button
                type="button"
                aria-pressed={!isFrameless}
                onClick={() =>
                  studioRuntime.updateSelectedMarker({
                    content: { mediaFrameless: false },
                  })
                }
                className={`py-1.5 px-2.5 text-xs-tight font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  !isFrameless
                    ? "bg-studio-elevated text-white border border-white/15"
                    : "text-slate-400 hover:text-slate-200 border border-transparent"
                }`}
              >
                Framed Card
              </button>
              <button
                type="button"
                aria-pressed={isFrameless}
                onClick={() =>
                  studioRuntime.updateSelectedMarker({
                    content: { mediaFrameless: true },
                  })
                }
                className={`py-1.5 px-2.5 text-xs-tight font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isFrameless
                    ? "bg-studio-accent text-white border border-transparent"
                    : "text-slate-400 hover:text-slate-200 border border-transparent"
                }`}
              >
                No Card (PNG)
              </button>
            </div>
          </div>
        )}

        <InspectorSelect
          label="Background Media (Loop Video / Image)"
          value={content.bgMediaId || ""}
          options={bgMediaOptions}
          colSpan2
          onChange={(val: string) =>
            studioRuntime.updateSelectedMarker({
              content: { bgMediaId: val },
            })
          }
        />

        <RangeField
          label="Background Media Opacity"
          valueText={`${Math.round(bgMediaOpacity * 100)}%`}
          value={bgMediaOpacity}
          min={0}
          max={1}
          step={0.05}
          colSpan2
          onChange={(val: number) =>
            studioRuntime.updateSelectedMarker({
              content: { bgMediaOpacity: val },
            })
          }
        />
      </div>
    </InspectorAccordion>
  );
});
