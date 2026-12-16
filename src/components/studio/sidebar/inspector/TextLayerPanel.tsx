import { memo, useCallback } from "react";
import { useShallow } from "zustand/react/shallow";
import {
  HIGHLIGHT_STYLE_OPTIONS,
  KINETIC_STYLE_OPTIONS,
  SPLIT_MODE_OPTIONS,
} from "@studio/core/options";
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

type TextLayerPatch = Partial<SceneMarker["layers"]["text"]>;

function updateTextLayer(patch: TextLayerPatch): void {
  studioRuntime.updateSelectedMarker({ layers: { text: patch } });
}

export default memo(function TextLayerPanel() {
  const text = useProjectStore(
    useShallow((s) => {
      const t = selectSelectedMarker(s).layers.text;
      return {
        visible: t.visible,
        headline: t.headline,
        highlightWordsText: (t.highlightWords || []).join(","),
        highlightStyle: t.highlightStyle,
        subline: t.subline,
        kineticStyle: t.kineticStyle,
        splitMode: t.splitMode,
        textColor: t.textColor,
        accentColor: t.accentColor,
        scale: t.scale,
        rotation: t.rotation,
        opacity: t.opacity,
        x: t.x,
        y: t.y,
        sublineX: t.sublineX,
        sublineY: t.sublineY,
        animation: t.animation,
        animSpeed: t.animSpeed,
        animIntensity: t.animIntensity,
      };
    })
  );

  const toggleVisible = useCallback(
    () => studioRuntime.toggleLayerVisibility("text"),
    []
  );
  const centerTitle = useCallback(
    (axis: "both" | "x" | "y") => studioRuntime.centerSelectedLayer("text", axis),
    []
  );
  const centerSubline = useCallback(
    (axis: "both" | "x" | "y") =>
      studioRuntime.centerSelectedLayer("subline", axis),
    []
  );

  return (
    <div className="space-y-2.5">
      <LayerHeaderBar
        title="Capa: Texto"
        visible={text.visible}
        onToggleVisible={toggleVisible}
      />

      <label className="flex flex-col gap-0.5">
        <span className="text-2xs text-slate-400">
          Titular (usa | para saltar línea)
        </span>
        <input
          type="text"
          placeholder="Escribe titular o deja vacío"
          value={text.headline}
          onChange={(e) => updateTextLayer({ headline: e.target.value })}
          className="bg-studio-surface border border-white/10 rounded px-2 py-1 text-xs-tight text-slate-100"
        />
      </label>

      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-0.5">
          <span className="text-2xs text-slate-400">Palabras clave</span>
          <input
            type="text"
            placeholder="CAPAS,3D"
            value={text.highlightWordsText}
            onChange={(e) =>
              updateTextLayer({
                highlightWords: e.target.value
                  .split(",")
                  .map((w) => w.trim())
                  .filter(Boolean),
              })
            }
            className="bg-studio-surface border border-white/10 rounded px-2 py-1 text-xs-tight text-slate-100"
          />
        </label>
        <InspectorSelect
          label="Resaltado"
          value={text.highlightStyle}
          options={HIGHLIGHT_STYLE_OPTIONS}
          onChange={(v) =>
            updateTextLayer({
              highlightStyle:
                v as SceneMarker["layers"]["text"]["highlightStyle"],
            })
          }
        />
      </div>

      <label className="flex flex-col gap-0.5">
        <span className="text-2xs text-slate-400">
          Subtítulo (separado por comas)
        </span>
        <input
          type="text"
          placeholder="Opcional"
          value={text.subline}
          onChange={(e) => updateTextLayer({ subline: e.target.value })}
          className="bg-studio-surface border border-white/10 rounded px-2 py-1 text-xs-tight text-slate-100"
        />
      </label>

      <div className="grid grid-cols-2 gap-2">
        <InspectorSelect
          label="Entrada cinética"
          value={text.kineticStyle}
          options={KINETIC_STYLE_OPTIONS}
          onChange={(v) =>
            updateTextLayer({
              kineticStyle: v as SceneMarker["layers"]["text"]["kineticStyle"],
            })
          }
        />
        <InspectorSelect
          label="Dividir texto"
          value={text.splitMode}
          options={SPLIT_MODE_OPTIONS}
          onChange={(v) =>
            updateTextLayer({ splitMode: v as "words" | "chars" })
          }
        />
      </div>

      <div className="grid grid-cols-2 gap-2">
        <InspectorColorInput
          label="Color texto"
          value={text.textColor}
          onChange={(textColor) => updateTextLayer({ textColor })}
        />
        <InspectorColorInput
          label="Color acento"
          value={text.accentColor}
          onChange={(accentColor) => updateTextLayer({ accentColor })}
        />
      </div>

      <div className="grid grid-cols-3 gap-2">
        <RangeField
          label="Escala"
          valueText={`${Math.round(text.scale * 100)}%`}
          value={text.scale}
          min={0.3}
          max={2.5}
          step={0.05}
          onChange={(scale) => updateTextLayer({ scale })}
        />
        <RangeField
          label="Rotación"
          valueText={`${Math.round(text.rotation)}°`}
          value={text.rotation}
          min={-180}
          max={180}
          step={1}
          onChange={(rotation) => updateTextLayer({ rotation })}
        />
        <RangeField
          label="Opacidad"
          valueText={`${Math.round(text.opacity * 100)}%`}
          value={text.opacity}
          min={0}
          max={1}
          step={0.05}
          onChange={(opacity) => updateTextLayer({ opacity })}
        />
      </div>

      <PositionCenterAccordion
        title="Posición Titular (arrastrable)"
        x={text.x}
        y={text.y}
        onChangeX={(x) => updateTextLayer({ x })}
        onChangeY={(y) => updateTextLayer({ y })}
        onCenter={centerTitle}
      />

      <PositionCenterAccordion
        title="Posición Subtítulo"
        x={text.sublineX}
        y={text.sublineY}
        onChangeX={(sublineX) => updateTextLayer({ sublineX })}
        onChangeY={(sublineY) => updateTextLayer({ sublineY })}
        onCenter={centerSubline}
      />

      <LayerAnimationAccordion
        animation={text.animation}
        speed={text.animSpeed}
        intensity={text.animIntensity}
        onChange={updateTextLayer}
      />
    </div>
  );
});
