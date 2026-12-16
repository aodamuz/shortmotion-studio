import * as PIXI from "pixi.js";
import type {
  BackgroundShaderEngine,
  BackgroundWorld,
  ShaderRenderParams,
} from "@studio/types";

export const WORLD_TO_INDEX: Record<BackgroundWorld, number> = {
  "sonic-shockwave": 0,
  "acoustic-chamber": 1,
  "hyper-tunnel": 2,
  "aurora-stage": 3,
  "liquid-prism": 4,
  "cyber-matrix": 5,
  "solar-flare": 6,
  "starfield-warp": 7,
  "neon-equalizer": 8,
  "vortex-spiral": 9,
  "plasma-waves": 10,
  "retro-sunset": 11,
  "glitch-grid": 12,
  "cyber-prism": 13,
  "audio-nebula": 14,
  "minimal-grid": 15,
};

const VERT_SRC = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

const FRAG_SRC = `
precision highp float;
varying vec2 v_uv;
uniform vec2 u_res;
uniform float u_time;
uniform float u_world;
uniform vec3 u_bgColor;
uniform vec3 u_accentColor;
uniform vec3 u_secondaryColor;
uniform vec4 u_audio;
uniform float u_isLight;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float amp = 0.5;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    v += amp * noise(p);
    p = rot * p * 2.04 + vec2(1.7, 9.2);
    amp *= 0.5;
  }
  return v;
}

void main() {
  vec2 p = (v_uv - 0.5) * vec2(u_res.x / u_res.y, 1.0);
  float r = length(p);
  float a = atan(p.y, p.x);
  float bass = u_audio.x;
  float mid = u_audio.y;
  float high = u_audio.z;
  float trans = u_audio.w;
  vec3 col = u_bgColor;

  if (u_world < 0.5) {
    vec2 q = vec2(fbm(p * 3.1 + vec2(0.0, u_time * 0.35)), fbm(p * 3.1 + vec2(4.2, -u_time * 0.28)));
    float f = fbm(p * 3.8 + 2.2 * q + vec2(u_time * 0.24, -u_time * 0.18));
    float wave = 0.5 + 0.5 * sin(r * 28.0 - u_time * 8.5 - bass * 4.5);
    float crest = smoothstep(0.62, 1.0, wave) * exp(-r * 2.3) * (0.35 + bass * 0.95 + trans * 0.7);
    float core = exp(-r * (4.2 - bass * 1.4));
    vec3 nebula = mix(u_accentColor, u_secondaryColor, clamp(f * 1.25, 0.0, 1.0));
    col = mix(u_bgColor, nebula * (0.55 + 0.45 * mid), smoothstep(0.28, 0.88, f) * 0.72);
    col += u_accentColor * core * (0.45 + bass * 0.65);
    col += mix(u_accentColor, vec3(1.0), 0.35) * crest;
  } else if (u_world < 1.5) {
    vec2 sp = p - vec2(0.0, -0.01);
    float sr = length(sp);
    float sa = atan(sp.y, sp.x);
    float mist = fbm(p * 2.8 + vec2(u_time * 0.12, -u_time * 0.16));
    float interference = 0.5 + 0.5 * sin(sr * 34.0 - u_time * 5.2 - bass * 3.0) * cos(sa * 6.0 + u_time * 0.7);
    float cone = smoothstep(0.55, 0.0, abs(p.x) / max(0.15, (0.65 - p.y))) * smoothstep(-0.55, 0.35, 0.5 - p.y);
    float halo = exp(-abs(sr - 0.18) * 18.0) * (0.45 + bass * 0.85);
    col = mix(u_bgColor, u_secondaryColor * 0.42, mist * 0.65);
    col += mix(u_secondaryColor, u_accentColor, 0.6) * cone * (0.18 + mid * 0.25);
    col += u_accentColor * pow(interference, 3.0) * exp(-sr * 2.5) * (0.28 + bass * 0.65);
    col += u_accentColor * halo * 0.6;
  } else if (u_world < 2.5) {
    float z = 0.42 / (r + 0.05) - u_time * (2.6 + bass * 1.35);
    float twist = a + 0.32 * sin(u_time * 0.85 + r * 3.2);
    float rays = fbm(vec2(cos(twist * 4.0) * 2.2, z * 0.85));
    float rings = pow(0.5 + 0.5 * sin(z * 5.5), 4.0);
    float centerFlare = exp(-r * (4.6 - bass * 1.1));
    vec3 warpCol = mix(u_accentColor, u_secondaryColor, rays);
    if (u_isLight > 0.5) {
      col = mix(u_bgColor, warpCol * 0.92, (0.22 + 0.42 * rings) * smoothstep(0.03, 0.45, r) * (0.6 + 0.5 * mid));
      col = mix(col, vec3(1.0), centerFlare * (0.55 + bass * 0.35));
    } else {
      col = mix(u_bgColor, warpCol * (0.65 + 0.55 * mid), smoothstep(0.25, 0.85, rays) * (0.45 + 0.55 * rings));
      col += mix(u_secondaryColor, vec3(1.0), 0.5) * centerFlare * (0.45 + bass * 0.65);
    }
  } else if (u_world < 3.5) {
    float n1 = fbm(p * 3.2 + vec2(u_time * 0.25, 0.0));
    float n2 = fbm(p * 4.4 - vec2(u_time * 0.18, u_time * 0.12));
    float rib1 = exp(-abs(p.y + 0.14 + 0.12 * sin(p.x * 5.2 + u_time * 1.1) + (n1 - 0.5) * 0.20) * (12.0 - 3.5 * mid));
    float rib2 = exp(-abs(p.y + 0.02 + 0.10 * cos(p.x * 4.4 - u_time * 0.9) + (n2 - 0.5) * 0.18) * (13.0 - 3.5 * bass));
    float floorGlow = exp(-abs(p.y + 0.12) * 8.5) * (0.28 + bass * 0.42);
    col = mix(u_bgColor, u_secondaryColor * 0.22, n1 * 0.45);
    col += u_accentColor * rib1 * (0.42 + mid * 0.45 + high * 0.22);
    col += u_secondaryColor * rib2 * (0.36 + bass * 0.48);
    col += mix(u_accentColor, vec3(1.0, 0.9, 0.7), 0.3) * floorGlow;
  } else if (u_world < 4.5) {
    vec2 wp = p * 3.4 + vec2(sin(p.y * 5.0 + u_time * 1.2), cos(p.x * 5.0 - u_time * 1.1)) * (0.28 + bass * 0.24);
    float c1 = 0.5 + 0.5 * sin(wp.x * 4.2 + fbm(wp + u_time * 0.25) * 5.0);
    float c2 = 0.5 + 0.5 * cos(wp.y * 4.5 - fbm(wp * 1.4 - u_time * 0.2) * 5.0);
    float caustic = pow(c1 * c2, 1.5);
    col = mix(u_bgColor, mix(u_secondaryColor, u_accentColor, c1), caustic * (0.65 + mid * 0.45));
    col += mix(u_accentColor, vec3(1.0), 0.3) * pow(caustic, 3.0) * (0.35 + trans * 0.75 + high * 0.35);
  } else if (u_world < 5.5) {
    vec2 gp = p;
    float hor = abs(gp.y + 0.04);
    float z = 0.35 / (hor + 0.06);
    float gx = abs(fract(gp.x * z * 2.2) - 0.5);
    float gz = abs(fract(z * 0.85 - u_time * (1.8 + bass * 0.8)) - 0.5);
    float gridLine = smoothstep(0.06, 0.01, min(gx, gz)) * smoothstep(0.02, 0.24, hor);
    float rain = pow(hash(vec2(floor(v_uv.x * 38.0), floor(v_uv.y * 22.0 + u_time * 5.0))), 8.0);
    col = mix(u_bgColor, u_secondaryColor * 0.24, exp(-hor * 5.5));
    col += mix(u_accentColor, u_secondaryColor, clamp(hor * 2.2, 0.0, 1.0)) * gridLine * (0.55 + bass * 0.65);
    col += u_accentColor * rain * (0.35 + high * 0.65);
  } else if (u_world < 6.5) {
    float rays = pow(0.5 + 0.5 * sin(a * 12.0 + u_time * 0.9 + fbm(p * 3.0 + u_time * 0.2) * 3.0), 3.0);
    float corona = exp(-abs(r - 0.22 - bass * 0.06) * 10.0);
    float core = exp(-r * (4.0 - bass * 1.2));
    col = mix(u_bgColor, u_secondaryColor * 0.45, rays * exp(-r * 1.8) * (0.6 + mid * 0.5));
    col += mix(u_accentColor, u_secondaryColor, r * 1.4) * corona * (0.65 + bass * 0.7);
    col += mix(u_accentColor, vec3(1.0, 0.95, 0.85), 0.55) * core * (0.55 + trans * 0.6);
  } else if (u_world < 7.5) {
    float speed = u_time * (1.8 + bass * 1.2);
    float angleCell = floor((a + 3.14159) / 0.14);
    float streakPhase = fract(r * 2.6 - speed + hash(vec2(angleCell, 3.7)));
    float star = smoothstep(0.92, 1.0, streakPhase) * smoothstep(0.05, 0.35, r);
    float nebula = fbm(p * 2.6 + vec2(u_time * 0.14, -u_time * 0.11));
    col = mix(u_bgColor, mix(u_secondaryColor, u_accentColor, nebula) * 0.45, nebula * 0.6);
    col += mix(vec3(1.0), u_secondaryColor, 0.35) * star * (0.65 + high * 0.65 + trans * 0.45);
    col += u_accentColor * exp(-r * 4.5) * (0.28 + bass * 0.55);
  } else if (u_world < 8.5) {
    float wave1 = sin(p.x * 11.0 + u_time * 4.2) * (0.06 + bass * 0.12);
    float wave2 = cos(p.x * 15.0 - u_time * 3.5) * (0.05 + mid * 0.10);
    float glow1 = exp(-abs(p.y - wave1) * (15.0 - bass * 5.0));
    float glow2 = exp(-abs(p.y - wave2) * (16.0 - mid * 5.0));
    float bars = step(0.32, fract(v_uv.x * 24.0)) * step(abs(p.y), 0.08 + hash(vec2(floor(v_uv.x * 24.0), 1.0)) * (0.14 + bass * 0.24));
    col = mix(u_bgColor, u_secondaryColor * 0.22, exp(-abs(p.y) * 4.5));
    col += u_accentColor * bars * 0.45;
    col += u_accentColor * glow1 * (0.55 + bass * 0.5);
    col += u_secondaryColor * glow2 * (0.48 + high * 0.45);
  } else if (u_world < 9.5) {
    float swirl = a * 5.0 + log(max(r, 0.02)) * 12.0 - u_time * (2.8 + bass * 1.4);
    float arm = pow(0.5 + 0.5 * sin(swirl), 3.0);
    float depth = smoothstep(0.02, 0.55, r);
    float core = exp(-r * (5.2 - bass * 1.4));
    float rings = pow(0.5 + 0.5 * cos(r * 28.0 - u_time * 6.0), 5.0) * depth;
    col = mix(u_bgColor, mix(u_secondaryColor, u_accentColor, arm) * (0.55 + mid * 0.5), arm * depth * 0.78);
    col += u_secondaryColor * rings * (0.35 + high * 0.4);
    col += mix(u_accentColor, vec3(1.0), 0.4) * core * (0.65 + trans * 0.7);
  } else if (u_world < 10.5) {
    float w1 = sin(p.x * 5.0 + u_time * 1.4);
    float w2 = sin(p.y * 6.0 - u_time * 1.1);
    float w3 = sin((p.x + p.y) * 4.5 + u_time * 1.7);
    float w4 = sin(r * 10.0 - u_time * 2.2 - bass * 2.0);
    float plasma = 0.5 + 0.5 * sin((w1 + w2 + w3 + w4) * 1.25);
    vec3 blendCol = mix(u_secondaryColor, u_accentColor, plasma);
    float crest = smoothstep(0.68, 1.0, plasma);
    col = mix(u_bgColor, blendCol * (0.58 + mid * 0.42), 0.65);
    col += mix(blendCol, vec3(1.0), 0.25) * crest * (0.4 + bass * 0.55);
  } else if (u_world < 11.5) {
    float horizonY = -0.06;
    float dy = p.y - horizonY;
    if (dy >= 0.0) {
      float skyMix = clamp(dy * 1.8, 0.0, 1.0);
      vec3 sky = mix(u_accentColor * 0.55, u_bgColor, skyMix);
      vec2 sunP = p - vec2(0.0, horizonY + 0.14);
      float sunR = length(sunP);
      float sunMask = smoothstep(0.21 + bass * 0.02, 0.195 + bass * 0.02, sunR);
      float stripes = step(0.28, fract((sunP.y + 0.22) * 18.0 - u_time * 0.8)) + step(0.03, sunP.y);
      vec3 sunCol = mix(u_secondaryColor, u_accentColor, clamp(sunP.y * 3.0 + 0.5, 0.0, 1.0));
      col = mix(sky, sunCol * (1.1 + trans * 0.3), sunMask * clamp(stripes, 0.0, 1.0));
      col += u_accentColor * exp(-abs(dy) * 10.0) * (0.5 + bass * 0.4);
    } else {
      float gz = 0.28 / (abs(dy) + 0.04);
      float gx = abs(fract(p.x * gz * 1.8) - 0.5);
      float gy = abs(fract(gz * 0.9 - u_time * (2.0 + bass * 0.9)) - 0.5);
      float line = smoothstep(0.07, 0.015, min(gx, gy));
      col = mix(u_bgColor, u_secondaryColor * 0.25, exp(-abs(dy) * 6.0));
      col += mix(u_accentColor, u_secondaryColor, clamp(abs(dy) * 2.5, 0.0, 1.0)) * line * (0.65 + bass * 0.5);
    }
  } else if (u_world < 12.5) {
    vec2 cell = floor(vec2(p.x * 8.0, p.y * 12.0));
    float tick = floor(u_time * (5.0 + bass * 4.0));
    float rnd = hash(cell + vec2(tick * 0.13, tick * 0.37));
    float block = step(0.76 - bass * 0.18, rnd);
    float scan = smoothstep(0.08, 0.0, abs(fract(p.y * 12.0) - 0.5));
    float vGrid = smoothstep(0.05, 0.0, abs(fract(p.x * 8.0) - 0.5));
    vec3 blockCol = rnd > 0.88 ? u_accentColor : u_secondaryColor;
    col = u_bgColor + blockCol * block * (0.45 + trans * 0.55);
    col += mix(u_accentColor, u_secondaryColor, 0.5) * max(scan, vGrid) * (0.28 + mid * 0.35);
    float tear = step(0.94, hash(vec2(floor(v_uv.y * 28.0), tick))) * (0.3 + high * 0.6);
    col += u_accentColor * tear;
  } else if (u_world < 13.5) {
    // Cyber Prism
    vec2 q = abs(p) - vec2(0.18 + bass * 0.05);
    float diamond = abs(q.x) + abs(q.y);
    float facet = 0.5 + 0.5 * sin(diamond * 22.0 - u_time * 3.4);
    float rim = exp(-abs(diamond - 0.22) * 18.0);
    col = mix(u_bgColor, mix(u_secondaryColor, u_accentColor, facet) * 0.55, facet * 0.65);
    col += mix(u_accentColor, vec3(1.0), 0.3) * rim * (0.55 + trans * 0.75);
  } else if (u_world < 14.5) {
    // Audio Nebula
    vec2 np = p * 2.5 + vec2(cos(u_time * 0.3), sin(u_time * 0.22));
    float nA = fbm(np);
    float nB = fbm(np * 1.9 - vec2(u_time * 0.35, -u_time * 0.2));
    float glow = pow(clamp(nA * nB * 2.2, 0.0, 1.0), 1.4);
    col = mix(u_bgColor, mix(u_secondaryColor, u_accentColor, nB), glow * (0.65 + mid * 0.55));
    col += u_accentColor * exp(-r * 3.5) * (0.25 + bass * 0.65);
  } else {
    // Minimal Grid
    vec2 gp = p * (6.0 + bass * 0.4) + vec2(u_time * 0.25, u_time * 0.15);
    float gx = smoothstep(0.06, 0.01, abs(fract(gp.x) - 0.5));
    float gy = smoothstep(0.06, 0.01, abs(fract(gp.y) - 0.5));
    float line = max(gx, gy);
    col = mix(u_bgColor, mix(u_secondaryColor, u_accentColor, v_uv.y), line * (0.28 + mid * 0.4));
    col += u_accentColor * exp(-r * 4.8) * (0.15 + trans * 0.45);
  }

  float vig = smoothstep(0.24, 0.82, length(p * vec2(1.05, 0.76)));
  col *= mix(1.0, u_isLight > 0.5 ? 0.86 : 0.28, vig);
  float grain = (hash(v_uv * 640.0 + fract(u_time) * 97.0) - 0.5) * 0.02;
  col = clamp(col + grain, 0.0, 1.0);
  gl_FragColor = vec4(col, 1.0);
}
`;

