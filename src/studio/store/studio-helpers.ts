import { clamp, normalizeAngleDeg } from "@studio/core/math";
import {
  createBlankSceneMarker,
  DEFAULT_LAYER_ORDER,
  validateAndNormalizeProjectScript,
} from "@studio/core/presets";
import type {
  AudioClip,
  AudioReactivityConfig,
  ProjectScript,
  SceneLayerType,
  SceneLayers,
  SceneMarker,
} from "@studio/types";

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

export function createNewSceneMarker(
  script: ProjectScript,
  suffix = Date.now().toString().slice(-4),
  trackIndex = 0
): SceneMarker {
  const onTrack = script.markers.filter((m) => m.trackIndex === trackIndex);
  const last =
    onTrack.length > 0
      ? onTrack.reduce((a, b) =>
          a.startTime + a.duration >= b.startTime + b.duration ? a : b
        )
      : script.markers[script.markers.length - 1];
  const newStart = last
    ? Math.round((last.startTime + last.duration) * 1000) / 1000
    : 0;
  const num = script.markers.length + 1;
  return createBlankSceneMarker(
    `scene-${suffix}`,
    `Escena ${num}`,
    newStart,
    3.5,
    trackIndex
  );
}

export interface MarkerPatch {
  label?: string;
  startTime?: number;
  duration?: number;
  trackIndex?: number;
  transition?: string;
  camera?: string;
  markerColor?: string;
  layerOrder?: SceneLayerType[];
  sceneEffect?: string;
  sceneEffectIntensity?: number;
  particleStyle?: string;
  particleDensity?: number;
  layers?: {
    background?: Partial<SceneLayers["background"]>;
    video?: Partial<SceneLayers["video"]>;
    image?: Partial<SceneLayers["image"]>;
    text?: Partial<SceneLayers["text"]>;
    procedural?: Partial<SceneLayers["procedural"]>;
  };
  audioReaction?: {
    enabled?: boolean;
    sensitivity?: number;
    band?: AudioReactivityConfig["band"];
    targets?: Partial<AudioReactivityConfig["targets"]>;
  };
}

export function updateMarkerInScript(
  script: ProjectScript,
  markerId: string,
  patch: MarkerPatch,
  globalAudioReactivity?: number
): ProjectScript {
  const nextMarkers = script.markers.map((marker) => {
    if (marker.id !== markerId) return marker;

    const nextBg = {
      ...marker.layers.background,
      ...(patch.layers?.background ?? {}),
    };
    nextBg.rotation = normalizeAngleDeg(nextBg.rotation, 1);
    nextBg.gradientAngle = normalizeAngleDeg(nextBg.gradientAngle, 1);

    const nextVideo = {
      ...marker.layers.video,
      ...(patch.layers?.video ?? {}),
    };
    nextVideo.rotation = normalizeAngleDeg(nextVideo.rotation, 1);

    const nextImage = {
      ...marker.layers.image,
      ...(patch.layers?.image ?? {}),
    };
    nextImage.rotation = normalizeAngleDeg(nextImage.rotation, 1);

    const nextText = {
      ...marker.layers.text,
      ...(patch.layers?.text ?? {}),
    };
    nextText.rotation = normalizeAngleDeg(nextText.rotation, 1);
    nextText.sublineRotation = normalizeAngleDeg(nextText.sublineRotation, 1);

    const nextProc = {
      ...marker.layers.procedural,
      ...(patch.layers?.procedural ?? {}),
    };
    nextProc.rotation = normalizeAngleDeg(nextProc.rotation, 1);

    const nextAudioReaction: AudioReactivityConfig = {
      ...marker.audioReaction,
      ...(patch.audioReaction ?? {}),
      targets: {
        ...marker.audioReaction.targets,
        ...(patch.audioReaction?.targets ?? {}),
      },
    };

    const accentColor =
      nextBg.accentColor ||
      nextText.accentColor ||
      patch.markerColor ||
      marker.markerColor ||
      "#FF4D2E";

    return {
      ...marker,
      label: patch.label !== undefined ? patch.label : marker.label,
      startTime:
        patch.startTime !== undefined
          ? parseRoundedTime(patch.startTime, marker.startTime, 0)
          : marker.startTime,
      duration:
        patch.duration !== undefined
          ? parseRoundedTime(patch.duration, marker.duration, 0.25)
          : marker.duration,
      trackIndex:
        patch.trackIndex !== undefined
          ? Math.max(0, Math.floor(patch.trackIndex))
          : marker.trackIndex,
      transition: patch.transition ?? marker.transition,
      camera: patch.camera ?? marker.camera,
      markerColor: accentColor,
      layerOrder: patch.layerOrder ? [...patch.layerOrder] : marker.layerOrder,
      layers: {
        background: nextBg,
        video: nextVideo,
        image: nextImage,
        text: nextText,
        procedural: nextProc,
      },
      sceneEffect: patch.sceneEffect ?? marker.sceneEffect,
      sceneEffectIntensity:
        patch.sceneEffectIntensity ?? marker.sceneEffectIntensity,
      particleStyle: patch.particleStyle ?? marker.particleStyle,
      particleDensity: patch.particleDensity ?? marker.particleDensity,
      audioReaction: nextAudioReaction,
    };
  });

  const nextReactivity =
    globalAudioReactivity !== undefined && Number.isFinite(globalAudioReactivity)
      ? clamp(globalAudioReactivity, 0, 3)
      : script.audioReactivity;

  return validateAndNormalizeProjectScript({
    ...script,
    audioReactivity: nextReactivity,
    markers: nextMarkers,
  });
}

