import type {
  ActiveSceneEntry,
  ActiveSceneState,
  AudioClip,
  AudioEnvelopeBank,
  AudioFrameSample,
  EffectiveAudioSample,
  SceneMarker,
  SnapResult,
  VideoPlaybackState,
} from "@studio/types";
import { evaluateAudioAtTime } from "./audio-analysis";
import { clamp } from "./math";

export function resolveMagneticSnap(
  targetTime: number,
  candidates: ReadonlyArray<number>,
  thresholdSec: number,
  minTime = 0,
  maxTime = Number.POSITIVE_INFINITY
): SnapResult {
  const clampedTarget = clamp(targetTime, minTime, maxTime);
  if (thresholdSec <= 0 || candidates.length === 0) {
    return {
      snappedTime: clampedTarget,
      snapLineTime: null,
      didSnap: false,
    };
  }

  let bestDist = thresholdSec;
  let bestCandidate: number | null = null;

  for (let i = 0; i < candidates.length; i++) {
    const cand = candidates[i];
    if (!Number.isFinite(cand)) continue;
    const dist = Math.abs(clampedTarget - cand);
    if (dist <= bestDist) {
      bestDist = dist;
      bestCandidate = cand;
    }
  }

  if (bestCandidate !== null) {
    const snapped = clamp(
      Math.round(bestCandidate * 1000) / 1000,
      minTime,
      maxTime
    );
    return {
      snappedTime: snapped,
      snapLineTime: snapped,
      didSnap: true,
    };
  }

  return {
    snappedTime: Math.round(clampedTarget * 1000) / 1000,
    snapLineTime: null,
    didSnap: false,
  };
}

export function computeSnappedClipBounds(params: {
  origStartTime: number;
  origDuration: number;
  rawStartTime: number;
  rawDuration: number;
  candidates: ReadonlyArray<number>;
  snapEnabled: boolean;
  snapMode: "move" | "resize-left" | "resize-right" | "none";
  thresholdSec?: number;
}): { startTime: number; duration: number; snapGuideTime: number | null } {
  const thresholdSec = params.thresholdSec ?? 0.22;
  const roundMs = (n: number) => Math.round(n * 1000) / 1000;
  let nextStart = Math.max(
    0,
    Number.isFinite(params.rawStartTime) ? roundMs(params.rawStartTime) : params.origStartTime
  );
  let nextDur = Math.max(
    0.25,
    Number.isFinite(params.rawDuration) ? roundMs(params.rawDuration) : params.origDuration
  );
  let guideTime: number | null = null;

  if (params.snapEnabled && params.candidates.length > 0 && params.snapMode !== "none") {
    if (params.snapMode === "move") {
      const startSnap = resolveMagneticSnap(
        nextStart,
        params.candidates,
        thresholdSec,
        0
      );
      const endSnap = resolveMagneticSnap(
        nextStart + nextDur,
        params.candidates,
        thresholdSec,
        nextDur
      );
      if (
        startSnap.didSnap &&
        (!endSnap.didSnap ||
          Math.abs(nextStart - startSnap.snappedTime) <=
            Math.abs(nextStart + nextDur - endSnap.snappedTime))
      ) {
        nextStart = startSnap.snappedTime;
        guideTime = startSnap.snapLineTime;
      } else if (endSnap.didSnap) {
        nextStart = Math.max(0, endSnap.snappedTime - nextDur);
        guideTime = endSnap.snapLineTime;
      }
    } else if (params.snapMode === "resize-right") {
      const endSnap = resolveMagneticSnap(
        nextStart + nextDur,
        params.candidates,
        thresholdSec,
        nextStart + 0.25
      );
      if (endSnap.didSnap) {
        nextDur = Math.max(0.25, endSnap.snappedTime - nextStart);
        guideTime = endSnap.snapLineTime;
      }
    } else if (params.snapMode === "resize-left") {
      const origEnd = params.origStartTime + params.origDuration;
      const leftSnap = resolveMagneticSnap(
        nextStart,
        params.candidates,
        thresholdSec,
        0,
        origEnd - 0.25
      );
      if (leftSnap.didSnap) {
        nextStart = leftSnap.snappedTime;
        nextDur = Math.max(0.25, origEnd - nextStart);
        guideTime = leftSnap.snapLineTime;
      }
    }
  }

  return {
    startTime: roundMs(nextStart),
    duration: roundMs(nextDur),
    snapGuideTime: guideTime,
  };
}

