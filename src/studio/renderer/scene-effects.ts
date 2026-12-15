import type * as PIXI from "pixi.js";
import { clamp, hexToInt, isColorBright } from "../core/math";
import { evaluateParticlesAtTime } from "../core/particles";
import type {
  ActiveSceneState,
  EffectiveAudioSample,
  ParticleFrame,
  ParticleSeedBank,
  SceneMarker,
} from "../types";

const SCRATCH_PTS: number[] = [];
const SCRATCH_PARTICLES: ParticleFrame = { ambient: [], bursts: [] };

export interface MarkerThemeColors {
  accentCol: number;
  secCol: number;
  isLight: boolean;
}

export function renderVectorBackground(
  g: PIXI.Graphics,
  ga: PIXI.Graphics,
  t: number,
  marker: SceneMarker,
  audio: EffectiveAudioSample,
  theme?: MarkerThemeColors
): void {
  const accentCol = theme?.accentCol ?? hexToInt(marker.content.accentColor || "#FF4D2E");
  const secCol = theme?.secCol ?? hexToInt(marker.content.secondaryColor || "#38BDF8");
  const world = marker.content.bgWorld || "sonic-shockwave";
  const isLight =
    theme?.isLight ??
    (marker.type === "portal-climax" && isColorBright(marker.content.bgColor));

  ga.blendMode = isLight ? "normal" : "add";
  g.clear();
  ga.clear();

  const react = audio.reactivity;
  const bins = audio.bins;

  if (world === "sonic-shockwave") {
    const cx = 540;
    const cy = 880;
    const baseR = 300 + audio.bass * 38;
    const numBars = 64;
    for (let i = 0; i < numBars; i++) {
      const symIdx = i < 32 ? i : 63 - i;
      const binIdx = Math.floor((symIdx / 32) * 23);
      const amp = audio.active
        ? (bins[binIdx] || 0) * react
        : 0.25 + 0.25 * Math.sin(t * 4.5 + i * 0.4);
      const barLen = 14 + amp * 165;
      const ang = (i / numBars) * Math.PI * 2 - Math.PI / 2 + t * 0.16;
      ga.moveTo(cx + Math.cos(ang) * baseR, cy + Math.sin(ang) * baseR)
        .lineTo(
          cx + Math.cos(ang) * (baseR + barLen),
          cy + Math.sin(ang) * (baseR + barLen)
        )
        .stroke({
          color: i % 2 === 0 ? accentCol : secCol,
          width: 4 + amp * 4,
          alpha: 0.26 + amp * 0.55,
        });
    }

    for (let s = 0; s < 3; s++) {
      const sPhase = (t * 0.7 + s * 0.33) % 1;
      const sRad = 180 + sPhase * 640 + audio.bass * 45;
      ga.circle(cx, cy, sRad).stroke({
        color: s === 0 ? accentCol : secCol,
        width: 2.5 + audio.transient * 4,
        alpha: (1 - sPhase) * (0.22 + audio.bass * 0.38),
      });
    }

    const tickW = 36 + audio.bass * 28;
    g.moveTo(64, 140)
      .lineTo(64 + tickW, 140)
      .stroke({ color: accentCol, width: 2.5, alpha: 0.45 });
    g.moveTo(1016, 140)
      .lineTo(1016 - tickW, 140)
      .stroke({ color: secCol, width: 2.5, alpha: 0.45 });
    g.moveTo(64, 1780)
      .lineTo(64 + tickW, 1780)
      .stroke({ color: secCol, width: 2.5, alpha: 0.45 });
    g.moveTo(1016, 1780)
      .lineTo(1016 - tickW, 1780)
      .stroke({ color: accentCol, width: 2.5, alpha: 0.45 });
    return;
  }

  if (world === "acoustic-chamber") {
    const acx = 540;
    const acy = 940;
    const orbitR = 350 + audio.bass * 24;
    const numNeedles = 72;
    for (let n = 0; n < numNeedles; n++) {
      const sym = n < 36 ? n : 71 - n;
      const bIdx = Math.floor((sym / 36) * 23);
      const nAmp = audio.active
        ? (bins[bIdx] || 0) * react
        : 0.2 + 0.2 * Math.cos(t * 3.5 + n * 0.3);
      const nAng = (n / numNeedles) * Math.PI * 2 + t * 0.12;
      const len = 12 + nAmp * 118;
      ga.moveTo(acx + Math.cos(nAng) * orbitR, acy + Math.sin(nAng) * orbitR)
        .lineTo(
          acx + Math.cos(nAng) * (orbitR + len),
          acy + Math.sin(nAng) * (orbitR + len)
        )
        .stroke({
          color: n % 3 === 0 ? 0xffffff : n % 2 === 0 ? accentCol : secCol,
          width: 3,
          alpha: 0.24 + nAmp * 0.62,
        });
    }

    ga.circle(acx, acy, 336).stroke({
      color: accentCol,
      width: 2,
      alpha: 0.3 + audio.mid * 0.35,
    });
    ga.circle(acx, acy, 490 + audio.bass * 32).stroke({
      color: secCol,
      width: 1.5,
      alpha: 0.18 + audio.bass * 0.3,
    });

    const floorTop = 1360;
    for (let fx = -5; fx <= 5; fx++) {
      g.moveTo(540 + fx * 72, floorTop)
        .lineTo(540 + fx * 260, 1920)
        .stroke({ color: secCol, width: 1.5, alpha: 0.16 + audio.mid * 0.16 });
    }
    for (let fy = 0; fy < 6; fy++) {
      const ff = (fy / 5) ** 1.8;
      const yLine = floorTop + ff * (1920 - floorTop);
      g.moveTo(0, yLine)
        .lineTo(1080, yLine)
        .stroke({
          color: accentCol,
          width: 1.5,
          alpha: (0.08 + ff * 0.18) * (0.8 + audio.bass * 0.5),
        });
    }
    return;
  }

  if (world === "hyper-tunnel") {
    const horizonY = 960;
    const lineCol = isLight ? 0x1d4ed8 : accentCol;
    const secLineCol = isLight ? 0x0284c7 : secCol;
    const lineAlpha = isLight
      ? 0.28 + audio.mid * 0.25
      : 0.34 + audio.mid * 0.32;

    for (let rx = -6; rx <= 6; rx++) {
      const topX = 540 + rx * 62;
      const botX = 540 + rx * 390;
      g.moveTo(topX, horizonY)
        .lineTo(botX, 1920)
        .stroke({ color: lineCol, width: 2.2, alpha: lineAlpha });
      g.moveTo(topX, horizonY)
        .lineTo(botX, 0)
        .stroke({ color: secLineCol, width: 1.8, alpha: lineAlpha * 0.7 });
    }

    const tunnelSpeed = 1.9 + audio.bass * 0.65;
    for (let zStep = 0; zStep < 12; zStep++) {
      const frac = ((zStep - ((t * tunnelSpeed) % 1) + 12) % 12) / 12;
      const persp = frac ** 2.15;
      g.moveTo(0, horizonY + persp * 960)
        .lineTo(1080, horizonY + persp * 960)
        .stroke({
          color: lineCol,
          width: 1.8 + persp * 2.5,
          alpha: lineAlpha * (0.25 + 0.75 * persp),
        });
      g.moveTo(0, horizonY - persp * 960)
        .lineTo(1080, horizonY - persp * 960)
        .stroke({
          color: secLineCol,
          width: 1.4 + persp * 1.8,
          alpha: lineAlpha * 0.65 * persp,
        });
    }

    for (let oct = 0; oct < 4; oct++) {
      const oFrac = (t * 1.15 + oct * 0.25) % 1;
      const oRad = 70 + oFrac ** 1.9 * 1100;
      SCRATCH_PTS.length = 0;
      for (let v = 0; v < 8; v++) {
        const va = (v / 8) * Math.PI * 2 + Math.PI / 8 + t * 0.22;
        SCRATCH_PTS.push(
          540 + Math.cos(va) * oRad,
          960 + Math.sin(va) * oRad * 1.35
        );
      }
      g.poly(SCRATCH_PTS)
        .closePath()
        .stroke({
          color: oct % 2 === 0 ? lineCol : secLineCol,
          width: 2 + oFrac * 3.5 + audio.bass * 2,
          alpha: (1 - oFrac) * (0.26 + audio.bass * 0.35),
        });
    }

    for (let stIdx = 0; stIdx < 24; stIdx++) {
      const sAng = (stIdx / 24) * Math.PI * 2 + 0.13;
      const sCycle = (t * 2.4 + stIdx * 0.37) % 1;
      const r0 = 140 + sCycle * 820;
      const r1 = r0 + 70 + audio.high * 120;
      g.moveTo(540 + Math.cos(sAng) * r0, 960 + Math.sin(sAng) * r0)
        .lineTo(540 + Math.cos(sAng) * r1, 960 + Math.sin(sAng) * r1)
        .stroke({
          color: isLight ? lineCol : 0xffffff,
          width: 2.2,
          alpha: (1 - sCycle) * (0.22 + audio.high * 0.45),
        });
    }
    return;
  }

  if (world === "aurora-stage") {
    const baseLineY = 1130;
    const barCount = 48;
    const spacing = 1080 / barCount;
    for (let ab = 0; ab < barCount; ab++) {
      const mirror = ab < 24 ? 23 - ab : ab - 24;
      const val = audio.active
        ? (bins[Math.min(23, mirror)] || 0) * react
        : 0.2 + 0.25 * Math.sin(t * 3.8 + mirror * 0.35);
      const hBar = 8 + val * 150;
      const bx = ab * spacing + spacing * 0.5;
      ga.moveTo(bx, baseLineY - hBar * 0.7)
        .lineTo(bx, baseLineY + hBar * 0.7)
        .stroke({
          color: ab % 2 === 0 ? accentCol : secCol,
          width: 5.5,
          alpha: 0.22 + val * 0.45,
        });
    }
    ga.moveTo(40, baseLineY)
      .lineTo(1040, baseLineY)
      .stroke({
        color: accentCol,
        width: 2.5 + audio.bass * 3,
        alpha: 0.45 + audio.bass * 0.4,
      });
    ga.rect(110, 120, 4, 1680).fill({
      color: secCol,
      alpha: 0.14 + audio.mid * 0.22,
    });
    ga.rect(966, 120, 4, 1680).fill({
      color: accentCol,
      alpha: 0.14 + audio.mid * 0.22,
    });
    return;
  }

  for (let pg = 0; pg < 5; pg++) {
    const pRad = 220 + pg * 145 + audio.bass * 36;
    const sides = pg % 2 === 0 ? 6 : 4;
    SCRATCH_PTS.length = 0;
    for (let pv = 0; pv < sides; pv++) {
      const pa = (pv / sides) * Math.PI * 2 + t * (pg % 2 === 0 ? 0.24 : -0.32);
      SCRATCH_PTS.push(540 + Math.cos(pa) * pRad, 960 + Math.sin(pa) * pRad);
    }
    ga.poly(SCRATCH_PTS)
      .closePath()
      .stroke({
        color: pg % 2 === 0 ? accentCol : secCol,
        width: 2.5 + audio.transient * 3,
        alpha: 0.2 + audio.mid * 0.32,
      });
  }
}

