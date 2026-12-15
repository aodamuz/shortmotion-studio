import type {
  AudioEnvelopeBank,
  AudioFrameSample,
  BandEnergies,
  DemoBeatPCM,
} from "@studio/types";
import { clamp, lerp, mulberry32 } from "./math";

const NUM_SPECTRUM_BINS = 24;
const FFT_SIZE = 256;
const EMPTY_BINS: number[] = new Array<number>(NUM_SPECTRUM_BINS).fill(0);
const SCRATCH_BINS: number[] = new Array<number>(NUM_SPECTRUM_BINS).fill(0);

// Precomputed Hann window and scratch buffers for FFT analysis
const HANN_WINDOW = new Float64Array(FFT_SIZE);
for (let i = 0; i < FFT_SIZE; i++) {
  HANN_WINDOW[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (FFT_SIZE - 1)));
}
const SCRATCH_REAL = new Float64Array(FFT_SIZE);
const SCRATCH_IMAG = new Float64Array(FFT_SIZE);
const SCRATCH_MAGS = new Float64Array(FFT_SIZE >> 1);

function computeLogBinRanges(
  sampleRate: number,
  fftSize: number
): Array<[number, number]> {
  const half = fftSize >> 1;
  const binHz = sampleRate / fftSize;
  const ranges: Array<[number, number]> = new Array(NUM_SPECTRUM_BINS);
  for (let sb = 0; sb < NUM_SPECTRUM_BINS; sb++) {
    const fLow = 45 * (10000 / 45) ** (sb / NUM_SPECTRUM_BINS);
    const fHigh = 45 * (10000 / 45) ** ((sb + 1) / NUM_SPECTRUM_BINS);
    const idx0 = Math.max(1, Math.floor(fLow / binHz));
    const idx1 = Math.min(half - 1, Math.max(idx0, Math.ceil(fHigh / binHz)));
    ranges[sb] = [idx0, idx1];
  }
  return ranges;
}

export function radix2FFT(real: Float64Array, imag: Float64Array): void {
  const n = real.length;
  let j = 0;
  for (let i = 0; i < n; i++) {
    if (i < j) {
      const tr = real[i];
      real[i] = real[j];
      real[j] = tr;
      const ti = imag[i];
      imag[i] = imag[j];
      imag[j] = ti;
    }
    let m = n >> 1;
    while (m >= 1 && j >= m) {
      j -= m;
      m >>= 1;
    }
    j += m;
  }

  for (let size = 2; size <= n; size <<= 1) {
    const half = size >> 1;
    const theta = (-2 * Math.PI) / size;
    const wStepR = Math.cos(theta);
    const wStepI = Math.sin(theta);
    for (let start = 0; start < n; start += size) {
      let wr = 1;
      let wi = 0;
      for (let k = 0; k < half; k++) {
        const evenIdx = start + k;
        const oddIdx = evenIdx + half;
        const pr = wr * real[oddIdx] - wi * imag[oddIdx];
        const pi = wr * imag[oddIdx] + wi * real[oddIdx];
        real[oddIdx] = real[evenIdx] - pr;
        imag[oddIdx] = imag[evenIdx] - pi;
        real[evenIdx] += pr;
        imag[evenIdx] += pi;
        const nextWr = wr * wStepR - wi * wStepI;
        wi = wr * wStepI + wi * wStepR;
        wr = nextWr;
      }
    }
  }
}