export function resolveVideoPlaybackState(
  dtInScene: number,
  sceneDuration: number,
  videoNaturalDuration: number | undefined
): VideoPlaybackState {
  const safeDt = Math.max(0, dtInScene);
  const safeSceneDur = Math.max(0.1, sceneDuration);
  const clampedDt = Math.min(safeDt, safeSceneDur);

  const natDur =
    typeof videoNaturalDuration === "number" &&
    Number.isFinite(videoNaturalDuration) &&
    videoNaturalDuration > 0.05
      ? videoNaturalDuration
      : 0;

  if (natDur <= 0) {
    return {
      mediaTime: clampedDt,
      isLooping: false,
      loopCount: 0,
    };
  }

  // Loop activates ONLY when scene duration exceeds the natural video duration
  const isStretchedPastNatural = safeSceneDur > natDur + 0.02;
  if (!isStretchedPastNatural) {
    return {
      mediaTime: Math.min(clampedDt, Math.max(0, natDur - 0.015)),
      isLooping: false,
      loopCount: 0,
    };
  }

  const loopCount = Math.floor(clampedDt / natDur);
  const modTime = clampedDt % natDur;
  return {
    mediaTime: Math.min(modTime, Math.max(0, natDur - 0.015)),
    isLooping: true,
    loopCount,
  };
}

export function isSceneOpaqueBackground(marker: SceneMarker): boolean {
  const bg = marker.layers.background;
  return bg.visible && bg.mode !== "none" && bg.opacity > 0.05;
}

/**
 * Evaluates all active scenes at time t, sorted bottom-to-top by channel priority
 * (lower trackIndex = top channel visually = drawn last / on top).
 * Also computes automatic fade-in/fade-out alpha when two scenes overlap and the
 * incoming scene uses "auto-fade" (or "none" when overlapping on the same channel).
 */
export function evaluateActiveScenesAtTime(
  markers: ReadonlyArray<SceneMarker>,
  t: number
): ActiveSceneState | null {
  if (!markers || markers.length === 0) return null;

  const indexed = markers.map((marker, index) => ({ marker, index }));
  const activeRaw = indexed.filter(({ marker }) => {
    const end = marker.startTime + marker.duration;
    return t >= marker.startTime - 0.0001 && t <= end + 0.0001;
  });

  if (activeRaw.length === 0) {
    // Fallback to nearest preceding or first scene if t is in an empty gap
    // Wait: if user leaves an explicit blank gap between scenes, let's return empty activeEntries
    // while keeping marker reference for inspector/label lookup.
    let nearestIdx = 0;
    for (let i = 0; i < markers.length; i++) {
      if (markers[i].startTime <= t) nearestIdx = i;
    }
    const fallback = markers[nearestIdx] ?? markers[0];
    return {
      index: nearestIdx,
      marker: fallback,
      prevMarker: nearestIdx > 0 ? markers[nearestIdx - 1] : null,
      dt: Math.max(0, t - fallback.startTime),
      progress: 0,
      activeEntries: [],
    };
  }

  // Compute overlap auto-fade multipliers across pairs of currently active scenes
  const fadeAlphaById = new Map<string, number>();
  for (const { marker } of activeRaw) {
    fadeAlphaById.set(marker.id, 1);
  }

  // Sort chronologically by startTime (tie-break by trackIndex descending) for overlap pairs
  const chrono = activeRaw
    .slice()
    .sort((a, b) =>
      a.marker.startTime !== b.marker.startTime
        ? a.marker.startTime - b.marker.startTime
        : b.marker.trackIndex - a.marker.trackIndex
    );

  for (let i = 0; i < chrono.length; i++) {
    for (let j = i + 1; j < chrono.length; j++) {
      const earlier = chrono[i].marker;
      const later = chrono[j].marker;
      const earlierEnd = earlier.startTime + earlier.duration;
      const laterEnd = later.startTime + later.duration;

      const overlapStart = Math.max(earlier.startTime, later.startTime);
      const overlapEnd = Math.min(earlierEnd, laterEnd);
      const overlapDur = overlapEnd - overlapStart;
      if (overlapDur <= 0.01) continue;

      const sameChannel = earlier.trackIndex === later.trackIndex;
      const staggeredCrossChannel =
        !sameChannel &&
        later.startTime > earlier.startTime + 0.005 &&
        laterEnd > earlierEnd + 0.005 &&
        isSceneOpaqueBackground(later);

      const usesAutoFade =
        later.transition === "auto-fade" ||
        (sameChannel && later.transition === "none");

      if ((sameChannel || staggeredCrossChannel) && usesAutoFade) {
        const u = clamp((t - overlapStart) / overlapDur, 0, 1);
        const prevEarlier = fadeAlphaById.get(earlier.id) ?? 1;
        const prevLater = fadeAlphaById.get(later.id) ?? 1;
        fadeAlphaById.set(earlier.id, Math.min(prevEarlier, 1 - u));
        fadeAlphaById.set(later.id, Math.min(prevLater, u));
      }
    }
  }

  // Sort draw order bottom-to-top: higher trackIndex first, lower trackIndex (top channel) last/on top.
  // Within the same trackIndex, later startTime draws on top.
  const drawSorted = activeRaw.slice().sort((a, b) => {
    if (a.marker.trackIndex !== b.marker.trackIndex) {
      return b.marker.trackIndex - a.marker.trackIndex;
    }
    if (a.marker.startTime !== b.marker.startTime) {
      return a.marker.startTime - b.marker.startTime;
    }
    return a.index - b.index;
  });

  const activeEntries: ActiveSceneEntry[] = drawSorted.map(({ marker, index }) => {
    const dt = Math.max(0, t - marker.startTime);
    const progress = clamp(dt / Math.max(0.1, marker.duration), 0, 1);
    return {
      index,
      marker,
      dt,
      progress,
      overlapAlpha: fadeAlphaById.get(marker.id) ?? 1,
    };
  });

  // Top-most visible scene is the last entry in drawSorted
  const topEntry = activeEntries[activeEntries.length - 1];
  const prevIdx = Math.max(0, topEntry.index - 1);

  return {
    index: topEntry.index,
    marker: topEntry.marker,
    prevMarker: topEntry.index > 0 ? markers[prevIdx] : null,
    dt: topEntry.dt,
    progress: topEntry.progress,
    activeEntries,
  };
}

