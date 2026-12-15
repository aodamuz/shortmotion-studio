import {
  type ChangeEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  memo,
  useEffect,
  useState,
} from "react";
import {
  CAMERA_RIG_OPTIONS,
  SCENE_TYPE_OPTIONS,
  TRANSITION_OPTIONS,
} from "@studio/core/options";
import { parseRoundedTime } from "@studio/store/studio-helpers";
import { studioRuntime } from "@studio/studio-runtime";
import type { SceneMarker } from "@studio/types";
import { InspectorAccordion, InspectorSelect } from "./InspectorControls";

interface TimingCameraSectionProps {
  marker: SceneMarker;
  isOpen?: boolean;
  onToggle?: () => void;
}

export default memo(function TimingCameraSection({
  marker,
  isOpen,
  onToggle,
}: TimingCameraSectionProps) {
  const [labelDraft, setLabelDraft] = useState(marker.label);
  const [startDraft, setStartDraft] = useState(String(marker.startTime));
  const [durationDraft, setDurationDraft] = useState(String(marker.duration));

  useEffect(() => {
    setLabelDraft(marker.label);
  }, [marker.id, marker.label]);

  useEffect(() => {
    setStartDraft(String(marker.startTime));
  }, [marker.id, marker.startTime]);

  useEffect(() => {
    setDurationDraft(String(marker.duration));
  }, [marker.id, marker.duration]);

  const commitLabel = () => {
    const trimmed = labelDraft.trim() || "Scene";
    setLabelDraft(trimmed);
    if (trimmed !== marker.label) {
      studioRuntime.updateSelectedMarker({ label: trimmed });
    }
  };

  const commitStart = () => {
    const next = parseRoundedTime(startDraft, marker.startTime, 0);
    setStartDraft(String(next));
    if (next !== marker.startTime) {
      studioRuntime.updateSelectedMarker({ startTime: next });
    }
  };

  const commitDuration = () => {
    const next = parseRoundedTime(durationDraft, marker.duration, 0.4);
    setDurationDraft(String(next));
    if (next !== marker.duration) {
      studioRuntime.updateSelectedMarker({ duration: next });
    }
  };

  return (
    <InspectorAccordion
      title="1. Timing & Camera"
      isOpen={isOpen}
      onToggle={onToggle}
      defaultOpen
    >
      <div className="px-3 pb-3 pt-1 grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-1 col-span-2">
          <span className="text-slate-400">Label</span>
          <input
            type="text"
            value={labelDraft}
            onChange={(e: ChangeEvent<HTMLInputElement>) =>
              setLabelDraft(e.target.value)
            }
            onBlur={commitLabel}
            onKeyDown={(e: ReactKeyboardEvent<HTMLInputElement>) => {
              if (e.key === "Enter") {
                commitLabel();
              }
            }}
            className="bg-studio-surface border border-white/10 rounded px-2.5 py-1.5 text-slate-100 focus:outline-none focus:border-studio-accent"
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-slate-400">Start (s)</span>
          <input
            type="number"
            step="0.05"
            min="0"
            value={startDraft}
            onChange={(e: ChangeEvent<HTMLInputElement>) =>
              setStartDraft(e.target.value)
            }
            onBlur={commitStart}
            onKeyDown={(e: ReactKeyboardEvent<HTMLInputElement>) => {
              if (e.key === "Enter") {
                commitStart();
              }
            }}
            className="bg-studio-surface border border-white/10 rounded px-2 py-1.5 font-mono tabular-nums text-slate-100 focus:outline-none focus:border-studio-accent"
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-slate-400">Duration (s)</span>
          <input
            type="number"
            step="0.1"
            min="0.4"
            value={durationDraft}
            onChange={(e: ChangeEvent<HTMLInputElement>) =>
              setDurationDraft(e.target.value)
            }
            onBlur={commitDuration}
            onKeyDown={(e: ReactKeyboardEvent<HTMLInputElement>) => {
              if (e.key === "Enter") {
                commitDuration();
              }
            }}
            className="bg-studio-surface border border-white/10 rounded px-2 py-1.5 font-mono tabular-nums text-slate-100 focus:outline-none focus:border-studio-accent"
          />
        </label>

        <InspectorSelect
          label="Scene Layout"
          value={marker.type}
          options={SCENE_TYPE_OPTIONS}
          colSpan2
          onChange={(val: string) =>
            studioRuntime.updateSelectedMarker({ type: val })
          }
        />

        <InspectorSelect
          label="Transition In"
          value={marker.transition}
          options={TRANSITION_OPTIONS}
          onChange={(val: string) =>
            studioRuntime.updateSelectedMarker({ transition: val })
          }
        />

        <InspectorSelect
          label="Camera Rig"
          value={marker.camera}
          options={CAMERA_RIG_OPTIONS}
          onChange={(val: string) =>
            studioRuntime.updateSelectedMarker({ camera: val })
          }
        />
      </div>
    </InspectorAccordion>
  );
});
