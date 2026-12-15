import * as Mp4Muxer from "mp4-muxer";
import {
  clamp,
  computeActiveSceneState,
  getStageDimensions,
  resolveGallerySlotIndex,
} from "@studio/core/math";
import type { AudioManager } from "@studio/media/audio-manager";
import type { MediaManager } from "@studio/media/media-manager";
import type { StageEngine } from "@studio/renderer/stage-engine";
import type { ExportMode, ProjectScript } from "@studio/types";

export function detectExportMode(): ExportMode {
  const hasWebCodecs = Boolean(
    window.isSecureContext &&
      typeof window.VideoEncoder === "function" &&
      typeof window.VideoFrame === "function"
  );
  return hasWebCodecs ? "mp4" : "webm";
}

async function pickSupportedVideoCodec(
  fps: 30 | 60,
  width: number,
  height: number
): Promise<string | null> {
  if (
    !window.isSecureContext ||
    typeof window.VideoEncoder !== "function"
  ) {
    return null;
  }
  const candidates = ["avc1.64002a", "avc1.4d002a", "avc1.420028"];
  for (const codec of candidates) {
    try {
      const support = await VideoEncoder.isConfigSupported({
        codec,
        width,
        height,
        bitrate: 8_000_000,
        framerate: fps,
      });
      if (support?.supported) return codec;
    } catch {
      // Try next codec candidate
    }
  }
  return null;
}

function seekVideoDeterministically(
  videoEl: HTMLVideoElement,
  targetTime: number
): Promise<void> {
  return new Promise((resolve: () => void) => {
    if (!videoEl || videoEl.readyState < 1) {
      resolve();
      return;
    }
    const clamped = clamp(
      targetTime,
      0,
      Math.max(0.05, (videoEl.duration || 5) - 0.02)
    );
    if (Math.abs(videoEl.currentTime - clamped) < 0.008) {
      resolve();
      return;
    }
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      videoEl.removeEventListener("seeked", finish);
      resolve();
    };
    const timer = window.setTimeout(finish, 400);
    videoEl.addEventListener("seeked", finish);
    videoEl.currentTime = clamped;
  });
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  window.setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 1200);
}

export interface ExportCallbacks {
  onStart: (
    useMp4: boolean,
    fps: 30 | 60,
    totalFrames: number,
    width: number,
    height: number
  ) => void;
  onProgress: (frame: number, totalFrames: number, percent: number) => void;
  onError: (message: string) => void;
  onFinish: () => void;
}

export class VideoExporter {
  public isExporting = false;
  private cancelled = false;

  constructor(
    private readonly stageEngine: StageEngine,
    private readonly mediaManager: MediaManager,
    private readonly audioManager: AudioManager
  ) {}

  public cancel(): void {
    this.cancelled = true;
  }

  private async syncActiveVideosForExport(
    script: ProjectScript,
    t: number
  ): Promise<void> {
    const activeState = computeActiveSceneState(script.markers, t);
    const activeIdx = activeState ? activeState.index : 0;
    const syncedIds = new Set<string>();

    for (let i = 0; i < this.stageEngine.sceneInstances.length; i++) {
      const rec = this.stageEngine.sceneInstances[i];
      const m = rec.marker;
      const inWindow =
        i === activeIdx ||
        (t >= m.startTime - 0.8 && t <= m.startTime + m.duration + 0.35);
      if (!inWindow) continue;

      const dt = Math.max(0, t - m.startTime);
      let galleryId = m.content.mediaId;
      if (rec.loadedGalleryIds.length > 0) {
        const slotIdx = resolveGallerySlotIndex(
          rec.loadedGalleryIds.length,
          m.duration,
          dt
        );
        galleryId = rec.loadedGalleryIds[slotIdx];
      }

      const candidates = [galleryId, m.content.bgMediaId || ""];
      for (const mediaId of candidates) {
        if (!mediaId || syncedIds.has(mediaId)) continue;
        const asset = this.mediaManager.get(mediaId);
        if (
          asset?.kind === "video" &&
          asset.element instanceof HTMLVideoElement &&
          asset.canvas &&
          asset.ctx &&
          asset.texture
        ) {
          syncedIds.add(mediaId);
          if (!asset.element.paused) {
            asset.element.pause();
          }
          const vDur = Math.max(
            0.1,
            Number.isFinite(asset.element.duration) && asset.element.duration > 0
              ? asset.element.duration
              : asset.duration || 5
          );
          const localT = dt % vDur;
          await seekVideoDeterministically(asset.element, localT);
          this.mediaManager.drawVideoFrame(asset);
        }
      }
    }
  }

