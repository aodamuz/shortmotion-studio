import { useState } from "react";
import {
  type ProjectStoreState,
  selectSelectedMarker,
  useProjectStore,
} from "@studio/store/project-store";
import { studioRuntime } from "@studio/studio-runtime";
import type { SceneMarker } from "@studio/types";
import BackgroundMediaColorsSection from "./inspector/BackgroundMediaColorsSection";
import EffectsAudioSection from "./inspector/EffectsAudioSection";
import TimingCameraSection from "./inspector/TimingCameraSection";
import TransformRotationSection from "./inspector/TransformRotationSection";
import TypographySection from "./inspector/TypographySection";

type InspectorSectionId =
  | "timing"
  | "typography"
  | "media"
  | "effects"
  | "transform";

export default function SceneInspector() {
  const marker = useProjectStore(selectSelectedMarker);
  const markers = useProjectStore((s: ProjectStoreState) => s.script.markers);
  const canDelete = markers.length > 1;
  const activeIndex = Math.max(
    0,
    markers.findIndex((m: SceneMarker) => m.id === marker.id)
  );
  const [openSection, setOpenSection] = useState<InspectorSectionId | null>(
    "timing"
  );

  const toggleSection = (id: InspectorSectionId) => {
    setOpenSection((prev: InspectorSectionId | null) =>
      prev === id ? null : id
    );
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-studio-dock text-xs overflow-hidden">
      <div className="px-3 py-2 border-b border-white/10 bg-studio-bar flex items-center justify-between gap-2 shrink-0">
        <button
          type="button"
          onClick={() => studioRuntime.closeSceneInspector()}
          className="px-2.5 py-1 text-xs font-medium bg-studio-surface hover:bg-studio-elevated text-slate-200 border border-white/10 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          ← Scenes
        </button>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            disabled={!canDelete}
            aria-label="Previous scene"
            onClick={() => studioRuntime.stepSelectedMarker(-1)}
            className={`px-2 py-1 text-xs font-semibold bg-studio-surface hover:bg-studio-elevated text-slate-200 border border-white/10 rounded transition-colors whitespace-nowrap shrink-0 ${
              !canDelete ? "opacity-40 cursor-not-allowed" : "cursor-pointer"
            }`}
          >
            ‹
          </button>
          <button
            type="button"
            disabled={!canDelete}
            aria-label="Next scene"
            onClick={() => studioRuntime.stepSelectedMarker(1)}
            className={`px-2 py-1 text-xs font-semibold bg-studio-surface hover:bg-studio-elevated text-slate-200 border border-white/10 rounded transition-colors whitespace-nowrap shrink-0 ${
              !canDelete ? "opacity-40 cursor-not-allowed" : "cursor-pointer"
            }`}
          >
            ›
          </button>
          <button
            type="button"
            disabled={!canDelete}
            onClick={() => studioRuntime.deleteSelectedMarker()}
            className={`px-2.5 py-1 text-xs-tight text-rose-400 hover:text-rose-300 font-medium whitespace-nowrap shrink-0 ${
              !canDelete ? "opacity-40 cursor-not-allowed" : "cursor-pointer"
            }`}
          >
            Delete
          </button>
        </div>
      </div>

      <div className="px-3.5 py-2.5 border-b border-white/10 bg-studio-panel/60 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="w-2.5 h-2.5 rounded-sm shrink-0"
            style={{ backgroundColor: marker.markerColor || "#FF4D2E" }}
          />
          <h2 className="text-xs font-semibold text-white truncate">
            {String(activeIndex + 1).padStart(2, "0")}. {marker.label}
          </h2>
        </div>
        <span className="text-xs-tight font-mono tabular-nums text-slate-400 shrink-0">
          {marker.startTime.toFixed(2)}s · {marker.duration.toFixed(1)}s
        </span>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-white/10">
        <TimingCameraSection
          marker={marker}
          isOpen={openSection === "timing"}
          onToggle={() => toggleSection("timing")}
        />
        <TypographySection
          markerId={marker.id}
          content={marker.content}
          isOpen={openSection === "typography"}
          onToggle={() => toggleSection("typography")}
        />
        <BackgroundMediaColorsSection
          content={marker.content}
          isOpen={openSection === "media"}
          onToggle={() => toggleSection("media")}
        />
        <EffectsAudioSection
          content={marker.content}
          isOpen={openSection === "effects"}
          onToggle={() => toggleSection("effects")}
        />
        <TransformRotationSection
          content={marker.content}
          isOpen={openSection === "transform"}
          onToggle={() => toggleSection("transform")}
        />
      </div>
    </div>
  );
}
