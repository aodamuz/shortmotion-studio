import {
  type ProjectStoreState,
  useProjectStore,
} from "@studio/store/project-store";
import { studioRuntime } from "@studio/studio-runtime";

const TAB_BASE_CLASS =
  "flex-1 py-1.5 px-3 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ";
const TAB_ACTIVE_CLASS = `${TAB_BASE_CLASS}bg-studio-elevated text-white`;
const TAB_IDLE_CLASS = `${TAB_BASE_CLASS}text-slate-400 hover:text-white`;

export default function SidebarTabSwitcher() {
  const sidebarTab = useProjectStore((s: ProjectStoreState) => s.sidebarTab);
  const isMarkers = sidebarTab === "markers";

  return (
    <div className="p-2.5 border-b border-white/10 flex items-center gap-1.5 bg-studio-bg shrink-0">
      <button
        type="button"
        aria-pressed={isMarkers}
        onClick={() => studioRuntime.switchSidebarTab("markers")}
        className={isMarkers ? TAB_ACTIVE_CLASS : TAB_IDLE_CLASS}
      >
        Scenes &amp; FX
      </button>
      <button
        type="button"
        aria-pressed={!isMarkers}
        onClick={() => studioRuntime.switchSidebarTab("media")}
        className={!isMarkers ? TAB_ACTIVE_CLASS : TAB_IDLE_CLASS}
      >
        Audio &amp; Media
      </button>
    </div>
  );
}
