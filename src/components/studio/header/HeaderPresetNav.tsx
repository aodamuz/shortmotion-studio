import {
  type ProjectStoreState,
  useProjectStore,
} from "@studio/store/project-store";
import { studioRuntime } from "@studio/studio-runtime";

const PRESET_BASE_CLASS =
  "hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ";
const PRESET_ACTIVE_CLASS = `${PRESET_BASE_CLASS}text-white font-semibold border-b border-studio-accent pb-0.5`;
const PRESET_IDLE_CLASS = `${PRESET_BASE_CLASS}text-slate-400 font-medium`;

export default function HeaderPresetNav() {
  const activePreset = useProjectStore(
    (s: ProjectStoreState) => s.activePreset
  );
  const setJsonModalOpen = useProjectStore(
    (s: ProjectStoreState) => s.setJsonModalOpen
  );

  return (
    <nav className="order-3 sm:order-none w-full sm:w-auto flex items-center justify-between sm:justify-start gap-3 sm:gap-4 text-xs font-medium text-slate-400 min-w-0 pt-1 sm:pt-0 border-t border-white/5 sm:border-t-0">
      <button
        type="button"
        title="Load Estilo Diario Promo"
        onClick={() => studioRuntime.loadPreset("apparel")}
        className={
          activePreset === "apparel" ? PRESET_ACTIVE_CLASS : PRESET_IDLE_CLASS
        }
      >
        Estilo Diario
      </button>
      <button
        type="button"
        title="Load AERO-X1 Demo"
        onClick={() => studioRuntime.loadPreset("demo")}
        className={
          activePreset === "demo" ? PRESET_ACTIVE_CLASS : PRESET_IDLE_CLASS
        }
      >
        AERO-X1
      </button>
      <button
        type="button"
        title="Edit Script JSON"
        onClick={() => setJsonModalOpen(true)}
        className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        JSON
      </button>
      <button
        type="button"
        title="Jump to Portal x1000"
        onClick={() => studioRuntime.jumpToPortal()}
        className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        Portal
      </button>
    </nav>
  );
}
