import { clamp, lerp } from "@studio/core/math";
import type {
  CameraRigType,
  KineticHeadlineObj,
  KineticStyle,
  LayerAnimationPreset,
  SceneMarker,
  SublineGroupObj,
  TransitionType,
} from "@studio/types";

export interface LayerAnimTransform {
  dx: number;
  dy: number;
  scaleX: number;
  scaleY: number;
  rotation: number;
  alpha: number;
}

export interface CameraRigTransform {
  dx: number;
  dy: number;
  scale: number;
  rotation: number;
  shakeAmp: number;
}

export interface TransitionTransform {
  dx: number;
  dy: number;
  scale: number;
  rotation: number;
  alpha: number;
  maskKind: "none" | "circle" | "diamond";
  maskProgress: number;
  flashAlpha: number;
  portalBlur: number;
}

function easeOutCubic(u: number): number {
  const x = clamp(u, 0, 1);
  return 1 - (1 - x) ** 3;
}

function easeOutExpo(u: number): number {
  const x = clamp(u, 0, 1);
  return x >= 1 ? 1 : 1 - Math.pow(2, -10 * x);
}

function easeInOutSine(u: number): number {
  const x = clamp(u, 0, 1);
  return -(Math.cos(Math.PI * x) - 1) / 2;
}

