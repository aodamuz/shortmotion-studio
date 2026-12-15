import {
  type ProjectStoreState,
  useProjectStore,
} from "@studio/store/project-store";
import ActiveAudioCard from "./media/ActiveAudioCard";
import MediaDropzone from "./media/MediaDropzone";
import MediaLibraryList from "./media/MediaLibraryList";

export default function MediaPanel() {
  const visible = useProjectStore(
    (s: ProjectStoreState) => s.sidebarTab === "media"
  );

  return (
    <section
      className={`${
        visible ? "flex" : "hidden"
      } flex-1 min-h-0 flex-col overflow-hidden p-3 gap-3`}
    >
      <ActiveAudioCard />
      <MediaDropzone />
      <MediaLibraryList />
    </section>
  );
}
