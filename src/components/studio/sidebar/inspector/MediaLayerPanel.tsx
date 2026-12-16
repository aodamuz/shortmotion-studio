import { memo } from "react";
import { useShallow } from "zustand/react/shallow";
import { MEDIA_FIT_OPTIONS, MEDIA_FRAME_OPTIONS } from "@studio/core/options";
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

export default memo(function MediaLayerPanel({
  mode,
}: {
  mode: "video" | "image";
}) {
  const isVideo = mode === "video";
  const layer = useProjectStore(
    useShallow((s) => selectSelectedMarker(s).layers[mode])
  );
  const markerDuration = useProjectStore((s) =>
    isVideo ? selectSelectedMarker(s).duration : 0
  );
  const assetMeta = useProjectStore(
    useShallow((s) => {
      if (!layer.mediaId) return { name: undefined, duration: undefined };
      const asset = s.assets.find((a) => a.id === layer.mediaId);
      return { name: asset?.name, duration: asset?.duration };
    })
  );

  const updateLayer = (patch: Partial<SceneMarker["layers"]["video"]>) => {
    studioRuntime.updateSelectedMarker({
      layers: isVideo ? { video: patch } : { image: patch },
    });
  };

  const videoNatDur = layer.naturalDuration ?? assetMeta.duration;
  const isVideoLooping = Boolean(
    isVideo && layer.mediaId && videoNatDur && markerDuration > videoNatDur + 0.02
  );
  const badge =
    isVideo && layer.mediaId
      ? isVideoLooping
        ? `Loop (${videoNatDur?.toFixed(1)}s)`
        : `Normal${videoNatDur ? ` (${videoNatDur.toFixed(1)}s)` : ""}`
      : undefined;

  return (
    <div className="space-y-2.5">
      <LayerHeaderBar
        title={isVideo ? "Capa: Video" : "Capa: Imagen"}
        badge={badge}
        visible={layer.visible}
        onToggleVisible={() => studioRuntime.toggleLayerVisibility(mode)}
      />

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => studioRuntime.openMediaPicker({ mode })}
          className="flex-1 py-1.5 px-2.5 rounded bg-studio-elevated hover:bg-studio-hover border border-white/15 text-xs-tight font-semibold text-white cursor-pointer truncate"
        >
          {assetMeta.name ||
            (isVideo ? "Elegir Video / Subir" : "Elegir Imagen / Subir")}
        </button>
        {layer.mediaId && (
          <button
            type="button"
            title="Quitar archivo asignado"
            onClick={() =>
              updateLayer({
                mediaId: "",
                ...(isVideo ? { naturalDuration: undefined } : {}),
              })
            }
            className="px-2 py-1.5 rounded bg-studio-surface hover:bg-studio-elevated border border-white/10 text-2xs text-slate-300 cursor-pointer"
          >
            Vaciar
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <InspectorSelect
          label="Ajuste"
          value={layer.fitMode}
          options={MEDIA_FIT_OPTIONS}
          onChange={(v) => updateLayer({ fitMode: v as "cover" | "contain" })}
        />
        <InspectorSelect
          label="Marco"
          value={layer.frameStyle}
          options={MEDIA_FRAME_OPTIONS}
          onChange={(v) =>
            updateLayer({ frameStyle: v as "none" | "border" | "card" })
          }
        />
      </div>

      {layer.frameStyle !== "none" && (
        <InspectorColorInput
          label="Color del marco"
          value={layer.frameColor}
          onChange={(v) => updateLayer({ frameColor: v })}
        />
      )}

      <div className="grid grid-cols-3 gap-2">
        <RangeField
          label="Escala"
          valueText={`${Math.round(layer.scale * 100)}%`}
          value={layer.scale}
          min={0.2}
          max={2.5}
          step={0.05}
          onChange={(v) => updateLayer({ scale: v })}
        />
        <RangeField
          label="Rotación"
          valueText={`${Math.round(layer.rotation)}°`}
          value={layer.rotation}
          min={-180}
          max={180}
          step={1}
          onChange={(v) => updateLayer({ rotation: v })}
        />
        <RangeField
          label="Opacidad"
          valueText={`${Math.round(layer.opacity * 100)}%`}
          value={layer.opacity}
          min={0}
          max={1}
          step={0.05}
          onChange={(v) => updateLayer({ opacity: v })}
        />
      </div>

      <PositionCenterAccordion
        title="Posición libre (arrastrable)"
        x={layer.x}
        y={layer.y}
        onChangeX={(x) => updateLayer({ x })}
        onChangeY={(y) => updateLayer({ y })}
        onCenter={(axis) => studioRuntime.centerSelectedLayer(mode, axis)}
      />

      <LayerAnimationAccordion
        animation={layer.animation}
        speed={layer.animSpeed}
        intensity={layer.animIntensity}
        onChange={updateLayer}
      />
    </div>
  );
});