  public async exportProject(
    script: ProjectScript,
    fps: 30 | 60,
    callbacks: ExportCallbacks
  ): Promise<void> {
    const canvas = this.stageEngine.canvas;
    if (this.isExporting || !canvas) return;

    this.isExporting = true;
    this.cancelled = false;

    const dims = getStageDimensions(script.aspectRatio);
    const totalFrames = Math.max(1, Math.round(script.duration * fps));
    const codec = await pickSupportedVideoCodec(fps, dims.width, dims.height);
    const useMp4 = Boolean(codec);

    callbacks.onStart(useMp4, fps, totalFrames, dims.width, dims.height);

    let muxer: Mp4Muxer.Muxer<Mp4Muxer.ArrayBufferTarget> | null = null;
    let encoder: VideoEncoder | null = null;
    let encoderError: Error | null = null;
    let webmWriter: {
      addFrame: (c: HTMLCanvasElement) => void;
      complete: () => Promise<Blob>;
    } | null = null;

    try {
      if (useMp4 && codec) {
        muxer = new Mp4Muxer.Muxer({
          target: new Mp4Muxer.ArrayBufferTarget(),
          video: { codec: "avc", width: dims.width, height: dims.height },
          fastStart: "in-memory",
        });
        encoder = new VideoEncoder({
          output: (
            chunk: EncodedVideoChunk,
            meta?: EncodedVideoChunkMetadata
          ) => muxer?.addVideoChunk(chunk, meta),
          error: (err: DOMException) => {
            encoderError = err instanceof Error ? err : new Error(String(err));
          },
        });
        encoder.configure({
          codec,
          width: dims.width,
          height: dims.height,
          bitrate: 8_000_000,
          framerate: fps,
        });
      } else {
        if (typeof window.WebMWriter !== "function") {
          throw new Error("WebMWriter library is not loaded.");
        }
        webmWriter = new window.WebMWriter({
          quality: 0.94,
          frameRate: fps,
        });
      }

      for (let frame = 0; frame < totalFrames; frame++) {
        if (this.cancelled) break;
        if (encoderError) throw encoderError;

        const t = frame / fps;
        await this.syncActiveVideosForExport(script, t);
        const activeState = computeActiveSceneState(script.markers, t);
        const sceneReact = activeState?.marker.content.audioReactivity;
        const effectiveReact =
          typeof sceneReact === "number" && Number.isFinite(sceneReact)
            ? sceneReact
            : script.audioReactivity;
        const audio = this.audioManager.getEffectiveAudio(t, effectiveReact);
        this.stageEngine.renderFrame(script, t, audio, true, false);

        if (useMp4 && encoder) {
          while (encoder.encodeQueueSize > 4 && !this.cancelled && !encoderError) {
            await new Promise<void>((r: () => void) => window.setTimeout(r, 8));
          }
          if (encoderError) throw encoderError;
          if (this.cancelled) break;
          const timestampUs = Math.round((frame * 1_000_000) / fps);
          const durationUs = Math.round(1_000_000 / fps);
          const vf = new VideoFrame(canvas, {
            timestamp: timestampUs,
            duration: durationUs,
          });
          encoder.encode(vf, { keyFrame: frame % fps === 0 });
          vf.close();
        } else if (webmWriter) {
          webmWriter.addFrame(canvas);
        }

        const pct = Math.round(((frame + 1) / totalFrames) * 100);
        callbacks.onProgress(frame + 1, totalFrames, pct);
        if (frame % 4 === 0 || frame + 1 === totalFrames) {
          await new Promise<void>((r: () => void) => window.setTimeout(r, 0));
        }
      }

      if (encoderError) throw encoderError;

      if (!this.cancelled) {
        if (useMp4 && encoder && muxer) {
          await encoder.flush();
          if (encoderError) throw encoderError;
          encoder.close();
          muxer.finalize();
          downloadBlob(
            new Blob([muxer.target.buffer], { type: "video/mp4" }),
            `shortmotion-${dims.fileTag}-${fps}fps.mp4`
          );
        } else if (webmWriter) {
          const webmBlob = await webmWriter.complete();
          downloadBlob(webmBlob, `shortmotion-${dims.fileTag}-${fps}fps.webm`);
        }
      } else if (encoder && encoder.state !== "closed") {
        encoder.close();
      }
    } catch (err) {
      if (encoder && encoder.state !== "closed") {
        try {
          encoder.close();
        } catch {
          // ignore close failure after encoder error
        }
      }
      callbacks.onError(err instanceof Error ? err.message : String(err));
    } finally {
      this.isExporting = false;
      callbacks.onFinish();
    }
  }
}
