import { useProjectStore } from "@studio/store/project-store";
import type { BundledAssetEntry } from "@studio/types";
import ActiveAudioCard from "./media/ActiveAudioCard";
import MediaDropzone from "./media/MediaDropzone";
import MediaLibraryList from "./media/MediaLibraryList";

interface MediaPanelProps {
  initialAssets?: BundledAssetEntry[];
}

export default function MediaPanel({ initialAssets }: MediaPanelProps) {
  const visible = useProjectStore((s) => s.sidebarTab === "media");

  return (
    <section
      className={`${
        visible ? "flex" : "hidden"
      } flex-1 min-h-0 flex-col overflow-hidden p-3 gap-3`}
    >
      <ActiveAudioCard />
      <MediaDropzone />
      <MediaLibraryList initialAssets={initialAssets} />
    </section>
  );
}
