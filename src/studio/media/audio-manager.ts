import {
  analyzePCMToEnvelopeBank,
  encodeMonoWavBuffer,
  evaluateAudioAtTime,
  generateDemoBeatPCM,
} from "@studio/core/audio-analysis";
import { clamp } from "@studio/core/math";
import type { EffectiveAudioSample, GuideAudioState } from "@studio/types";
import { resolveBundledAssetUrl } from "./media-manager";

export class AudioManager {
  public state: GuideAudioState = {
    fileName: "",
    url: "",
    buffer: null,
    element: null,
    peaks: null,
    bassPeaks: null,
    bank: null,
    muted: false,
    isDemo: false,
  };

  public getEffectiveAudio(
    t: number,
    audioReactivity: number
  ): EffectiveAudioSample {
    const raw = evaluateAudioAtTime(this.state.bank, t);
    const react = Number.isFinite(audioReactivity) ? audioReactivity : 1.0;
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
    return {
      active: true,
      reactivity: react,
      bass: clamp(raw.bass * react, 0, 1.5),
      mid: clamp(raw.mid * react, 0, 1.5),
      high: clamp(raw.high * react, 0, 1.5),
      rms: clamp(raw.rms * react, 0, 1.5),
      transient: clamp(raw.transient * react, 0, 1.5),
      bins: raw.bins,
    };
  }

  public disposeCurrent(): void {
    if (this.state.element) {
      this.state.element.pause();
      this.state.element.src = "";
    }
    if (this.state.url && this.state.url.startsWith("blob:")) {
      URL.revokeObjectURL(this.state.url);
    }
  }

  public createAudioElement(url: string, loop = false): HTMLAudioElement {
    const audioEl = new Audio();
    audioEl.preload = "auto";
    audioEl.loop = loop;
    audioEl.muted = this.state.muted;
    audioEl.src = url;
    audioEl.load();
    return audioEl;
  }

  public loadDemoBeat(durationSec: number): GuideAudioState {
    this.disposeCurrent();
    const dur = Math.max(durationSec, 12);
    const pcm = generateDemoBeatPCM(dur, 22050);
    const bank = analyzePCMToEnvelopeBank(
      pcm.samples,
      pcm.sampleRate,
      pcm.duration
    );
    const wavBuffer = encodeMonoWavBuffer(pcm.samples, pcm.sampleRate);
    const url = URL.createObjectURL(new Blob([wavBuffer], { type: "audio/wav" }));
    const audioEl = this.createAudioElement(url, true);

    this.state = {
      fileName: "AERO-X1 Demo Beat (128 BPM)",
      url,
      buffer: null,
      element: audioEl,
      peaks: bank.peaks,
      bassPeaks: bank.bassPeaks,
      bank,
      muted: this.state.muted,
      isDemo: true,
    };
    return this.state;
  }

  private async decodeAndBuildState(
    arrayBuf: ArrayBuffer,
    url: string,
    fileName: string
  ): Promise<GuideAudioState> {
    let decoded: AudioBuffer | null = null;
    let bank: GuideAudioState["bank"] = null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;

    if (AudioCtx) {
      const audioCtx = new AudioCtx();
      try {
        // Clone buffer so decodeAudioData never neuters the caller's copy
        decoded = await audioCtx.decodeAudioData(arrayBuf.slice(0));
        bank = analyzePCMToEnvelopeBank(
          decoded.getChannelData(0),
          decoded.sampleRate,
          decoded.duration
        );
      } catch (err) {
        console.warn("AudioContext decode fallback to HTMLAudioElement:", err);
      } finally {
        await audioCtx.close().catch(() => {});
      }
    }

    this.disposeCurrent();
    const audioEl = this.createAudioElement(url, false);

    // If Web Audio decoding failed, still wait briefly for HTMLAudioElement metadata
    if (!decoded) {
      await new Promise<void>((resolve) => {
        if (audioEl.readyState >= 1) {
          resolve();
          return;
        }
        const done = () => {
          audioEl.removeEventListener("loadedmetadata", done);
          audioEl.removeEventListener("error", done);
          resolve();
        };
        audioEl.addEventListener("loadedmetadata", done, { once: true });
        audioEl.addEventListener("error", done, { once: true });
        window.setTimeout(done, 1500);
      });
    }

    this.state = {
      fileName,
      url,
      buffer: decoded,
      element: audioEl,
      peaks: bank?.peaks ?? null,
      bassPeaks: bank?.bassPeaks ?? null,
      bank,
      muted: this.state.muted,
      isDemo: false,
    };
    return this.state;
  }

