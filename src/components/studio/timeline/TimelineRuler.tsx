import { memo, useMemo } from "react";

export const TIMELINE_GUTTER_PX = 92;
export const TIMELINE_RIGHT_GUTTER_PX = 8;

function computeRulerStep(totalSec: number): number {
  if (totalSec <= 8) return 1;
  if (totalSec <= 20) return 2;
  if (totalSec <= 50) return 5;
  return 10;
}

export default memo(function TimelineRuler({
  duration,
  railRef,
}: {
  duration: number;
  railRef: { current: HTMLDivElement | null };
}) {
  const total = Math.max(1, duration);
  const ticks = useMemo(() => {
    const step = computeRulerStep(total);
    const list: number[] = [];
    for (let sec = 0; sec <= total; sec += step) {
      list.push(sec);
    }
    return list;
  }, [total]);

  return (
    <div className="h-6 border-b border-white/10 bg-studio-bar flex shrink-0">
      <div
        className="shrink-0 border-r border-white/10 px-2 flex items-center text-2xs font-semibold text-slate-400"
        style={{ width: `${TIMELINE_GUTTER_PX}px` }}
      >
        Canales
      </div>
      <div
        ref={railRef}
        className="flex-1 relative min-w-0 border-r border-white/10"
        style={{ marginRight: `${TIMELINE_RIGHT_GUTTER_PX}px` }}
      >
        {ticks.map((sec) => (
          <div
            key={sec}
            className="absolute top-0 bottom-0 border-l border-white/15 pl-1 text-2xs font-mono tabular-nums text-slate-400 flex items-center pointer-events-none"
            style={{ left: `${(sec / total) * 100}%` }}
          >
            {sec}s
          </div>
        ))}
      </div>
    </div>
  );
});
