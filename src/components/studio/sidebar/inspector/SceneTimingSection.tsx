import { memo } from "react";
import { useShallow } from "zustand/react/shallow";
import { CAMERA_RIG_OPTIONS, TRANSITION_OPTIONS } from "@studio/core/options";
import { selectSelectedMarker, useProjectStore } from "@studio/store/project-store";
import { studioRuntime } from "@studio/studio-runtime";
import { InspectorAccordion, InspectorSelect } from "./InspectorControls";

export default memo(function SceneTimingSection() {
  const { label, startTime, duration, trackIndex, transition, camera } =
    useProjectStore(
      useShallow((s) => {
        const m = selectSelectedMarker(s);
        return {
          label: m.label,
          startTime: m.startTime,
          duration: m.duration,
          trackIndex: m.trackIndex,
          transition: m.transition,
          camera: m.camera,
        };
      })
    );

  return (
    <InspectorAccordion
      title="Escena y Tiempo"
      hint={`${startTime.toFixed(1)}s · ${duration.toFixed(1)}s · C${trackIndex + 1}`}
    >
      <label className="flex flex-col gap-0.5">
        <span className="text-2xs text-slate-400">Nombre de escena</span>
        <input
          type="text"
          aria-label="Nombre de escena"
          value={label}
          onChange={(e) =>
            studioRuntime.updateSelectedMarker({ label: e.target.value })
          }
          className="bg-studio-surface border border-white/10 rounded px-2 py-1 text-xs-tight font-semibold text-white"
        />
      </label>

      <div className="grid grid-cols-3 gap-1.5">
        <label className="flex flex-col gap-0.5">
          <span className="text-2xs text-slate-400">Inicio (s)</span>
          <input
            type="number"
            min={0}
            step={0.1}
            value={startTime}
            onChange={(e) =>
              studioRuntime.updateSelectedMarker({
                startTime: Number.parseFloat(e.target.value) || 0,
              })
            }
            className="bg-studio-surface border border-white/10 rounded px-1.5 py-1 font-mono text-2xs text-slate-100"
          />
        </label>
        <label className="flex flex-col gap-0.5">
          <span className="text-2xs text-slate-400">Duración (s)</span>
          <input
            type="number"
            min={0.25}
            step={0.1}
            value={duration}
            onChange={(e) =>
              studioRuntime.updateSelectedMarker({
                duration: Number.parseFloat(e.target.value) || 0.25,
              })
            }
            className="bg-studio-surface border border-white/10 rounded px-1.5 py-1 font-mono text-2xs text-slate-100"
          />
        </label>
        <label className="flex flex-col gap-0.5">
          <span className="text-2xs text-slate-400">Canal (1=Top)</span>
          <input
            type="number"
            min={1}
            step={1}
            value={trackIndex + 1}
            onChange={(e) =>
              studioRuntime.updateSelectedMarker({
                trackIndex: Math.max(
                  0,
                  (Number.parseInt(e.target.value, 10) || 1) - 1
                ),
              })
            }
            className="bg-studio-surface border border-white/10 rounded px-1.5 py-1 font-mono text-2xs text-slate-100"
          />
        </label>
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        <InspectorSelect
          label="Transición"
          value={transition}
          options={TRANSITION_OPTIONS}
          onChange={(v) =>
            studioRuntime.updateSelectedMarker({ transition: v })
          }
        />
        <InspectorSelect
          label="Cámara"
          value={camera}
          options={CAMERA_RIG_OPTIONS}
          onChange={(v) =>
            studioRuntime.updateSelectedMarker({ camera: v })
          }
        />
      </div>
    </InspectorAccordion>
  );
});
