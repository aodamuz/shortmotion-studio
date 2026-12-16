import { memo, useEffect } from "react";
import { projectStore, useProjectStore } from "@studio/store/project-store";
import { studioRuntime } from "@studio/studio-runtime";
import type { BundledAssetEntry } from "@studio/types";
import MarkersPanel from "./MarkersPanel";
import ActiveAudioCard from "./media/ActiveAudioCard";
import MediaDropzone from "./media/MediaDropzone";
import MediaLibraryList from "./media/MediaLibraryList";

interface StudioSidebarPanelProps {
  initialAssets?: BundledAssetEntry[];
}

const SidebarTopBar = memo(function SidebarTopBar() {
  const isScenes = useProjectStore((s) => s.sidebarTab === "scenes");
  const markerCount = useProjectStore((s) => s.script.markers.length);

  return (
    <div className="h-10 px-2 border-b border-white/10 bg-studio-dock flex items-center justify-between gap-1.5 shrink-0">
      <div
        role="tablist"
        aria-label="Navegación del panel lateral"
        className="flex items-center gap-1 p-0.5 rounded-md bg-studio-bg border border-white/10 min-w-0"
      >
        <button
          type="button"
          role="tab"
          aria-selected={isScenes}
          title="Editor de escenas, capas y efectos"
          onClick={() => studioRuntime.switchSidebarTab("scenes")}
          className={`px-2 py-1 rounded text-xs-tight font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
            isScenes
              ? "bg-studio-elevated text-white"
              : "text-slate-400 hover:text-white"
          }`}
        >
          <svg
            width="12"
            height="12"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" />
          </svg>
          <span>Escenas</span>
          <span className="font-mono text-2xs text-slate-400 tabular-nums">
            {markerCount}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={!isScenes}
          title="Galería de imágenes, videos y pistas de audio"
          onClick={() => studioRuntime.switchSidebarTab("media")}
          className={`px-2 py-1 rounded text-xs-tight font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
            !isScenes
              ? "bg-studio-elevated text-white"
              : "text-slate-400 hover:text-white"
          }`}
        >
          <svg
            width="12"
            height="12"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <rect x="3" y="3" width="18" height="18" rx="2" />
            <circle cx="8.5" cy="8.5" r="1.5" />
            <path d="M21 15l-5-5L5 21" />
          </svg>
          <span>Galería</span>
        </button>
      </div>

      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          title="Añadir nueva escena en Canal 1"
          onClick={() => {
            studioRuntime.switchSidebarTab("scenes");
            studioRuntime.addMarker(0);
          }}
          className="h-7 px-2 rounded bg-studio-surface hover:bg-studio-elevated border border-white/10 text-2xs font-semibold text-slate-200 whitespace-nowrap cursor-pointer transition-colors"
        >
          + Escena
        </button>
        <button
          type="button"
          title="Añadir pista de audio desde galería o archivo"
          onClick={() => studioRuntime.openMediaPicker({ mode: "audio-clip" })}
          className="h-7 px-2 rounded bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/30 text-2xs font-semibold text-sky-200 whitespace-nowrap cursor-pointer transition-colors"
        >
          + Audio
        </button>
      </div>
    </div>
  );
});

const MediaLibrarySection = memo(function MediaLibrarySection() {
  const visible = useProjectStore((s) => s.sidebarTab === "media");

  return (
    <section
      className={`${
        visible ? "flex" : "hidden"
      } flex-1 min-h-0 flex-col p-3 gap-3 overflow-hidden`}
    >
      <ActiveAudioCard />
      <MediaDropzone />
      <MediaLibraryList />
    </section>
  );
});

export default function StudioSidebarPanel({
  initialAssets = [],
}: StudioSidebarPanelProps) {
  useEffect(() => {
    projectStore.getState().hydrateInitialAssets(initialAssets);
  }, [initialAssets]);

  return (
    <>
      <SidebarTopBar />
      <MarkersPanel />
      <MediaLibrarySection />
    </>
  );
}
