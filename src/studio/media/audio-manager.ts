import {
  analyzePCMToEnvelopeBank,
  generateDemoBeatPCM,
} from "@studio/core/audio-analysis";
import { clamp } from "@studio/core/math";
import { mixAudioEnvelopesAtTime } from "@studio/core/timeline-math";
import type {
  AudioClip,
  AudioEnvelopeBank,
  AudioFrameSample,
  DecodedAudioAsset,
} from "@studio/types";
import type { MediaManager } from "./media-manager";

interface ScheduledNodePair {
  source: AudioBufferSourceNode;
  gain: GainNode;
}

export class AudioManager {
  private readonly decodedAssets = new Map<string, DecodedAudioAsset>();
  private readonly pendingLoads = new Map<string, Promise<DecodedAudioAsset | null>>();
  private audioCtx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private activeNodes: ScheduledNodePair[] = [];
  private muted = false;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): boolean {
    this.muted = muted;
    if (this.masterGain && this.audioCtx) {
      this.masterGain.gain.setTargetAtTime(
        muted ? 0 : 1,
        this.audioCtx.currentTime,
        0.015
      );
    }
    return this.muted;
  }

  public toggleMute(): boolean {
    return this.setMuted(!this.muted);
  }

  public getDecodedAsset(assetId: string): DecodedAudioAsset | undefined {
    return this.decodedAssets.get(assetId);
  }

  private ensureAudioContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.audioCtx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!Ctx) return null;
      this.audioCtx = new Ctx();
      this.masterGain = this.audioCtx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 1;
      this.masterGain.connect(this.audioCtx.destination);
    }
    if (this.audioCtx.state === "suspended") {
      this.audioCtx.resume().catch(() => {});
    }
    return this.audioCtx;
  }

  public ensureDemoBeatAsset(durationSec = 12): DecodedAudioAsset {
    const dur = Math.max(12, durationSec);
    const existing = this.decodedAssets.get("demo-beat");
    if (existing && existing.duration >= dur - 0.1 && existing.buffer) {
      return existing;
    }

    const pcm = generateDemoBeatPCM(dur, 44100);
    const bank = analyzePCMToEnvelopeBank(
      pcm.samples,
      pcm.sampleRate,
      pcm.duration
    );

    let buffer: AudioBuffer | null = null;
    const ctx = this.ensureAudioContext();
    if (ctx) {
      buffer = ctx.createBuffer(1, pcm.samples.length, pcm.sampleRate);
      buffer.copyToChannel(new Float32Array(pcm.samples), 0);
    }

    const entry: DecodedAudioAsset = {
      assetId: "demo-beat",
      fileName: "Demo Beat 128 BPM",
      url: "",
      buffer,
      peaks: bank.peaks,
      bassPeaks: bank.bassPeaks,
      bank,
      duration: pcm.duration,
      isDemo: true,
    };
    this.decodedAssets.set("demo-beat", entry);
    return entry;
  }

  public async decodeFromArrayBuffer(
    assetId: string,
    arrayBuf: ArrayBuffer,
    fileName: string,
    url: string
  ): Promise<DecodedAudioAsset | null> {
    const ctx = this.ensureAudioContext();
    if (!ctx) return null;
    try {
      const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
      const bank = analyzePCMToEnvelopeBank(
        decoded.getChannelData(0),
        decoded.sampleRate,
        decoded.duration
      );
      const entry: DecodedAudioAsset = {
        assetId,
        fileName,
        url,
        buffer: decoded,
        peaks: bank.peaks,
        bassPeaks: bank.bassPeaks,
        bank,
        duration: decoded.duration,
        isDemo: false,
      };
      this.decodedAssets.set(assetId, entry);
      return entry;
    } catch (err) {
      console.warn("Audio decode error:", err);
      return null;
    }
  }

  public invalidateAsset(assetId: string): void {
    this.decodedAssets.delete(assetId);
    this.pendingLoads.delete(assetId);
  }

  public async ensureClipAssetLoaded(
    clip: AudioClip,
    mediaManager: MediaManager
  ): Promise<DecodedAudioAsset | null> {
    if (clip.assetId === "demo-beat") {
      return this.ensureDemoBeatAsset(Math.max(12, clip.duration));
    }
    const existing = this.decodedAssets.get(clip.assetId);
    if (existing?.buffer) return existing;

    const pending = this.pendingLoads.get(clip.assetId);
    if (pending) return pending;

    const task = (async (): Promise<DecodedAudioAsset | null> => {
      try {
        const asset = mediaManager.get(clip.assetId);
        if (asset?.file) {
          const buf = await asset.file.arrayBuffer();
          return await this.decodeFromArrayBuffer(
            clip.assetId,
            buf,
            asset.fileName || asset.name,
            asset.url
          );
        }
        const fetchUrl =
          asset?.url || (clip.assetId === "audio-promo" ? "" : clip.assetPath || "");
        if (fetchUrl) {
          const res = await fetch(fetchUrl);
          if (res.ok) {
            const buf = await res.arrayBuffer();
            if (buf.byteLength > 44) {
              return await this.decodeFromArrayBuffer(
                clip.assetId,
                buf,
                asset?.fileName || clip.label,
                fetchUrl
              );
            }
          }
        }
        // Fallback so demo scenes wired to promo.wav still play & display waveform if file is absent
        if (clip.assetId === "audio-promo") {
          const fallback = this.ensureDemoBeatAsset(Math.max(29, clip.duration));
          const cloned: DecodedAudioAsset = {
            ...fallback,
            assetId: "audio-promo",
            fileName: "promo.wav (fallback beat)",
            isDemo: true,
          };
          this.decodedAssets.set("audio-promo", cloned);
          return cloned;
        }
        return null;
      } catch {
        return null;
      } finally {
        this.pendingLoads.delete(clip.assetId);
      }
    })();

    this.pendingLoads.set(clip.assetId, task);
    return task;
  }

  public async syncClips(
    clips: ReadonlyArray<AudioClip>,
    mediaManager: MediaManager
  ): Promise<void> {
    await Promise.all(
      clips.map((clip) => this.ensureClipAssetLoaded(clip, mediaManager))
    );
  }

  public getMixedAudioAtTime(
    clips: ReadonlyArray<AudioClip>,
    t: number
  ): AudioFrameSample {
    const banks = new Map<string, AudioEnvelopeBank | null>();
    for (const clip of clips) {
      if (!banks.has(clip.assetId)) {
        const decoded =
          this.decodedAssets.get(clip.assetId) ??
          (clip.assetId === "demo-beat"
            ? this.ensureDemoBeatAsset(clip.duration)
            : undefined);
        banks.set(clip.assetId, decoded?.bank ?? null);
      }
    }
    return mixAudioEnvelopesAtTime(clips, banks, t);
  }

  public stopPlayback(): void {
    for (const pair of this.activeNodes) {
      try {
        pair.source.stop();
        pair.source.disconnect();
        pair.gain.disconnect();
      } catch {
        // Ignore already-stopped nodes
      }
    }
    this.activeNodes = [];
  }

  public startPlayback(clips: ReadonlyArray<AudioClip>, fromTime: number): void {
    this.stopPlayback();
    if (!clips.length) return;
    const ctx = this.ensureAudioContext();
    if (!ctx || !this.masterGain) return;

    const nowCtx = ctx.currentTime + 0.02;

    for (const clip of clips) {
      if (clip.muted) continue;
      const decoded =
        this.decodedAssets.get(clip.assetId) ??
        (clip.assetId === "demo-beat"
          ? this.ensureDemoBeatAsset(clip.duration)
          : undefined);
      const buffer = decoded?.buffer;
      if (!buffer || buffer.duration <= 0.02) continue;

      const clipEnd = clip.startTime + clip.duration;
      if (clipEnd <= fromTime + 0.01) continue;

      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = clip.duration > buffer.duration + 0.02;

      const gainNode = ctx.createGain();
      const baseVol = clamp(clip.volume ?? 1, 0, 1.5);
      const fadeIn = Math.max(0, clip.fadeIn || 0);
      const fadeOut = Math.max(0, clip.fadeOut || 0);

      const whenStart =
        clip.startTime >= fromTime
          ? nowCtx + (clip.startTime - fromTime)
          : nowCtx;
      const offsetInClip = Math.max(0, fromTime - clip.startTime);
      const remainingDur = Math.max(0.02, clipEnd - Math.max(fromTime, clip.startTime));
      const bufferOffset = offsetInClip % buffer.duration;

      const absClipStart = nowCtx + (clip.startTime - fromTime);
      const absClipEnd = absClipStart + clip.duration;

      // Schedule optional fades accurately onto AudioParam
      if (fadeIn > 0.01 && offsetInClip < fadeIn) {
        const startRatio = clamp(offsetInClip / fadeIn, 0, 1);
        gainNode.gain.setValueAtTime(baseVol * startRatio, whenStart);
        gainNode.gain.linearRampToValueAtTime(baseVol, absClipStart + fadeIn);
      } else {
        gainNode.gain.setValueAtTime(baseVol, whenStart);
      }

      if (fadeOut > 0.01) {
        const fadeOutStart = Math.max(whenStart, absClipEnd - fadeOut);
        if (absClipEnd > whenStart) {
          if (fadeOutStart > whenStart) {
            gainNode.gain.setValueAtTime(baseVol, fadeOutStart);
          } else {
            const remRatio = clamp((absClipEnd - whenStart) / fadeOut, 0, 1);
            gainNode.gain.setValueAtTime(baseVol * remRatio, whenStart);
          }
          gainNode.gain.linearRampToValueAtTime(0, absClipEnd);
        }
      }

      src.connect(gainNode);
      gainNode.connect(this.masterGain);
      src.start(whenStart, bufferOffset, remainingDur);
      this.activeNodes.push({ source: src, gain: gainNode });
    }
  }

  public async renderOfflineAudioMix(
    clips: ReadonlyArray<AudioClip>,
    totalDuration: number,
    sampleRate = 48000
  ): Promise<AudioBuffer | null> {
    const activeClips = clips.filter((c) => !c.muted && c.duration > 0.02);
    if (activeClips.length === 0) return null;

    if (typeof window === "undefined" || !window.OfflineAudioContext) {
      return null;
    }

    const totalFrames = Math.max(1, Math.ceil(totalDuration * sampleRate));
    const offline = new window.OfflineAudioContext(2, totalFrames, sampleRate);
    let scheduledAny = false;

    for (const clip of activeClips) {
      let decoded = this.decodedAssets.get(clip.assetId);
      if (!decoded && clip.assetId === "demo-beat") {
        decoded = this.ensureDemoBeatAsset(clip.duration);
      }
      const buf = decoded?.buffer;
      if (!buf || buf.duration <= 0.02) continue;

      const src = offline.createBufferSource();
      src.buffer = buf;
      src.loop = clip.duration > buf.duration + 0.02;

      const gainNode = offline.createGain();
      const baseVol = clamp(clip.volume ?? 1, 0, 1.5);
      const fadeIn = Math.max(0, clip.fadeIn || 0);
      const fadeOut = Math.max(0, clip.fadeOut || 0);
      const clipStart = Math.max(0, clip.startTime);
      const clipEnd = Math.min(totalDuration, clip.startTime + clip.duration);
      const playDur = Math.max(0, clipEnd - clipStart);
      if (playDur <= 0.01) continue;

      if (fadeIn > 0.01) {
        gainNode.gain.setValueAtTime(0, clipStart);
        gainNode.gain.linearRampToValueAtTime(
          baseVol,
          Math.min(clipEnd, clipStart + fadeIn)
        );
      } else {
        gainNode.gain.setValueAtTime(baseVol, clipStart);
      }

      if (fadeOut > 0.01) {
        const foStart = Math.max(clipStart, clipEnd - fadeOut);
        gainNode.gain.setValueAtTime(baseVol, foStart);
        gainNode.gain.linearRampToValueAtTime(0, clipEnd);
      }

      src.connect(gainNode);
      gainNode.connect(offline.destination);
      src.start(clipStart, 0, playDur);
      scheduledAny = true;
    }

    if (!scheduledAny) return null;
    return offline.startRendering();
  }

  public drawClipWaveform(
    canvas: HTMLCanvasElement | null,
    assetId: string,
    accentHex = "#38BDF8"
  ): void {
    if (!canvas) return;
    const width = Math.max(80, canvas.clientWidth || canvas.width || 160);
    const height = Math.max(20, canvas.clientHeight || canvas.height || 28);
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, width, height);

    const decoded =
      this.decodedAssets.get(assetId) ??
      (assetId === "demo-beat" ? this.ensureDemoBeatAsset(12) : undefined);
    const peaks = decoded?.peaks;
    if (!peaks || peaks.length === 0) return;

    const midY = height * 0.5;
    const barCount = Math.min(peaks.length, Math.max(24, Math.floor(width / 3)));
    const step = peaks.length / barCount;
    const barW = width / barCount;
    const drawW = Math.max(1, barW - 1);

    ctx.fillStyle = accentHex;
    ctx.globalAlpha = 0.65;
    for (let i = 0; i < barCount; i++) {
      const pIdx = Math.min(peaks.length - 1, Math.floor(i * step));
      const amp = peaks[pIdx] || 0;
      const barH = Math.max(2, amp * (height * 0.85));
      ctx.fillRect(i * barW, midY - barH * 0.5, drawW, barH);
    }
    ctx.globalAlpha = 1;
  }

  public clearAll(): void {
    this.stopPlayback();
  }

  public dispose(): void {
    this.stopPlayback();
    this.decodedAssets.clear();
    if (this.audioCtx) {
      this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
      this.masterGain = null;
    }
  }
}
