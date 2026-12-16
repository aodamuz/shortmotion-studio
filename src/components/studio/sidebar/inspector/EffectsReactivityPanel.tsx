import { memo } from "react";
import { useShallow } from "zustand/react/shallow";
import {
  AUDIO_BAND_OPTIONS,
  PARTICLE_STYLE_OPTIONS,
  SCENE_EFFECT_OPTIONS,
} from "@studio/core/options";
import { selectSelectedMarker, useProjectStore } from "@studio/store/project-store";
import { studioRuntime } from "@studio/studio-runtime";
import type { SceneMarker } from "@studio/types";
import { InspectorSelect, RangeField } from "./InspectorControls";

const AUDIO_TARGET_OPTIONS = [
  ["scalePulse", "Pulso escala"],
  ["shake", "Sacudida"],
  ["rotateSwing", "Giro rítmico"],
  ["bounceY", "Rebote vertical"],
  ["glowFlash", "Destello flash"],
  ["bgAndParticles", "Fondo y partículas"],
] as const;

export default memo(function EffectsReactivityPanel() {
  const fx = useProjectStore(
    useShallow((s) => {
      const m = selectSelectedMarker(s);
      return {
        sceneEffect: m.sceneEffect,
        sceneEffectIntensity: m.sceneEffectIntensity,
        particleStyle: m.particleStyle,
        particleDensity: m.particleDensity,
        audioEnabled: m.audioReaction.enabled,
        audioSensitivity: m.audioReaction.sensitivity,
        audioBand: m.audioReaction.band,
        scalePulse: m.audioReaction.targets.scalePulse,
        shake: m.audioReaction.targets.shake,
        rotateSwing: m.audioReaction.targets.rotateSwing,
        bounceY: m.audioReaction.targets.bounceY,
        glowFlash: m.audioReaction.targets.glowFlash,
        bgAndParticles: m.audioReaction.targets.bgAndParticles,
      };
    })
  );

  return (
    <div className="space-y-2.5">
      <div className="text-xs font-semibold text-white">
        Efectos y Reactividad al Audio
      </div>

      <div className="grid grid-cols-2 gap-2">
        <InspectorSelect
          label="Efecto overlay"
          value={fx.sceneEffect}
          options={SCENE_EFFECT_OPTIONS}
          onChange={(sceneEffect) =>
            studioRuntime.updateSelectedMarker({ sceneEffect })
          }
        />
        <RangeField
          label="Intensidad FX"
          valueText={`${Math.round(fx.sceneEffectIntensity * 100)}%`}
          value={fx.sceneEffectIntensity}
          min={0}
          max={2.0}
          step={0.05}
          onChange={(sceneEffectIntensity) =>
            studioRuntime.updateSelectedMarker({ sceneEffectIntensity })
          }
        />
      </div>

      <div className="grid grid-cols-2 gap-2">
        <InspectorSelect
          label="Partículas"
          value={fx.particleStyle}
          options={PARTICLE_STYLE_OPTIONS}
          onChange={(particleStyle) =>
            studioRuntime.updateSelectedMarker({ particleStyle })
          }
        />
        <RangeField
          label="Densidad"
          valueText={`${Math.round(fx.particleDensity * 100)}%`}
          value={fx.particleDensity}
          min={0}
          max={2.0}
          step={0.05}
          onChange={(particleDensity) =>
            studioRuntime.updateSelectedMarker({ particleDensity })
          }
        />
      </div>

      <div className="border-t border-white/10 pt-2.5 space-y-2">
        <label className="flex items-center justify-between gap-2 cursor-pointer">
          <span className="font-semibold text-slate-200">
            Reaccionar al audio en esta escena
          </span>
          <input
            type="checkbox"
            checked={fx.audioEnabled}
            onChange={(e) =>
              studioRuntime.updateSelectedMarker({
                audioReaction: { enabled: e.target.checked },
              })
            }
            className="accent-studio-accent"
          />
        </label>

        {fx.audioEnabled && (
          <>
            <RangeField
              label="Sensibilidad"
              valueText={`${Math.round(fx.audioSensitivity * 100)}%`}
              value={fx.audioSensitivity}
              min={0}
              max={3.0}
              step={0.05}
              onChange={(sensitivity) =>
                studioRuntime.updateSelectedMarker({
                  audioReaction: { sensitivity },
                })
              }
            />

            <InspectorSelect
              label="Banda de frecuencia"
              value={fx.audioBand}
              options={AUDIO_BAND_OPTIONS}
              onChange={(v) =>
                studioRuntime.updateSelectedMarker({
                  audioReaction: {
                    band: v as SceneMarker["audioReaction"]["band"],
                  },
                })
              }
            />

            <div className="grid grid-cols-2 gap-1.5 pt-1">
              {AUDIO_TARGET_OPTIONS.map(([key, label]) => (
                <label
                  key={key}
                  className="flex items-center gap-1.5 text-2xs text-slate-300 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={fx[key]}
                    onChange={(e) =>
                      studioRuntime.updateSelectedMarker({
                        audioReaction: {
                          targets: { [key]: e.target.checked },
                        },
                      })
                    }
                    className="accent-studio-accent"
                  />
                  <span className="truncate">{label}</span>
                </label>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
});
