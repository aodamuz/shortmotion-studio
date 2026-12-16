import { memo } from "react";
import { useShallow } from "zustand/react/shallow";
import {
  BACKGROUND_MODE_OPTIONS,
  BG_WORLD_OPTIONS,
  GRADIENT_TYPE_OPTIONS,
  MEDIA_FIT_OPTIONS,
} from "@studio/core/options";
import { selectSelectedMarker, useProjectStore } from "@studio/store/project-store";
import { studioRuntime } from "@studio/studio-runtime";
import type { SceneMarker } from "@studio/types";
import {
  InspectorColorInput,
  InspectorSelect,
  LayerAnimationAccordion,
  LayerHeaderBar,
  RangeField,
} from "./InspectorControls";

export default memo(function BackgroundLayerPanel() {
  const bg = useProjectStore(
    useShallow((s) => selectSelectedMarker(s).layers.background)
  );
  const bgAssetName = useProjectStore((s) =>
    bg.mediaId ? s.assets.find((a) => a.id === bg.mediaId)?.name : undefined
  );

  return (
    <div className="space-y-2.5">
      <LayerHeaderBar
        title="Capa: Fondo"
        badge={bg.mode === "none" ? "Transparente" : bg.mode}
        visible={bg.visible}
        onToggleVisible={() => studioRuntime.toggleLayerVisibility("background")}
      />

      <InspectorSelect
        label="Tipo de fondo"
        value={bg.mode}
        options={BACKGROUND_MODE_OPTIONS}
        onChange={(v) =>
          studioRuntime.updateSelectedMarker({
            layers: {
              background: {
                mode: v as SceneMarker["layers"]["background"]["mode"],
              },
            },
          })
        }
      />

      {bg.mode === "solid" && (
        <InspectorColorInput
          label="Color sólido"
          value={bg.color}
          onChange={(v) =>
            studioRuntime.updateSelectedMarker({
              layers: { background: { color: v } },
            })
          }
        />
      )}

      {bg.mode === "gradient" && (
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <InspectorColorInput
              label="Color 1"
              value={bg.color}
              onChange={(v) =>
                studioRuntime.updateSelectedMarker({
                  layers: { background: { color: v } },
                })
              }
            />
            <InspectorColorInput
              label="Color 2"
              value={bg.secondaryColor}
              onChange={(v) =>
                studioRuntime.updateSelectedMarker({
                  layers: { background: { secondaryColor: v } },
                })
              }
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <InspectorSelect
              label="Degradado"
              value={bg.gradientType}
              options={GRADIENT_TYPE_OPTIONS}
              onChange={(v) =>
                studioRuntime.updateSelectedMarker({
                  layers: {
                    background: {
                      gradientType: v as "linear" | "radial",
                    },
                  },
                })
              }
            />
            <RangeField
              label="Ángulo"
              valueText={`${Math.round(bg.gradientAngle)}°`}
              value={bg.gradientAngle}
              min={0}
              max={360}
              step={5}
              onChange={(v) =>
                studioRuntime.updateSelectedMarker({
                  layers: { background: { gradientAngle: v } },
                })
              }
            />
          </div>
        </div>
      )}

      {bg.mode === "animated" && (
        <div className="space-y-2">
          <InspectorSelect
            label="Mundo animado (WebGL + Vector)"
            value={bg.world}
            options={BG_WORLD_OPTIONS}
            onChange={(v) =>
              studioRuntime.updateSelectedMarker({
                layers: {
                  background: {
                    world: v as SceneMarker["layers"]["background"]["world"],
                  },
                },
              })
            }
          />
          <RangeField
            label="Velocidad shader"
            valueText={`${bg.speed.toFixed(1)}x`}
            value={bg.speed}
            min={0.2}
            max={3.0}
            step={0.1}
            onChange={(v) =>
              studioRuntime.updateSelectedMarker({
                layers: { background: { speed: v } },
              })
            }
          />
          <div className="grid grid-cols-3 gap-1.5">
            <InspectorColorInput
              label="Base"
              value={bg.color}
              onChange={(v) =>
                studioRuntime.updateSelectedMarker({
                  layers: { background: { color: v } },
                })
              }
            />
            <InspectorColorInput
              label="Secundario"
              value={bg.secondaryColor}
              onChange={(v) =>
                studioRuntime.updateSelectedMarker({
                  layers: { background: { secondaryColor: v } },
                })
              }
            />
            <InspectorColorInput
              label="Acento"
              value={bg.accentColor}
              onChange={(v) =>
                studioRuntime.updateSelectedMarker({
                  layers: { background: { accentColor: v } },
                })
              }
            />
          </div>
        </div>
      )}

      {bg.mode === "media" && (
        <div className="space-y-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                studioRuntime.openMediaPicker({ mode: "background" })
              }
              className="flex-1 py-1.5 px-2.5 rounded bg-studio-elevated hover:bg-studio-hover border border-white/15 text-xs-tight font-semibold text-white cursor-pointer truncate"
            >
              {bgAssetName || "Elegir en Galería / Subir"}
            </button>
            {bg.mediaId && (
              <button
                type="button"
                onClick={() =>
                  studioRuntime.updateSelectedMarker({
                    layers: { background: { mediaId: "", mode: "none" } },
                  })
                }
                className="px-2 py-1.5 rounded bg-studio-surface hover:bg-studio-elevated border border-white/10 text-2xs text-slate-300 cursor-pointer"
              >
                Vaciar
              </button>
            )}
          </div>
          <InspectorSelect
            label="Ajuste"
            value={bg.fitMode}
            options={MEDIA_FIT_OPTIONS}
            onChange={(v) =>
              studioRuntime.updateSelectedMarker({
                layers: {
                  background: { fitMode: v as "cover" | "contain" },
                },
              })
            }
          />
        </div>
      )}

      <div className="grid grid-cols-2 gap-2">
        <RangeField
          label="Opacidad"
          valueText={`${Math.round(bg.opacity * 100)}%`}
          value={bg.opacity}
          min={0}
          max={1}
          step={0.05}
          onChange={(v) =>
            studioRuntime.updateSelectedMarker({
              layers: { background: { opacity: v } },
            })
          }
        />
        <RangeField
          label="Rotación"
          valueText={`${Math.round(bg.rotation)}°`}
          value={bg.rotation}
          min={-180}
          max={180}
          step={1}
          onChange={(v) =>
            studioRuntime.updateSelectedMarker({
              layers: { background: { rotation: v } },
            })
          }
        />
      </div>

      <LayerAnimationAccordion
        animation={bg.animation}
        speed={bg.animSpeed}
        intensity={bg.animIntensity}
        onChange={(p) =>
          studioRuntime.updateSelectedMarker({ layers: { background: p } })
        }
      />
    </div>
  );
});
