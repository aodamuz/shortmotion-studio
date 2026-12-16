import { memo } from "react";
import { useShallow } from "zustand/react/shallow";
import { selectSelectedMarker, useProjectStore } from "@studio/store/project-store";
import type { InspectorFocus, SceneLayerType } from "@studio/types";

export type LayerTabId = SceneLayerType | "effects";

const LAYER_TABS: Array<{
  id: LayerTabId;
  shortLabel: string;
  tooltip: string;
}> = [
  { id: "text", shortLabel: "Texto", tooltip: "Capa de texto cinético y libre" },
  { id: "procedural", shortLabel: "3D", tooltip: "Gráficos 3D procedurales en vivo" },
  { id: "image", shortLabel: "Img", tooltip: "Capa de imagen con marco opcional" },
  { id: "video", shortLabel: "Vid", tooltip: "Capa de video (loop automático al estirar)" },
  { id: "background", shortLabel: "Fondo", tooltip: "Capa de fondo (color, degradado, animado o media)" },
  { id: "effects", shortLabel: "FX", tooltip: "Efectos visuales, partículas y reactividad al audio" },
];

function TabIcon({ id }: { id: LayerTabId }) {
  if (id === "text") {
    return (
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <path d="M4 7V4h16v3M9 20h6M12 4v16" />
      </svg>
    );
  }
  if (id === "procedural") {
    return (
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <path d="M12 2l8.5 5v10L12 22l-8.5-5V7L12 2z" />
        <path d="M12 22V12M20.5 7L12 12 3.5 7" />
      </svg>
    );
  }
  if (id === "image") {
    return (
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <rect x="3" y="3" width="18" height="18" rx="2" />
        <circle cx="8.5" cy="8.5" r="1.5" />
        <path d="M21 15l-5-5L5 21" />
      </svg>
    );
  }
  if (id === "video") {
    return (
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <rect x="2" y="5" width="14" height="14" rx="2" />
        <path d="M16 10l6-3v10l-6-3z" />
      </svg>
    );
  }
  if (id === "background") {
    return (
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <rect x="3" y="3" width="18" height="18" rx="2" />
        <path d="M3 15l6-6 4 4 8-8" />
      </svg>
    );
  }
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1" />
    </svg>
  );
}

export default memo(function InspectorLayerTabs({
  activeFocus,
}: {
  activeFocus: InspectorFocus;
}) {
  const setFocus = useProjectStore((s) => s.setInspectorFocus);
  const vis = useProjectStore(
    useShallow((s) => {
      const m = selectSelectedMarker(s);
      return {
        background: m.layers.background.visible,
        video: m.layers.video.visible,
        image: m.layers.image.visible,
        text: m.layers.text.visible,
        procedural: m.layers.procedural.visible,
      };
    })
  );

  return (
    <div
      role="tablist"
      aria-label="Capas y efectos de escena"
      className="grid grid-cols-6 border-b border-white/10 bg-studio-bar shrink-0"
    >
      {LAYER_TABS.map((tab) => {
        const isSelected = activeFocus === tab.id;
        const isHidden = tab.id !== "effects" && !vis[tab.id];
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={isSelected}
            title={tab.tooltip}
            onClick={() => setFocus(tab.id)}
            className={`py-1.5 px-1 flex flex-col items-center justify-center gap-0.5 border-b-2 transition-colors cursor-pointer ${
              isSelected
                ? "border-studio-accent bg-studio-elevated/80 text-white"
                : isHidden
                  ? "border-transparent text-slate-600 hover:text-slate-300"
                  : "border-transparent text-slate-400 hover:text-white hover:bg-white/5"
            }`}
          >
            <TabIcon id={tab.id} />
            <span className="text-[10px] font-medium leading-none truncate max-w-full">
              {tab.shortLabel}
            </span>
          </button>
        );
      })}
    </div>
  );
});
