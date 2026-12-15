import type {
  ActiveSceneState,
  PortalMetrics,
  SceneMarker,
  StageDimensions,
  VideoAspectRatio,
} from "@studio/types";

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function clampFinite(
  val: unknown,
  min: number,
  max: number,
  fallback: number
): number {
  if (val === undefined || val === null || val === "") return fallback;
  const num = Number(val);
  return Number.isFinite(num) ? clamp(num, min, max) : fallback;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hexToInt(hex: string | number | null | undefined): number {
  if (typeof hex === "number") return hex;
  if (typeof hex !== "string") return 0xffffff;
  let clean = hex.trim().replace("#", "");
  if (clean.length === 3) {
    clean =
      clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2];
  }
  const parsed = Number.parseInt(clean, 16);
  return Number.isFinite(parsed) ? parsed : 0xffffff;
}

export function lerpColorInt(c1: number, c2: number, t: number): number {
  const u = clamp(t, 0, 1);
  const r1 = (c1 >> 16) & 255;
  const g1 = (c1 >> 8) & 255;
  const b1 = c1 & 255;
  const r2 = (c2 >> 16) & 255;
  const g2 = (c2 >> 8) & 255;
  const b2 = c2 & 255;
  const r = Math.round(r1 + (r2 - r1) * u);
  const g = Math.round(g1 + (g2 - g1) * u);
  const b = Math.round(b1 + (b2 - b1) * u);
  return (r << 16) | (g << 8) | b;
}

export function intColorToVec3(c: number): [number, number, number] {
  return [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255];
}

export function isColorBright(hex: string | number): boolean {
  const c = hexToInt(hex);
  const r = (c >> 16) & 255;
  const g = (c >> 8) & 255;
  const b = c & 255;
  return r * 0.299 + g * 0.587 + b * 0.114 > 155;
}

export function formatTimecode(seconds: number): string {
  const totalMs = Math.max(0, Math.round((Number(seconds) || 0) * 1000));
  const mins = Math.floor(totalMs / 60000);
  const secs = Math.floor((totalMs % 60000) / 1000);
  const ms = totalMs % 1000;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}.${String(ms).padStart(3, "0")}`;
}

export function computeRulerStep(totalDuration: number): number {
  const total = Math.max(1, Number(totalDuration) || 12);
  if (total > 45) return 5;
  if (total > 18) return 2;
  return 1;
}

export function computeActiveSceneState(
  markers: SceneMarker[],
  t: number
): ActiveSceneState | null {
  if (!markers || markers.length === 0) return null;
  let activeIndex = 0;
  for (let i = 0; i < markers.length; i++) {
    if (t >= markers[i].startTime - 0.0001) {
      activeIndex = i;
    }
  }
  const active = markers[activeIndex];
  const dt = Math.max(0, t - active.startTime);
  const progress = clamp(dt / Math.max(0.1, active.duration), 0, 1);
  return {
    index: activeIndex,
    marker: active,
    prevMarker: activeIndex > 0 ? markers[activeIndex - 1] : null,
    dt,
    progress,
  };
}

export function computePortalMetrics(
  dt: number,
  transitionDuration: number = 0.95
): PortalMetrics {
  const dur = Math.max(0.2, transitionDuration || 0.95);
  const u = clamp(dt / dur, 0, 1);
  return {
    u,
    outgoingScale: 1000 ** u,
    incomingScale: 1000 ** (u - 1),
    maskRadius: 1280 * u ** 1.45,
    flashAlpha: Math.sin(u * Math.PI) * 0.55,
  };
}

export function normalizeAngleDeg(value: unknown, step: number = 5): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  const clamped = clamp(num, 0, 360);
  if (step <= 0) return Math.round(clamped);
  return clamp(Math.round(clamped / step) * step, 0, 360);
}

export function computeRotatedCoverScale(
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number,
  angleDeg: number
): number {
  const safeSrcW = Math.max(1, srcW);
  const safeSrcH = Math.max(1, srcH);
  const safeDstW = Math.max(1, dstW);
  const safeDstH = Math.max(1, dstH);
  const rad = (angleDeg * Math.PI) / 180;
  const absCos = Math.abs(Math.cos(rad));
  const absSin = Math.abs(Math.sin(rad));
  const neededW = safeDstW * absCos + safeDstH * absSin;
  const neededH = safeDstW * absSin + safeDstH * absCos;
  return Math.max(neededW / safeSrcW, neededH / safeSrcH);
}

export function normalizeAspectRatio(value: unknown): VideoAspectRatio {
  return value === "16:9" ? "16:9" : "9:16";
}

export function getStageDimensions(
  aspectRatio: VideoAspectRatio | string | undefined
): StageDimensions {
  if (aspectRatio === "16:9") {
    return {
      aspectRatio: "16:9",
      width: 1920,
      height: 1080,
      cx: 960,
      cy: 540,
      label: "1920 × 1080 (16:9)",
      fileTag: "16x9",
    };
  }
  return {
    aspectRatio: "9:16",
    width: 1080,
    height: 1920,
    cx: 540,
    cy: 960,
    label: "1080 × 1920 (9:16)",
    fileTag: "9x16",
  };
}

export function resolveGallerySlotIndex(
  galleryCount: number,
  duration: number,
  dt: number
): number {
  if (galleryCount <= 1) return 0;
  const safeDuration = Math.max(0.2, duration);
  const slotDur = Math.max(1.15, safeDuration / galleryCount);
  const clampedDt = Math.max(0, dt);
  return clamp(Math.floor(clampedDt / slotDur), 0, galleryCount - 1);
}
