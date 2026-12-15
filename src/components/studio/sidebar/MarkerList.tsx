import { memo } from "react";
import { useProjectStore } from "@studio/store/project-store";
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
    <button
      type="button"
      onClick={() => studioRuntime.selectMarker(marker.id, true)}
      className={`w-full text-left p-2.5 rounded-lg border transition-colors cursor-pointer ${
        isSelected
          ? "bg-studio-elevated border-studio-accent/70 text-white"
          : "bg-studio-card border-white/10 text-slate-300 hover:border-white/25"
      }`}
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
  );
});

export default function MarkerList() {
  const markers = useProjectStore((s) => s.script.markers);
  const selectedMarkerId = useProjectStore((s) => s.selectedMarkerId);

  return (
    <div className="max-h-56 overflow-y-auto p-2.5 space-y-2 shrink-0 border-b border-white/10">
      {markers.map((marker, idx) => (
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
