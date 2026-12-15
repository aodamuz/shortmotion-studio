import { createContext, useContext, useMemo } from "react";
import {
  type ProjectStoreState,
  useProjectStore,
} from "@studio/store/project-store";
import {
  bundledEntriesToSummaries,
  type MediaAssetSummary,
  PROCEDURAL_CORE_SUMMARY,
} from "@studio/store/studio-helpers";
import type { BundledAssetEntry } from "@studio/types";

export const InitialAssetsContext = createContext<BundledAssetEntry[]>([]);

export function useStudioAssets(): MediaAssetSummary[] {
  const initialAssets = useContext(InitialAssetsContext);
  const storeAssets = useProjectStore((s: ProjectStoreState) => s.assets);
  const assetsHydrated = useProjectStore(
    (s: ProjectStoreState) => s.assetsHydrated
  );

  return useMemo(() => {
    if (!assetsHydrated && initialAssets.length > 0) {
      return [PROCEDURAL_CORE_SUMMARY, ...bundledEntriesToSummaries(initialAssets)];
    }
    return storeAssets;
  }, [assetsHydrated, initialAssets, storeAssets]);
}
