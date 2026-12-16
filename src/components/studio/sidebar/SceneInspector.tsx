import { memo } from "react";
import { selectSelectedAudioClip, useProjectStore } from "@studio/store/project-store";
import type { InspectorFocus } from "@studio/types";
import AudioClipInspector from "./inspector/AudioClipInspector";
import BackgroundLayerPanel from "./inspector/BackgroundLayerPanel";
import EffectsReactivityPanel from "./inspector/EffectsReactivityPanel";
import InspectorLayerTabs from "./inspector/InspectorLayerTabs";
import LayerOrderSection from "./inspector/LayerOrderSection";
import MediaLayerPanel from "./inspector/MediaLayerPanel";
import ProceduralLayerPanel from "./inspector/ProceduralLayerPanel";
import SceneTimingSection from "./inspector/SceneTimingSection";
import TextLayerPanel from "./inspector/TextLayerPanel";

export default memo(function SceneInspector() {
  const isAudioClip = useProjectStore(
    (s) => s.inspectorFocus === "audio-clip" && Boolean(selectSelectedAudioClip(s))
  );
  const activeFocus: InspectorFocus = useProjectStore((s) =>
    s.inspectorFocus === "audio-clip" || s.inspectorFocus === "scene"
      ? "text"
      : s.inspectorFocus
  );

  if (isAudioClip) {
    return <AudioClipInspector />;
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-studio-dock overflow-hidden text-xs">
      <div className="shrink-0 bg-studio-panel/80">
        <SceneTimingSection />
        <LayerOrderSection />
      </div>

      <InspectorLayerTabs />

      <div className="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-2.5">
        {activeFocus === "background" && <BackgroundLayerPanel />}
        {activeFocus === "video" && <MediaLayerPanel mode="video" />}
        {activeFocus === "image" && <MediaLayerPanel mode="image" />}
        {activeFocus === "text" && <TextLayerPanel />}
        {activeFocus === "procedural" && <ProceduralLayerPanel />}
        {activeFocus === "effects" && <EffectsReactivityPanel />}
      </div>
    </div>
  );
});
