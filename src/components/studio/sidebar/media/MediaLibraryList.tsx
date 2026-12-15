import { memo, useMemo } from "react";
import { matchesAssetCategoryFilter } from "@studio/core/assets-catalog";
import { useProjectStore } from "@studio/store/project-store";
import {
  bundledEntriesToSummaries,
  PROCEDURAL_CORE_SUMMARY,
} from "@studio/store/studio-helpers";
import type { BundledAssetEntry } from "@studio/types";
import AssetFilterBar from "./AssetFilterBar";
import MediaAssetCard from "./MediaAssetCard";

interface MediaLibraryListProps {
  initialAssets?: BundledAssetEntry[];
}

export default memo(function MediaLibraryList({
  initialAssets,
}: MediaLibraryListProps) {
  const storeAssets = useProjectStore((s) => s.assets);
  const assetsHydrated = useProjectStore((s) => s.assetsHydrated);
  const activeAssetFilter = useProjectStore((s) => s.activeAssetFilter);

  const assets = useMemo(() => {
    if (!assetsHydrated && initialAssets && initialAssets.length > 0) {
      return [PROCEDURAL_CORE_SUMMARY, ...bundledEntriesToSummaries(initialAssets)];
    }
    return storeAssets;
  }, [assetsHydrated, initialAssets, storeAssets]);

  const filteredAssets = useMemo(
    () =>
      assets.filter((asset) =>
        matchesAssetCategoryFilter(
          asset.category,
          activeAssetFilter,
          asset.uploaded
        )
      ),
    [assets, activeAssetFilter]
  );

  return (
    <div className="flex-1 min-h-0 flex flex-col border-t border-white/10 pt-2.5 gap-2">
      <div className="flex items-center justify-between shrink-0">
        <span className="text-xs-tight font-semibold text-slate-200">
          Asset Library
        </span>
        <span className="text-xs-tight text-slate-400 tabular-nums">
          {filteredAssets.length} of {assets.length}
        </span>
      </div>

      <AssetFilterBar />

      <div className="flex-1 min-h-0 overflow-y-auto space-y-2 pr-1">
        {filteredAssets.length === 0 ? (
          <div className="p-4 rounded-lg border border-dashed border-white/10 text-center text-xs-tight text-slate-400">
            {activeAssetFilter === "videos"
              ? "No videos in storage/media/videos/ yet. Drop files above or click + Choose Files."
              : activeAssetFilter === "uploaded"
                ? "No custom files uploaded yet. Click + Choose Files to add your own."
                : "No resources in this category."}
          </div>
        ) : (
          filteredAssets.map((asset) => (
            <MediaAssetCard key={asset.id} asset={asset} />
          ))
        )}
      </div>
    </div>
  );
});
