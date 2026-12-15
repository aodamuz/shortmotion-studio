import {
  type ProjectStoreState,
  useProjectStore,
} from "@studio/store/project-store";
import { studioRuntime } from "@studio/studio-runtime";
import type { BundledAssetEntry } from "@studio/types";
import MarkerList from "./MarkerList";
import SceneInspector from "./SceneInspector";
import { InitialAssetsContext } from "./useStudioAssets";

interface MarkersPanelProps {
  initialAssets?: BundledAssetEntry[];
}

export default function MarkersPanel({
  initialAssets = [],
}: MarkersPanelProps) {
  const visible = useProjectStore(
    (s: ProjectStoreState) => s.sidebarTab === "markers"
  );
  const inspectorOpen = useProjectStore(
    (s: ProjectStoreState) => s.inspectorOpen
  );
  const markerCount = useProjectStore(
    (s: ProjectStoreState) => s.script.markers.length
  );
  const setJsonModalOpen = useProjectStore(
    (s: ProjectStoreState) => s.setJsonModalOpen
  );

  return (
    <InitialAssetsContext.Provider value={initialAssets}>
      <section
        className={`${
          visible ? "flex" : "hidden"
        } flex-1 min-h-0 flex-col overflow-hidden`}
      >
        {inspectorOpen ? (
          <SceneInspector />
        ) : (
          <>
            <div className="px-3.5 py-2 border-b border-white/10 flex items-center justify-between gap-2 bg-studio-bar shrink-0">
              <div className="text-xs text-slate-400 tabular-nums truncate">
                <span className="font-semibold text-slate-200">Scenes</span>
                <span aria-hidden="true" className="mx-1.5 text-slate-600">
                  ·
                </span>
                <span>
                  {markerCount} {markerCount === 1 ? "scene" : "scenes"}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => studioRuntime.addMarker()}
                  className="px-2.5 py-1 text-xs font-medium bg-studio-elevated hover:bg-studio-hover text-slate-100 border border-white/10 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  + Scene
                </button>
                <button
                  type="button"
                  onClick={() => setJsonModalOpen(true)}
                  className="px-2.5 py-1 text-xs font-medium bg-studio-surface hover:bg-studio-elevated text-slate-300 border border-white/10 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  JSON
                </button>
              </div>
            </div>

            <MarkerList />
          </>
        )}
      </section>
    </InitialAssetsContext.Provider>
  );
}
