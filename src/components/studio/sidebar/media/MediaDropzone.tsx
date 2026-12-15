import {
  type ChangeEvent,
  type DragEvent as ReactDragEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  memo,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  type ProjectStoreState,
  useProjectStore,
} from "@studio/store/project-store";
import { studioRuntime } from "@studio/studio-runtime";

export default memo(function MediaDropzone() {
  const mediaUploadStatus = useProjectStore(
    (s: ProjectStoreState) => s.mediaUploadStatus
  );
  const [isDragOver, setIsDragOver] = useState(false);

  const dropzoneRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleDocDragOver = (e: DragEvent) => {
      if (e.dataTransfer?.types?.includes("Files")) {
        e.preventDefault();
      }
    };
    const handleDocDrop = (e: DragEvent) => {
      if (
        e.dataTransfer?.types?.includes("Files") &&
        !dropzoneRef.current?.contains(e.target as Node | null)
      ) {
        e.preventDefault();
      }
    };
    document.addEventListener("dragover", handleDocDragOver);
    document.addEventListener("drop", handleDocDrop);
    return () => {
      document.removeEventListener("dragover", handleDocDragOver);
      document.removeEventListener("drop", handleDocDrop);
    };
  }, []);

  return (
    <div className="shrink-0 space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xs font-semibold text-slate-200">
          Add Media Files
        </h2>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            title="Rescan storage/media/"
            onClick={() => void studioRuntime.refreshContainerAssets()}
            className="px-2 py-0.5 text-xs-tight font-medium text-slate-300 hover:text-white bg-studio-card hover:bg-studio-elevated border border-white/10 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Refresh
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="px-2.5 py-0.5 text-xs-tight font-semibold text-white bg-studio-elevated hover:bg-studio-hover border border-white/10 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            + Choose Files
          </button>
        </div>
      </div>

      <div
        ref={dropzoneRef}
        tabIndex={0}
        role="button"
        aria-label="Drop images, videos, or audio files here, or click to upload"
        onClick={() => fileInputRef.current?.click()}
        onKeyDown={(e: ReactKeyboardEvent<HTMLDivElement>) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            fileInputRef.current?.click();
          }
        }}
        onDragOver={(e: ReactDragEvent<HTMLDivElement>) => {
          e.preventDefault();
          if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
          setIsDragOver(true);
        }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={(e: ReactDragEvent<HTMLDivElement>) => {
          e.preventDefault();
          setIsDragOver(false);
          void studioRuntime.ingestMediaFiles(e.dataTransfer?.files ?? null);
        }}
        className={`border border-dashed ${
          isDragOver
            ? "border-studio-accent"
            : "border-white/15 hover:border-studio-accent"
        } bg-studio-card rounded-lg px-3 py-3 text-center transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-studio-accent`}
      >
        <p className="text-xs-tight font-medium text-slate-200">
          Drop PNG, JPG, MP4, WebM, MP3, or WAV
        </p>
        <p className="text-2xs text-slate-400 mt-0.5">
          Audio files are automatically applied as the active track
        </p>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,video/*,audio/*,.mp3,.wav,.m4a,.ogg,.aac,.flac,.mov,.m4v,.webm,.mp4,.webp,.avif"
        multiple
        className="hidden"
        onChange={(e: ChangeEvent<HTMLInputElement>) => {
          void studioRuntime.ingestMediaFiles(e.target.files);
          e.target.value = "";
        }}
      />

      {mediaUploadStatus && (
        <p
          aria-live="polite"
          className={`text-2xs rounded px-2 py-1 border border-white/10 bg-studio-surface truncate ${
            mediaUploadStatus.isError ? "text-rose-400" : "text-emerald-400"
          }`}
        >
          {mediaUploadStatus.message}
        </p>
      )}
    </div>
  );
});