export function reorderLayerInMarker(
  marker: SceneMarker,
  layer: SceneLayerType,
  direction: "up" | "down"
): SceneLayerType[] {
  const order = [...(marker.layerOrder || DEFAULT_LAYER_ORDER)];
  const idx = order.indexOf(layer);
  if (idx < 0) return order;
  const swapIdx = direction === "up" ? idx - 1 : idx + 1;
  if (swapIdx < 0 || swapIdx >= order.length) return order;
  const tmp = order[swapIdx];
  order[swapIdx] = order[idx];
  order[idx] = tmp;
  return order;
}

export function addMarkerToScript(
  script: ProjectScript,
  suffix?: string,
  trackIndex = 0
): { script: ProjectScript; newMarker: SceneMarker } {
  const newMarker = createNewSceneMarker(script, suffix, trackIndex);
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
  const remaining = script.markers.filter((m) => m.id !== markerId);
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

export function createAudioClip(
  script: ProjectScript,
  params: {
    id?: string;
    label: string;
    assetId: string;
    assetPath?: string;
    startTime?: number;
    duration?: number;
    naturalDuration?: number;
    trackIndex?: number;
  }
): AudioClip {
  const trackIndex = Math.max(0, Math.floor(params.trackIndex ?? 0));
  const onTrack = script.audioTracks.filter((c) => c.trackIndex === trackIndex);
  const defaultStart =
    onTrack.length > 0
      ? Math.max(...onTrack.map((c) => c.startTime + c.duration))
      : 0;
  const dur = Math.max(0.5, params.duration ?? params.naturalDuration ?? 6.0);

  return {
    id: params.id || `audio-${Date.now().toString().slice(-5)}`,
    label: params.label,
    assetId: params.assetId,
    ...(params.assetPath ? { assetPath: params.assetPath } : {}),
    startTime:
      params.startTime !== undefined
        ? Math.max(0, Math.round(params.startTime * 1000) / 1000)
        : Math.round(defaultStart * 1000) / 1000,
    duration: Math.round(dur * 1000) / 1000,
    ...(params.naturalDuration && params.naturalDuration > 0
      ? { naturalDuration: Math.round(params.naturalDuration * 1000) / 1000 }
      : {}),
    trackIndex,
    volume: 1.0,
    fadeIn: 0,
    fadeOut: 0,
    color: "#38BDF8",
  };
}

export function addAudioClipToScript(
  script: ProjectScript,
  clip: AudioClip
): ProjectScript {
  const nextDuration = Math.max(
    script.duration,
    clip.startTime + clip.duration
  );
  return validateAndNormalizeProjectScript({
    ...script,
    duration: nextDuration,
    audioTracks: [...script.audioTracks, clip],
  });
}

export function updateAudioClipInScript(
  script: ProjectScript,
  clipId: string,
  patch: Partial<AudioClip>
): ProjectScript {
  const nextTracks = script.audioTracks.map((clip) =>
    clip.id === clipId
      ? {
          ...clip,
          ...patch,
          startTime:
            patch.startTime !== undefined
              ? parseRoundedTime(patch.startTime, clip.startTime, 0)
              : clip.startTime,
          duration:
            patch.duration !== undefined
              ? parseRoundedTime(patch.duration, clip.duration, 0.25)
              : clip.duration,
          trackIndex:
            patch.trackIndex !== undefined
              ? Math.max(0, Math.floor(patch.trackIndex))
              : clip.trackIndex,
        }
      : clip
  );
  let maxEnd = script.duration;
  for (const c of nextTracks) {
    maxEnd = Math.max(maxEnd, c.startTime + c.duration);
  }
  return validateAndNormalizeProjectScript({
    ...script,
    duration: maxEnd,
    audioTracks: nextTracks,
  });
}

export function removeAudioClipFromScript(
  script: ProjectScript,
  clipId: string
): ProjectScript {
  return validateAndNormalizeProjectScript({
    ...script,
    audioTracks: script.audioTracks.filter((c) => c.id !== clipId),
  });
}
