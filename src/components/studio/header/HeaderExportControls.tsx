import { type ChangeEvent, useEffect, useRef } from "react";
import {
  type ProjectStoreState,
  useProjectStore,
} from "@studio/store/project-store";
import { studioRuntime } from "@studio/studio-runtime";

export default function HeaderExportControls() {
  const fps = useProjectStore((s: ProjectStoreState) => s.script.fps);
  const exportModeLabel = useProjectStore(
    (s: ProjectStoreState) => s.exportModeLabel
  );
  const exportMenuOpen = useProjectStore(
    (s: ProjectStoreState) => s.exportMenuOpen
  );
  const setExportMenuOpen = useProjectStore(
    (s: ProjectStoreState) => s.setExportMenuOpen
  );

  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!exportMenuOpen) return;

    const handleDocClick = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node | null)
      ) {
        setExportMenuOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setExportMenuOpen(false);
      }
    };

    document.addEventListener("click", handleDocClick);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("click", handleDocClick);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [exportMenuOpen, setExportMenuOpen]);

  return (
    <div className="flex items-center gap-2.5 shrink-0">
      <span className="sr-only">{exportModeLabel}</span>
      <label htmlFor="fps-selector" className="sr-only">
        Export Frame Rate
      </label>
      <select
        id="fps-selector"
        aria-label="Export Frame Rate"
        value={String(fps)}
        onChange={(e: ChangeEvent<HTMLSelectElement>) =>
          studioRuntime.setFps(Number(e.target.value) === 60 ? 60 : 30)
        }
        className="bg-studio-surface border border-white/10 rounded-md px-2 py-1 text-xs font-mono text-slate-200 focus:outline-none focus:ring-2 focus:ring-studio-accent whitespace-nowrap shrink-0 cursor-pointer"
      >
        <option value="30">30 FPS</option>
        <option value="60">60 FPS</option>
      </select>

      <div ref={containerRef} className="relative shrink-0">
        <button
          type="button"
          aria-haspopup="menu"
          aria-expanded={exportMenuOpen}
          aria-controls="export-menu"
          onClick={() => setExportMenuOpen(!exportMenuOpen)}
          className="bg-studio-accent hover:bg-studio-accentHover text-white font-semibold text-xs px-3.5 py-1.5 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 focus:outline-none focus:ring-2 focus:ring-studio-accent focus:ring-offset-2 focus:ring-offset-studio-dock"
        >
          <span>Export</span>
          <svg
            width="12"
            height="12"
            viewBox="0 0 12 12"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M3 4.5L6 7.5L9 4.5"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>

        {exportMenuOpen && (
          <div
            id="export-menu"
            role="menu"
            className="absolute right-0 top-full mt-1.5 w-60 rounded-lg bg-studio-elevated border border-white/15 shadow-xl py-1 z-50"
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setExportMenuOpen(false);
                void studioRuntime.startOfflineExport();
              }}
              className="w-full text-left px-3 py-2 text-xs text-white hover:bg-white/10 transition-colors cursor-pointer flex flex-col gap-0.5"
            >
              <span className="font-semibold">Export Video (MP4 / WebM)</span>
              <span className="text-2xs text-slate-400">
                Deterministic frame-by-frame render
              </span>
            </button>
            <div className="my-1 border-t border-white/10" />
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setExportMenuOpen(false);
                studioRuntime.exportBundleZip();
              }}
              className="w-full text-left px-3 py-2 text-xs text-white hover:bg-white/10 transition-colors cursor-pointer flex flex-col gap-0.5"
            >
              <span className="font-semibold">Export JSON + Assets (.zip)</span>
              <span className="text-2xs text-slate-400">
                project.json with referenced media/
              </span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setExportMenuOpen(false);
                studioRuntime.exportJsonOnly();
              }}
              className="w-full text-left px-3 py-2 text-xs text-slate-200 hover:bg-white/10 transition-colors cursor-pointer flex flex-col gap-0.5"
            >
              <span className="font-medium">Download JSON only</span>
              <span className="text-2xs text-slate-400">
                Clean internal /api/media/... references
              </span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
