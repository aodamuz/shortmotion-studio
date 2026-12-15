import { memo } from "react";
import {
  type ProjectStoreState,
  useProjectStore,
} from "@studio/store/project-store";
import type { AssetCategory } from "@studio/types";

const FILTER_OPTIONS: Array<{ id: AssetCategory; label: string }> = [
  { id: "all", label: "All" },
  { id: "images", label: "Images" },
  { id: "backgrounds", label: "Backgrounds" },
  { id: "videos", label: "Videos" },
  { id: "audio", label: "Audio" },
  { id: "uploaded", label: "Uploaded" },
];

const FILTER_BASE_CLASS =
  "px-2 py-0.5 text-xs-tight rounded whitespace-nowrap shrink-0 cursor-pointer transition-colors ";
const FILTER_ACTIVE_CLASS = `${FILTER_BASE_CLASS}font-semibold bg-studio-elevated text-white`;
const FILTER_IDLE_CLASS = `${FILTER_BASE_CLASS}font-medium text-slate-400 hover:text-white`;

export default memo(function AssetFilterBar() {
  const activeFilter = useProjectStore(
    (s: ProjectStoreState) => s.activeAssetFilter
  );
  const setAssetFilter = useProjectStore(
    (s: ProjectStoreState) => s.setAssetFilter
  );

  return (
    <div
      role="tablist"
      aria-label="Filter assets by category"
      className="shrink-0 flex flex-wrap items-center gap-1"
    >
      {FILTER_OPTIONS.map((opt: { id: AssetCategory; label: string }) => {
        const active = activeFilter === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => setAssetFilter(opt.id)}
            className={active ? FILTER_ACTIVE_CLASS : FILTER_IDLE_CLASS}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
});