export function computeBandEnergiesFromSamples(
  frameSamples: Float32Array,
  sampleRate: number,
  precomputedRanges?: Array<[number, number]>,
  outBins?: Float32Array | number[],
  outOffset: number = 0
): BandEnergies {
  const n = frameSamples.length;
  const useScratch = n === FFT_SIZE;
  const real = useScratch ? SCRATCH_REAL : new Float64Array(n);
  const imag = useScratch ? SCRATCH_IMAG : new Float64Array(n);
  if (useScratch) imag.fill(0);

  let rmsSq = 0;
  if (useScratch) {
    for (let i = 0; i < FFT_SIZE; i++) {
      const s = frameSamples[i];
      rmsSq += s * s;
      real[i] = s * HANN_WINDOW[i];
    }
  } else {
    const scale = (2 * Math.PI) / (n - 1);
    for (let i = 0; i < n; i++) {
      const s = frameSamples[i];
      rmsSq += s * s;
      real[i] = s * 0.5 * (1 - Math.cos(scale * i));
    }
  }
  const rms = Math.sqrt(rmsSq / n);
  radix2FFT(real, imag);

  const half = n >> 1;
  const binHz = sampleRate / n;
  const invScale = 1 / (n * 0.25);
  let bassSum = 0;
  let bassCnt = 0;
  let midSum = 0;
  let midCnt = 0;
  let highSum = 0;
  let highCnt = 0;

  const mags = useScratch ? SCRATCH_MAGS : new Float64Array(half);
  for (let b = 1; b < half; b++) {
    const re = real[b];
    const im = imag[b];
    const mag = Math.sqrt(re * re + im * im) * invScale;
    mags[b] = mag;
    const freq = b * binHz;
    if (freq <= 190) {
      bassSum += mag;
      bassCnt++;
    } else if (freq <= 2200) {
      midSum += mag;
      midCnt++;
    } else if (freq <= 12000) {
      highSum += mag;
      highCnt++;
    }
  }

  const ranges = precomputedRanges ?? computeLogBinRanges(sampleRate, n);
  const target = outBins ?? new Array<number>(NUM_SPECTRUM_BINS);
  for (let sb = 0; sb < NUM_SPECTRUM_BINS; sb++) {
    const [idx0, idx1] = ranges[sb];
    let maxM = 0;
    for (let mIdx = idx0; mIdx <= idx1; mIdx++) {
      if (mags[mIdx] > maxM) maxM = mags[mIdx];
    }
    target[outOffset + sb] = maxM;
  }

  return {
    bass: bassCnt > 0 ? bassSum / bassCnt : 0,
    mid: midCnt > 0 ? midSum / midCnt : 0,
    high: highCnt > 0 ? highSum / highCnt : 0,
    rms,
    bins: outBins ? SCRATCH_BINS : (target as number[]),
  };
}

