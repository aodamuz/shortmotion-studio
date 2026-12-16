import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { projectStore, useProjectStore } from "@studio/store/project-store";
import { studioRuntime } from "@studio/studio-runtime";
import type { SceneLayerType } from "@studio/types";

interface DragState {
  markerId: string;
  layer: SceneLayerType | "subline";
  startStageX: number;
  startStageY: number;
  origX: number;
  origY: number;
}

const LAYER_NAMES: Record<SceneLayerType | "subline", string> = {
  background: "Fondo",
  video: "Video",
  image: "Imagen",
  text: "Texto principal",
  subline: "Subtítulo",
  procedural: "Gráficos 3D",
};

export default function StageViewport() {
  const aspectRatio = useProjectStore((s) => s.script.aspectRatio);
  const studioReady = useProjectStore((s) => s.studioReady);
  const viewportRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const [snapAxis, setSnapAxis] = useState<{
    x: boolean;
    y: boolean;
    label: string;
    coords: string;
  } | null>(null);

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

  const clientToStageCoords = (clientX: number, clientY: number) => {
    const el = viewportRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const dims = studioRuntime.getStageEngine().dimensions;
    const sx = ((clientX - rect.left) / Math.max(1, rect.width)) * dims.width;
    const sy = ((clientY - rect.top) / Math.max(1, rect.height)) * dims.height;
    return { x: sx, y: sy };
  };

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const pt = clientToStageCoords(e.clientX, e.clientY);
    if (!pt) return;

    const hit = studioRuntime
      .getStageEngine()
      .hitTestStageLayer(pt.x, pt.y, projectStore.getState().selectedMarkerId);
    if (!hit) return;

    dragRef.current = {
      markerId: hit.markerId,
      layer: hit.layer,
      startStageX: pt.x,
      startStageY: pt.y,
      origX: hit.currentX,
      origY: hit.currentY,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
    setSnapAxis({
      x: Math.abs(hit.currentX) <= 12,
      y: Math.abs(hit.currentY) <= 12,
      label: LAYER_NAMES[hit.layer],
      coords: `${Math.round(hit.currentX)}, ${Math.round(hit.currentY)}`,
    });
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const pt = clientToStageCoords(e.clientX, e.clientY);
    if (!pt) return;

    let nx = drag.origX + (pt.x - drag.startStageX);
    let ny = drag.origY + (pt.y - drag.startStageY);

    // Subtle magnetic center guides (breaks away cleanly past 18px)
    const snapX = Math.abs(nx) <= 18;
    const snapY = Math.abs(ny) <= 18;
    if (snapX) nx = 0;
    if (snapY) ny = 0;

    studioRuntime.moveStageLayerCoords(drag.markerId, drag.layer, nx, ny);
    setSnapAxis({
      x: snapX,
      y: snapY,
      label: LAYER_NAMES[drag.layer],
      coords: `${Math.round(nx)}, ${Math.round(ny)}`,
    });
  };

  const handlePointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    dragRef.current = null;
    setSnapAxis(null);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const isWide = aspectRatio === "16:9";

  return (
    <div className="flex-1 min-h-0 w-full flex items-center justify-center overflow-hidden p-1">
      <div
        ref={viewportRef}
        id="stage-viewport"
        data-testid="pixi-stage-viewport"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={`${
          isWide
            ? "relative w-full max-h-full aspect-[16/9]"
            : "relative h-full max-w-full aspect-[9/16]"
        } flex items-center justify-center touch-none cursor-move`}
      >
        {snapAxis?.x && (
          <div className="pointer-events-none absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-px bg-sky-400/75 z-20" />
        )}
        {snapAxis?.y && (
          <div className="pointer-events-none absolute left-0 right-0 top-1/2 -translate-y-1/2 h-px bg-sky-400/75 z-20" />
        )}
        {snapAxis && (
          <div className="pointer-events-none absolute top-2 left-2 z-30 px-2 py-0.5 rounded bg-black/75 border border-white/15 text-2xs font-mono text-slate-200 tabular-nums">
            {snapAxis.label}: ({snapAxis.coords})
          </div>
        )}
      </div>
    </div>
  );
}
