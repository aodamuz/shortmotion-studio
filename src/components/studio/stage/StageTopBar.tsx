import { memo, useEffect, useRef, useState } from "react";
import { getStageDimensions } from "@studio/core/math";
import { usePlaybackStore } from "@studio/store/playback-store";
import { projectStore, useProjectStore } from "@studio/store/project-store";
import { studioRuntime } from "@studio/studio-runtime";

const ActiveSceneSummary = memo(function ActiveSceneSummary() {
  const activeSceneLabel = usePlaybackStore((s) => s.activeSceneLabel);
  const aspectRatio = useProjectStore((s) => s.script.aspectRatio);
  const dims = getStageDimensions(aspectRatio);

  return (
    <div className="flex items-center gap-2 min-w-0 text-xs text-slate-400">
      <span className="font-medium text-slate-200 truncate">
        {activeSceneLabel || "Escena 1"}
      </span>
      <span aria-hidden="true" className="text-slate-600">
        ·
      </span>
      <span className="font-mono text-2xs text-slate-400 whitespace-nowrap tabular-nums">
        {dims.width}×{dims.height}
      </span>
    </div>
  );
});

const StageErrorBanner = memo(function StageErrorBanner() {
  const status = useProjectStore((s) => s.mediaUploadStatus);

  if (!status?.isError) return null;

  return (
    <div
      role="alert"
      className="w-full px-2.5 py-1 mt-1.5 rounded-md bg-rose-950/80 border border-rose-500/40 text-rose-200 text-xs-tight flex items-center justify-between gap-2 shrink-0"
    >
      <span className="truncate">{status.message}</span>
      <button
        type="button"
        aria-label="Cerrar aviso"
        onClick={() => projectStore.getState().setMediaUploadStatus(null)}
        className="text-rose-300 hover:text-white font-semibold px-1 cursor-pointer shrink-0"
      >
        ×
      </button>
    </div>
  );
});

const ProjectOptionsMenu = memo(function ProjectOptionsMenu({
  onClose,
}: {
  onClose: () => void;
}) {
  const aspectRatio = useProjectStore((s) => s.script.aspectRatio);
  const fps = useProjectStore((s) => s.script.fps);
  const isDemoLoaded = useProjectStore((s) => s.isDemoLoaded);

  return (
    <div
      role="menu"
      className="absolute right-0 top-full mt-1.5 w-60 rounded-lg bg-studio-elevated border border-white/15 shadow-xl p-2 space-y-2 z-50 text-xs"
    >
      <div className="space-y-1">
        <div className="text-2xs font-medium text-slate-400 px-1">
          Pantalla / Relación de aspecto
        </div>
        <div
          role="group"
          aria-label="Proporción de video"
          className="grid grid-cols-2 gap-1 p-0.5 rounded bg-studio-bg border border-white/10"
        >
          <button
            type="button"
            aria-pressed={aspectRatio === "9:16"}
            onClick={() => studioRuntime.setAspectRatio("9:16")}
            className={`py-1 rounded text-xs-tight font-semibold cursor-pointer transition-colors ${
              aspectRatio === "9:16"
                ? "bg-studio-active text-white"
                : "text-slate-400 hover:text-white"
            }`}
          >
            9:16 Vertical
          </button>
          <button
            type="button"
            aria-pressed={aspectRatio === "16:9"}
            onClick={() => studioRuntime.setAspectRatio("16:9")}
            className={`py-1 rounded text-xs-tight font-semibold cursor-pointer transition-colors ${
              aspectRatio === "16:9"
                ? "bg-studio-active text-white"
                : "text-slate-400 hover:text-white"
            }`}
          >
            16:9 Horizontal
          </button>
        </div>
      </div>

      <div className="space-y-1">
        <div className="text-2xs font-medium text-slate-400 px-1">
          Cuadros por segundo
        </div>
        <div
          role="group"
          aria-label="Export Frame Rate"
          className="grid grid-cols-2 gap-1 p-0.5 rounded bg-studio-bg border border-white/10"
        >
          <button
            type="button"
            aria-pressed={fps === 30}
            onClick={() => studioRuntime.setFps(30)}
            className={`py-1 rounded font-mono text-xs-tight font-semibold cursor-pointer transition-colors ${
              fps === 30
                ? "bg-studio-active text-white"
                : "text-slate-400 hover:text-white"
            }`}
          >
            30 FPS
          </button>
          <button
            type="button"
            aria-pressed={fps === 60}
            onClick={() => studioRuntime.setFps(60)}
            className={`py-1 rounded font-mono text-xs-tight font-semibold cursor-pointer transition-colors ${
              fps === 60
                ? "bg-studio-active text-white"
                : "text-slate-400 hover:text-white"
            }`}
          >
            60 FPS
          </button>
        </div>
      </div>

      <div className="border-t border-white/10 pt-1.5 flex flex-col gap-0.5">
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            onClose();
            studioRuntime.loadBlankProject();
          }}
          className={`w-full text-left px-2 py-1.5 rounded text-xs transition-colors cursor-pointer flex items-center justify-between ${
            !isDemoLoaded
              ? "bg-studio-active text-white font-semibold"
              : "text-slate-200 hover:bg-white/10"
          }`}
        >
          <span>Nuevo en blanco</span>
          {!isDemoLoaded && (
            <span className="text-2xs text-studio-accent">Activo</span>
          )}
        </button>
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            onClose();
            studioRuntime.loadDemoProject();
          }}
          className={`w-full text-left px-2 py-1.5 rounded text-xs transition-colors cursor-pointer flex items-center justify-between ${
            isDemoLoaded
              ? "bg-studio-active text-white font-semibold"
              : "text-slate-200 hover:bg-white/10"
          }`}
        >
          <span>Cargar Demo</span>
          {isDemoLoaded && (
            <span className="text-2xs text-studio-accent">Activo</span>
          )}
        </button>
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            onClose();
            projectStore.getState().setJsonModalOpen(true);
          }}
          className="w-full text-left px-2 py-1.5 rounded text-xs text-slate-200 hover:bg-white/10 transition-colors cursor-pointer"
        >
          Editar / Importar JSON
        </button>
      </div>
    </div>
  );
});

