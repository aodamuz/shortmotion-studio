import type {
  AmbientParticleSeed,
  BurstParticleSeed,
  BurstSeed,
  CameraShakeOffset,
  ParticleFrame,
  ParticleSeedBank,
  SceneMarker,
} from "@studio/types";
import { hexToInt, mulberry32 } from "./math";

const ZERO_SHAKE: CameraShakeOffset = { dx: 0, dy: 0, drot: 0 };
const SCRATCH_SHAKE: CameraShakeOffset = { dx: 0, dy: 0, drot: 0 };

function wrapCoord(v: number, min: number, max: number): number {
  const span = max - min;
  return ((((v - min) % span) + span) % span) + min;
}

export function createParticleSeedBank(
  markers: SceneMarker[],
  ambientCount = 110,
  burstPerMarker = 42,
  stageWidth = 1080,
  stageHeight = 1920
): ParticleSeedBank {
  const rng = mulberry32(20260916);
  const ambient: AmbientParticleSeed[] = [];

  for (let i = 0; i < ambientCount; i++) {
    ambient.push({
      baseX: rng() * (stageWidth + 40) - 20,
      baseY: rng() * (stageHeight + 40) - 20,
      vx: (rng() - 0.5) * 44,
      vy: -22 - rng() * 64,
      size: 1.5 + rng() * 4.5,
      phase: rng() * Math.PI * 2,
      alphaBase: 0.22 + rng() * 0.55,
      isAccent: rng() > 0.58,
    });
  }

  const bursts: BurstSeed[] = markers.map((marker, m) => {
    const burstRng = mulberry32(9001 + m * 7919);
    const particles: BurstParticleSeed[] = [];
    for (let j = 0; j < burstPerMarker; j++) {
      const angle =
        (j / burstPerMarker) * Math.PI * 2 + (burstRng() - 0.5) * 0.28;
      particles.push({
        angle,
        cosA: Math.cos(angle),
        sinA: Math.sin(angle),
        speed: 260 + burstRng() * 980,
        size: 2.5 + burstRng() * 6.5,
        gravity: 160 + burstRng() * 240,
        streak: 1.4 + burstRng() * 2.8,
        isAccent: burstRng() > 0.32,
      });
    }
    const accentColor =
      marker.layers?.background?.accentColor ||
      marker.layers?.text?.accentColor ||
      marker.markerColor ||
      "#FF4D2E";
    return {
      startTime: marker.startTime,
      accentColor,
      accentColorInt: hexToInt(accentColor),
      particles,
    };
  });

  return { ambient, bursts };
}

export function evaluateParticlesAtTime(
  bank: ParticleSeedBank,
  t: number,
  out?: ParticleFrame,
  stageWidth = 1080,
  stageHeight = 1920
): ParticleFrame {
  const frame: ParticleFrame = out ?? { ambient: [], bursts: [] };
  const ambientOut = frame.ambient;
  const burstsOut = frame.bursts;
  const ambLen = bank.ambient.length;
  const cx = stageWidth * 0.5;
  const cy = stageHeight * 0.5;

  for (let i = 0; i < ambLen; i++) {
    const p = bank.ambient[i];
    const x = wrapCoord(
      p.baseX + p.vx * t + Math.sin(t * 1.4 + p.phase) * 26,
      -20,
      stageWidth + 20
    );
    const y = wrapCoord(
      p.baseY + p.vy * t + Math.cos(t * 1.1 + p.phase) * 20,
      -20,
      stageHeight + 20
    );
    const twinkle = 0.5 + 0.5 * Math.sin(t * 2.8 + p.phase);
    const alpha = p.alphaBase * (0.4 + 0.6 * twinkle);
    const slot = ambientOut[i];
    if (slot) {
      slot.x = x;
      slot.y = y;
      slot.size = p.size;
      slot.alpha = alpha;
      slot.isAccent = p.isAccent;
    } else {
      ambientOut[i] = { x, y, size: p.size, alpha, isAccent: p.isAccent };
    }
  }
  ambientOut.length = ambLen;

  const burstLife = 1.05;
  let burstIdx = 0;
  for (let b = 0; b < bank.bursts.length; b++) {
    const burst = bank.bursts[b];
    const dt = t - burst.startTime;
    if (dt >= 0 && dt <= burstLife) {
      const u = dt / burstLife;
      const invU = 1 - u;
      const easeOut = 1 - invU * invU * invU;
      const alpha = invU * (1 - u * 0.4);
      const halfDtSq = 0.5 * dt * dt;
      const sizeMul = 1 - u * 0.5;
      const lenMul = 1 - u * 0.65;
      const pts = burst.particles;
      for (let j = 0; j < pts.length; j++) {
        const sp = pts[j];
        const dist = sp.speed * easeOut;
        const bx = cx + sp.cosA * dist;
        const by = cy + sp.sinA * dist + sp.gravity * halfDtSq;
        const size = sp.size * sizeMul;
        const length = sp.size * sp.streak * lenMul;
        const slot = burstsOut[burstIdx];
        if (slot) {
          slot.x = bx;
          slot.y = by;
          slot.angle = sp.angle;
          slot.cosA = sp.cosA;
          slot.sinA = sp.sinA;
          slot.size = size;
          slot.length = length;
          slot.alpha = alpha;
          slot.accentColor = burst.accentColor;
          slot.accentColorInt = burst.accentColorInt;
          slot.isAccent = sp.isAccent;
        } else {
          burstsOut[burstIdx] = {
            x: bx,
            y: by,
            angle: sp.angle,
            cosA: sp.cosA,
            sinA: sp.sinA,
            size,
            length,
            alpha,
            accentColor: burst.accentColor,
            accentColorInt: burst.accentColorInt,
            isAccent: sp.isAccent,
          };
        }
        burstIdx++;
      }
    }
  }
  burstsOut.length = burstIdx;

  return frame;
}

export function evaluateCameraShakeAtTime(
  t: number,
  shakeAmp: number
): CameraShakeOffset {
  if (!shakeAmp || shakeAmp <= 0.01) {
    return ZERO_SHAKE;
  }
  SCRATCH_SHAKE.dx =
    shakeAmp * (Math.sin(t * 68.3) * 0.55 + Math.cos(t * 127.1) * 0.45);
  SCRATCH_SHAKE.dy =
    shakeAmp * (Math.cos(t * 81.7) * 0.55 + Math.sin(t * 143.9) * 0.45);
  SCRATCH_SHAKE.drot = (shakeAmp / 1100) * Math.sin(t * 107.3);
  return SCRATCH_SHAKE;
}
