import { memo, useEffect, useState } from "react";
import { studioRuntime } from "@studio/studio-runtime";
import type { SceneContent, SplitMode } from "@studio/types";

interface TypographySectionProps {
  markerId: string;
  content: SceneContent;
}

export default memo(function TypographySection({
  markerId,
  content,
}: TypographySectionProps) {
  const [headlineDraft, setHeadlineDraft] = useState(content.headline || "");
  const [sublineDraft, setSublineDraft] = useState(content.subline || "");

  useEffect(() => {
    setHeadlineDraft(content.headline || "");
  }, [markerId, content.headline]);

  useEffect(() => {
    setSublineDraft(content.subline || "");
  }, [markerId, content.subline]);

  const commitHeadline = () => {
    const next = headlineDraft || "MOTION";
    setHeadlineDraft(next);
    if (next !== content.headline) {
      studioRuntime.updateSelectedMarker({ content: { headline: next } });
    }
  };

  const commitSubline = () => {
    if (sublineDraft !== content.subline) {
      studioRuntime.updateSelectedMarker({ content: { subline: sublineDraft } });
    }
  };

  return (
    <details open className="group">
      <summary className="px-3 py-2 font-semibold text-slate-200 cursor-pointer select-none flex items-center justify-between hover:bg-white/5">
        <span>2. Text &amp; Typography</span>
        <span className="text-slate-500 text-2xs group-open:rotate-180 transition-transform">
          ▾
        </span>
      </summary>
      <div className="px-3 pb-3 pt-1 grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-1 col-span-2">
          <span className="text-slate-400">
            Headline (use | for line breaks)
          </span>
          <input
            type="text"
            value={headlineDraft}
            onChange={(e) => setHeadlineDraft(e.target.value)}
            onBlur={commitHeadline}
            onKeyDown={(e) => {
              if (e.key === "Enter") commitHeadline();
            }}
            className="bg-studio-surface border border-white/10 rounded px-2.5 py-1.5 text-slate-100 focus:outline-none focus:border-studio-accent"
          />
        </label>

        <label className="flex flex-col gap-1 col-span-2">
          <span className="text-slate-400">
            Subheadline / Badges (comma-separated)
          </span>
          <input
            type="text"
            value={sublineDraft}
            onChange={(e) => setSublineDraft(e.target.value)}
            onBlur={commitSubline}
            onKeyDown={(e) => {
              if (e.key === "Enter") commitSubline();
            }}
            className="bg-studio-surface border border-white/10 rounded px-2.5 py-1.5 text-slate-100 focus:outline-none focus:border-studio-accent"
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-slate-400">Text Effect</span>
          <select
            value={content.kineticStyle || "slam"}
            onChange={(e) =>
              studioRuntime.updateSelectedMarker({
                content: { kineticStyle: e.target.value },
              })
            }
            className="bg-studio-surface border border-white/10 rounded px-2 py-1.5 text-slate-100 focus:outline-none focus:border-studio-accent"
          >
            <option value="slam">Impact Slam</option>
            <option value="mask-reveal">Mask Reveal</option>
            <option value="elastic-pop">Elastic Pop</option>
            <option value="glitch-snap">Glitch Snap</option>
            <option value="drop-bounce">Drop Bounce</option>
            <option value="fade-up">Fade Up</option>
            <option value="scale-fade">Scale Fade</option>
            <option value="blur-in">Focus Pull In</option>
            <option value="wave-rise">Wave Rise</option>
            <option value="type-slide">Type Slide</option>
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-slate-400">Text Split</span>
          <select
            value={content.splitMode || "words"}
            onChange={(e) =>
              studioRuntime.updateSelectedMarker({
                content: { splitMode: e.target.value as SplitMode },
              })
            }
            className="bg-studio-surface border border-white/10 rounded px-2 py-1.5 text-slate-100 focus:outline-none focus:border-studio-accent"
          >
            <option value="words">By Words</option>
            <option value="chars">By Characters</option>
          </select>
        </label>

        <label className="flex flex-col gap-1 col-span-2">
          <span className="text-slate-400">Highlight Style</span>
          <select
            value={content.highlightStyle || "pill"}
            onChange={(e) =>
              studioRuntime.updateSelectedMarker({
                content: { highlightStyle: e.target.value },
              })
            }
            className="bg-studio-surface border border-white/10 rounded px-2 py-1.5 text-slate-100 focus:outline-none focus:border-studio-accent"
          >
            <option value="pill">Glow Pill</option>
            <option value="solid">Solid Badge</option>
            <option value="underline">Underline Bar</option>
            <option value="plain">Accent Text Only</option>
          </select>
        </label>
      </div>
    </details>
  );
});
