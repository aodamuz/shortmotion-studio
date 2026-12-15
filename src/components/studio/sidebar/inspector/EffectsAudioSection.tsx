import { memo, useMemo } from "react";
import { clamp, clampFinite } from "@studio/core/math";
import {
  PARTICLE_STYLE_OPTIONS,
  SCENE_EFFECT_OPTIONS,
  SCENE_REACTIVITY_PRESETS,
  type StudioOption,
} from "@studio/core/options";
import {
  type ProjectStoreState,
  useProjectStore,
} from "@studio/store/project-store";
import { studioRuntime } from "@studio/studio-runtime";
import type { SceneContent } from "@studio/types";
import { InspectorAccordion, InspectorSelect } from "./InspectorControls";
import RangeField from "./RangeField";

interface EffectsAudioSectionProps {
  content: SceneContent;
  isOpen?: boolean;
  onToggle?: () => void;
}

export default memo(function EffectsAudioSection({
  content,
  isOpen,
  onToggle,
}: EffectsAudioSectionProps) {
  const globalAudioReactivity = useProjectStore(
    (s: ProjectStoreState) => s.script.audioReactivity
  );

  const fxIntensity = clampFinite(content.sceneEffectIntensity, 0, 2, 1);
  const particleDensity = clampFinite(content.particleDensity, 0, 2, 1);
  const masterReactivity = clampFinite(globalAudioReactivity, 0, 2, 1);

  const sceneReactivityValue =
    typeof content.audioReactivity === "number" &&
    Number.isFinite(content.audioReactivity)
      ? String(content.audioReactivity)
      : "";

  const sceneReactivityOptions = useMemo(() => {
    if (
      sceneReactivityValue === "" ||
      SCENE_REACTIVITY_PRESETS.some(
        (opt: StudioOption) => opt.value === sceneReactivityValue
      )
    ) {
      return SCENE_REACTIVITY_PRESETS;
    }
    const pct = Math.round(Number.parseFloat(sceneReactivityValue) * 100);
    return [
      ...SCENE_REACTIVITY_PRESETS,
      { value: sceneReactivityValue, label: `${pct}% Custom` },
    ];
  }, [sceneReactivityValue]);

  return (
    <InspectorAccordion
      title="4. Effects, Particles & Audio"
      isOpen={isOpen}
      onToggle={onToggle}
    >
      <div className="px-3 pb-3 pt-1 grid grid-cols-2 gap-2">
        <InspectorSelect
          label="Scene Overlay Effect"
          value={content.sceneEffect || "none"}
          options={SCENE_EFFECT_OPTIONS}
          colSpan2
          onChange={(val: string) =>
            studioRuntime.updateSelectedMarker({
              content: { sceneEffect: val },
            })
          }
        />

        <RangeField
          label="Overlay Intensity"
          valueText={`${Math.round(fxIntensity * 100)}%`}
          value={fxIntensity}
          min={0}
          max={2}
          step={0.1}
          colSpan2
          onChange={(val: number) =>
            studioRuntime.updateSelectedMarker({
              content: { sceneEffectIntensity: val },
            })
          }
        />

        <InspectorSelect
          label="Particles"
          value={content.particleStyle || "default"}
          options={PARTICLE_STYLE_OPTIONS}
          onChange={(val: string) =>
            studioRuntime.updateSelectedMarker({
              content: { particleStyle: val },
            })
          }
        />

        <RangeField
          label="Density"
          valueText={`${Math.round(particleDensity * 100)}%`}
          value={particleDensity}
          min={0}
          max={2}
          step={0.1}
          alignTop
          onChange={(val: number) =>
            studioRuntime.updateSelectedMarker({
              content: { particleDensity: val },
            })
          }
        />

        <RangeField
          label="Master Reactivity"
          valueText={`${Math.round(masterReactivity * 100)}%`}
          value={masterReactivity}
          min={0}
          max={2}
          step={0.05}
          alignTop
          onChange={(val: number) => studioRuntime.updateSelectedMarker({}, val)}
        />

        <InspectorSelect
          label="Scene Reactivity"
          value={sceneReactivityValue}
          options={sceneReactivityOptions}
          onChange={(raw: string) => {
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
        />
      </div>
    </InspectorAccordion>
  );
});