function easeOutBack(u: number, overshoot = 1.6): number {
  const x = clamp(u, 0, 1);
  const c1 = overshoot;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

function easeOutElastic(u: number): number {
  const x = clamp(u, 0, 1);
  if (x === 0 || x === 1) return x;
  const c4 = (2 * Math.PI) / 3;
  return Math.pow(2, -10 * x) * Math.sin((x * 10 - 0.75) * c4) + 1;
}

function easeOutBounce(u: number): number {
  let x = clamp(u, 0, 1);
  const n1 = 7.5625;
  const d1 = 2.75;
  if (x < 1 / d1) {
    return n1 * x * x;
  }
  if (x < 2 / d1) {
    x -= 1.5 / d1;
    return n1 * x * x + 0.75;
  }
  if (x < 2.5 / d1) {
    x -= 2.25 / d1;
    return n1 * x * x + 0.9375;
  }
  x -= 2.625 / d1;
  return n1 * x * x + 0.984375;
}

export function evaluateLayerAnimationState(
  preset: LayerAnimationPreset | string | undefined,
  dt: number,
  duration: number,
  speed = 1.0,
  intensity = 1.0
): LayerAnimTransform {
  const safeDt = Math.max(0, dt);
  const safeDur = Math.max(0.25, duration);
  const spd = clamp(Number.isFinite(speed) ? speed : 1, 0.2, 3.0);
  const k = clamp(Number.isFinite(intensity) ? intensity : 1, 0, 2.0);
  const entryDur = Math.min(0.55 / spd, safeDur * 0.45);
  const u = clamp(safeDt / Math.max(0.08, entryDur), 0, 1);

  switch (preset) {
    case "fade-in":
      return {
        dx: 0,
        dy: 0,
        scaleX: 1,
        scaleY: 1,
        rotation: 0,
        alpha: easeOutCubic(u),
      };
    case "pop": {
      const s = lerp(0.2, 1, easeOutElastic(u));
      const mix = lerp(1, s, clamp(k, 0.2, 1.5));
      return {
        dx: 0,
        dy: 0,
        scaleX: mix,
        scaleY: mix,
        rotation: 0,
        alpha: clamp(u * 2.4, 0, 1),
      };
    }
    case "slide-up":
      return {
        dx: 0,
        dy: (1 - easeOutCubic(u)) * 130 * k,
        scaleX: 1,
        scaleY: 1,
        rotation: 0,
        alpha: clamp(u * 1.8, 0, 1),
      };
    case "slide-down":
      return {
        dx: 0,
        dy: -(1 - easeOutCubic(u)) * 130 * k,
        scaleX: 1,
        scaleY: 1,
        rotation: 0,
        alpha: clamp(u * 1.8, 0, 1),
      };
    case "slide-left":
      return {
        dx: (1 - easeOutCubic(u)) * 170 * k,
        dy: 0,
        scaleX: 1,
        scaleY: 1,
        rotation: 0,
        alpha: clamp(u * 1.8, 0, 1),
      };
    case "slide-right":
      return {
        dx: -(1 - easeOutCubic(u)) * 170 * k,
        dy: 0,
        scaleX: 1,
        scaleY: 1,
        rotation: 0,
        alpha: clamp(u * 1.8, 0, 1),
      };
    case "zoom-in": {
      const p = clamp(safeDt / safeDur, 0, 1);
      const s = lerp(0.84, 1.0 + 0.14 * k, easeInOutSine(p));
      return {
        dx: 0,
        dy: 0,
        scaleX: s,
        scaleY: s,
        rotation: 0,
        alpha: clamp(u * 2.2, 0, 1),
      };
    }
    case "float":
      return {
        dx: Math.cos(safeDt * 1.3 * spd) * 8 * k,
        dy: Math.sin(safeDt * 2.3 * spd) * 16 * k,
        scaleX: 1,
        scaleY: 1,
        rotation: Math.sin(safeDt * 1.4 * spd) * 0.032 * k,
        alpha: 1,
      };
    case "pulse": {
      const s = 1 + Math.sin(safeDt * 4.2 * spd) * 0.065 * k;
      return {
        dx: 0,
        dy: 0,
        scaleX: s,
        scaleY: s,
        rotation: 0,
        alpha: 1,
      };
    }
    case "spin":
      return {
        dx: 0,
        dy: 0,
        scaleX: 1,
        scaleY: 1,
        rotation: safeDt * 1.15 * spd * k,
        alpha: 1,
      };
    case "swing":
      return {
        dx: 0,
        dy: 0,
        scaleX: 1,
        scaleY: 1,
        rotation: Math.sin(safeDt * 2.8 * spd) * 0.16 * k,
        alpha: 1,
      };
    case "bounce":
      return {
        dx: 0,
        dy: -Math.abs(Math.sin(safeDt * 3.8 * spd)) * 28 * k,
        scaleX: 1,
        scaleY: 1,
        rotation: 0,
        alpha: 1,
      };
    case "glitch": {
      const tick = Math.floor(safeDt * 14 * spd);
      const burst = tick % 9 === 0 || tick % 13 === 0;
      return {
        dx: burst ? ((tick % 3) - 1) * 20 * k : 0,
        dy: burst ? (((tick >> 1) % 3) - 1) * 9 * k : 0,
        scaleX: burst ? 1 + 0.03 * k : 1,
        scaleY: 1,
        rotation: burst ? ((tick % 2 === 0 ? 1 : -1) * 0.025 * k) : 0,
        alpha: burst && tick % 5 === 0 ? 0.82 : 1,
      };
    }
    default:
      return {
        dx: 0,
        dy: 0,
        scaleX: 1,
        scaleY: 1,
        rotation: 0,
        alpha: 1,
      };
  }
}

export function evaluateSceneCameraRig(
  camera: CameraRigType | string,
  dt: number,
  duration: number
): CameraRigTransform {
  const safeDt = Math.max(0, dt);
  const safeDur = Math.max(0.25, duration);
  const p = clamp(safeDt / safeDur, 0, 1);

  switch (camera) {
    case "none":
      return { dx: 0, dy: 0, scale: 1, rotation: 0, shakeAmp: 0 };
    case "shake-impact": {
      const u1 = clamp(safeDt / 0.55, 0, 1);
      let shakeAmp = (1 - easeOutCubic(u1)) * 34;
      if (safeDur > 1.2 && safeDt > 0.85) {
        const u2 = clamp((safeDt - 0.85) / 0.4, 0, 1);
        shakeAmp = Math.max(shakeAmp, (1 - easeOutCubic(u2)) * 22);
      }
      return { dx: 0, dy: 0, scale: 1, rotation: 0, shakeAmp };
    }
    case "float-orbit":
      return {
        dx: Math.sin(safeDt * 1.4) * 10,
        dy: Math.cos(safeDt * 1.9) * 8,
        scale: lerp(0.97, 1.04, easeInOutSine(p)),
        rotation: lerp(-0.02, 0.015, easeInOutSine(p)),
        shakeAmp: 0,
      };
    case "rush-zoom": {
      const u = clamp(safeDt / Math.max(0.4, safeDur - 0.15), 0, 1);
      return {
        dx: 0,
        dy: 0,
        scale: lerp(1.0, 1.09, easeInOutSine(u)),
        rotation: 0,
        shakeAmp: (1 - easeOutCubic(clamp(safeDt / 0.45, 0, 1))) * 18,
      };
    }
    case "punch-hold": {
      const u = clamp(safeDt / 0.52, 0, 1);
      return {
        dx: 0,
        dy: 0,
        scale: lerp(1.16, 1.0, easeOutBack(u, 1.4)),
        rotation: 0,
        shakeAmp: (1 - easeOutCubic(u)) * 24,
      };
    }
    case "dutch-swing":
      return {
        dx: 0,
        dy: 0,
        scale: 1.05,
        rotation: lerp(-0.055, 0.055, easeInOutSine(p)),
        shakeAmp: 0,
      };
    case "pulse-bounce": {
      const u = clamp(safeDt / 0.45, 0, 1);
      const b = easeOutBounce(u);
      return {
        dx: 0,
        dy: lerp(-18, 0, b),
        scale: lerp(1.08, 1.0, b),
        rotation: 0,
        shakeAmp: 0,
      };
    }
    case "slow-drift":
      return {
        dx: 0,
        dy: lerp(8, -8, p),
        scale: lerp(1.0, 1.07, p),
        rotation: 0,
        shakeAmp: 0,
      };
    case "pendulum": {
      const wave = Math.sin(p * Math.PI);
      return {
        dx: lerp(-24, 24, (1 - Math.cos(p * Math.PI * 2)) * 0.5),
        dy: 0,
        scale: 1.06,
        rotation: -0.04 + 0.08 * wave,
        shakeAmp: 0,
      };
    }
    case "zoom-out-reveal": {
      const u = clamp(safeDt / Math.max(0.5, safeDur * 0.72), 0, 1);
      return {
        dx: 0,
        dy: 0,
        scale: lerp(1.26, 1.0, easeOutCubic(u)),
        rotation: 0,
        shakeAmp: (1 - easeOutCubic(u)) * 10,
      };
    }
    case "handheld":
      return {
        dx: Math.sin(safeDt * 2.6) * 11,
        dy: Math.cos(safeDt * 3.1) * 9,
        scale: 1.04 + Math.sin(safeDt * 1.8) * 0.015,
        rotation: Math.sin(safeDt * 2.1) * 0.015,
        shakeAmp: 0,
      };
    case "snap-tilt": {
      const u = clamp(safeDt / 0.48, 0, 1);
      return {
        dx: 0,
        dy: 0,
        scale: lerp(1.12, 1.0, easeOutBack(u, 1.7)),
        rotation: lerp(0.09, 0, easeOutBack(u, 1.7)),
        shakeAmp: (1 - easeOutCubic(u)) * 16,
      };
    }
    case "breathing":
      return {
        dx: 0,
        dy: Math.sin(safeDt * 1.9) * 6,
        scale: 1.025 + Math.sin(safeDt * 2.1) * 0.025,
        rotation: Math.sin(safeDt * 1.2) * 0.008,
        shakeAmp: 0,
      };
    case "snap-zoom": {
      const u = clamp(safeDt / 0.34, 0, 1);
      return {
        dx: 0,
        dy: 0,
        scale: lerp(1.24, 1.0, easeOutExpo(u)),
        rotation: 0,
        shakeAmp: (1 - easeOutCubic(u)) * 14,
      };
    }
    default:
      return { dx: 0, dy: 0, scale: 1, rotation: 0, shakeAmp: 0 };
  }
}

export function evaluateSceneTransitionState(
  transition: TransitionType | string,
  dt: number,
  duration: number,
  overlapAlpha: number,
  stageWidth: number,
  stageHeight: number,
  isFirstScene: boolean
): TransitionTransform {
  const baseAlpha = clamp(overlapAlpha, 0, 1);
  if (isFirstScene && transition === "auto-fade") {
    return {
      dx: 0,
      dy: 0,
      scale: 1,
      rotation: 0,
      alpha: baseAlpha,
      maskKind: "none",
      maskProgress: 1,
      flashAlpha: 0,
      portalBlur: 0,
    };
  }

  const safeDt = Math.max(0, dt);
  const safeDur = Math.max(0.25, duration);

  switch (transition) {
    case "auto-fade":
    case "none":
    case "slam-cut":
      return {
        dx: 0,
        dy: 0,
        scale: 1,
        rotation: 0,
        alpha: baseAlpha,
        maskKind: "none",
        maskProgress: 1,
        flashAlpha: 0,
        portalBlur: 0,
      };
    case "cross-dissolve": {
      const fadeDur = Math.min(0.45, safeDur * 0.35);
      const u = clamp(safeDt / fadeDur, 0, 1);
      return {
        dx: 0,
        dy: 0,
        scale: 1,
        rotation: 0,
        alpha: Math.min(baseAlpha, easeInOutSine(u)),
        maskKind: "none",
        maskProgress: 1,
        flashAlpha: 0,
        portalBlur: 0,
      };
    }
    case "impact-zoom": {
      const u = clamp(safeDt / 0.4, 0, 1);
      return {
        dx: 0,
        dy: 0,
        scale: lerp(1.42, 1.0, easeOutExpo(u)),
        rotation: 0,
        alpha: baseAlpha,
        maskKind: "none",
        maskProgress: 1,
        flashAlpha: 0,
        portalBlur: 0,
      };
    }
    case "portal-x1000": {
      const portalDur = Math.min(0.65, safeDur * 0.35);
      const u = clamp(safeDt / portalDur, 0, 1);
      const easeS = easeOutExpo(u);
      return {
        dx: 0,
        dy: 0,
        scale: lerp(0.08, 1.0, easeS),
        rotation: 0,
        alpha: baseAlpha,
        maskKind: u < 0.96 ? "circle" : "none",
        maskProgress: easeOutCubic(u),
        flashAlpha: u < 0.5 ? (1 - u * 2) * 0.24 : 0,
        portalBlur: u < 0.5 ? (1 - u * 2) * 6 : 0,
      };
    }
    case "whip-slide": {
      const u = clamp(safeDt / 0.38, 0, 1);
      return {
        dx: lerp(stageWidth * 0.95, 0, easeOutExpo(u)),
        dy: 0,
        scale: 1,
        rotation: 0,
        alpha: baseAlpha,
        maskKind: "none",
        maskProgress: 1,
        flashAlpha: 0,
        portalBlur: 0,
      };
    }
    case "whip-vertical": {
      const u = clamp(safeDt / 0.4, 0, 1);
      return {
        dx: 0,
        dy: lerp(stageHeight * 0.9, 0, easeOutExpo(u)),
        scale: 1,
        rotation: 0,
        alpha: baseAlpha,
        maskKind: "none",
        maskProgress: 1,
        flashAlpha: 0,
        portalBlur: 0,
      };
    }
    case "flash-cut": {
      const u = clamp(safeDt / 0.24, 0, 1);
      return {
        dx: 0,
        dy: 0,
        scale: 1,
        rotation: 0,
        alpha: baseAlpha,
        maskKind: "none",
        maskProgress: 1,
        flashAlpha: (1 - u) * 0.42,
        portalBlur: 0,
      };
    }
    case "spin-zoom": {
      const u = clamp(safeDt / 0.4, 0, 1);
      const e = easeOutExpo(u);
      return {
        dx: 0,
        dy: 0,
        scale: lerp(0.45, 1.0, e),
        rotation: lerp(-0.28, 0, e),
        alpha: baseAlpha,
        maskKind: "none",
        maskProgress: 1,
        flashAlpha: 0,
        portalBlur: 0,
      };
    }
    case "iris-reveal": {
      const wipeDur = Math.min(0.5, safeDur * 0.4);
      const u = clamp(safeDt / wipeDur, 0, 1);
      return {
        dx: 0,
        dy: 0,
        scale: 1,
        rotation: 0,
        alpha: baseAlpha,
        maskKind: u < 0.97 ? "circle" : "none",
        maskProgress: easeOutCubic(u),
        flashAlpha: 0,
        portalBlur: 0,
      };
    }
    case "diamond-wipe": {
      const wipeDur = Math.min(0.5, safeDur * 0.4);
      const u = clamp(safeDt / wipeDur, 0, 1);
      return {
        dx: 0,
        dy: 0,
        scale: 1,
        rotation: 0,
        alpha: baseAlpha,
        maskKind: u < 0.97 ? "diamond" : "none",
        maskProgress: easeOutCubic(u),
        flashAlpha: 0,
        portalBlur: 0,
      };
    }
    case "zoom-blur-out": {
      const u = clamp(safeDt / 0.42, 0, 1);
      return {
        dx: 0,
        dy: 0,
        scale: lerp(1.48, 1.0, easeOutExpo(u)),
        rotation: 0,
        alpha: Math.min(baseAlpha, clamp(u * 1.6, 0, 1)),
        maskKind: "none",
        maskProgress: 1,
        flashAlpha: 0,
        portalBlur: u < 0.5 ? (1 - u * 2) * 5 : 0,
      };
    }
    case "glitch-cut": {
      const u = clamp(safeDt / 0.24, 0, 1);
      const step = Math.floor(u * 4) / 4;
      return {
        dx: u < 1 ? lerp(-72, 0, step) : 0,
        dy: 0,
        scale: 1,
        rotation: 0,
        alpha: baseAlpha,
        maskKind: "none",
        maskProgress: 1,
        flashAlpha: u < 0.4 ? 0.25 : 0,
        portalBlur: 0,
      };
    }
    default:
      return {
        dx: 0,
        dy: 0,
        scale: 1,
        rotation: 0,
        alpha: baseAlpha,
        maskKind: "none",
        maskProgress: 1,
        flashAlpha: 0,
        portalBlur: 0,
      };
  }
}

export function evaluateHeadlineKineticAtTime(
  marker: SceneMarker,
  headlineObj: KineticHeadlineObj,
  sublineObj: SublineGroupObj,
  dt: number
): void {
  const txt = marker.layers.text;
  const step = txt.splitMode === "chars" ? 0.028 : 0.1;
  const style: KineticStyle | string = txt.kineticStyle || "slam";
  const safeDt = Math.max(0, dt);

  headlineObj.units.forEach((u, uIdx) => {
    const delay = style === "none" ? 0 : 0.015 + uIdx * step;
    const local = Math.max(0, safeDt - delay);

    if (style === "none") {
      u.node.position.set(u.baseX, u.baseY);
      u.node.scale.set(1);
      u.node.rotation = 0;
      u.node.alpha = 1;
      return;
    }

    switch (style) {
      case "mask-reveal": {
        const p = clamp(local / 0.42, 0, 1);
        u.node.position.set(u.baseX, u.baseY + (1 - easeOutExpo(p)) * 120);
        u.node.scale.set(1);
        u.node.rotation = 0;
        u.node.alpha = clamp(p * 3, 0, 1);
        break;
      }
      case "elastic-pop": {
        const p = clamp(local / 0.52, 0, 1);
        const s = easeOutElastic(p);
        u.node.position.set(u.baseX, u.baseY);
        u.node.scale.set(s);
        u.node.rotation =
          (1 - easeOutCubic(clamp(local / 0.32, 0, 1))) *
          (uIdx % 2 === 0 ? -0.14 : 0.14);
        u.node.alpha = clamp(p * 3.5, 0, 1);
        break;
      }
      case "glitch-snap": {
        const p = clamp(local / 0.22, 0, 1);
        const stp = Math.floor(p * 4) / 4;
        const offX = uIdx % 2 === 0 ? -90 : 90;
        u.node.position.set(u.baseX + (1 - stp) * offX, u.baseY);
        u.node.scale.set(1);
        u.node.rotation = 0;
        u.node.alpha = local > 0 ? 1 : 0;
        break;
      }
      case "drop-bounce": {
        const p = clamp(local / 0.48, 0, 1);
        u.node.position.set(u.baseX, u.baseY - (1 - easeOutBounce(p)) * 180);
        u.node.scale.set(1);
        u.node.rotation = 0;
        u.node.alpha = clamp(p * 3, 0, 1);
        break;
      }
      case "fade-up": {
        const p = clamp(local / 0.45, 0, 1);
        u.node.position.set(u.baseX, u.baseY + (1 - easeOutCubic(p)) * 56);
        u.node.scale.set(1);
        u.node.rotation = 0;
        u.node.alpha = easeOutCubic(p);
        break;
      }
      case "scale-fade": {
        const p = clamp(local / 0.46, 0, 1);
        const s = lerp(0.58, 1, easeOutCubic(p));
        u.node.position.set(u.baseX, u.baseY);
        u.node.scale.set(s);
        u.node.rotation = 0;
        u.node.alpha = easeOutCubic(p);
        break;
      }
      case "blur-in": {
        const p = clamp(local / 0.44, 0, 1);
        const s = lerp(1.38, 1, easeOutExpo(p));
        u.node.position.set(u.baseX, u.baseY - (1 - easeOutCubic(p)) * 18);
        u.node.scale.set(s);
        u.node.rotation = 0;
        u.node.alpha = easeOutCubic(p);
        break;
      }
      case "wave-rise": {
        const p = clamp(local / 0.52, 0, 1);
        const dir = uIdx % 2 === 0 ? 1 : -1;
        const e = easeOutElastic(p);
        u.node.position.set(u.baseX, u.baseY + (1 - e) * 90 * dir);
        u.node.scale.set(1);
        u.node.rotation = (1 - e) * 0.12 * dir;
        u.node.alpha = clamp(p * 3, 0, 1);
        break;
      }
      case "type-slide": {
        const p = clamp(local / 0.34, 0, 1);
        u.node.position.set(u.baseX - (1 - easeOutExpo(p)) * 110, u.baseY);
        u.node.scale.set(1);
        u.node.rotation = 0;
        u.node.alpha = clamp(p * 3, 0, 1);
        break;
      }
      default: {
        // slam
        const p = clamp(local / 0.3, 0, 1);
        const s = lerp(2.4, 1.0, easeOutBack(p, 1.6));
        u.node.position.set(u.baseX, u.baseY - (1 - easeOutCubic(p)) * 22);
        u.node.scale.set(s);
        u.node.rotation = 0;
        u.node.alpha = clamp(p * 2.8, 0, 1);
        break;
      }
    }
  });

  sublineObj.nodes.forEach((row, rIdx) => {
    const baseY = (row as PIXIContainerWithBaseY).__baseY ?? row.y;
    (row as PIXIContainerWithBaseY).__baseY = baseY;
    if (style === "none") {
      row.y = baseY;
      row.alpha = 1;
      row.scale.set(1);
      return;
    }
    const local = Math.max(0, safeDt - (0.18 + rIdx * 0.11));
    const p = clamp(local / 0.36, 0, 1);
    row.y = baseY + (1 - easeOutCubic(p)) * 42;
    row.alpha = easeOutCubic(p);
    row.scale.set(lerp(0.86, 1.0, easeOutBack(p, 1.5)));
  });
}

interface PIXIContainerWithBaseY {
  y: number;
  __baseY?: number;
}