export function createBackgroundShaderEngine(
  width = 360,
  height = 640
): BackgroundShaderEngine {
  let curW = Math.max(1, Math.round(width));
  let curH = Math.max(1, Math.round(height));

  const canvas = document.createElement("canvas");
  canvas.width = curW;
  canvas.height = curH;

  const gl =
    canvas.getContext("webgl", {
      alpha: false,
      antialias: false,
      preserveDrawingBuffer: true,
    }) ||
    (canvas.getContext("experimental-webgl", {
      alpha: false,
      antialias: false,
      preserveDrawingBuffer: true,
    }) as WebGLRenderingContext | null);

  if (!gl) {
    const ctx2d = canvas.getContext("2d");
    const texture = PIXI.Texture.from(canvas);
    texture.source.scaleMode = "linear";
    return {
      canvas,
      texture,
      resize(nextW: number, nextH: number) {
        const w = Math.max(1, Math.round(nextW));
        const h = Math.max(1, Math.round(nextH));
        if (w === curW && h === curH) return;
        curW = w;
        curH = h;
        canvas.width = curW;
        canvas.height = curH;
        texture.source.resize(curW, curH);
        texture.source.update();
      },
      render(params: ShaderRenderParams) {
        if (!ctx2d) return;
        const g = ctx2d.createLinearGradient(0, 0, curW, curH);
        g.addColorStop(0, params.bgHex);
        g.addColorStop(0.5, params.accentHex);
        g.addColorStop(1, params.secHex);
        ctx2d.fillStyle = g;
        ctx2d.fillRect(0, 0, curW, curH);
        texture.source.update();
      },
      dispose() {
        texture.destroy(false);
      },
    };
  }

  const compileShader = (type: number, src: string): WebGLShader => {
    const shader = gl.createShader(type);
    if (!shader) {
      throw new Error("Failed to allocate WebGL shader.");
    }
    gl.shaderSource(shader, src);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.warn("Shader compile warning:", gl.getShaderInfoLog(shader));
    }
    return shader;
  };

  const vs = compileShader(gl.VERTEX_SHADER, VERT_SRC);
  const fs = compileShader(gl.FRAGMENT_SHADER, FRAG_SRC);
  const program = gl.createProgram();
  if (!program) {
    throw new Error("Failed to allocate WebGL program.");
  }
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.useProgram(program);

  const quadBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
    gl.STATIC_DRAW
  );

  const posLoc = gl.getAttribLocation(program, "a_pos");
  gl.enableVertexAttribArray(posLoc);
  gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

  const locs = {
    res: gl.getUniformLocation(program, "u_res"),
    time: gl.getUniformLocation(program, "u_time"),
    world: gl.getUniformLocation(program, "u_world"),
    bgColor: gl.getUniformLocation(program, "u_bgColor"),
    accentColor: gl.getUniformLocation(program, "u_accentColor"),
    secondaryColor: gl.getUniformLocation(program, "u_secondaryColor"),
    audio: gl.getUniformLocation(program, "u_audio"),
    isLight: gl.getUniformLocation(program, "u_isLight"),
  };

  const texture = PIXI.Texture.from(canvas);
  texture.source.scaleMode = "linear";
  gl.viewport(0, 0, curW, curH);
  gl.uniform2f(locs.res, curW, curH);

  let lastWorld = -1;
  let lastBg = "";
  let lastAccent = "";
  let lastSec = "";
  let lastLight = -1;
  let disposed = false;

  return {
    canvas,
    texture,
    resize(nextW: number, nextH: number) {
      if (disposed) return;
      const w = Math.max(1, Math.round(nextW));
      const h = Math.max(1, Math.round(nextH));
      if (w === curW && h === curH) return;
      curW = w;
      curH = h;
      canvas.width = curW;
      canvas.height = curH;
      gl.viewport(0, 0, curW, curH);
      gl.uniform2f(locs.res, curW, curH);
      texture.source.resize(curW, curH);
      texture.source.update();
    },
    render(params: ShaderRenderParams) {
      if (disposed) return;
      gl.uniform1f(locs.time, params.time);
      if (params.worldIndex !== lastWorld) {
        lastWorld = params.worldIndex;
        gl.uniform1f(locs.world, params.worldIndex);
      }
      if (params.bgHex !== lastBg) {
        lastBg = params.bgHex;
        gl.uniform3fv(locs.bgColor, params.bgVec);
      }
      if (params.accentHex !== lastAccent) {
        lastAccent = params.accentHex;
        gl.uniform3fv(locs.accentColor, params.accentVec);
      }
      if (params.secHex !== lastSec) {
        lastSec = params.secHex;
        gl.uniform3fv(locs.secondaryColor, params.secVec);
      }
      gl.uniform4f(
        locs.audio,
        params.bass,
        params.mid,
        params.high,
        params.transient
      );
      const isLightF = params.isLight ? 1.0 : 0.0;
      if (isLightF !== lastLight) {
        lastLight = isLightF;
        gl.uniform1f(locs.isLight, isLightF);
      }
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      texture.source.update();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      gl.deleteBuffer(quadBuf);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      gl.deleteProgram(program);
      texture.destroy(false);
    },
  };
}
