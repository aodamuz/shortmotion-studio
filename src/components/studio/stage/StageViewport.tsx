import { useEffect, useRef } from "react";
import {
  type ProjectStoreState,
  useProjectStore,
} from "@studio/store/project-store";
import { studioRuntime } from "@studio/studio-runtime";

export default function StageViewport() {
  const aspectRatio = useProjectStore(
    (s: ProjectStoreState) => s.script.aspectRatio
  );
  const studioReady = useProjectStore((s: ProjectStoreState) => s.studioReady);
  const viewportRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    void studioRuntime.bootstrapStage(el);

    const handleFocus = () => {
      void studioRuntime.syncContainerAssetsIfChanged();
    };
    window.addEventListener("focus", handleFocus);
    return () => {
      window.removeEventListener("focus", handleFocus);
    };
  }, []);

  useEffect(() => {
    document.body.setAttribute("data-studio-ready", studioReady ? "true" : "false");
  }, [studioReady]);

  const isWide = aspectRatio === "16:9";

  return (
    <div className="flex-1 min-h-0 w-full flex items-center justify-center overflow-hidden p-1">
      <div
        ref={viewportRef}
        id="stage-viewport"
        data-testid="pixi-stage-viewport"
        className={
          isWide
            ? "relative w-full max-h-full aspect-[16/9] flex items-center justify-center"
            : "relative h-full max-w-full aspect-[9/16] flex items-center justify-center"
        }
      />
    </div>
  );
}
