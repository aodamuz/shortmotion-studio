import { memo } from "react";
import { useShallow } from "zustand/react/shallow";
import { LAYER_LABELS } from "@studio/core/options";
import { DEFAULT_LAYER_ORDER } from "@studio/core/presets";
import { selectSelectedMarker, useProjectStore } from "@studio/store/project-store";
import { studioRuntime } from "@studio/studio-runtime";
import type { InspectorFocus, SceneLayerType } from "@studio/types";
import { InspectorAccordion } from "./InspectorControls";

export default memo(function LayerOrderSection({
  activeFocus,
}: {
  activeFocus: InspectorFocus;
}) {
  const setFocus = useProjectStore((s) => s.setInspectorFocus);
  const state = useProjectStore(
    useShallow((s) => {
      const m = selectSelectedMarker(s);
      const { background: bg, video, image, text, procedural } = m.layers;
      return {
        layerOrderKey: (m.layerOrder?.length
          ? m.layerOrder
          : DEFAULT_LAYER_ORDER
        ).join(","),
        bgVisible: bg.visible,
        videoVisible: video.visible,
        imageVisible: image.visible,
        textVisible: text.visible,
        proceduralVisible: procedural.visible,
        bgHint: bg.mode === "none" ? "Vacío" : bg.mode,
        videoHint: !video.mediaId
          ? "Vacío"
          : video.naturalDuration && m.duration > video.naturalDuration + 0.02
            ? "Loop"
            : "Video",
        imageHint: image.mediaId ? "Imagen" : "Vacío",
        proceduralHint: procedural.preset === "none" ? "Vacío" : procedural.preset,
        textHint: text.headline.trim() ? "Activo" : "Vacío",
      };
    })
  );

  const layerOrder = state.layerOrderKey.split(",") as SceneLayerType[];
  const visibilityByLayer: Record<SceneLayerType, boolean> = {
    background: state.bgVisible,
    video: state.videoVisible,
    image: state.imageVisible,
    text: state.textVisible,
    procedural: state.proceduralVisible,
  };
  const hintByLayer: Record<SceneLayerType, string> = {
    background: state.bgHint,
    video: state.videoHint,
    image: state.imageHint,
    text: state.textHint,
    procedural: state.proceduralHint,
  };

  const visibleLayersCount = layerOrder.filter(
    (k) => visibilityByLayer[k]
  ).length;

  return (
    <InspectorAccordion
      title="Orden y Visibilidad de Capas"
      hint={`${visibleLayersCount}/5 activas`}
    >
      <div className="space-y-1">
        {layerOrder.map((layerKey, idx) => {
          const isVisible = visibilityByLayer[layerKey];
          const isFocused = activeFocus === layerKey;
          return (
            <div
              key={layerKey}
              className={`flex items-center gap-1.5 px-2 py-1 rounded border transition-colors ${
                isFocused
                  ? "bg-studio-elevated border-studio-accent/60"
                  : "bg-studio-surface/70 border-white/5 hover:border-white/20"
              }`}
            >
              <button
                type="button"
                title={isVisible ? "Ocultar capa" : "Mostrar capa"}
                onClick={() => studioRuntime.toggleLayerVisibility(layerKey)}
                className={`text-2xs px-1 rounded cursor-pointer ${
                  isVisible ? "text-slate-200" : "text-slate-600 line-through"
                }`}
              >
                {isVisible ? "ON" : "OFF"}
              </button>

              <button
                type="button"
                onClick={() => setFocus(layerKey)}
                className="flex-1 min-w-0 flex items-center justify-between gap-2 text-left cursor-pointer"
              >
                <span
                  className={`text-xs-tight font-medium truncate ${
                    isFocused ? "text-white" : "text-slate-300"
                  }`}
                >
                  {LAYER_LABELS[layerKey]}
                </span>
                <span className="text-2xs text-slate-400 truncate max-w-20">
                  {hintByLayer[layerKey]}
                </span>
              </button>

              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  disabled={idx === 0}
                  title="Subir prioridad (tapa capas inferiores)"
                  onClick={() =>
                    studioRuntime.moveSelectedLayerInOrder(layerKey, "up")
                  }
                  className="px-1 text-2xs text-slate-400 hover:text-white disabled:opacity-25 cursor-pointer"
                >
                  ↑
                </button>
                <button
                  type="button"
                  disabled={idx === layerOrder.length - 1}
                  title="Bajar prioridad"
                  onClick={() =>
                    studioRuntime.moveSelectedLayerInOrder(layerKey, "down")
                  }
                  className="px-1 text-2xs text-slate-400 hover:text-white disabled:opacity-25 cursor-pointer"
                >
                  ↓
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </InspectorAccordion>
  );
});
