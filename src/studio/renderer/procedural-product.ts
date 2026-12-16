import type { EffectiveAudioSample, ProceduralPreset } from "@studio/types";

export function drawProceduralProductFrame(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  accentHex: string,
  secondaryHex = "#FF4D2E",
  preset: ProceduralPreset = "aero-core",
  audio?: EffectiveAudioSample
): void {
  const cx = w / 2;
  const cy = h / 2;
  ctx.clearRect(0, 0, w, h);
  if (preset === "none") return;

  const bass = audio?.bass ?? 0;
  const mid = audio?.mid ?? 0;
  const high = audio?.high ?? 0;

  if (preset === "neon-orb") {
    const rad = 175 + bass * 42 + Math.sin(t * 3.1) * 10;
    const aura = ctx.createRadialGradient(cx, cy, 20, cx, cy, rad * 1.9);
    aura.addColorStop(0, "#FFFFFF");
    aura.addColorStop(0.28, accentHex);
    aura.addColorStop(0.62, `${secondaryHex}66`);
    aura.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(cx, cy, rad * 1.9, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(cx, cy);
    for (let ring = 0; ring < 3; ring++) {
      ctx.save();
      ctx.rotate(t * (0.7 + ring * 0.45) * (ring % 2 === 0 ? 1 : -1));
      ctx.beginPath();
      ctx.ellipse(
        0,
        0,
        rad * (1.05 + ring * 0.16),
        rad * (0.38 + ring * 0.08),
        0.35 * ring,
        0,
        Math.PI * 2
      );
      ctx.lineWidth = 4 + bass * 3;
      ctx.strokeStyle = ring % 2 === 0 ? accentHex : secondaryHex;
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
    return;
  }

  if (preset === "cyber-rings") {
    ctx.save();
    ctx.translate(cx, cy);
    for (let i = 0; i < 6; i++) {
      const r = 72 + i * 42 + bass * 14;
      const rot = t * (0.65 + i * 0.18) * (i % 2 === 0 ? 1 : -1);
      ctx.save();
      ctx.rotate(rot);
      ctx.beginPath();
      ctx.arc(0, 0, r, -0.8, 1.4);
      ctx.lineWidth = 6 - i * 0.5 + mid * 3;
      ctx.strokeStyle = i % 2 === 0 ? accentHex : secondaryHex;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, r, Math.PI - 0.8, Math.PI + 1.4);
      ctx.strokeStyle = "#FFFFFF";
      ctx.stroke();
      ctx.restore();
    }
    const coreGrad = ctx.createRadialGradient(0, 0, 4, 0, 0, 62 + bass * 20);
    coreGrad.addColorStop(0, "#FFFFFF");
    coreGrad.addColorStop(0.5, accentHex);
    coreGrad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = coreGrad;
    ctx.beginPath();
    ctx.arc(0, 0, 62 + bass * 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  if (preset === "equalizer-totem") {
    ctx.save();
    ctx.translate(cx, cy);
    const bars = 18;
    const width = 460;
    const step = width / bars;
    for (let i = 0; i < bars; i++) {
      const binVal =
        audio?.active && audio.bins.length > 0
          ? (audio.bins[i % audio.bins.length] || 0) * Math.max(0.4, audio.reactivity)
          : 0.25 + 0.55 * Math.abs(Math.sin(t * 4.5 + i * 0.55));
      const hBar = 40 + Math.min(1.3, binVal) * 260;
      const x = -width / 2 + i * step + 4;
      const g = ctx.createLinearGradient(0, -hBar / 2, 0, hBar / 2);
      g.addColorStop(0, accentHex);
      g.addColorStop(0.5, "#FFFFFF");
      g.addColorStop(1, secondaryHex);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.roundRect(x, -hBar / 2, step - 8, hBar, 6);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  if (preset === "prism-crystal") {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Math.sin(t * 0.9) * 0.14);
    const scale = 1 + bass * 0.14;
    ctx.scale(scale, scale);

    const pts: Array<[number, number]> = [
      [0, -240],
      [175, -45],
      [115, 210],
      [-115, 210],
      [-175, -45],
    ];
    const grad = ctx.createLinearGradient(-180, -240, 180, 220);
    grad.addColorStop(0, accentHex);
    grad.addColorStop(0.5, "#FFFFFF");
    grad.addColorStop(1, secondaryHex);

    ctx.beginPath();
    pts.forEach(([px, py], idx) =>
      idx === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)
    );
    ctx.closePath();
    ctx.fillStyle = "rgba(12, 16, 28, 0.72)";
    ctx.fill();
    ctx.lineWidth = 6 + high * 4;
    ctx.strokeStyle = grad;
    ctx.stroke();

    for (let i = 0; i < pts.length; i++) {
      ctx.beginPath();
      ctx.moveTo(0, -25);
      ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.lineWidth = 2;
      ctx.strokeStyle = "rgba(255,255,255,0.45)";
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  // Default: aero-core (clean 3D kinetic speaker/orb core)
  const aura = ctx.createRadialGradient(cx, cy, 40, cx, cy, 340);
  aura.addColorStop(0, `${accentHex}44`);
  aura.addColorStop(0.55, `${secondaryHex}18`);
  aura.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = aura;
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.translate(cx, cy);

  const bodyGrad = ctx.createLinearGradient(-210, -240, 210, 240);
  bodyGrad.addColorStop(0, "#3B4459");
  bodyGrad.addColorStop(0.28, "#1B2130");
  bodyGrad.addColorStop(0.55, "#0D1119");
  bodyGrad.addColorStop(0.82, "#2B3347");
  bodyGrad.addColorStop(1, "#10141E");

  ctx.beginPath();
  ctx.roundRect(-195, -235, 390, 470, 118);
  ctx.fillStyle = bodyGrad;
  ctx.fill();

  ctx.lineWidth = 5;
  const rimGrad = ctx.createLinearGradient(-200, -240, 200, 240);
  rimGrad.addColorStop(0, "rgba(255,255,255,0.65)");
  rimGrad.addColorStop(0.35, accentHex);
  rimGrad.addColorStop(0.7, secondaryHex);
  rimGrad.addColorStop(1, "rgba(255,255,255,0.45)");
  ctx.strokeStyle = rimGrad;
  ctx.stroke();

  ctx.beginPath();
  ctx.roundRect(-162, -202, 324, 404, 92);
  ctx.fillStyle = "#090C12";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "rgba(255,255,255,0.12)";
  ctx.stroke();

  const corePulse = 1 + 0.05 * Math.sin(t * 4.5) + bass * 0.14;
  const coreRadius = 92 * corePulse;

  const coreGlow = ctx.createRadialGradient(0, 0, 10, 0, 0, 155);
  coreGlow.addColorStop(0, "#FFFFFF");
  coreGlow.addColorStop(0.26, accentHex);
  coreGlow.addColorStop(0.65, `${accentHex}44`);
  coreGlow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.beginPath();
  ctx.arc(0, 0, 155, 0, Math.PI * 2);
  ctx.fillStyle = coreGlow;
  ctx.fill();

  for (let r = 128; r >= 44; r -= 20) {
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.lineWidth = 2;
    ctx.strokeStyle = r === 68 ? accentHex : "rgba(255,255,255,0.18)";
    ctx.stroke();
  }

  ctx.save();
  ctx.rotate(t * 1.15);
  ctx.beginPath();
  ctx.arc(0, 0, 112, -0.5, 0.9);
  ctx.lineWidth = 4;
  ctx.strokeStyle = "#FFFFFF";
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 112, Math.PI - 0.5, Math.PI + 0.9);
  ctx.strokeStyle = secondaryHex;
  ctx.stroke();
  ctx.restore();

  const lensGrad = ctx.createRadialGradient(
    -16,
    -18,
    6,
    0,
    0,
    coreRadius * 0.58
  );
  lensGrad.addColorStop(0, "#FFFFFF");
  lensGrad.addColorStop(0.45, accentHex);
  lensGrad.addColorStop(1, "#081226");
  ctx.beginPath();
  ctx.arc(0, 0, coreRadius * 0.58, 0, Math.PI * 2);
  ctx.fillStyle = lensGrad;
  ctx.fill();

  ctx.restore();
}
