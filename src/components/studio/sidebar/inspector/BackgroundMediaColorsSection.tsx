import { memo, useMemo } from "react";
import { clampFinite } from "@studio/core/math";
import { BG_WORLD_OPTIONS } from "@studio/core/options";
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
}

export default memo(function BackgroundMediaColorsSection({
  content,
}: BackgroundMediaColorsSectionProps) {
  const assets = useStudioAssets();

  const bgSpeed = clampFinite(content.bgSpeed, 0.2, 3, 1);
  const bgMediaOpacity = clampFinite(content.bgMediaOpacity, 0, 1, 0.75);

  const cardOptions = useMemo(
    () => [
      { value: "", label: "None / Procedural Graphic" },
      ...assets
        .filter((a) => a.kind !== "audio")
        .map((a) => ({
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
        .filter((a) => a.kind === "image" || a.kind === "video")
        .map((a) => ({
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

  return (
    <InspectorAccordion title="3. Background, Media & Colors" defaultOpen>
      <div className="px-3 pb-3 pt-1 grid grid-cols-2 gap-2">
        <InspectorSelect
          label="Background World"
          value={content.bgWorld || "sonic-shockwave"}
          options={BG_WORLD_OPTIONS}
          onChange={(val) =>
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
          onChange={(val) =>
            studioRuntime.updateSelectedMarker({ content: { bgSpeed: val } })
          }
        />

        <div className="col-span-2 grid grid-cols-3 gap-2">
          <InspectorColorInput
            label="Base Bg"
            value={content.bgColor || "#09060E"}
            onChange={(val) =>
              studioRuntime.updateSelectedMarker({ content: { bgColor: val } })
            }
          />
          <InspectorColorInput
            label="Accent"
            value={content.accentColor || "#FF4D2E"}
            onChange={(val) =>
              studioRuntime.updateSelectedMarker({
                content: { accentColor: val },
              })
            }
          />
          <InspectorColorInput
            label="Secondary"
            value={content.secondaryColor || "#38BDF8"}
            onChange={(val) =>
              studioRuntime.updateSelectedMarker({
                content: { secondaryColor: val },
              })
            }
          />
        </div>

        <InspectorSelect
          label="Card Media Asset"
          value={content.mediaId || ""}
          options={cardOptions}
          colSpan2
          onChange={(val) =>
            studioRuntime.updateSelectedMarker({
              content: { mediaId: val },
            })
          }
        />

        <InspectorSelect
          label="Background Media (Loop Video / Image)"
          value={content.bgMediaId || ""}
          options={bgMediaOptions}
          colSpan2
          onChange={(val) =>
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
          onChange={(val) =>
            studioRuntime.updateSelectedMarker({
              content: { bgMediaOpacity: val },
            })
          }
        />
      </div>
    </InspectorAccordion>
  );
});
