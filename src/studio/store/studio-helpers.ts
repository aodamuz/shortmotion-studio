import { clamp, formatTimecode, isColorBright, normalizeAngleDeg } from "@studio/core/math";
import { validateAndNormalizeProjectScript } from "@studio/core/presets";
import type {
  AssetCategory,
  AssetSource,
  BundledAssetEntry,
  MediaAsset,
  ProjectScript,
  SceneContent,
  SceneMarker,
} from "@studio/types";

export interface MediaAssetSummary {
  id: string;
  name: string;
  fileName?: string;
  kind: MediaAsset["kind"];
  category: Exclude<AssetCategory, "all">;
  source: AssetSource;
  url: string;
  objectUrl?: string;
  relativePath?: string;
  mtimeMs?: number;
  uploaded: boolean;
}

export const PROCEDURAL_CORE_SUMMARY: MediaAssetSummary = {
  id: "procedural-core",
  name: "AERO-X1 Hardware Core",
  kind: "procedural",
  category: "procedural",
  source: "procedural",
  url: "",
  uploaded: false,
};

export function bundledEntriesToSummaries(
  entries: ReadonlyArray<BundledAssetEntry>
): MediaAssetSummary[] {
  return entries.map((entry: BundledAssetEntry) => ({
    id: entry.id,
    name: entry.name,
    fileName: entry.fileName,
    kind: entry.kind,
    category: entry.category,
    source: entry.source,
    url: entry.url,
    relativePath: entry.relativePath,
    mtimeMs: entry.mtimeMs,
    uploaded: false,
  }));
}

export function toMediaAssetSummaries(
  assets: Iterable<MediaAsset>
): MediaAssetSummary[] {
  const out: MediaAssetSummary[] = [];
  for (const asset of assets) {
    out.push({
      id: asset.id,
      name: asset.name,
      fileName: asset.fileName,
      kind: asset.kind,
      category: asset.category,
      source: asset.source,
      url: asset.url,
      objectUrl: asset.objectUrl,
      relativePath: asset.relativePath,
      mtimeMs: asset.mtimeMs,
      uploaded: Boolean(asset.uploaded || asset.source === "uploaded"),
    });
  }
  return out;
}

export function parseRoundedTime(
  value: string | number | undefined,
  fallback: number,
  min: number
): number {
  const n =
    typeof value === "number" ? value : Number.parseFloat(value ?? "");
  const safe = Number.isFinite(n) ? n : fallback;
  return Math.max(min, Math.round(safe * 1000) / 1000);
}

export function resolveGridModeForWorld(bgWorld: string): string {
  if (bgWorld === "hyper-tunnel") return "perspective-grid";
  if (bgWorld === "acoustic-chamber") return "halo";
  return "beams";
}

export function resolveTextColorForScene(
  sceneType: string,
  bgColor: string
): string {
  return sceneType === "portal-climax" && isColorBright(bgColor)
    ? "#0B1221"
    : "#FFFFFF";
}

export function createNewSceneMarker(
  script: ProjectScript,
  suffix: string = Date.now().toString().slice(-4)
): SceneMarker {
  const last = script.markers[script.markers.length - 1];
  const newStart = last
    ? Math.round((last.startTime + last.duration) * 100) / 100
    : 0;
  return {
    id: `scene-${suffix}`,
    label: "New Beat",
    startTime: newStart,
    duration: 2.5,
    type: "kinetic-hook",
    transition: "impact-zoom",
    camera: "shake-impact",
    markerColor: "#10B981",
    content: {
      headline: "BOLD|MOTION|READY",
      highlightWords: ["MOTION"],
      subline: "CUSTOM BEAT,9:16 VERTICAL",
      splitMode: "words",
      kineticStyle: "slam",
      bgColor: "#0A0F1A",
      accentColor: "#10B981",
      secondaryColor: "#38BDF8",
      textColor: "#FFFFFF",
      bgWorld: "liquid-prism",
      gridMode: "beams",
      mediaId: "",
      galleryMediaIds: [],
    },
  };
}

