import { memo } from "react";
import { useShallow } from "zustand/react/shallow";
import {
  projectStore,
  selectSelectedAudioClip,
  useProjectStore,
} from "@studio/store/project-store";
import { studioRuntime } from "@studio/studio-runtime";
import { InspectorAccordion, RangeField } from "./InspectorControls";

export default memo(function AudioClipInspector() {
  const clip = useProjectStore(
    useShallow((s) => {
      const c = selectSelectedAudioClip(s);
      if (!c) return null;
      return {
        id: c.id,
        assetId: c.assetId,
        label: c.label,
        trackIndex: c.trackIndex,
        startTime: c.startTime,
        duration: c.duration,
        volume: c.volume,
        muted: Boolean(c.muted),
        fadeIn: c.fadeIn || 0,
        fadeOut: c.fadeOut || 0,
      };
    })
  );

  const assetName = useProjectStore((s) => {
    if (!clip) return "";
    if (clip.assetId === "demo-beat") return "Demo Beat 128 BPM";
    return s.assets.find((a) => a.id === clip.assetId)?.name || clip.label;
  });

  if (!clip) return null;

  return (
    <div className="flex-1 min-h-0 overflow-y-auto bg-studio-dock p-2.5 space-y-2.5 text-xs">
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/10">
        <div className="min-w-0">
          <div className="text-xs font-semibold text-sky-300 truncate">
            Pista de Audio
          </div>
          <div className="text-2xs text-slate-400 truncate">{assetName}</div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            title="Volver a editar la escena"
            onClick={() => projectStore.getState().setInspectorFocus("text")}
            className="px-2 py-1 rounded bg-studio-surface hover:bg-studio-elevated border border-white/10 text-2xs text-slate-200 cursor-pointer"
          >
            ← Escena
          </button>
          <button
            type="button"
            title="Eliminar este clip de audio"
            onClick={() => studioRuntime.deleteAudioClip(clip.id)}
            className="px-2 py-1 rounded bg-studio-surface hover:bg-rose-950/50 border border-white/10 text-2xs text-rose-400 cursor-pointer"
          >
            Borrar
          </button>
        </div>
      </div>

      <button
        type="button"
        onClick={() =>
          studioRuntime.openMediaPicker({ mode: "audio-clip", clipId: clip.id })
        }
        className="w-full py-1.5 px-3 rounded bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/30 text-xs-tight font-semibold text-sky-100 cursor-pointer"
      >
        Cambiar audio en Galería / Subir
      </button>

      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-0.5">
          <span className="text-2xs text-slate-400">Nombre</span>
          <input
            type="text"
            value={clip.label}
            onChange={(e) =>
              studioRuntime.updateAudioClip(clip.id, { label: e.target.value })
            }
            className="bg-studio-surface border border-white/10 rounded px-2 py-1 text-xs-tight text-slate-100"
          />
        </label>
        <label className="flex flex-col gap-0.5">
          <span className="text-2xs text-slate-400">Canal audio</span>
          <input
            type="number"
            min={1}
            step={1}
            value={clip.trackIndex + 1}
            onChange={(e) =>
              studioRuntime.updateAudioClip(clip.id, {
                trackIndex: Math.max(
                  0,
                  (Number.parseInt(e.target.value, 10) || 1) - 1
                ),
              })
            }
            className="bg-studio-surface border border-white/10 rounded px-2 py-1 font-mono text-xs-tight text-slate-100"
          />
        </label>
        <label className="flex flex-col gap-0.5">
          <span className="text-2xs text-slate-400">Inicio (s)</span>
          <input
            type="number"
            min={0}
            step={0.1}
            value={clip.startTime}
            onChange={(e) =>
              studioRuntime.updateAudioClip(clip.id, {
                startTime: Number.parseFloat(e.target.value) || 0,
              })
            }
            className="bg-studio-surface border border-white/10 rounded px-2 py-1 font-mono text-xs-tight text-slate-100"
          />
        </label>
        <label className="flex flex-col gap-0.5">
          <span className="text-2xs text-slate-400">Duración (s)</span>
          <input
            type="number"
            min={0.25}
            step={0.1}
            value={clip.duration}
            onChange={(e) =>
              studioRuntime.updateAudioClip(clip.id, {
                duration: Math.max(
                  0.25,
                  Number.parseFloat(e.target.value) || 1
                ),
              })
            }
            className="bg-studio-surface border border-white/10 rounded px-2 py-1 font-mono text-xs-tight text-slate-100"
          />
        </label>
      </div>

      <div className="border-t border-white/10 pt-2 space-y-2">
        <RangeField
          label="Volumen"
          valueText={`${Math.round(clip.volume * 100)}%`}
          value={clip.volume}
          min={0}
          max={1.5}
          step={0.05}
          onChange={(volume) =>
            studioRuntime.updateAudioClip(clip.id, { volume })
          }
        />
        <label className="flex items-center gap-2 text-xs-tight text-slate-200 cursor-pointer">
          <input
            type="checkbox"
            checked={clip.muted}
            onChange={(e) =>
              studioRuntime.updateAudioClip(clip.id, {
                muted: e.target.checked,
              })
            }
            className="accent-sky-400"
          />
          <span>Silenciar solo este clip</span>
        </label>
      </div>

      <InspectorAccordion
        title="Fades opcionales"
        hint={`${clip.fadeIn.toFixed(1)}s / ${clip.fadeOut.toFixed(1)}s`}
        defaultOpen={clip.fadeIn > 0 || clip.fadeOut > 0}
      >
        <div className="grid grid-cols-2 gap-2">
          <RangeField
            label="Fade In"
            valueText={`${clip.fadeIn.toFixed(1)}s`}
            value={clip.fadeIn}
            min={0}
            max={5}
            step={0.1}
            onChange={(fadeIn) =>
              studioRuntime.updateAudioClip(clip.id, { fadeIn })
            }
          />
          <RangeField
            label="Fade Out"
            valueText={`${clip.fadeOut.toFixed(1)}s`}
            value={clip.fadeOut}
            min={0}
            max={5}
            step={0.1}
            onChange={(fadeOut) =>
              studioRuntime.updateAudioClip(clip.id, { fadeOut })
            }
          />
        </div>
      </InspectorAccordion>
    </div>
  );
});
