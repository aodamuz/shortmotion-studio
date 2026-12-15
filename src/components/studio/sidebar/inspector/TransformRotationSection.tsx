import { memo } from "react";
import { clamp, normalizeAngleDeg } from "@studio/core/math";
import { studioRuntime } from "@studio/studio-runtime";
import type { SceneContent } from "@studio/types";
import RangeField from "./RangeField";

interface TransformRotationSectionProps {
  content: SceneContent;
}

export default memo(function TransformRotationSection({
  content,
}: TransformRotationSectionProps) {
  const headlineScale = Number.isFinite(content.headlineScale)
    ? clamp(Number(content.headlineScale), 0.5, 1.8)
    : 1;
  const mediaScale = Number.isFinite(content.mediaScale)
    ? clamp(Number(content.mediaScale), 0.5, 1.8)
    : 1;
  const headlineOffsetY = Number.isFinite(content.headlineOffsetY)
    ? clamp(Number(content.headlineOffsetY), -400, 400)
    : 0;
  const sublineOffsetY = Number.isFinite(content.sublineOffsetY)
    ? clamp(Number(content.sublineOffsetY), -400, 400)
    : 0;
  const mediaOffsetY = Number.isFinite(content.mediaOffsetY)
    ? clamp(Number(content.mediaOffsetY), -400, 400)
    : 0;

  const bgRot = normalizeAngleDeg(content.bgRotation, 5);
  const headlineRot = normalizeAngleDeg(content.headlineRotation, 5);
  const sublineRot = normalizeAngleDeg(content.sublineRotation, 5);
  const mediaRot = normalizeAngleDeg(content.mediaRotation, 5);

  return (
    <details className="group">
      <summary className="px-3 py-2 font-semibold text-slate-200 cursor-pointer select-none flex items-center justify-between hover:bg-white/5">
        <span>5. Transform &amp; Rotation</span>
        <span className="text-slate-500 text-2xs group-open:rotate-180 transition-transform">
          ▾
        </span>
      </summary>
      <div className="px-3 pb-3 pt-1 grid grid-cols-2 gap-2.5">
        <RangeField
          label="Headline Scale"
          valueText={`${headlineScale.toFixed(2)}×`}
          value={headlineScale}
          min={0.5}
          max={1.8}
          step={0.05}
          onChange={(val) =>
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
          onChange={(val) =>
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
          onChange={(val) =>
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
          onChange={(val) =>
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
          onChange={(val) =>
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
          onChange={(val) =>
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
          onChange={(val) =>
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
          onChange={(val) =>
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
          onChange={(val) =>
            studioRuntime.updateSelectedMarker({
              content: { mediaRotation: normalizeAngleDeg(val, 5) },
            })
          }
        />
      </div>
    </details>
  );
});
