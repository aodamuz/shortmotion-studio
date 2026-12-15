import {
  type ProjectStoreState,
  useProjectStore,
} from "@studio/store/project-store";
import { studioRuntime } from "@studio/studio-runtime";

export default function OfflineExportModal() {
  const exportProgress = useProjectStore(
    (s: ProjectStoreState) => s.exportProgress
  );

  if (!exportProgress.open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-export-title"
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="w-full max-w-md bg-studio-panel border border-white/15 rounded-xl shadow-2xl p-6 flex flex-col gap-4">
        <div>
          <h2
            id="modal-export-title"
            className="font-display font-bold text-lg text-white"
          >
            Offline Frame-by-Frame Export
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            {exportProgress.subtitle}
          </p>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-mono tabular-nums">
            <span className="text-slate-200">
              {exportProgress.frameCounter}
            </span>
            <span className="text-studio-accent font-semibold">
              {exportProgress.percent}%
            </span>
          </div>
          <div className="w-full h-2.5 bg-studio-bg rounded-full overflow-hidden border border-white/10">
            <div
              className="h-full bg-studio-accent transition-none"
              style={{ width: `${exportProgress.percent}%` }}
            />
          </div>
        </div>

        <p className="text-xs text-slate-400">{exportProgress.detail}</p>

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={() => studioRuntime.cancelOfflineExport()}
            className="px-4 py-1.5 rounded-md bg-studio-surface hover:bg-studio-elevated border border-white/10 text-xs font-semibold text-slate-200 cursor-pointer"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
