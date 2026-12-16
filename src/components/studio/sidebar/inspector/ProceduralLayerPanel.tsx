import { memo, useCallback } from "react";
import { useShallow } from "zustand/react/shallow";
import { PROCEDURAL_PRESET_OPTIONS } from "@studio/core/options";
import { selectSelectedMarker, useProjectStore } from "@studio/store/project-store";
import { studioRuntime } from "@studio/studio-runtime";
import type { SceneMarker } from "@studio/types";
import {
  InspectorColorInput,
  InspectorSelect,
  LayerAnimationAccordion,
  LayerHeaderBar,
  PositionCenterAccordion,
  RangeField,
} from "./InspectorControls";

type ProceduralLayerPatch = Partial<SceneMarker["layers"]["procedural"]>;

function updateProceduralLayer(patch: ProceduralLayerPatch): void {
  studioRuntime.updateSelectedMarker({ layers: { procedural: patch } });
}

export default memo(function ProceduralLayerPanel() {
  const procedural = useProjectStore(
    useShallow((s) => selectSelectedMarker(s).layers.procedural)
  );

  const toggleVisible = useCallback(
    () => studioRuntime.toggleLayerVisibility("procedural"),
    []
  );
  const centerLayer = useCallback(
    (axis: "both" | "x" | "y") =>
      studioRuntime.centerSelectedLayer("procedural", axis),
    []
  );

  return (
    <div className="space-y-2.5">
      <LayerHeaderBar
        title="Capa: Gráficos 3D en Vivo"
        visible={procedural.visible}
        onToggleVisible={toggleVisible}
      />

      <InspectorSelect
        label="Figura / Efecto 3D"
        value={procedural.preset}
        options={PROCEDURAL_PRESET_OPTIONS}
        onChange={(v) =>
          updateProceduralLayer({
            preset: v as SceneMarker["layers"]["procedural"]["preset"],
          })
        }
      />

      {procedural.preset !== "none" && (
        <>
          <div className="grid grid-cols-2 gap-2">
            <InspectorColorInput
              label="Color primario"
              value={procedural.primaryColor}
              onChange={(primaryColor) =>
                updateProceduralLayer({ primaryColor })
              }
            />
            <InspectorColorInput
              label="Color secundario"
              value={procedural.secondaryColor}
              onChange={(secondaryColor) =>
                updateProceduralLayer({ secondaryColor })
              }
            />
          </div>

          <div className="grid grid-cols-3 gap-2">
            <RangeField
              label="Escala"
              valueText={`${Math.round(procedural.scale * 100)}%`}
              value={procedural.scale}
              min={0.2}
              max={2.5}
              step={0.05}
              onChange={(scale) => updateProceduralLayer({ scale })}
            />
            <RangeField
              label="Rotación"
              valueText={`${Math.round(procedural.rotation)}°`}
              value={procedural.rotation}
              min={-180}
              max={180}
              step={1}
              onChange={(rotation) => updateProceduralLayer({ rotation })}
            />
            <RangeField
              label="Opacidad"
              valueText={`${Math.round(procedural.opacity * 100)}%`}
              value={procedural.opacity}
              min={0}
              max={1}
              step={0.05}
              onChange={(opacity) => updateProceduralLayer({ opacity })}
            />
          </div>

          <PositionCenterAccordion
            title="Posición libre (arrastrable)"
            x={procedural.x}
            y={procedural.y}
            onChangeX={(x) => updateProceduralLayer({ x })}
            onChangeY={(y) => updateProceduralLayer({ y })}
            onCenter={centerLayer}
          />

          <LayerAnimationAccordion
            animation={procedural.animation}
            speed={procedural.animSpeed}
            intensity={procedural.animIntensity}
            onChange={updateProceduralLayer}
          />
        </>
      )}
    </div>
  );
});
