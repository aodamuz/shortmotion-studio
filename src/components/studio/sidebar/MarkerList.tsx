import { memo } from "react";
import {
  type ProjectStoreState,
  useProjectStore,
} from "@studio/store/project-store";
import { studioRuntime } from "@studio/studio-runtime";
import type { SceneMarker } from "@studio/types";

interface MarkerItemProps {
  marker: SceneMarker;
  index: number;
  isSelected: boolean;
}

const MarkerItem = memo(function MarkerItem({
  marker,
  index,
  isSelected,
}: MarkerItemProps) {
  return (
    <div
      onDoubleClick={() => studioRuntime.openSceneInspector(marker.id)}
      className={`w-full rounded-lg border transition-colors flex items-stretch gap-1.5 p-1.5 ${
        isSelected
          ? "bg-studio-elevated border-studio-accent/70 text-white"
          : "bg-studio-card border-white/10 text-slate-300 hover:border-white/25"
      }`}
    >
      <button
        type="button"
        onClick={() => studioRuntime.selectMarker(marker.id, true)}
        className="flex-1 min-w-0 text-left px-1.5 py-1 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-studio-accent/70"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="w-2.5 h-2.5 rounded-sm shrink-0"
              style={{ backgroundColor: marker.markerColor || "#FF4D2E" }}
            />
            <span className="text-xs font-semibold truncate">
              {String(index + 1).padStart(2, "0")}. {marker.label}
            </span>
          </div>
          <span className="text-xs-tight font-mono tabular-nums text-slate-400 shrink-0">
            {marker.startTime.toFixed(2)}s
          </span>
        </div>
        <div className="mt-1 text-xs-tight text-slate-400 truncate">
          {marker.transition} · {marker.duration.toFixed(1)}s ·{" "}
          {marker.content.headline.replace(/\|/g, " ")}
        </div>
      </button>

      <button
        type="button"
        aria-label={`Edit scene ${marker.label}`}
        onClick={() => studioRuntime.openSceneInspector(marker.id)}
        className="px-2.5 self-center py-1.5 text-xs-tight font-medium rounded bg-studio-surface hover:bg-studio-hover text-slate-200 border border-white/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        Edit
      </button>
    </div>
  );
});

export default function MarkerList() {
  const markers = useProjectStore((s: ProjectStoreState) => s.script.markers);
  const selectedMarkerId = useProjectStore(
    (s: ProjectStoreState) => s.selectedMarkerId
  );

  return (
    <div className="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-2 bg-studio-dock">
      {markers.map((marker: SceneMarker, idx: number) => (
        <MarkerItem
          key={marker.id}
          marker={marker}
          index={idx}
          isSelected={marker.id === selectedMarkerId}
        />
      ))}
    </div>
  );
}