const ProjectOptionsDropdown = memo(function ProjectOptionsDropdown() {
  const aspectRatio = useProjectStore((s) => s.script.aspectRatio);
  const fps = useProjectStore((s) => s.script.fps);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!optionsOpen) return;
    const handleDocClick = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node | null)
      ) {
        setOptionsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOptionsOpen(false);
    };
    document.addEventListener("click", handleDocClick);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("click", handleDocClick);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [optionsOpen]);

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        title="Proyecto, relación de aspecto (9:16 / 16:9), FPS y JSON"
        aria-haspopup="menu"
        aria-expanded={optionsOpen}
        onClick={() => {
          projectStore.getState().setExportMenuOpen(false);
          setOptionsOpen((v) => !v);
        }}
        className="h-7 px-2.5 rounded-md bg-studio-panel hover:bg-studio-elevated border border-white/10 text-xs-tight font-medium text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
      >
        <svg
          width="13"
          height="13"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden="true"
          className="text-slate-400"
        >
          <path d="M4 6h16M4 12h16M4 18h10" strokeLinecap="round" />
        </svg>
        <span className="font-mono tabular-nums">
          {aspectRatio} · {fps}p
        </span>
        <svg
          width="11"
          height="11"
          viewBox="0 0 12 12"
          fill="none"
          aria-hidden="true"
          className="text-slate-400"
        >
          <path
            d="M3 4.5L6 7.5L9 4.5"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>

      {optionsOpen && (
        <ProjectOptionsMenu onClose={() => setOptionsOpen(false)} />
      )}
    </div>
  );
});

const ExportMenuDropdown = memo(function ExportMenuDropdown() {
  const exportMenuOpen = useProjectStore((s) => s.exportMenuOpen);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!exportMenuOpen) return;
    const handleDocClick = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node | null)
      ) {
        projectStore.getState().setExportMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") projectStore.getState().setExportMenuOpen(false);
    };
    document.addEventListener("click", handleDocClick);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("click", handleDocClick);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [exportMenuOpen]);

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        title="Exportar video o proyecto portable"
        aria-haspopup="menu"
        aria-expanded={exportMenuOpen}
        aria-controls="export-menu"
        onClick={() =>
          projectStore.getState().setExportMenuOpen(!exportMenuOpen)
        }
        className="h-7 bg-studio-accent hover:bg-studio-accentHover text-white font-semibold text-xs-tight px-3 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 focus:outline-none focus:ring-2 focus:ring-studio-accent"
      >
        <span>Exportar</span>
        <svg
          width="11"
          height="11"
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
              projectStore.getState().setExportMenuOpen(false);
              void studioRuntime.startOfflineExport();
            }}
            className="w-full text-left px-3 py-2 text-xs text-white hover:bg-white/10 transition-colors cursor-pointer flex flex-col gap-0.5"
          >
            <span className="font-semibold">Exportar Video (MP4 / WebM)</span>
            <span className="text-2xs text-slate-400">
              Renderizado con audio mezclado
            </span>
          </button>
          <div className="my-1 border-t border-white/10" />
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              projectStore.getState().setExportMenuOpen(false);
              studioRuntime.exportBundleZip();
            }}
            className="w-full text-left px-3 py-2 text-xs text-white hover:bg-white/10 transition-colors cursor-pointer flex flex-col gap-0.5"
          >
            <span className="font-semibold">Exportar JSON + Assets (.zip)</span>
            <span className="text-2xs text-slate-400">
              project.json con media/
            </span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              projectStore.getState().setExportMenuOpen(false);
              studioRuntime.exportJsonOnly();
            }}
            className="w-full text-left px-3 py-2 text-xs text-slate-200 hover:bg-white/10 transition-colors cursor-pointer flex flex-col gap-0.5"
          >
            <span className="font-medium">Descargar solo JSON</span>
            <span className="text-2xs text-slate-400">
              Referencias limpias /api/media/...
            </span>
          </button>
        </div>
      )}
    </div>
  );
});

export default function StageTopBar() {
  return (
    <header className="w-full flex flex-col shrink-0 relative z-30 pb-1.5">
      <div className="w-full h-8 flex items-center justify-between gap-3">
        <ActiveSceneSummary />

        <div className="flex items-center gap-1.5 shrink-0">
          <ProjectOptionsDropdown />
          <ExportMenuDropdown />
        </div>
      </div>

      <StageErrorBanner />
    </header>
  );
}