export function renderDeterministicParticles(
  pg: PIXI.Graphics,
  particleBank: ParticleSeedBank,
  t: number,
  activeState: ActiveSceneState | null,
  fallbackMarker: SceneMarker,
  audio: EffectiveAudioSample,
  theme?: MarkerThemeColors
): void {
  pg.clear();

  const marker = activeState ? activeState.marker : fallbackMarker;
  const accentInt =
    theme?.accentCol ?? hexToInt(marker.content.accentColor || "#FF4D2E");
  const secInt =
    theme?.secCol ?? hexToInt(marker.content.secondaryColor || "#38BDF8");
  const isLight =
    theme?.isLight ??
    (marker.type === "portal-climax" && isColorBright(marker.content.bgColor));
  const baseDustInt = isLight ? 0x1e293b : 0xffffff;
  pg.blendMode = isLight ? "normal" : "add";

  const evalOut = evaluateParticlesAtTime(particleBank, t, SCRATCH_PARTICLES);
  const highBoost = 1 + audio.high * 0.65;
  const bassExpand = 1 + audio.bass * 0.28;

  for (let i = 0; i < evalOut.ambient.length; i++) {
    const p = evalOut.ambient[i];
    let px = p.x;
    let py = p.y;
    if (audio.bass > 0.05) {
      px = 540 + (px - 540) * (1 + audio.bass * 0.045);
      py = 960 + (py - 960) * (1 + audio.bass * 0.045);
    }
    pg.circle(px, py, p.size * bassExpand).fill({
      color: p.isAccent ? (i % 2 === 0 ? accentInt : secInt) : baseDustInt,
      alpha: clamp(p.alpha * highBoost, 0.08, 0.95),
    });
  }

  for (const b of evalOut.bursts) {
    const bCol = b.isAccent ? hexToInt(b.accentColor) : 0xffffff;
    pg.moveTo(b.x, b.y)
      .lineTo(
        b.x - Math.cos(b.angle) * b.length * 4,
        b.y - Math.sin(b.angle) * b.length * 4
      )
      .stroke({
        color: bCol,
        width: Math.max(1.5, b.size * (1 + audio.transient * 0.4)),
        alpha: b.alpha,
      });
  }

  if (audio.transient > 0.36) {
    const sparkCount = 14;
    const sAlpha = clamp((audio.transient - 0.36) * 1.4, 0, 0.85);
    for (let sp = 0; sp < sparkCount; sp++) {
      const sAng = (sp / sparkCount) * Math.PI * 2 + Math.floor(t * 8) * 0.41;
      const rIn = 300 + audio.bass * 120;
      const rOut = rIn + 55 + audio.transient * 95;
      pg.moveTo(540 + Math.cos(sAng) * rIn, 960 + Math.sin(sAng) * rIn)
        .lineTo(540 + Math.cos(sAng) * rOut, 960 + Math.sin(sAng) * rOut)
        .stroke({
          color: sp % 2 === 0 ? accentInt : secInt,
          width: 3,
          alpha: sAlpha,
        });
    }
  }
}