export interface MarkerPatch {
  label?: string;
  startTime?: number;
  duration?: number;
  type?: string;
  transition?: string;
  camera?: string;
  content?: Partial<SceneContent> & {
    clearAudioReactivity?: boolean;
  };
}

export function updateMarkerInScript(
  script: ProjectScript,
  markerId: string,
  patch: MarkerPatch,
  globalAudioReactivity?: number
): ProjectScript {
  const nextMarkers = script.markers.map((marker: SceneMarker) => {
    if (marker.id !== markerId) return marker;

    const nextType = patch.type ?? marker.type;
    const nextContent: SceneContent = {
      ...marker.content,
      ...(patch.content ?? {}),
    };

    if (patch.content?.clearAudioReactivity) {
      delete nextContent.audioReactivity;
    }
    delete (nextContent as { clearAudioReactivity?: boolean }).clearAudioReactivity;

    if (
      patch.content?.mediaId !== undefined &&
      patch.content.mediaId !== marker.content.mediaId
    ) {
      nextContent.galleryMediaIds = patch.content.mediaId
        ? [patch.content.mediaId]
        : [];
    }

    nextContent.bgRotation = normalizeAngleDeg(nextContent.bgRotation, 5);
    nextContent.headlineRotation = normalizeAngleDeg(
      nextContent.headlineRotation,
      5
    );
    nextContent.sublineRotation = normalizeAngleDeg(
      nextContent.sublineRotation,
      5
    );
    nextContent.mediaRotation = normalizeAngleDeg(nextContent.mediaRotation, 5);
    nextContent.textColor = resolveTextColorForScene(
      nextType,
      nextContent.bgColor || "#09060E"
    );
    nextContent.gridMode = resolveGridModeForWorld(nextContent.bgWorld);

    return {
      ...marker,
      label: patch.label !== undefined ? patch.label : marker.label,
      startTime:
        patch.startTime !== undefined
          ? parseRoundedTime(patch.startTime, marker.startTime, 0)
          : marker.startTime,
      duration:
        patch.duration !== undefined
          ? parseRoundedTime(patch.duration, marker.duration, 0.4)
          : marker.duration,
      type: nextType,
      transition: patch.transition ?? marker.transition,
      camera: patch.camera ?? marker.camera,
      markerColor: nextContent.accentColor || marker.markerColor || "#FF4D2E",
      content: nextContent,
    };
  });

  const nextReactivity =
    globalAudioReactivity !== undefined && Number.isFinite(globalAudioReactivity)
      ? clamp(globalAudioReactivity, 0, 2)
      : script.audioReactivity;

  return validateAndNormalizeProjectScript({
    ...script,
    audioReactivity: nextReactivity,
    markers: nextMarkers,
  });
}

export function addMarkerToScript(
  script: ProjectScript,
  suffix?: string
): { script: ProjectScript; newMarker: SceneMarker } {
  const newMarker = createNewSceneMarker(script, suffix);
  const nextDuration = Math.max(
    script.duration,
    newMarker.startTime + newMarker.duration
  );
  const normalized = validateAndNormalizeProjectScript({
    ...script,
    duration: nextDuration,
    markers: [...script.markers, newMarker],
  });
  return { script: normalized, newMarker };
}

export function removeMarkerFromScript(
  script: ProjectScript,
  markerId: string
): { script: ProjectScript; nextSelectedId: string } | null {
  if (script.markers.length <= 1) return null;
  const remaining = script.markers.filter((m: SceneMarker) => m.id !== markerId);
  if (remaining.length === script.markers.length) return null;
  const normalized = validateAndNormalizeProjectScript({
    ...script,
    markers: remaining,
  });
  return {
    script: normalized,
    nextSelectedId: normalized.markers[0].id,
  };
}

export function formatActiveSceneLabel(
  index: number,
  marker: SceneMarker | undefined
): string {
  if (!marker) return "";
  const num = String(index + 1).padStart(2, "0");
  return `${num}. ${marker.label}`;
}

export function formatTimecodeRange(
  currentTime: number,
  duration: number
): string {
  return `${formatTimecode(currentTime)} / ${formatTimecode(duration)}`;
}