export function computeAudioClipGain(clip: AudioClip, t: number): number {
  if (clip.muted) return 0;
  const start = clip.startTime;
  const end = start + Math.max(0.05, clip.duration);
  if (t < start - 0.0001 || t > end + 0.0001) return 0;

  let gain = clamp(Number.isFinite(clip.volume) ? clip.volume : 1, 0, 2);
  const dt = Math.max(0, t - start);
  const rem = Math.max(0, end - t);

  if (clip.fadeIn > 0.001 && dt < clip.fadeIn) {
    gain *= clamp(dt / clip.fadeIn, 0, 1);
  }
  if (clip.fadeOut > 0.001 && rem < clip.fadeOut) {
    gain *= clamp(rem / clip.fadeOut, 0, 1);
  }
  return gain;
}

export function mixAudioEnvelopesAtTime(
  clips: ReadonlyArray<AudioClip>,
  banksByAssetId: ReadonlyMap<string, AudioEnvelopeBank | null>,
  t: number
): AudioFrameSample {
  const bins = new Array<number>(24).fill(0);
  if (!clips || clips.length === 0) {
    return {
      active: false,
      bass: 0,
      mid: 0,
      high: 0,
      rms: 0,
      transient: 0,
      bins,
    };
  }

  let anyActive = false;
  let bass = 0;
  let mid = 0;
  let high = 0;
  let rms = 0;
  let transient = 0;

  for (let i = 0; i < clips.length; i++) {
    const clip = clips[i];
    const gain = computeAudioClipGain(clip, t);
    if (gain <= 0.001) continue;

    const bank = banksByAssetId.get(clip.assetId) ?? null;
    if (!bank) continue;

    const localDt = Math.max(0, t - clip.startTime);
    const clipSampleT =
      bank.duration > 0 ? localDt % Math.max(0.1, bank.duration) : localDt;
    const sample = evaluateAudioAtTime(bank, clipSampleT);
    if (!sample.active) continue;

    anyActive = true;
    bass += sample.bass * gain;
    mid += sample.mid * gain;
    high += sample.high * gain;
    rms += sample.rms * gain;
    transient = Math.max(transient, sample.transient * gain);
    for (let b = 0; b < 24; b++) {
      bins[b] = clamp(bins[b] + (sample.bins[b] || 0) * gain, 0, 1.5);
    }
  }

  return {
    active: anyActive,
    bass: clamp(bass, 0, 1.5),
    mid: clamp(mid, 0, 1.5),
    high: clamp(high, 0, 1.5),
    rms: clamp(rms, 0, 1.5),
    transient: clamp(transient, 0, 1.5),
    bins,
  };
}

export function applySceneAudioReaction(
  raw: AudioFrameSample,
  marker: SceneMarker | undefined,
  masterReactivity: number
): EffectiveAudioSample {
  const cfg = marker?.audioReaction;
  const enabled = cfg ? cfg.enabled : true;
  const sens = cfg ? cfg.sensitivity : 1.0;
  const react = enabled ? clamp(sens * masterReactivity, 0, 4.5) : 0;

  if (!raw.active || react <= 0.001) {
    return {
      active: raw.active,
      reactivity: react,
      bass: 0,
      mid: 0,
      high: 0,
      rms: 0,
      transient: 0,
      bins: raw.bins,
    };
  }

  const band = cfg?.band || "all";
  let bass = raw.bass;
  let mid = raw.mid;
  let high = raw.high;
  let transient = raw.transient;

  if (band === "bass") {
    mid *= 0.2;
    high *= 0.15;
    bass *= 1.2;
  } else if (band === "mid") {
    bass *= 0.25;
    high *= 0.25;
    mid *= 1.25;
  } else if (band === "high") {
    bass *= 0.2;
    mid *= 0.25;
    high *= 1.3;
  } else if (band === "transient") {
    bass = Math.max(bass * 0.4, transient * 1.15);
    mid *= 0.35;
    high *= 0.35;
    transient *= 1.35;
  }

  return {
    active: true,
    reactivity: react,
    bass: clamp(bass * react, 0, 2.0),
    mid: clamp(mid * react, 0, 2.0),
    high: clamp(high * react, 0, 2.0),
    rms: clamp(raw.rms * react, 0, 2.0),
    transient: clamp(transient * react, 0, 2.0),
    bins: raw.bins,
  };
}