export function analyzePCMToEnvelopeBank(
  channelData: Float32Array,
  sampleRate: number,
  totalDuration?: number
): AudioEnvelopeBank {
  const sr = Math.max(8000, Number(sampleRate) || 22050);
  const dur = Math.max(0.2, Number(totalDuration) || channelData.length / sr);
  const analysisFps = 60;
  const totalFrames = Math.max(2, Math.ceil(dur * analysisFps) + 1);
  const winBuf = new Float32Array(FFT_SIZE);
  const binRanges = computeLogBinRanges(sr, FFT_SIZE);

  const rawBass = new Float32Array(totalFrames);
  const rawMid = new Float32Array(totalFrames);
  const rawHigh = new Float32Array(totalFrames);
  const rawRms = new Float32Array(totalFrames);
  const spectrum = new Float32Array(totalFrames * NUM_SPECTRUM_BINS);

  let maxBass = 1e-6;
  let maxMid = 1e-6;
  let maxHigh = 1e-6;
  let maxRms = 1e-6;
  let maxBin = 1e-6;
  const chLen = channelData.length;
  const halfFFT = FFT_SIZE >> 1;

  for (let f = 0; f < totalFrames; f++) {
    const centerSample = Math.floor((f / analysisFps) * sr);
    const startSample = centerSample - halfFFT;
    for (let s = 0; s < FFT_SIZE; s++) {
      const idx = startSample + s;
      winBuf[s] = idx >= 0 && idx < chLen ? channelData[idx] : 0;
    }
    const specOffset = f * NUM_SPECTRUM_BINS;
    const bands = computeBandEnergiesFromSamples(
      winBuf,
      sr,
      binRanges,
      spectrum,
      specOffset
    );
    rawBass[f] = bands.bass;
    rawMid[f] = bands.mid;
    rawHigh[f] = bands.high;
    rawRms[f] = bands.rms;

    if (bands.bass > maxBass) maxBass = bands.bass;
    if (bands.mid > maxMid) maxMid = bands.mid;
    if (bands.high > maxHigh) maxHigh = bands.high;
    if (bands.rms > maxRms) maxRms = bands.rms;
    for (let bi = 0; bi < NUM_SPECTRUM_BINS; bi++) {
      const v = spectrum[specOffset + bi];
      if (v > maxBin) maxBin = v;
    }
  }

  const isSilent = maxRms < 0.002;
  const bass = new Float32Array(totalFrames);
  const mid = new Float32Array(totalFrames);
  const high = new Float32Array(totalFrames);
  const rms = new Float32Array(totalFrames);
  const transient = new Float32Array(totalFrames);

  if (isSilent) {
    spectrum.fill(0);
  } else {
    let prevEnergy = 0;
    let smoothTrans = 0;
    for (let k = 0; k < totalFrames; k++) {
      const nb = clamp((rawBass[k] / maxBass) ** 0.78, 0, 1);
      const nm = clamp((rawMid[k] / maxMid) ** 0.75, 0, 1);
      const nh = clamp((rawHigh[k] / maxHigh) ** 0.72, 0, 1);
      const nr = clamp(rawRms[k] / maxRms, 0, 1);

      bass[k] = k === 0 ? nb : lerp(bass[k - 1], nb, nb > bass[k - 1] ? 0.72 : 0.28);
      mid[k] = k === 0 ? nm : lerp(mid[k - 1], nm, nm > mid[k - 1] ? 0.65 : 0.3);
      high[k] = k === 0 ? nh : lerp(high[k - 1], nh, nh > high[k - 1] ? 0.7 : 0.34);
      rms[k] = k === 0 ? nr : lerp(rms[k - 1], nr, 0.45);

      const combined = nb * 0.75 + nm * 0.25;
      const flux = Math.max(0, combined - prevEnergy);
      prevEnergy = lerp(prevEnergy, combined, 0.28);
      smoothTrans = Math.max(smoothTrans * 0.82, clamp(flux * 2.9, 0, 1));
      transient[k] = smoothTrans;

      const rowOff = k * NUM_SPECTRUM_BINS;
      const prevRowOff = rowOff - NUM_SPECTRUM_BINS;
      for (let bIdx = 0; bIdx < NUM_SPECTRUM_BINS; bIdx++) {
        const val = clamp((spectrum[rowOff + bIdx] / maxBin) ** 0.72, 0, 1);
        if (k === 0) {
          spectrum[rowOff + bIdx] = val;
        } else {
          const prev = spectrum[prevRowOff + bIdx];
          spectrum[rowOff + bIdx] = lerp(prev, val, val > prev ? 0.75 : 0.32);
        }
      }
    }
  }

  const numBars = 240;
  const peaks = new Float32Array(numBars);
  const bassPeaks = new Float32Array(numBars);
  const blockSize = Math.max(1, Math.floor(channelData.length / numBars));
  for (let bar = 0; bar < numBars; bar++) {
    let peakVal = 0;
    const startIdx = bar * blockSize;
    for (let j = 0; j < blockSize && startIdx + j < channelData.length; j++) {
      const av = Math.abs(channelData[startIdx + j]);
      if (av > peakVal) peakVal = av;
    }
    peaks[bar] = isSilent ? 0 : clamp(peakVal, 0, 1);
    const envIdx = Math.min(
      totalFrames - 1,
      Math.floor((bar / numBars) * totalFrames)
    );
    bassPeaks[bar] = bass[envIdx];
  }

  return {
    fps: analysisFps,
    duration: dur,
    totalFrames,
    bass,
    mid,
    high,
    rms,
    transient,
    spectrum,
    peaks,
    bassPeaks,
  };
}

export function evaluateAudioAtTime(
  audioBank: AudioEnvelopeBank | null,
  t: number
): AudioFrameSample {
  if (!audioBank || !audioBank.totalFrames) {
    return {
      active: false,
      bass: 0,
      mid: 0,
      high: 0,
      rms: 0,
      transient: 0,
      bins: EMPTY_BINS,
    };
  }
  const clampedT = clamp(t, 0, audioBank.duration);
  const exactFrame = clampedT * audioBank.fps;
  const f0 = Math.min(
    audioBank.totalFrames - 1,
    Math.max(0, Math.floor(exactFrame))
  );
  const f1 = Math.min(audioBank.totalFrames - 1, f0 + 1);
  const frac = exactFrame - f0;

  const o0 = f0 * NUM_SPECTRUM_BINS;
  const o1 = f1 * NUM_SPECTRUM_BINS;
  const spec = audioBank.spectrum;
  for (let i = 0; i < NUM_SPECTRUM_BINS; i++) {
    SCRATCH_BINS[i] = lerp(spec[o0 + i], spec[o1 + i], frac);
  }

  return {
    active: true,
    bass: lerp(audioBank.bass[f0], audioBank.bass[f1], frac),
    mid: lerp(audioBank.mid[f0], audioBank.mid[f1], frac),
    high: lerp(audioBank.high[f0], audioBank.high[f1], frac),
    rms: lerp(audioBank.rms[f0], audioBank.rms[f1], frac),
    transient: lerp(audioBank.transient[f0], audioBank.transient[f1], frac),
    bins: SCRATCH_BINS,
  };
}

