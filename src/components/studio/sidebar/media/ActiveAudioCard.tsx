import { type ChangeEvent, memo, useRef } from "react";
import {
  type ProjectStoreState,
  useProjectStore,
} from "@studio/store/project-store";
import { studioRuntime } from "@studio/studio-runtime";

export default memo(function ActiveAudioCard() {
  const audioStatus = useProjectStore((s: ProjectStoreState) => s.audioStatus);
  const fileInputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="shrink-0 rounded-lg border border-white/10 bg-studio-dock p-3 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="w-2 h-2 rounded-full bg-studio-accent shrink-0" />
          <h2 className="text-xs font-semibold text-slate-100 truncate">
            Active Audio Track
          </h2>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => studioRuntime.loadDemoBeat()}
            className="text-xs-tight text-sky-400 hover:text-sky-300 font-medium whitespace-nowrap cursor-pointer"
          >
            Demo Beat
          </button>
          {audioStatus.hasAudio && (
            <button
              type="button"
              onClick={() => studioRuntime.clearAudio()}
              className="text-xs-tight text-rose-400 hover:text-rose-300 font-medium whitespace-nowrap cursor-pointer"
            >
              Remove
            </button>
          )}
        </div>
      </div>

      <p className="text-xs-tight text-slate-300 bg-studio-surface/70 border border-white/5 rounded px-2 py-1.5 truncate">
        {audioStatus.text}
      </p>

      <button
        type="button"
        onClick={() => fileInputRef.current?.click()}
        className="w-full py-1.5 px-3 text-xs font-semibold rounded bg-studio-accent hover:bg-studio-accentHover text-white transition-colors cursor-pointer"
      >
        Upload &amp; Apply Audio (MP3 / WAV / M4A)
      </button>
      <input
        ref={fileInputRef}
        type="file"
        accept="audio/*,.mp3,.wav,.m4a,.ogg,.aac,.flac"
        className="hidden"
        onChange={(e: ChangeEvent<HTMLInputElement>) => {
          const file = e.target.files?.[0];
          if (file) {
            void studioRuntime.uploadAudioFile(file);
          }
          e.target.value = "";
        }}
      />
    </div>
  );
});
