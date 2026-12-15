import { memo } from "react";
import { clampFinite, normalizeAngleDeg } from "@studio/core/math";
import { studioRuntime } from "@studio/studio-runtime";
import type { SceneContent } from "@studio/types";
import { InspectorAccordion } from "./InspectorControls";
import RangeField from "./RangeField";

interface TransformRotationSectionProps {
  content: SceneContent;
  isOpen?: boolean;
  onToggle?: () => void;
}

export default memo(function TransformRotationSection({
  content,
  isOpen,
  onToggle,
}: TransformRotationSectionProps) {
  const headlineScale = clampFinite(content.headlineScale, 0.5, 1.8, 1);
  const mediaScale = clampFinite(content.mediaScale, 0.5, 1.8, 1);
  const headlineOffsetY = clampFinite(content.headlineOffsetY, -400, 400, 0);
  const sublineOffsetY = clampFinite(content.sublineOffsetY, -400, 400, 0);
  const mediaOffsetY = clampFinite(content.mediaOffsetY, -400, 400, 0);

  const bgRot = normalizeAngleDeg(content.bgRotation, 5);
  const headlineRot = normalizeAngleDeg(content.headlineRotation, 5);
  const sublineRot = normalizeAngleDeg(content.sublineRotation, 5);
  const mediaRot = normalizeAngleDeg(content.mediaRotation, 5);

  return (
    <InspectorAccordion
      title="5. Transform & Rotation"
      isOpen={isOpen}
      onToggle={onToggle}
    >
      <div className="px-3 pb-3 pt-1 grid grid-cols-2 gap-2.5">
        <RangeField
          label="Headline Scale"
          valueText={`${headlineScale.toFixed(2)}×`}
          value={headlineScale}
          min={0.5}
          max={1.8}
          step={0.05}
          onChange={(val: number) =>
            studioRuntime.updateSelectedMarker({
              content: { headlineScale: val },
            })
          }
        />
        <RangeField
          label="Media Scale"
          valueText={`${mediaScale.toFixed(2)}×`}
          value={mediaScale}
          min={0.5}
          max={1.8}
          step={0.05}
          onChange={(val: number) =>
            studioRuntime.updateSelectedMarker({
              content: { mediaScale: val },
            })
          }
        />
        <RangeField
          label="Headline Y"
          valueText={`${Math.round(headlineOffsetY)}px`}
          value={headlineOffsetY}
          min={-400}
          max={400}
          step={10}
          onChange={(val: number) =>
            studioRuntime.updateSelectedMarker({
              content: { headlineOffsetY: val },
            })
          }
        />
        <RangeField
          label="Subline Y"
          valueText={`${Math.round(sublineOffsetY)}px`}
          value={sublineOffsetY}
          min={-400}
          max={400}
          step={10}
          onChange={(val: number) =>
            studioRuntime.updateSelectedMarker({
              content: { sublineOffsetY: val },
            })
          }
        />
        <RangeField
          label="Media / Card Y Offset"
          valueText={`${Math.round(mediaOffsetY)}px`}
          value={mediaOffsetY}
          min={-400}
          max={400}
          step={10}
          colSpan2
          onChange={(val: number) =>
            studioRuntime.updateSelectedMarker({
              content: { mediaOffsetY: val },
            })
          }
        />
        <RangeField
          label="Bg Rotation"
          valueText={`${bgRot}°`}
          value={bgRot}
          min={0}
          max={360}
          step={5}
          onChange={(val: number) =>
            studioRuntime.updateSelectedMarker({
              content: { bgRotation: normalizeAngleDeg(val, 5) },
            })
          }
        />
        <RangeField
          label="Headline Rot"
          valueText={`${headlineRot}°`}
          value={headlineRot}
          min={0}
          max={360}
          step={5}
          onChange={(val: number) =>
            studioRuntime.updateSelectedMarker({
              content: { headlineRotation: normalizeAngleDeg(val, 5) },
            })
          }
        />
        <RangeField
          label="Subline Rot"
          valueText={`${sublineRot}°`}
          value={sublineRot}
          min={0}
          max={360}
          step={5}
          onChange={(val: number) =>
            studioRuntime.updateSelectedMarker({
              content: { sublineRotation: normalizeAngleDeg(val, 5) },
            })
          }
        />
        <RangeField
          label="Media Rot"
          valueText={`${mediaRot}°`}
          value={mediaRot}
          min={0}
          max={360}
          step={5}
          onChange={(val: number) =>
            studioRuntime.updateSelectedMarker({
              content: { mediaRotation: normalizeAngleDeg(val, 5) },
            })
          }
        />
      </div>
    </InspectorAccordion>
  );
});
