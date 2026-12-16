import { memo, useEffect, useRef, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { selectSelectedMarker, useProjectStore } from "@studio/store/project-store";
import { studioRuntime } from "@studio/studio-runtime";
import SceneInspector from "./SceneInspector";

const SceneSelectorList = memo(function SceneSelectorList({
  onClose,
}: {
  onClose: () => void;
}) {
  const markers = useProjectStore((s) => s.script.markers);
  const selectedMarkerId = useProjectStore((s) => s.selectedMarkerId);
  const selectedAudioClipId = useProjectStore((s) => s.selectedAudioClipId);

  return (
    <div
      role="listbox"
      aria-label="Lista de escenas"
      className="absolute left-2.5 right-2.5 top-full mt-1 max-h-64 overflow-y-auto rounded-lg bg-studio-elevated border border-white/15 shadow-2xl p-1 space-y-0.5 z-50"
    >
      {markers.map((m, idx) => {
        const isSelected = m.id === selectedMarkerId && !selectedAudioClipId;
        const headlinePreview = m.layers.text.headline
          .replace(/\|/g, " ")
          .trim();
        return (
          <button
            key={m.id}
            type="button"
            role="option"
            aria-selected={isSelected}
            onClick={() => {
              studioRuntime.selectMarker(m.id, true);
              onClose();
            }}
            className={`w-full text-left px-2 py-1.5 rounded flex items-center justify-between gap-2 cursor-pointer transition-colors ${
              isSelected
                ? "bg-studio-active text-white"
                : "text-slate-300 hover:bg-white/10"
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="w-2 h-2 rounded-sm shrink-0"
                style={{ backgroundColor: m.markerColor || "#FF4D2E" }}
              />
              <div className="min-w-0">
                <div className="text-xs-tight font-semibold truncate">
                  {String(idx + 1).padStart(2, "0")}. {m.label}
                </div>
                {headlinePreview && (
                  <div className="text-2xs text-slate-400 truncate">
                    {headlinePreview}
                  </div>
                )}
              </div>
            </div>
            <div className="font-mono text-2xs text-slate-400 tabular-nums shrink-0">
              C{m.trackIndex + 1} · {m.startTime.toFixed(1)}s ({m.duration.toFixed(1)}s)
            </div>
          </button>
        );
      })}
    </div>
  );
});

const SceneSelectorDropdown = memo(function SceneSelectorDropdown() {
  const trigger = useProjectStore(
    useShallow((s) => {
      const m = selectSelectedMarker(s);
      const idx = s.script.markers.findIndex((item) => item.id === m.id);
      return {
        label: m.label,
        markerColor: m.markerColor || "#FF4D2E",
        trackIndex: m.trackIndex,
        duration: m.duration,
        canDelete: s.script.markers.length > 1,
        selectedIndex: idx >= 0 ? idx : 0,
      };
    })
  );

  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!dropdownOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node | null)
      ) {
        setDropdownOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDropdownOpen(false);
    };
    document.addEventListener("click", onDocClick);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("click", onDocClick);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [dropdownOpen]);

  return (
    <div
      ref={dropdownRef}
      className="relative px-2.5 py-1.5 border-b border-white/10 bg-studio-bar flex items-center gap-1.5 shrink-0"
    >
      <button
        type="button"
        title="Cambiar de escena"
        aria-haspopup="listbox"
        aria-expanded={dropdownOpen}
        onClick={() => setDropdownOpen((v) => !v)}
        className="flex-1 min-w-0 h-7 px-2 rounded bg-studio-surface hover:bg-studio-elevated border border-white/10 flex items-center justify-between gap-2 text-left cursor-pointer transition-colors"
      >
        <span className="flex items-center gap-1.5 min-w-0">
          <span
            className="w-2 h-2 rounded-sm shrink-0"
            style={{ backgroundColor: trigger.markerColor }}
          />
          <span className="text-xs-tight font-semibold text-white truncate">
            {String(trigger.selectedIndex + 1).padStart(2, "0")}. {trigger.label}
          </span>
        </span>
        <span className="flex items-center gap-1.5 shrink-0 font-mono text-2xs text-slate-400 tabular-nums">
          <span>C{trigger.trackIndex + 1}</span>
          <span>·</span>
          <span>{trigger.duration.toFixed(1)}s</span>
          <span className="text-slate-500">▾</span>
        </span>
      </button>

      <button
        type="button"
        disabled={!trigger.canDelete}
        title={
          trigger.canDelete
            ? "Eliminar escena seleccionada"
            : "Debe quedar al menos una escena"
        }
        aria-label="Eliminar escena actual"
        onClick={() => {
          setDropdownOpen(false);
          studioRuntime.deleteSelectedMarker();
        }}
        className={`h-7 w-7 rounded border border-white/10 bg-studio-surface flex items-center justify-center shrink-0 transition-colors ${
          trigger.canDelete
            ? "text-slate-400 hover:text-rose-400 hover:bg-rose-950/40 hover:border-rose-500/30 cursor-pointer"
            : "text-slate-600 opacity-40 cursor-not-allowed"
        }`}
      >
        <svg
          width="13"
          height="13"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden="true"
        >
          <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6" />
        </svg>
      </button>

      {dropdownOpen && (
        <SceneSelectorList onClose={() => setDropdownOpen(false)} />
      )}
    </div>
  );
});

export default memo(function MarkersPanel() {
  const visible = useProjectStore((s) => s.sidebarTab === "scenes");

  return (
    <section
      className={`${
        visible ? "flex" : "hidden"
      } flex-1 min-h-0 flex-col overflow-hidden`}
    >
      <SceneSelectorDropdown />
      <SceneInspector />
    </section>
  );
});
