import {
  type ChangeEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  memo,
  useEffect,
  useState,
} from "react";
import {
  HIGHLIGHT_STYLE_OPTIONS,
  KINETIC_STYLE_OPTIONS,
  SPLIT_MODE_OPTIONS,
} from "@studio/core/options";
import { studioRuntime } from "@studio/studio-runtime";
import type { SceneContent, SplitMode } from "@studio/types";
import { InspectorAccordion, InspectorSelect } from "./InspectorControls";

interface TypographySectionProps {
  markerId: string;
  content: SceneContent;
  isOpen?: boolean;
  onToggle?: () => void;
}

export default memo(function TypographySection({
  markerId,
  content,
  isOpen,
  onToggle,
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
    <InspectorAccordion
      title="2. Text & Typography"
      isOpen={isOpen}
      onToggle={onToggle}
      defaultOpen
    >
      <div className="px-3 pb-3 pt-1 grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-1 col-span-2">
          <span className="text-slate-400">
            Headline (use | for line breaks)
          </span>
          <input
            type="text"
            value={headlineDraft}
            onChange={(e: ChangeEvent<HTMLInputElement>) =>
              setHeadlineDraft(e.target.value)
            }
            onBlur={commitHeadline}
            onKeyDown={(e: ReactKeyboardEvent<HTMLInputElement>) => {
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
            onChange={(e: ChangeEvent<HTMLInputElement>) =>
              setSublineDraft(e.target.value)
            }
            onBlur={commitSubline}
            onKeyDown={(e: ReactKeyboardEvent<HTMLInputElement>) => {
              if (e.key === "Enter") commitSubline();
            }}
            className="bg-studio-surface border border-white/10 rounded px-2.5 py-1.5 text-slate-100 focus:outline-none focus:border-studio-accent"
          />
        </label>

        <InspectorSelect
          label="Text Effect"
          value={content.kineticStyle || "slam"}
          options={KINETIC_STYLE_OPTIONS}
          onChange={(val: string) =>
            studioRuntime.updateSelectedMarker({
              content: { kineticStyle: val },
            })
          }
        />

        <InspectorSelect
          label="Text Split"
          value={content.splitMode || "words"}
          options={SPLIT_MODE_OPTIONS}
          onChange={(val: string) =>
            studioRuntime.updateSelectedMarker({
              content: { splitMode: val as SplitMode },
            })
          }
        />

        <InspectorSelect
          label="Highlight Style"
          value={content.highlightStyle || "pill"}
          options={HIGHLIGHT_STYLE_OPTIONS}
          colSpan2
          onChange={(val: string) =>
            studioRuntime.updateSelectedMarker({
              content: { highlightStyle: val },
            })
          }
        />
      </div>
    </InspectorAccordion>
  );
});
