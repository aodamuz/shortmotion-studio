import type * as PIXI from "pixi.js";
import { clamp, hexToInt, isColorBright } from "@studio/core/math";
import { evaluateParticlesAtTime } from "@studio/core/particles";
import type {
  EffectiveAudioSample,
  ParticleFrame,
  ParticleSeedBank,
  SceneMarker,
} from "@studio/types";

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
  theme?: MarkerThemeColors,
  stageWidth = 1080,
  stageHeight = 1920
): void {
  const W = stageWidth;
  const H = stageHeight;
  const CX = W * 0.5;
  const CY = H * 0.5;
  const isWide = W > H;
  const minDim = Math.min(W, H);
  const bg = marker.layers.background;
  const accentCol = theme?.accentCol ?? hexToInt(bg.accentColor || "#FF4D2E");
  const secCol = theme?.secCol ?? hexToInt(bg.secondaryColor || "#38BDF8");
  const world = bg.world || "sonic-shockwave";
  const isLight = theme?.isLight ?? isColorBright(bg.color);

  ga.blendMode = isLight ? "normal" : "add";
  g.clear();
  ga.clear();

  const react = audio.reactivity;
  const bins = audio.bins;

  if (world === "sonic-shockwave") {
    const cx = CX;
    const cy = isWide ? CY : H * 0.458;
    const baseR = (isWide ? 240 : 300) + audio.bass * 38;
    const numBars = 64;
    for (let i = 0; i < numBars; i++) {
      const symIdx = i < 32 ? i : 63 - i;
      const binIdx = Math.floor((symIdx / 32) * 23);
      const amp = audio.active
        ? (bins[binIdx] || 0) * react
        : 0.25 + 0.25 * Math.sin(t * 4.5 + i * 0.4);
      const barLen = 14 + amp * 165;
      const ang = (i / numBars) * Math.PI * 2 - Math.PI / 2 + t * 0.16;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const rOut = baseR + barLen;
      ga.moveTo(cx + ca * baseR, cy + sa * baseR)
        .lineTo(cx + ca * rOut, cy + sa * rOut)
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
    const padX = isWide ? 80 : 64;
    const padY = isWide ? 72 : 140;
    g.moveTo(padX, padY)
      .lineTo(padX + tickW, padY)
      .moveTo(W - padX, H - padY)
      .lineTo(W - padX - tickW, H - padY)
      .stroke({ color: accentCol, width: 2.5, alpha: 0.45 });
    g.moveTo(W - padX, padY)
      .lineTo(W - padX - tickW, padY)
      .moveTo(padX, H - padY)
      .lineTo(padX + tickW, H - padY)
      .stroke({ color: secCol, width: 2.5, alpha: 0.45 });
    return;
  }

  if (world === "acoustic-chamber") {
    const acx = CX;
    const acy = CY;
    const orbitR = (isWide ? 250 : 350) + audio.bass * 24;
    const numNeedles = 72;
    for (let n = 0; n < numNeedles; n++) {
      const sym = n < 36 ? n : 71 - n;
      const bIdx = Math.floor((sym / 36) * 23);
      const nAmp = audio.active
        ? (bins[bIdx] || 0) * react
        : 0.2 + 0.2 * Math.cos(t * 3.5 + n * 0.3);
      const nAng = (n / numNeedles) * Math.PI * 2 + t * 0.12;
      const len = 12 + nAmp * 118;
      const ca = Math.cos(nAng);
      const sa = Math.sin(nAng);
      const rOut = orbitR + len;
      ga.moveTo(acx + ca * orbitR, acy + sa * orbitR)
        .lineTo(acx + ca * rOut, acy + sa * rOut)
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

    const floorTop = H * 0.71;
    for (let fx = -5; fx <= 5; fx++) {
      g.moveTo(CX + fx * 72, floorTop)
        .lineTo(CX + fx * (isWide ? 340 : 260), H)
        .stroke({ color: secCol, width: 1.5, alpha: 0.16 + audio.mid * 0.16 });
    }
    for (let fy = 0; fy < 6; fy++) {
      const ff = (fy / 5) ** 1.8;
      const yLine = floorTop + ff * (H - floorTop);
      g.moveTo(0, yLine)
        .lineTo(W, yLine)
        .stroke({
          color: accentCol,
          width: 1.5,
          alpha: (0.08 + ff * 0.18) * (0.8 + audio.bass * 0.5),
        });
    }
    return;
  }

  if (world === "hyper-tunnel") {
    const horizonY = CY;
    const lineCol = isLight ? 0x1d4ed8 : accentCol;
    const secLineCol = isLight ? 0x0284c7 : secCol;
    const lineAlpha = isLight
      ? 0.28 + audio.mid * 0.25
      : 0.34 + audio.mid * 0.32;

    for (let rx = -6; rx <= 6; rx++) {
      const topX = CX + rx * 62;
      const botX = CX + rx * (isWide ? 460 : 390);
      g.moveTo(topX, horizonY)
        .lineTo(botX, H)
        .stroke({ color: lineCol, width: 2.2, alpha: lineAlpha });
      g.moveTo(topX, horizonY)
        .lineTo(botX, 0)
        .stroke({ color: secLineCol, width: 1.8, alpha: lineAlpha * 0.7 });
    }

    const tunnelSpeed = 1.9 + audio.bass * 0.65;
    for (let zStep = 0; zStep < 12; zStep++) {
      const frac = ((zStep - ((t * tunnelSpeed) % 1) + 12) % 12) / 12;
      const persp = frac ** 2.15;
      g.moveTo(0, horizonY + persp * CY)
        .lineTo(W, horizonY + persp * CY)
        .stroke({
          color: lineCol,
          width: 1.8 + persp * 2.5,
          alpha: lineAlpha * (0.25 + 0.75 * persp),
        });
      g.moveTo(0, horizonY - persp * CY)
        .lineTo(W, horizonY - persp * CY)
        .stroke({
          color: secLineCol,
          width: 1.4 + persp * 1.8,
          alpha: lineAlpha * 0.65 * persp,
        });
    }

    for (let oct = 0; oct < 4; oct++) {
      const oFrac = (t * 1.15 + oct * 0.25) % 1;
      const oRad = 70 + oFrac ** 1.9 * Math.max(W, H) * 0.58;
      SCRATCH_PTS.length = 0;
      for (let v = 0; v < 8; v++) {
        const va = (v / 8) * Math.PI * 2 + Math.PI / 8 + t * 0.22;
        SCRATCH_PTS.push(
          CX + Math.cos(va) * oRad * (isWide ? 1.25 : 1),
          CY + Math.sin(va) * oRad * (isWide ? 0.85 : 1.35)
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
      const r0 = 140 + sCycle * (minDim * 0.76);
      const r1 = r0 + 70 + audio.high * 120;
      const ca = Math.cos(sAng);
      const sa = Math.sin(sAng);
      g.moveTo(CX + ca * r0, CY + sa * r0)
        .lineTo(CX + ca * r1, CY + sa * r1)
        .stroke({
          color: isLight ? lineCol : 0xffffff,
          width: 2.2,
          alpha: (1 - sCycle) * (0.22 + audio.high * 0.45),
        });
    }
    return;
  }

  if (world === "aurora-stage") {
    const baseLineY = isWide ? H * 0.62 : 1130;
    const barCount = 48;
    const spacing = W / barCount;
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
      .lineTo(W - 40, baseLineY)
      .stroke({
        color: accentCol,
        width: 2.5 + audio.bass * 3,
        alpha: 0.45 + audio.bass * 0.4,
      });
    ga.rect(W * 0.1, H * 0.06, 4, H * 0.88).fill({
      color: secCol,
      alpha: 0.14 + audio.mid * 0.22,
    });
    ga.rect(W * 0.9 - 4, H * 0.06, 4, H * 0.88).fill({
      color: accentCol,
      alpha: 0.14 + audio.mid * 0.22,
    });
    return;
  }

  if (world === "cyber-matrix") {
    const horizon = CY;
    const stepX = isWide ? 140 : 90;
    for (let x = -7; x <= 7; x++) {
      g.moveTo(CX + x * 46, horizon)
        .lineTo(CX + x * stepX * 2.5, H)
        .stroke({
          color: x % 2 === 0 ? accentCol : secCol,
          width: 2,
          alpha: 0.28 + audio.mid * 0.25,
        });
    }
    const flow = (t * (1.2 + audio.bass * 0.5)) % 1;
    for (let z = 0; z < 10; z++) {
      const f = ((z + flow) / 10) ** 2;
      const yLine = horizon + f * (H - horizon);
      g.moveTo(0, yLine)
        .lineTo(W, yLine)
        .stroke({
          color: accentCol,
          width: 1.5 + f * 2.5,
          alpha: 0.14 + f * 0.36,
        });
    }
    for (let col = 0; col < 18; col++) {
      const cx = (W / 18) * col + 20;
      const drop = (t * 420 + col * 197) % H;
      ga.rect(cx, drop, 3, 60 + audio.high * 70).fill({
        color: col % 3 === 0 ? 0xffffff : secCol,
        alpha: 0.16 + audio.high * 0.3,
      });
    }
    return;
  }

  if (world === "solar-flare") {
    const cx = CX;
    const cy = CY;
    const rays = 24;
    for (let i = 0; i < rays; i++) {
      const ang = (i / rays) * Math.PI * 2 + t * 0.18;
      const inner = (isWide ? 150 : 190) + audio.bass * 30;
      const outer = (isWide ? 760 : 680) + (i % 3) * 140 + audio.mid * 120;
      ga.moveTo(cx + Math.cos(ang) * inner, cy + Math.sin(ang) * inner)
        .lineTo(cx + Math.cos(ang) * outer, cy + Math.sin(ang) * outer)
        .stroke({
          color: i % 2 === 0 ? accentCol : secCol,
          width: 3 + audio.transient * 4,
          alpha: 0.2 + audio.mid * 0.32,
        });
    }
    for (let r = 0; r < 3; r++) {
      const rad = (isWide ? 200 : 260) + r * 140 + audio.bass * 40;
      ga.circle(cx, cy, rad).stroke({
        color: r === 0 ? 0xffffff : r === 1 ? accentCol : secCol,
        width: 2.5,
        alpha: 0.22 + audio.bass * 0.28,
      });
    }
    return;
  }

  if (world === "starfield-warp") {
    const cx = CX;
    const cy = CY;
    const count = 48;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + ((i * 1.618) % 1) * 0.3;
      const p = (t * (0.9 + (i % 5) * 0.18) + i * 0.17) % 1;
      const r0 = 70 + p ** 2 * Math.max(W, H) * 0.54;
      const r1 = r0 + 35 + p * (110 + audio.bass * 120);
      ga.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0)
        .lineTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1)
        .stroke({
          color: i % 4 === 0 ? accentCol : i % 3 === 0 ? secCol : 0xffffff,
          width: 1.5 + p * 3.5,
          alpha: clamp(p * 0.85, 0.1, 0.9),
        });
    }
    return;
  }

  if (world === "neon-equalizer") {
    const count = 32;
    const barW = W / count;
    const maxBarH = isWide ? 290 : 520;
    const edgePad = isWide ? 60 : 120;
    for (let i = 0; i < count; i++) {
      const sym = i < 16 ? i : 31 - i;
      const bIdx = Math.min(23, Math.floor((sym / 16) * 23));
      const amp = audio.active
        ? (bins[bIdx] || 0) * react
        : 0.25 + 0.35 * Math.abs(Math.sin(t * 4.2 + i * 0.45));
      const h = 40 + amp * maxBarH;
      const x = i * barW + 6;
      ga.roundRect(x, H - h - edgePad, barW - 12, h, 8).fill({
        color: i % 2 === 0 ? accentCol : secCol,
        alpha: 0.18 + amp * 0.34,
      });
      ga.roundRect(x, edgePad, barW - 12, h * 0.55, 8).fill({
        color: i % 2 === 0 ? secCol : accentCol,
        alpha: 0.12 + amp * 0.22,
      });
    }
    return;
  }

  if (world === "vortex-spiral") {
    const arms = 6;
    for (let a = 0; a < arms; a++) {
      const baseAng = (a / arms) * Math.PI * 2 + t * 0.9;
      for (let s = 0; s < 14; s++) {
        const u0 = s / 14;
        const u1 = (s + 1) / 14;
        const r0 = 70 + u0 ** 1.45 * Math.max(W, H) * 0.56;
        const r1 = 70 + u1 ** 1.45 * Math.max(W, H) * 0.56;
        const ang0 = baseAng + u0 * 2.2;
        const ang1 = baseAng + u1 * 2.2;
        ga.moveTo(CX + Math.cos(ang0) * r0, CY + Math.sin(ang0) * r0)
          .lineTo(CX + Math.cos(ang1) * r1, CY + Math.sin(ang1) * r1)
          .stroke({
            color: a % 2 === 0 ? accentCol : secCol,
            width: 2 + u1 * 4 + audio.bass * 3,
            alpha: (0.14 + u1 * 0.34) * (0.85 + audio.mid * 0.5),
          });
      }
    }
    return;
  }

  if (world === "plasma-waves") {
    const ribbons = 5;
    for (let r = 0; r < ribbons; r++) {
      const baseY = H * (0.18 + r * 0.16);
      const amp = 45 + (r % 2) * 35 + audio.bass * 48;
      SCRATCH_PTS.length = 0;
      for (let i = 0; i <= 24; i++) {
        const x = (i / 24) * W;
        const y =
          baseY +
          Math.sin(i * 0.42 + t * (1.8 + r * 0.25) + r) * amp +
          Math.cos(i * 0.28 - t * 1.3) * (amp * 0.4);
        SCRATCH_PTS.push(x, y);
      }
      ga.poly(SCRATCH_PTS).stroke({
        color: r % 2 === 0 ? accentCol : secCol,
        width: 3 + audio.mid * 3,
        alpha: 0.22 + audio.bass * 0.28,
      });
    }
    return;
  }

  if (world === "retro-sunset") {
    const horizonY = CY + (isWide ? 40 : 110);
    ga.moveTo(0, horizonY)
      .lineTo(W, horizonY)
      .stroke({
        color: accentCol,
        width: 3.5 + audio.bass * 3,
        alpha: 0.55 + audio.bass * 0.35,
      });
    const rays = 14;
    for (let i = 0; i < rays; i++) {
      const ang = Math.PI + (i / (rays - 1)) * Math.PI;
      const rIn = 180 + audio.bass * 24;
      const rOut = rIn + 190 + audio.high * 140;
      ga.moveTo(CX + Math.cos(ang) * rIn, horizonY + Math.sin(ang) * rIn)
        .lineTo(CX + Math.cos(ang) * rOut, horizonY + Math.sin(ang) * rOut)
        .stroke({
          color: i % 2 === 0 ? accentCol : secCol,
          width: 2.2,
          alpha: 0.16 + audio.mid * 0.24,
        });
    }
    return;
  }

  if (world === "glitch-grid") {
    const seed = Math.floor(t * (6 + audio.bass * 4));
    for (let i = 0; i < 16; i++) {
      const hVal = ((seed * 73856093 + i * 19349663) & 0x7fffffff) % 1000;
      if (hVal > 620) continue;
      const gx = ((seed * 83492791 + i * 297121507) & 0x7fffffff) % Math.max(1, W - 140);
      const gy = ((seed * 19349663 + i * 83492791) & 0x7fffffff) % Math.max(1, H - 60);
      const gw = 60 + (hVal % 240);
      const gh = 6 + (hVal % 22);
      ga.rect(gx, gy, gw, gh).fill({
        color: i % 3 === 0 ? 0xffffff : i % 2 === 0 ? accentCol : secCol,
        alpha: 0.16 + audio.transient * 0.34,
      });
    }
    return;
  }

  // Fallback & new vector worlds (liquid-prism, cyber-prism, audio-nebula, minimal-grid)
  for (let pg = 0; pg < 5; pg++) {
    const pRad = (isWide ? 160 : 220) + pg * 135 + audio.bass * 36;
    const sides = world === "cyber-prism" ? 4 : pg % 2 === 0 ? 6 : 4;
    SCRATCH_PTS.length = 0;
    for (let pv = 0; pv < sides; pv++) {
      const pa = (pv / sides) * Math.PI * 2 + t * (pg % 2 === 0 ? 0.24 : -0.32);
      SCRATCH_PTS.push(CX + Math.cos(pa) * pRad, CY + Math.sin(pa) * pRad);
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

export function renderSceneEffectOverlay(
  g: PIXI.Graphics,
  effect: string,
  t: number,
  audio: EffectiveAudioSample,
  accentCol: number,
  secCol: number,
  stageWidth = 1080,
  stageHeight = 1920,
  intensity = 1.0
): void {
  const W = stageWidth;
  const H = stageHeight;
  const CX = W * 0.5;
  const CY = H * 0.5;
  const k = clamp(intensity, 0, 2);
  g.clear();
  if (!effect || effect === "none" || k <= 0.01) return;

  if (effect === "vignette-heavy") {
    g.rect(0, 0, W, H).stroke({ color: 0x000000, width: 220, alpha: clamp(0.42 * k, 0, 0.92) });
    g.rect(0, 0, W, H).stroke({ color: 0x000000, width: 420, alpha: clamp(0.22 * k, 0, 0.7) });
    return;
  }

  if (effect === "scanlines") {
    const offset = Math.floor((t * 36) % 12);
    const alpha = clamp(0.24 * k, 0, 0.65);
    for (let y = offset; y < H; y += 12) {
      g.rect(0, y, W, 3);
    }
    g.fill({ color: 0x000000, alpha });
    return;
  }

  if (effect === "chromatic-pulse") {
    const amp = clamp((0.08 + audio.bass * 0.28 + audio.transient * 0.24) * k, 0, 0.85);
    g.rect(0, 0, 26, H).fill({ color: accentCol, alpha: amp });
    g.rect(W - 26, 0, 26, H).fill({ color: secCol, alpha: amp });
    if (audio.transient > 0.4) {
      g.rect(0, 0, W, H).fill({
        color: accentCol,
        alpha: clamp((audio.transient - 0.4) * 0.22 * k, 0, 0.28),
      });
    }
    return;
  }

  if (effect === "letterbox") {
    const barH = (W > H ? 110 : 165) * clamp(k, 0.4, 1.45);
    g.rect(0, 0, W, barH).rect(0, H - barH, W, barH).fill({ color: 0x000000, alpha: 0.94 });
    g.rect(0, barH, W, 2).fill({ color: accentCol, alpha: 0.45 });
    g.rect(0, H - barH - 2, W, 2).fill({ color: secCol, alpha: 0.45 });
    return;
  }

  if (effect === "film-grain") {
    const flicker = (0.03 + Math.abs(Math.sin(t * 27.3)) * 0.04) * k;
    g.rect(0, 0, W, H).fill({ color: 0xffffff, alpha: clamp(flicker * 0.5, 0, 0.2) });
    const seed = Math.floor(t * 24);
    const count = Math.min(90, Math.round(42 * k));
    const grainAlpha = clamp(0.18 * k, 0, 0.5);
    for (let i = 0; i < count; i += 2) {
      const rx = ((seed * 73856093 + i * 19349663) & 0x7fffffff) % W;
      const ry = ((seed * 83492791 + i * 297121507) & 0x7fffffff) % H;
      g.rect(rx, ry, 4, 4);
    }
    g.fill({ color: 0xffffff, alpha: grainAlpha });
    for (let i = 1; i < count; i += 2) {
      const rx = ((seed * 73856093 + i * 19349663) & 0x7fffffff) % W;
      const ry = ((seed * 83492791 + i * 297121507) & 0x7fffffff) % H;
      g.rect(rx, ry, 4, 4);
    }
    g.fill({ color: 0x000000, alpha: grainAlpha });
    return;
  }

  if (effect === "glow-bloom") {
    const pulse = clamp((0.14 + audio.bass * 0.22) * k, 0, 0.65);
    g.circle(CX, 0, 520).fill({ color: accentCol, alpha: pulse });
    g.circle(CX, H, 560).fill({ color: secCol, alpha: pulse });
    g.rect(0, 0, W, H).stroke({
      color: accentCol,
      width: 24,
      alpha: clamp((0.18 + audio.mid * 0.16) * k, 0, 0.6),
    });
    return;
  }

  if (effect === "hud-brackets") {
    const pad = W > H ? 56 : 48;
    const arm = (W > H ? 74 : 88) + audio.bass * 16;
    const w = 5;
    const alpha = clamp((0.55 + audio.mid * 0.3) * k, 0, 0.95);
    g.moveTo(pad, pad + arm)
      .lineTo(pad, pad)
      .lineTo(pad + arm, pad)
      .moveTo(W - pad - arm, H - pad)
      .lineTo(W - pad, H - pad)
      .lineTo(W - pad, H - pad - arm)
      .stroke({ color: accentCol, width: w, alpha });
    g.moveTo(W - pad - arm, pad)
      .lineTo(W - pad, pad)
      .lineTo(W - pad, pad + arm)
      .moveTo(pad, H - pad - arm)
      .lineTo(pad, H - pad)
      .lineTo(pad + arm, H - pad)
      .stroke({ color: secCol, width: w, alpha });
    const recAlpha = (0.35 + 0.65 * Math.max(0, Math.sin(t * 5.2))) * clamp(k, 0, 1);
    g.circle(pad + 34, pad + 34, 10).fill({ color: accentCol, alpha: recAlpha });
    g.moveTo(pad - 12, CY)
      .lineTo(pad + 18, CY)
      .moveTo(W - pad - 18, CY)
      .lineTo(W - pad + 12, CY)
      .stroke({ color: 0xffffff, width: 2.5, alpha: alpha * 0.7 });
    return;
  }

  if (effect === "speed-lines") {
    const count = 28;
    const phase = Math.floor(t * 14);
    const maxR = Math.hypot(CX, CY) * 1.15;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + ((phase * 0.13 + i * 0.71) % 0.16);
      const rIn = (W > H ? 360 : 410) + ((i * 53 + phase * 31) % 180) - audio.bass * 70;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      g.moveTo(CX + ca * rIn, CY + sa * rIn)
        .lineTo(CX + ca * maxR, CY + sa * maxR)
        .stroke({
          color: i % 3 === 0 ? accentCol : i % 3 === 1 ? secCol : 0xffffff,
          width: 2.5 + (i % 3) * 1.5,
          alpha: clamp((0.2 + audio.bass * 0.25) * k, 0, 0.78),
        });
    }
    return;
  }

  if (effect === "spotlight") {
    const sway = Math.sin(t * 1.1) * (W * 0.12);
    const alpha = clamp((0.14 + audio.bass * 0.12) * k, 0, 0.45);
    g.poly([CX + sway - 140, 0, CX + sway + 140, 0, W * 0.92, H, W * 0.08, H])
      .closePath()
      .fill({ color: 0xffffff, alpha });
    g.poly([CX + sway - 60, 0, CX + sway + 60, 0, W * 0.7, H, W * 0.3, H])
      .closePath()
      .fill({ color: accentCol, alpha: alpha * 0.55 });
    return;
  }

  if (effect === "prism-border") {
    const pulse = audio.bass * 10;
    const alpha = clamp((0.55 + audio.mid * 0.3) * k, 0, 0.95);
    g.roundRect(18, 18, W - 36, H - 36, 36).stroke({
      color: accentCol,
      width: 6 + pulse * 0.4,
      alpha,
    });
    g.roundRect(34, 34, W - 68, H - 68, 28).stroke({
      color: secCol,
      width: 3 + pulse * 0.25,
      alpha: alpha * 0.75,
    });
    return;
  }

  if (effect === "halftone-dots") {
    const step = 46;
    const alpha = clamp(0.28 * k, 0, 0.65);
    const maxR = 8 + audio.bass * 4;
    let hasAccent = false;
    for (let row = 0, y = 24; y < H; row++, y += step) {
      const edgeY = Math.min(y, H - y) / (H * 0.32);
      for (let col = 0, x = 24; x < W; col++, x += step) {
        if ((row + col) % 2 !== 0) continue;
        const edgeX = Math.min(x, W - x) / (W * 0.32);
        const edge = Math.min(edgeX, edgeY);
        if (edge >= 1) continue;
        g.circle(x, y, (1 - edge) * maxR);
        hasAccent = true;
      }
    }
    if (hasAccent) g.fill({ color: accentCol, alpha });

    let hasDark = false;
    for (let row = 0, y = 24; y < H; row++, y += step) {
      const edgeY = Math.min(y, H - y) / (H * 0.32);
      for (let col = 0, x = 24; x < W; col++, x += step) {
        if ((row + col) % 2 === 0) continue;
        const edgeX = Math.min(x, W - x) / (W * 0.32);
        const edge = Math.min(edgeX, edgeY);
        if (edge >= 1) continue;
        g.circle(x, y, (1 - edge) * maxR);
        hasDark = true;
      }
    }
    if (hasDark) g.fill({ color: 0x000000, alpha });
    return;
  }

  if (effect === "glitch-bars") {
    const tick = Math.floor(t * (12 + audio.bass * 8));
    const count = Math.min(18, Math.round((5 + audio.transient * 9) * k));
    for (let i = 0; i < count; i++) {
      const r1 = (tick * 73856093 + i * 19349663) & 0x7fffffff;
      const r2 = (tick * 83492791 + i * 297121507) & 0x7fffffff;
      const by = r1 % Math.max(1, H - 30);
      const bh = 4 + (r2 % 24);
      const bx = (r1 % 200) - 100;
      g.rect(bx, by, W + 200, bh).fill({
        color: i % 3 === 0 ? 0xffffff : i % 2 === 0 ? accentCol : secCol,
        alpha: clamp((0.16 + audio.transient * 0.28) * k, 0, 0.6),
      });
    }
    return;
  }

  if (effect === "vhs-retro") {
    const barY = ((t * 210) % (H + 180)) - 90;
    g.rect(0, barY, W, 28).fill({ color: 0xffffff, alpha: clamp(0.12 * k, 0, 0.35) });
    for (let y = 0; y < H; y += 8) {
      g.rect(0, y, W, 2);
    }
    g.fill({ color: 0x000000, alpha: clamp(0.16 * k, 0, 0.45) });
    g.rect(0, 0, 12, H).fill({ color: 0xff2a55, alpha: clamp(0.18 * k, 0, 0.4) });
    g.rect(W - 12, 0, 12, H).fill({ color: 0x22d3ee, alpha: clamp(0.18 * k, 0, 0.4) });
    return;
  }

  if (effect === "radial-blur") {
    const rings = 4;
    for (let r = 0; r < rings; r++) {
      const rad = Math.max(W, H) * (0.34 + r * 0.14) - audio.bass * 32;
      g.circle(CX, CY, rad).stroke({
        color: r % 2 === 0 ? accentCol : secCol,
        width: 48,
        alpha: clamp((0.08 + audio.mid * 0.08) * k, 0, 0.28),
      });
    }
    return;
  }

  if (effect === "neon-frame") {
    const pad = 26;
    const glow = clamp((0.6 + audio.bass * 0.4) * k, 0, 1);
    g.roundRect(pad, pad, W - pad * 2, H - pad * 2, 24).stroke({
      color: accentCol,
      width: 12 + audio.bass * 8,
      alpha: glow * 0.35,
    });
    g.roundRect(pad, pad, W - pad * 2, H - pad * 2, 24).stroke({
      color: 0xffffff,
      width: 3,
      alpha: glow * 0.85,
    });
  }
}

export function renderDeterministicParticles(
  pg: PIXI.Graphics,
  particleBank: ParticleSeedBank,
  t: number,
  marker: SceneMarker,
  audio: EffectiveAudioSample,
  theme?: MarkerThemeColors,
  stageWidth = 1080,
  stageHeight = 1920
): void {
  const CX = stageWidth * 0.5;
  const CY = stageHeight * 0.5;
  pg.clear();

  const bg = marker.layers.background;
  const accentInt = theme?.accentCol ?? hexToInt(bg.accentColor || "#FF4D2E");
  const secInt = theme?.secCol ?? hexToInt(bg.secondaryColor || "#38BDF8");
  const isLight = theme?.isLight ?? isColorBright(bg.color);
  const baseDustInt = isLight ? 0x1e293b : 0xffffff;
  pg.blendMode = isLight ? "normal" : "add";

  const style = marker.particleStyle || "none";
  const density =
    typeof marker.particleDensity === "number"
      ? clamp(marker.particleDensity, 0, 2)
      : 1.0;
  if (style === "none" || density <= 0.01) return;

  const evalOut = evaluateParticlesAtTime(
    particleBank,
    t,
    SCRATCH_PARTICLES,
    stageWidth,
    stageHeight
  );
  const highBoost = 1 + audio.high * 0.65;
  const bassExpand = 1 + audio.bass * 0.28;
  const hasBassPulse = audio.bass > 0.05;
  const bassScale = 1 + audio.bass * 0.045;
  const maxAmbient = Math.min(
    evalOut.ambient.length,
    Math.round(evalOut.ambient.length * Math.min(1, density))
  );
  const alphaMul = density > 1 ? clamp(0.85 + (density - 1) * 0.45, 0, 1.4) : 1;

  for (let i = 0; i < maxAmbient; i++) {
    const p = evalOut.ambient[i];
    const px = hasBassPulse ? CX + (p.x - CX) * bassScale : p.x;
    const py = hasBassPulse ? CY + (p.y - CY) * bassScale : p.y;
    const color = p.isAccent ? (i % 2 === 0 ? accentInt : secInt) : baseDustInt;

    if (style === "bokeh") {
      pg.circle(px, py, p.size * bassExpand * 3.8).fill({
        color,
        alpha: clamp(p.alpha * 0.28 * highBoost * alphaMul, 0.04, 0.42),
      });
    } else if (style === "snow") {
      const snowY = (stageHeight - ((py + t * 90) % stageHeight) + stageHeight) % stageHeight;
      pg.circle(px + Math.sin(t * 1.5 + i) * 18, snowY, p.size * 1.55).fill({
        color: i % 5 === 0 ? secInt : baseDustInt,
        alpha: clamp(p.alpha * 0.72 * alphaMul, 0.1, 0.85),
      });
    } else if (style === "sparks") {
      const len = 14 + p.size * 3.2 + audio.bass * 18;
      pg.moveTo(px, py)
        .lineTo(px + Math.sin(i + t * 3) * 8, py + len)
        .stroke({
          color,
          width: Math.max(1.8, p.size * 0.7),
          alpha: clamp(p.alpha * highBoost * alphaMul, 0.12, 0.95),
        });
    } else if (style === "confetti") {
      const fallY = ((py + t * 210) % stageHeight + stageHeight) % stageHeight;
      const w = 10 + p.size * 1.6;
      const h = 5 + p.size * 0.9;
      pg.rect(px + Math.sin(t * 3 + i) * 24, fallY, w, h).fill({
        color: i % 3 === 0 ? accentInt : i % 3 === 1 ? secInt : 0xfbbf24,
        alpha: clamp(p.alpha * 0.95 * alphaMul, 0.25, 0.95),
      });
    } else if (style === "embers") {
      const riseY = ((py - t * 140) % stageHeight + stageHeight) % stageHeight;
      pg.circle(px + Math.sin(t * 2.5 + i) * 20, riseY, p.size * (1.2 + audio.bass * 0.6)).fill({
        color: i % 2 === 0 ? accentInt : 0xf97316,
        alpha: clamp(p.alpha * (0.7 + audio.high * 0.4) * alphaMul, 0.15, 0.95),
      });
    } else if (style === "matrix-rain") {
      const colX = Math.floor((px / stageWidth) * 26) * (stageWidth / 26);
      const dropY = ((py + t * 340) % stageHeight + stageHeight) % stageHeight;
      pg.rect(colX, dropY, 4, 24 + p.size * 6).fill({
        color: i % 4 === 0 ? 0xffffff : secInt,
        alpha: clamp(p.alpha * 0.78 * alphaMul, 0.12, 0.9),
      });
    } else {
      pg.circle(px, py, p.size * bassExpand).fill({
        color,
        alpha: clamp(p.alpha * highBoost * alphaMul, 0.08, 0.95),
      });
    }
  }

  if (style !== "snow" && style !== "confetti" && style !== "matrix-rain") {
    const burstWidthMul = 1 + audio.transient * 0.4;
    const maxBursts = Math.min(
      evalOut.bursts.length,
      Math.round(evalOut.bursts.length * Math.min(1, density))
    );
    for (let i = 0; i < maxBursts; i++) {
      const b = evalOut.bursts[i];
      const streak = b.length * (style === "sparks" ? 6 : 4);
      pg.moveTo(b.x, b.y)
        .lineTo(b.x - b.cosA * streak, b.y - b.sinA * streak)
        .stroke({
          color: b.isAccent ? b.accentColorInt : 0xffffff,
          width: Math.max(1.5, b.size * burstWidthMul),
          alpha: clamp(b.alpha * alphaMul, 0, 1),
        });
    }
  }

  if (audio.transient > 0.36 && style === "default") {
    const sparkCount = Math.round(14 * clamp(density, 0.4, 1.8));
    const sAlpha = clamp((audio.transient - 0.36) * 1.4, 0, 0.85);
    const phaseOff = Math.floor(t * 8) * 0.41;
    const rIn = (stageWidth > stageHeight ? 240 : 300) + audio.bass * 120;
    const rOut = rIn + 55 + audio.transient * 95;
    for (let sp = 0; sp < sparkCount; sp++) {
      const sAng = (sp / sparkCount) * Math.PI * 2 + phaseOff;
      const ca = Math.cos(sAng);
      const sa = Math.sin(sAng);
      pg.moveTo(CX + ca * rIn, CY + sa * rIn)
        .lineTo(CX + ca * rOut, CY + sa * rOut)
        .stroke({
          color: sp % 2 === 0 ? accentInt : secInt,
          width: 3,
          alpha: sAlpha,
        });
    }
  }
}
