import * as Mp4Muxer from "mp4-muxer";
import { clamp, getStageDimensions } from "@studio/core/math";
import {
  evaluateActiveScenesAtTime,
  resolveVideoPlaybackState,
} from "@studio/core/timeline-math";
import type { AudioManager } from "@studio/media/audio-manager";
import type { MediaManager } from "@studio/media/media-manager";
import type { StageEngine } from "@studio/renderer/stage-engine";
import type { ProjectScript } from "@studio/types";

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

async function checkAacEncoderSupport(
  sampleRate: number,
  numberOfChannels: number
): Promise<boolean> {
  if (
    !window.isSecureContext ||
    typeof window.AudioEncoder !== "function" ||
    typeof window.AudioData !== "function"
  ) {
    return false;
  }
  try {
    const res = await AudioEncoder.isConfigSupported({
      codec: "mp4a.40.2",
      sampleRate,
      numberOfChannels,
      bitrate: 128_000,
    });
    return Boolean(res?.supported);
  } catch {
    return false;
  }
}

function seekVideoDeterministically(
  videoEl: HTMLVideoElement,
  targetTime: number
): Promise<void> {
  return new Promise((resolve) => {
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
    const activeState = evaluateActiveScenesAtTime(script.markers, t);
    const activeEntries = activeState?.activeEntries ?? [];
    const syncedIds = new Set<string>();

    for (const entry of activeEntries) {
      const m = entry.marker;
      const dt = entry.dt;

      const videoCandidates: Array<{
        mediaId: string;
        naturalDuration?: number;
      }> = [];
      if (m.layers.video.visible && m.layers.video.mediaId) {
        videoCandidates.push({
          mediaId: m.layers.video.mediaId,
          naturalDuration: m.layers.video.naturalDuration,
        });
      }
      if (
        m.layers.background.visible &&
        m.layers.background.mode === "media" &&
        m.layers.background.mediaId
      ) {
        videoCandidates.push({
          mediaId: m.layers.background.mediaId,
          naturalDuration: undefined,
        });
      }

      for (const cand of videoCandidates) {
        if (syncedIds.has(cand.mediaId)) continue;
        const asset = this.mediaManager.get(cand.mediaId);
        if (
          asset?.kind === "video" &&
          asset.element instanceof HTMLVideoElement &&
          asset.canvas &&
          asset.ctx &&
          asset.texture
        ) {
          syncedIds.add(cand.mediaId);
          if (!asset.element.paused) {
            asset.element.pause();
          }
          const natDur = Math.max(
            0.1,
            Number.isFinite(asset.element.duration) && asset.element.duration > 0
              ? asset.element.duration
              : cand.naturalDuration || asset.duration || 5
          );
          const pb = resolveVideoPlaybackState(dt, m.duration, natDur);
          await seekVideoDeterministically(asset.element, pb.mediaTime);
          this.mediaManager.drawVideoFrame(asset);
        }
      }
    }
  }

  private async encodeMixedAudioIntoMuxer(
    audioBuffer: AudioBuffer,
    muxer: Mp4Muxer.Muxer<Mp4Muxer.ArrayBufferTarget>
  ): Promise<void> {
    const sampleRate = audioBuffer.sampleRate;
    const numberOfChannels = Math.min(2, Math.max(1, audioBuffer.numberOfChannels));
    const totalSamples = audioBuffer.length;
    const left = audioBuffer.getChannelData(0);
    const right =
      numberOfChannels > 1 ? audioBuffer.getChannelData(1) : left;

    let audioErr: Error | null = null;
    const audioEncoder = new AudioEncoder({
      output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
      error: (err) => {
        audioErr = err instanceof Error ? err : new Error(String(err));
      },
    });

    audioEncoder.configure({
      codec: "mp4a.40.2",
      sampleRate,
      numberOfChannels,
      bitrate: 128_000,
    });

    const chunkFrames = 1024;
    for (let offset = 0; offset < totalSamples; offset += chunkFrames) {
      if (this.cancelled || audioErr) break;
      const frames = Math.min(chunkFrames, totalSamples - offset);
      const planar = new Float32Array(frames * numberOfChannels);
      planar.set(left.subarray(offset, offset + frames), 0);
      if (numberOfChannels > 1) {
        planar.set(right.subarray(offset, offset + frames), frames);
      }
      const timestampUs = Math.round((offset / sampleRate) * 1_000_000);
      const audioData = new AudioData({
        format: "f32-planar",
        sampleRate,
        numberOfFrames: frames,
        numberOfChannels,
        timestamp: timestampUs,
        data: planar,
      });
      audioEncoder.encode(audioData);
      audioData.close();
      if (audioEncoder.encodeQueueSize > 12) {
        await new Promise((r) => window.setTimeout(r, 4));
      }
    }

    await audioEncoder.flush();
    audioEncoder.close();
    if (audioErr) throw audioErr;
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
      await this.audioManager.syncClips(script.audioTracks, this.mediaManager);
      const mixedAudioBuffer = useMp4
        ? await this.audioManager.renderOfflineAudioMix(
            script.audioTracks,
            script.duration,
            48000
          )
        : null;
      const canMuxAudio =
        Boolean(mixedAudioBuffer) &&
        (await checkAacEncoderSupport(
          mixedAudioBuffer!.sampleRate,
          Math.min(2, Math.max(1, mixedAudioBuffer!.numberOfChannels))
        ));

      if (useMp4 && codec) {
        muxer = new Mp4Muxer.Muxer({
          target: new Mp4Muxer.ArrayBufferTarget(),
          video: { codec: "avc", width: dims.width, height: dims.height },
          ...(canMuxAudio && mixedAudioBuffer
            ? {
                audio: {
                  codec: "aac",
                  numberOfChannels: Math.min(
                    2,
                    Math.max(1, mixedAudioBuffer.numberOfChannels)
                  ),
                  sampleRate: mixedAudioBuffer.sampleRate,
                },
              }
            : {}),
          fastStart: "in-memory",
        });
        encoder = new VideoEncoder({
          output: (chunk, meta) => muxer?.addVideoChunk(chunk, meta),
          error: (err) => {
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
        const rawAudio = this.audioManager.getMixedAudioAtTime(
          script.audioTracks,
          t
        );
        this.stageEngine.renderFrame(script, t, rawAudio, true, false);

        if (useMp4 && encoder) {
          while (encoder.encodeQueueSize > 4 && !this.cancelled && !encoderError) {
            await new Promise((r) => window.setTimeout(r, 8));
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
          await new Promise((r) => window.setTimeout(r, 0));
        }
      }

      if (encoderError) throw encoderError;

      if (!this.cancelled) {
        if (useMp4 && encoder && muxer) {
          await encoder.flush();
          if (encoderError) throw encoderError;
          encoder.close();

          if (canMuxAudio && mixedAudioBuffer) {
            await this.encodeMixedAudioIntoMuxer(mixedAudioBuffer, muxer);
          }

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
      callbacks.onError(err instanceof Error ? err : String(err));
    } finally {
      this.isExporting = false;
      callbacks.onFinish();
    }
  }
}
