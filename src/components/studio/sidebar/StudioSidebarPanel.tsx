import type { BundledAssetEntry } from "@studio/types";
import MarkersPanel from "./MarkersPanel";
import MediaPanel from "./MediaPanel";
import SidebarTabSwitcher from "./SidebarTabSwitcher";
import { InitialAssetsContext } from "./useStudioAssets";

interface StudioSidebarPanelProps {
  initialAssets?: BundledAssetEntry[];
}

export default function StudioSidebarPanel({
  initialAssets = [],
}: StudioSidebarPanelProps) {
  return (
    <InitialAssetsContext.Provider value={initialAssets}>
      <SidebarTabSwitcher />
      <MarkersPanel />
      <MediaPanel />
    </InitialAssetsContext.Provider>
  );
}
