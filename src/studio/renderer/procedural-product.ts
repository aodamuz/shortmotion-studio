export function drawProceduralProductFrame(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  accentHex: string
): void {
  const cx = w / 2;
  const cy = h / 2;
  ctx.clearRect(0, 0, w, h);

  const aura = ctx.createRadialGradient(cx, cy, 40, cx, cy, 340);
  aura.addColorStop(0, `${accentHex}44`);
  aura.addColorStop(0.55, `${accentHex}14`);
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
  rimGrad.addColorStop(0.7, "rgba(255,255,255,0.12)");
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

  const corePulse = 1 + 0.05 * Math.sin(t * 4.5);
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
  ctx.strokeStyle = accentHex;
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

  const sweepOffset = ((t * 180) % 520) - 260;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(-190, -230, 380, 460, 114);
  ctx.clip();
  ctx.rotate(-0.48);
  const sweepGrad = ctx.createLinearGradient(
    sweepOffset - 60,
    0,
    sweepOffset + 60,
    0
  );
  sweepGrad.addColorStop(0, "rgba(255,255,255,0)");
  sweepGrad.addColorStop(0.5, "rgba(255,255,255,0.16)");
  sweepGrad.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = sweepGrad;
  ctx.fillRect(sweepOffset - 60, -400, 120, 800);
  ctx.restore();

  ctx.fillStyle = "rgba(255,255,255,0.55)";
  ctx.font = '700 18px "Outfit", sans-serif';
  ctx.textAlign = "center";
  ctx.fillText("AERO-X1", 0, 166);

  ctx.restore();
}
