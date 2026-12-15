import type {
  AmbientParticleSeed,
  AmbientParticleState,
  BurstParticleSeed,
  BurstParticleState,
  BurstSeed,
  CameraShakeOffset,
  ParticleFrame,
  ParticleSeedBank,
  SceneMarker,
} from "../types";
import { mulberry32 } from "./math";

function wrapCoord(v: number, min: number, max: number): number {
  const span = max - min;
  return ((((v - min) % span) + span) % span) + min;
}

export function createParticleSeedBank(
  markers: SceneMarker[],
  ambientCount = 110,
  burstPerMarker = 42
): ParticleSeedBank {
  const rng = mulberry32(20260916);
  const ambient: AmbientParticleSeed[] = [];

  for (let i = 0; i < ambientCount; i++) {
    ambient.push({
      baseX: rng() * 1120 - 20,
      baseY: rng() * 1960 - 20,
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
        speed: 260 + burstRng() * 980,
        size: 2.5 + burstRng() * 6.5,
        gravity: 160 + burstRng() * 240,
        streak: 1.4 + burstRng() * 2.8,
        isAccent: burstRng() > 0.32,
      });
    }
    return {
      startTime: marker.startTime,
      accentColor: marker.content?.accentColor || "#FF4D2E",
      particles,
    };
  });

  return { ambient, bursts };
}

export function evaluateParticlesAtTime(
  bank: ParticleSeedBank,
  t: number,
  out?: ParticleFrame
): ParticleFrame {
  const ambientOut: AmbientParticleState[] = out ? out.ambient : [];
  const burstsOut: BurstParticleState[] = out ? out.bursts : [];
  ambientOut.length = 0;
  burstsOut.length = 0;

  for (let i = 0; i < bank.ambient.length; i++) {
    const p = bank.ambient[i];
    const x = wrapCoord(
      p.baseX + p.vx * t + Math.sin(t * 1.4 + p.phase) * 26,
      -20,
      1100
    );
    const y = wrapCoord(
      p.baseY + p.vy * t + Math.cos(t * 1.1 + p.phase) * 20,
      -20,
      1940
    );
    const twinkle = 0.5 + 0.5 * Math.sin(t * 2.8 + p.phase);
    ambientOut.push({
      x,
      y,
      size: p.size,
      alpha: p.alphaBase * (0.4 + 0.6 * twinkle),
      isAccent: p.isAccent,
    });
  }

  const burstLife = 1.05;
  for (const burst of bank.bursts) {
    const dt = t - burst.startTime;
    if (dt >= 0 && dt <= burstLife) {
      const u = dt / burstLife;
      const easeOut = 1 - (1 - u) ** 3;
      const alpha = (1 - u) * (1 - u * 0.4);
      for (const sp of burst.particles) {
        const dist = sp.speed * easeOut;
        burstsOut.push({
          x: 540 + Math.cos(sp.angle) * dist,
          y: 960 + Math.sin(sp.angle) * dist + 0.5 * sp.gravity * dt * dt,
          angle: sp.angle,
          size: sp.size * (1 - u * 0.5),
          length: sp.size * sp.streak * (1 - u * 0.65),
          alpha,
          accentColor: burst.accentColor,
          isAccent: sp.isAccent,
        });
      }
    }
  }

  return out ?? { ambient: ambientOut, bursts: burstsOut };
}

export function evaluateCameraShakeAtTime(
  t: number,
  shakeAmp: number
): CameraShakeOffset {
  if (!shakeAmp || shakeAmp <= 0.01) {
    return { dx: 0, dy: 0, drot: 0 };
  }
  return {
    dx: shakeAmp * (Math.sin(t * 68.3) * 0.55 + Math.cos(t * 127.1) * 0.45),
    dy: shakeAmp * (Math.cos(t * 81.7) * 0.55 + Math.sin(t * 143.9) * 0.45),
    drot: (shakeAmp / 1100) * Math.sin(t * 107.3),
  };
}