export function generateDemoBeatPCM(
  durationSec: number = 12,
  sampleRate: number = 22050
): DemoBeatPCM {
  const dur = Math.max(1, Number(durationSec) || 12);
  const sr = Math.max(8000, Number(sampleRate) || 22050);
  const len = Math.floor(dur * sr);
  const samples = new Float32Array(len);
  const rng = mulberry32(12802026);
  const noiseTable = new Float32Array(4096);
  for (let n = 0; n < noiseTable.length; n++) {
    noiseTable[n] = rng() * 2 - 1;
  }

  const bpm = 128;
  const beatDur = 60 / bpm;
  const sixteenth = beatDur / 4;
  const sceneRoots = [55.0, 65.41, 73.42, 49.0];
  const markerTimes = [0.0, 2.8, 6.0, 9.0];

  for (let i = 0; i < len; i++) {
    const t = i / sr;
    const beatIdx = Math.floor(t / beatDur);
    const beatLocal = t - beatIdx * beatDur;
    const stepIdx = Math.floor(t / sixteenth);
    const stepLocal = t - stepIdx * sixteenth;
    let sig = 0;

    const inDropGap = t >= 5.55 && t < 5.98;
    if (!inDropGap) {
      const kickPhase = beatLocal * (48 + 115 * Math.exp(-beatLocal * 28));
      const kickEnv = Math.exp(-beatLocal * 9.5);
      sig += Math.sin(kickPhase * Math.PI * 2) * kickEnv * 0.58;
    }

    if (t < 9.45) {
      for (let m = 0; m < markerTimes.length; m++) {
        const mdt = t - markerTimes[m];
        if (mdt >= 0 && mdt < 0.45) {
          const impEnv = Math.exp(-mdt * 7.5);
          sig +=
            Math.sin((38 + 90 * Math.exp(-mdt * 22)) * mdt * Math.PI * 2) *
            impEnv *
            0.48;
          break;
        }
      }
    }

    const isSnareHit =
      (beatIdx % 2 === 1 && !inDropGap) ||
      (t >= 5.62 && t < 6.0 && stepIdx % 2 === 0);
    if (isSnareHit) {
      const sLocal = t >= 5.62 && t < 6.0 ? stepLocal : beatLocal;
      if (sLocal < 0.19) {
        const snareEnv = Math.exp(-sLocal * 22);
        const nVal =
          noiseTable[(i * 3) & 4095] - noiseTable[((i - 1) * 3) & 4095];
        sig +=
          (Math.sin(sLocal * 195 * Math.PI * 2) * 0.35 + nVal * 0.65) *
          snareEnv *
          0.42;
      }
    }

    const hatAccent = stepIdx % 4 === 2 ? 1.0 : 0.45;
    const hatEnv = Math.exp(-stepLocal * 46);
    const hpNoise = noiseTable[i & 4095] - noiseTable[(i - 1) & 4095];
    sig += hpNoise * hatEnv * hatAccent * 0.24;

    const sceneIdx = t < 2.8 ? 0 : t < 6.0 ? 1 : t < 9.0 ? 2 : 3;
    const rootHz = sceneRoots[sceneIdx];
    const arpMult = [1, 1.5, 2, 1.25][stepIdx % 4];
    const bassTone =
      Math.sin(t * rootHz * Math.PI * 2) *
      (0.22 + 0.12 * Math.sin(beatLocal * Math.PI * 2));
    const arpEnv = Math.exp(-stepLocal * 11);
    const arpHz = rootHz * 4 * arpMult;
    const arpSaw = ((t * arpHz) % 1) * 2 - 1;
    const arpBright = sceneIdx >= 2 ? 0.24 : 0.14;
    sig += bassTone + arpSaw * arpEnv * arpBright;

    samples[i] = Math.tanh(sig * 0.92);
  }

  return { samples, sampleRate: sr, duration: dur };
}

export function encodeMonoWavBuffer(
  samples: Float32Array,
  sampleRate: number
): ArrayBuffer {
  const numSamples = samples.length;
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, numSamples * 2, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const s = clamp(samples[i], -1, 1);
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }
  return buffer;
}
