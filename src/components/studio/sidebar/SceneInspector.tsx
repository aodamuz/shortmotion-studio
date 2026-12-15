import {
  selectSelectedMarker,
  useProjectStore,
} from "@studio/store/project-store";
import { studioRuntime } from "@studio/studio-runtime";
import type { BundledAssetEntry } from "@studio/types";
import BackgroundMediaColorsSection from "./inspector/BackgroundMediaColorsSection";
import EffectsAudioSection from "./inspector/EffectsAudioSection";
import TimingCameraSection from "./inspector/TimingCameraSection";
import TransformRotationSection from "./inspector/TransformRotationSection";
import TypographySection from "./inspector/TypographySection";

interface SceneInspectorProps {
  initialAssets?: BundledAssetEntry[];
}

export default function SceneInspector({ initialAssets }: SceneInspectorProps) {
  const marker = useProjectStore(selectSelectedMarker);
  const canDelete = useProjectStore((s) => s.script.markers.length > 1);

  return (
    <div className="flex-1 min-h-0 overflow-y-auto bg-studio-dock divide-y divide-white/10 text-xs">
      <div className="px-3 py-2 flex items-center justify-between bg-studio-bar/60 sticky top-0 z-10 backdrop-blur">
        <h2 className="text-xs font-semibold text-slate-200">Scene Inspector</h2>
        <button
          type="button"
          disabled={!canDelete}
          onClick={() => studioRuntime.deleteSelectedMarker()}
          className={`text-xs-tight text-rose-400 hover:text-rose-300 font-medium whitespace-nowrap shrink-0 cursor-pointer ${
            !canDelete ? "opacity-40 cursor-not-allowed" : ""
          }`}
        >
          Delete Scene
        </button>
      </div>

      <TimingCameraSection marker={marker} />
      <TypographySection markerId={marker.id} content={marker.content} />
      <BackgroundMediaColorsSection
        content={marker.content}
        initialAssets={initialAssets}
      />
      <EffectsAudioSection content={marker.content} />
      <TransformRotationSection content={marker.content} />
    </div>
  );
}
