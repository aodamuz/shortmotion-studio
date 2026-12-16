import { memo } from "react";
import { usePlaybackStore } from "@studio/store/playback-store";
import { useProjectStore } from "@studio/store/project-store";
import { studioRuntime } from "@studio/studio-runtime";

const MuteButton = memo(function MuteButton() {
  const isMuted = usePlaybackStore((s) => s.isMuted);
  return (
    <button
      type="button"
      aria-pressed={isMuted}
      title={isMuted ? "Activar sonido de reproducción" : "Silenciar reproducción"}
      onClick={() => studioRuntime.toggleMute()}
      className="px-2 py-0.5 rounded bg-studio-surface hover:bg-studio-elevated text-slate-200 border border-white/10 text-2xs font-medium cursor-pointer whitespace-nowrap"
    >
      {isMuted ? "Audio Mute" : "Audio On"}
    </button>
  );
});

export default function TimelineHeaderControls() {
  const duration = useProjectStore((s) => s.script.duration);
  const snapEnabled = useProjectStore((s) => s.snapEnabled);
  const setSnapEnabled = useProjectStore((s) => s.setSnapEnabled);
  const addSceneChannel = useProjectStore((s) => s.addSceneChannel);
  const addAudioChannel = useProjectStore((s) => s.addAudioChannel);

  return (
    <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">

      <button
        type="button"
        aria-pressed={snapEnabled}
        title="Uniones magnéticas entre escenas y clips (puedes forzar para seguir)"
        onClick={() => setSnapEnabled(!snapEnabled)}
        className={`px-2 py-0.5 rounded border text-2xs font-medium cursor-pointer whitespace-nowrap transition-colors ${
          snapEnabled
            ? "bg-studio-elevated border-studio-accent/50 text-white"
            : "bg-studio-surface border-white/10 text-slate-400 hover:text-white"
        }`}
      >
        Imán {snapEnabled ? "ON" : "OFF"}
      </button>

      <button
        type="button"
        onClick={() => addSceneChannel()}
        title="Añadir canal de escenas infinito"
        className="px-2 py-0.5 rounded bg-studio-surface hover:bg-studio-elevated text-slate-200 border border-white/10 text-2xs font-medium cursor-pointer whitespace-nowrap"
      >
        + Canal Escena
      </button>

      <button
        type="button"
        onClick={() => addAudioChannel()}
        title="Añadir canal de audio infinito"
        className="px-2 py-0.5 rounded bg-studio-surface hover:bg-studio-elevated text-slate-200 border border-white/10 text-2xs font-medium cursor-pointer whitespace-nowrap"
      >
        + Canal Audio
      </button>

      <button
        type="button"
        onClick={() => studioRuntime.openMediaPicker({ mode: "audio-clip" })}
        title="Insertar pista de audio desde galería o archivo"
        className="px-2 py-0.5 rounded bg-sky-500/20 hover:bg-sky-500/30 text-sky-200 border border-sky-400/30 text-2xs font-semibold cursor-pointer whitespace-nowrap"
      >
        + Pista Audio
      </button>

      <MuteButton />

      <div className="font-mono tabular-nums text-slate-400 whitespace-nowrap">
        {duration.toFixed(2)}s
      </div>
    </div>
  );
}
