import {
  analyzePCMToEnvelopeBank,
  encodeMonoWavBuffer,
  evaluateAudioAtTime,
  generateDemoBeatPCM,
} from "../core/audio-analysis";
import { clamp } from "../core/math";
import type { EffectiveAudioSample, GuideAudioState } from "../types";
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
    }
    if (this.state.url) {
      URL.revokeObjectURL(this.state.url);
    }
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
    const audioEl = new Audio(url);
    audioEl.preload = "auto";
    audioEl.muted = this.state.muted;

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

  public async loadFromFile(file: File): Promise<GuideAudioState> {
    this.disposeCurrent();
    const url = URL.createObjectURL(file);
    const arrayBuf = await file.arrayBuffer();
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    const audioCtx = new AudioCtx();
    const decoded = await audioCtx.decodeAudioData(arrayBuf);
    const chan = decoded.getChannelData(0);
    const bank = analyzePCMToEnvelopeBank(
      chan,
      decoded.sampleRate,
      decoded.duration
    );
    await audioCtx.close();

    const audioEl = new Audio(url);
    audioEl.preload = "auto";
    audioEl.muted = this.state.muted;

    this.state = {
      fileName: file.name,
      url,
      buffer: decoded,
      element: audioEl,
      peaks: bank.peaks,
      bassPeaks: bank.bassPeaks,
      bank,
      muted: this.state.muted,
      isDemo: false,
    };
    return this.state;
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
            try {
              const arrayBuf = xhr.response as ArrayBuffer;
              const objUrl = URL.createObjectURL(
                new Blob([arrayBuf], { type: "audio/wav" })
              );
              const AudioCtx =
                window.AudioContext ||
                (
                  window as unknown as {
                    webkitAudioContext: typeof AudioContext;
                  }
                ).webkitAudioContext;
              const audioCtx = new AudioCtx();
              const decoded = await audioCtx.decodeAudioData(arrayBuf.slice(0));
              const chan = decoded.getChannelData(0);
              const bank = analyzePCMToEnvelopeBank(
                chan,
                decoded.sampleRate,
                decoded.duration
              );
              await audioCtx.close();

              this.disposeCurrent();
              const audioEl = new Audio(objUrl);
              audioEl.preload = "auto";
              audioEl.muted = this.state.muted;

              this.state = {
                fileName: "promo_107bb0ea.wav",
                url: objUrl,
                buffer: decoded,
                element: audioEl,
                peaks: bank.peaks,
                bassPeaks: bank.bassPeaks,
                bank,
                muted: this.state.muted,
                isDemo: false,
              };
              resolve(true);
              return;
            } catch {
              // Fallback to synthesized demo beat below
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
    canvas.width = Math.max(300, Math.floor(rect.width));
    canvas.height = Math.max(40, Math.floor(rect.height));
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!this.state.peaks) return;

    const peaks = this.state.peaks;
    const bassPeaks = this.state.bassPeaks;
    const midY = canvas.height / 2;
    const barW = canvas.width / peaks.length;

    for (let i = 0; i < peaks.length; i++) {
      const barH = Math.max(2, peaks[i] * (canvas.height * 0.8));
      ctx.fillStyle = "rgba(56, 189, 248, 0.55)";
      ctx.fillRect(i * barW, midY - barH / 2, Math.max(1, barW - 1), barH);
      if (bassPeaks && bassPeaks[i] > 0.15) {
        const bassH = Math.max(2, bassPeaks[i] * (canvas.height * 0.52));
        ctx.fillStyle = "#FF4D2E";
        ctx.fillRect(i * barW, midY - bassH / 2, Math.max(1, barW - 1), bassH);
      }
    }
  }
}
