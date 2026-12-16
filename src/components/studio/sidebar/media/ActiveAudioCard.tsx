import { memo, useRef } from "react";
import { useProjectStore } from "@studio/store/project-store";
import { studioRuntime } from "@studio/studio-runtime";

export default memo(function ActiveAudioCard() {
  const audioTrackCount = useProjectStore((s) => s.script.audioTracks.length);
  const fileInputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="shrink-0 rounded-lg border border-white/10 bg-studio-dock p-2.5 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xs font-semibold text-slate-100 truncate">
          Pistas de Audio ({audioTrackCount})
        </h2>
        <button
          type="button"
          title="Añadir pista rítmica de ejemplo"
          onClick={() => void studioRuntime.addAudioClipFromAsset("demo-beat", 0)}
          className="text-xs-tight text-sky-400 hover:text-sky-300 font-medium whitespace-nowrap cursor-pointer"
        >
          + Demo Beat
        </button>
      </div>

      <button
        type="button"
        onClick={() => fileInputRef.current?.click()}
        className="w-full py-1.5 px-2.5 text-xs-tight font-semibold rounded bg-studio-accent hover:bg-studio-accentHover text-white transition-colors cursor-pointer"
      >
        Subir y Añadir Pista de Audio
      </button>
      <input
        ref={fileInputRef}
        type="file"
        accept="audio/*,.mp3,.wav,.m4a,.ogg,.aac,.flac"
        className="hidden"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          if (file) {
            const ids = await studioRuntime.ingestMediaFiles([file], "audio");
            if (ids[0]) {
              await studioRuntime.addAudioClipFromAsset(ids[0], 0);
            }
          }
          e.target.value = "";
        }}
      />
    </div>
  );
});