  public async loadFromFile(file: File): Promise<GuideAudioState> {
    const url = URL.createObjectURL(file);
    try {
      const arrayBuf = await file.arrayBuffer();
      if (arrayBuf.byteLength === 0) {
        throw new Error("Empty audio file.");
      }
      return await this.decodeAndBuildState(arrayBuf, url, file.name);
    } catch (err) {
      URL.revokeObjectURL(url);
      throw err;
    }
  }

  public loadBundledPromoAudio(fallbackDuration: number): Promise<boolean> {
    const audioUrl = resolveBundledAssetUrl("promo_107bb0ea.wav");
    return new Promise((resolve) => {
      try {
        const xhr = new XMLHttpRequest();
        xhr.open("GET", audioUrl, true);
        xhr.responseType = "arraybuffer";
        xhr.onload = async () => {
          if (
            (xhr.status === 200 || xhr.status === 0) &&
            xhr.response &&
            (xhr.response as ArrayBuffer).byteLength > 44
          ) {
            const arrayBuf = xhr.response as ArrayBuffer;
            const objUrl = URL.createObjectURL(
              new Blob([arrayBuf], { type: "audio/wav" })
            );
            try {
              await this.decodeAndBuildState(
                arrayBuf,
                objUrl,
                "promo_107bb0ea.wav"
              );
              resolve(true);
              return;
            } catch {
              URL.revokeObjectURL(objUrl);
            }
          }
          this.loadDemoBeat(fallbackDuration);
          resolve(false);
        };
        xhr.onerror = () => {
          this.loadDemoBeat(fallbackDuration);
          resolve(false);
        };
        xhr.send();
      } catch {
        this.loadDemoBeat(fallbackDuration);
        resolve(false);
      }
    });
  }

  public async loadFromUrl(
    url: string,
    fileName: string
  ): Promise<boolean> {
    try {
      const res = await fetch(url);
      if (!res.ok) return false;
      const arrayBuf = await res.arrayBuffer();
      if (arrayBuf.byteLength <= 44) return false;
      const lower = fileName.toLowerCase();
      const mimeType = lower.endsWith(".mp3")
        ? "audio/mpeg"
        : lower.endsWith(".ogg")
          ? "audio/ogg"
          : lower.endsWith(".m4a") || lower.endsWith(".aac")
            ? "audio/mp4"
            : lower.endsWith(".flac")
              ? "audio/flac"
              : "audio/wav";
      const objUrl = URL.createObjectURL(
        new Blob([arrayBuf], { type: mimeType })
      );
      try {
        await this.decodeAndBuildState(arrayBuf, objUrl, fileName);
        return true;
      } catch {
        URL.revokeObjectURL(objUrl);
        return false;
      }
    } catch {
      return false;
    }
  }

  public clear(): void {
    this.disposeCurrent();
    this.state = {
      fileName: "",
      url: "",
      buffer: null,
      element: null,
      peaks: null,
      bassPeaks: null,
      bank: null,
      muted: this.state.muted,
      isDemo: false,
    };
  }

  public toggleMute(): boolean {
    this.state.muted = !this.state.muted;
    if (this.state.element) {
      this.state.element.muted = this.state.muted;
    }
    return this.state.muted;
  }

  public drawWaveform(canvas: HTMLCanvasElement | null): void {
    if (!canvas?.parentElement) return;
    const rect = canvas.parentElement.getBoundingClientRect();
    const nextW = Math.max(300, Math.floor(rect.width));
    const nextH = Math.max(40, Math.floor(rect.height));
    if (canvas.width !== nextW) canvas.width = nextW;
    if (canvas.height !== nextH) canvas.height = nextH;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.clearRect(0, 0, nextW, nextH);
    const peaks = this.state.peaks;
    if (!peaks) return;

    const bassPeaks = this.state.bassPeaks;
    const midY = nextH / 2;
    const barW = nextW / peaks.length;
    const drawW = Math.max(1, barW - 1);

    ctx.fillStyle = "rgba(56, 189, 248, 0.55)";
    for (let i = 0; i < peaks.length; i++) {
      const barH = Math.max(2, peaks[i] * (nextH * 0.8));
      ctx.fillRect(i * barW, midY - barH / 2, drawW, barH);
    }

    if (bassPeaks) {
      ctx.fillStyle = "#FF4D2E";
      for (let i = 0; i < peaks.length; i++) {
        if (bassPeaks[i] > 0.15) {
          const bassH = Math.max(2, bassPeaks[i] * (nextH * 0.52));
          ctx.fillRect(i * barW, midY - bassH / 2, drawW, bassH);
        }
      }
    }
  }
}
