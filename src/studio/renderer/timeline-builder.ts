import type * as PIXI from "pixi.js";
import gsap from "gsap";
import { ExpoScaleEase } from "gsap/EasePack";
import type {
  CameraState,
  KineticUnit,
  SceneMarker,
  SceneRenderInstance,
} from "@studio/types";

let pluginsRegistered = false;

export function registerGsapPlugins(): void {
  if (pluginsRegistered) return;
  gsap.registerPlugin(ExpoScaleEase);
  pluginsRegistered = true;
}

function applyMaskWipeTransition(
  tl: gsap.core.Timeline,
  sceneContainer: SceneRenderInstance["container"],
  portalMask: SceneRenderInstance["portalMask"],
  prevContainer: SceneRenderInstance["container"],
  start: number,
  dur: number,
  drawMask: (progress: number) => void
): void {
  const proxy = { u: 0 };
  tl.set(sceneContainer, { visible: true, alpha: 1 }, start);
  tl.set(prevContainer, { visible: false, alpha: 0 }, start + dur);
  tl.fromTo(
    proxy,
    { u: 0 },
    {
      u: 1,
      duration: dur,
      ease: "power3.out",
      immediateRender: false,
      onUpdate: () => {
        if (sceneContainer.visible && proxy.u > 0.01 && proxy.u < 0.98) {
          drawMask(proxy.u);
          portalMask.visible = true;
          sceneContainer.mask = portalMask;
        } else {
          sceneContainer.mask = null;
          portalMask.visible = false;
        }
      },
    },
    start
  );
}

function applySceneTransition(
  tl: gsap.core.Timeline,
  inst: SceneRenderInstance,
  prevInst: SceneRenderInstance | null,
  camState: CameraState,
  W: number,
  H: number
): void {
  const CX = W * 0.5;
  const CY = H * 0.5;
  const { container: sceneContainer, portalMask, marker } = inst;
  const st = marker.startTime;
  const dur = marker.duration;
  const trans = marker.transition;

  tl.set(
    sceneContainer,
    { visible: false, alpha: 0, x: CX, y: CY, rotation: 0 },
    0
  );
  tl.set(sceneContainer.scale, { x: 1, y: 1 }, 0);
  sceneContainer.mask = null;
  portalMask.visible = false;

  if (!prevInst) {
    tl.set(sceneContainer, { visible: true, alpha: 1 }, st);
    return;
  }

  if (trans === "portal-x1000") {
    const portalDur = Math.min(0.75, dur * 0.35);
    const portalStart = Math.max(0, st - portalDur * 0.55);
    const portalProxy = { u: 0 };

    tl.set(sceneContainer, { visible: true, alpha: 1 }, portalStart);
    const expoOutEase = ExpoScaleEase.config(1, 1000);
    const expoInEase = ExpoScaleEase.config(0.012, 1);

    tl.fromTo(
      prevInst.container.scale,
      { x: 1, y: 1 },
      {
        x: 1000,
        y: 1000,
        duration: portalDur,
        ease: expoOutEase,
        immediateRender: false,
      },
      portalStart
    );
    tl.fromTo(
      prevInst.container,
      { alpha: 1 },
      {
        alpha: 0,
        duration: portalDur * 0.65,
        ease: "power2.in",
        immediateRender: false,
      },
      portalStart + portalDur * 0.25
    );
    tl.set(prevInst.container, { visible: false }, portalStart + portalDur);

    tl.fromTo(
      sceneContainer.scale,
      { x: 0.012, y: 0.012 },
      {
        x: 1,
        y: 1,
        duration: portalDur,
        ease: expoInEase,
        immediateRender: false,
      },
      portalStart
    );
    tl.fromTo(
      portalProxy,
      { u: 0 },
      {
        u: 1,
        duration: portalDur,
        ease: "power2.out",
        immediateRender: false,
        onUpdate: () => {
          if (sceneContainer.visible && portalProxy.u > 0.01 && portalProxy.u < 0.98) {
            const rad = Math.max(
              24,
              Math.hypot(CX, CY) * 1.25 * portalProxy.u ** 1.1
            );
            portalMask.clear();
            portalMask.circle(CX, CY, rad).fill({ color: 0xffffff, alpha: 1 });
            portalMask.visible = true;
            sceneContainer.mask = portalMask;
          } else {
            sceneContainer.mask = null;
            portalMask.visible = false;
          }
        },
      },
      portalStart
    );
    tl.fromTo(
      camState,
      { portalBlur: 0, flashAlpha: 0 },
      {
        portalBlur: 8,
        flashAlpha: 0.26,
        duration: portalDur * 0.5,
        yoyo: true,
        repeat: 1,
        ease: "power2.inOut",
        immediateRender: false,
      },
      portalStart
    );
    return;
  }

  if (trans === "impact-zoom") {
    tl.set(sceneContainer, { visible: true, alpha: 1 }, st);
    tl.fromTo(
      prevInst.container.scale,
      { x: 1, y: 1 },
      {
        x: 2.2,
        y: 2.2,
        duration: 0.26,
        ease: "power3.in",
        immediateRender: false,
      },
      Math.max(0, st - 0.24)
    );
    tl.to(
      prevInst.container,
      { alpha: 0, duration: 0.18, immediateRender: false },
      Math.max(0, st - 0.18)
    );
    tl.set(prevInst.container, { visible: false }, st + 0.01);
    tl.fromTo(
      sceneContainer.scale,
      { x: 1.45, y: 1.45 },
      {
        x: 1,
        y: 1,
        duration: 0.42,
        ease: "expo.out",
        immediateRender: false,
      },
      st
    );
    return;
  }

  if (trans === "whip-slide") {
    tl.set(sceneContainer, { visible: true, alpha: 1 }, st);
    tl.fromTo(
      prevInst.container,
      { x: CX },
      {
        x: -CX - 40,
        duration: 0.28,
        ease: "power3.in",
        immediateRender: false,
      },
      Math.max(0, st - 0.26)
    );
    tl.set(prevInst.container, { visible: false }, st + 0.02);
    tl.fromTo(
      sceneContainer,
      { x: W + CX + 40 },
      {
        x: CX,
        duration: 0.42,
        ease: "expo.out",
        immediateRender: false,
      },
      st
    );
    return;
  }

  if (trans === "whip-vertical") {
    tl.set(sceneContainer, { visible: true, alpha: 1 }, st);
    tl.fromTo(
      prevInst.container,
      { y: CY },
      {
        y: -CY - 60,
        duration: 0.28,
        ease: "power3.in",
        immediateRender: false,
      },
      Math.max(0, st - 0.26)
    );
    tl.set(prevInst.container, { visible: false }, st + 0.02);
    tl.fromTo(
      sceneContainer,
      { y: H + CY + 60 },
      {
        y: CY,
        duration: 0.44,
        ease: "expo.out",
        immediateRender: false,
      },
      st
    );
    return;
  }

  if (trans === "flash-cut") {
    tl.set(prevInst.container, { visible: false, alpha: 0 }, st);
    tl.set(sceneContainer, { visible: true, alpha: 1 }, st);
    tl.fromTo(
      camState,
      { flashAlpha: 0 },
      {
        flashAlpha: 0.42,
        duration: 0.14,
        yoyo: true,
        repeat: 1,
        ease: "power2.out",
        immediateRender: false,
      },
      Math.max(0, st - 0.12)
    );
    return;
  }

  if (trans === "spin-zoom") {
    tl.set(sceneContainer, { visible: true, alpha: 1 }, st);
    tl.fromTo(
      prevInst.container,
      { rotation: 0, alpha: 1 },
      {
        rotation: 0.35,
        alpha: 0,
        duration: 0.24,
        ease: "power2.in",
        immediateRender: false,
      },
      Math.max(0, st - 0.22)
    );
    tl.fromTo(
      prevInst.container.scale,
      { x: 1, y: 1 },
      {
        x: 1.8,
        y: 1.8,
        duration: 0.24,
        ease: "power2.in",
        immediateRender: false,
      },
      Math.max(0, st - 0.22)
    );
    tl.set(prevInst.container, { visible: false }, st + 0.02);
    tl.fromTo(
      sceneContainer,
      { rotation: -0.28 },
      {
        rotation: 0,
        duration: 0.42,
        ease: "expo.out",
        immediateRender: false,
      },
      st
    );
    tl.fromTo(
      sceneContainer.scale,
      { x: 0.45, y: 0.45 },
      {
        x: 1,
        y: 1,
        duration: 0.42,
        ease: "expo.out",
        immediateRender: false,
      },
      st
    );
    return;
  }

  if (trans === "iris-reveal") {
    const start = Math.max(0, st - 0.16);
    const wipeDur = Math.min(0.55, dur * 0.4);
    applyMaskWipeTransition(
      tl,
      sceneContainer,
      portalMask,
      prevInst.container,
      start,
      wipeDur,
      (u: number) => {
        const rad = Math.max(18, Math.hypot(CX, CY) * 1.18 * u);
        portalMask.clear();
        portalMask.circle(CX, CY, rad).fill({ color: 0xffffff, alpha: 1 });
      }
    );
    return;
  }

  if (trans === "diamond-wipe") {
    const start = Math.max(0, st - 0.16);
    const wipeDur = Math.min(0.55, dur * 0.4);
    applyMaskWipeTransition(
      tl,
      sceneContainer,
      portalMask,
      prevInst.container,
      start,
      wipeDur,
      (u: number) => {
        const s = Math.max(24, Math.hypot(CX, CY) * 1.45 * u);
        portalMask.clear();
        portalMask
          .poly([CX, CY - s, CX + s, CY, CX, CY + s, CX - s, CY])
          .closePath()
          .fill({ color: 0xffffff, alpha: 1 });
      }
    );
    return;
  }

  if (trans === "cross-dissolve") {
    const fadeDur = Math.min(0.6, dur * 0.4);
    const fadeStart = Math.max(0, st - fadeDur * 0.5);
    tl.set(sceneContainer, { visible: true, alpha: 0 }, fadeStart);
    tl.fromTo(
      prevInst.container,
      { alpha: 1 },
      {
        alpha: 0,
        duration: fadeDur,
        ease: "power1.inOut",
        immediateRender: false,
      },
      fadeStart
    );
    tl.set(prevInst.container, { visible: false }, fadeStart + fadeDur);
    tl.fromTo(
      sceneContainer,
      { alpha: 0 },
      {
        alpha: 1,
        duration: fadeDur,
        ease: "power1.inOut",
        immediateRender: false,
      },
      fadeStart
    );
    return;
  }

  if (trans === "zoom-blur-out") {
    tl.set(sceneContainer, { visible: true, alpha: 0 }, st);
    tl.fromTo(
      prevInst.container.scale,
      { x: 1, y: 1 },
      {
        x: 0.45,
        y: 0.45,
        duration: 0.28,
        ease: "power3.in",
        immediateRender: false,
      },
      Math.max(0, st - 0.24)
    );
    tl.fromTo(
      prevInst.container,
      { alpha: 1 },
      { alpha: 0, duration: 0.22, immediateRender: false },
      Math.max(0, st - 0.2)
    );
    tl.set(prevInst.container, { visible: false }, st + 0.02);
    tl.fromTo(
      sceneContainer.scale,
      { x: 1.5, y: 1.5 },
      { x: 1, y: 1, duration: 0.44, ease: "expo.out", immediateRender: false },
      st
    );
    tl.fromTo(
      sceneContainer,
      { alpha: 0 },
      {
        alpha: 1,
        duration: 0.28,
        ease: "power2.out",
        immediateRender: false,
      },
      st
    );
    tl.fromTo(
      camState,
      { portalBlur: 0 },
      {
        portalBlur: 6,
        duration: 0.2,
        yoyo: true,
        repeat: 1,
        ease: "power2.inOut",
        immediateRender: false,
      },
      Math.max(0, st - 0.16)
    );
    return;
  }

  if (trans === "glitch-cut") {
    tl.set(prevInst.container, { visible: false, alpha: 0 }, st);
    tl.set(sceneContainer, { visible: true, alpha: 1, x: CX - 75 }, st);
    tl.fromTo(
      sceneContainer,
      { x: CX - 75 },
      { x: CX, duration: 0.24, ease: "steps(4)", immediateRender: false },
      st
    );
    tl.fromTo(
      camState,
      { flashAlpha: 0 },
      {
        flashAlpha: 0.28,
        duration: 0.08,
        yoyo: true,
        repeat: 1,
        ease: "none",
        immediateRender: false,
      },
      st
    );
    return;
  }

  tl.set(prevInst.container, { visible: false, alpha: 0 }, st);
  tl.set(sceneContainer, { visible: true, alpha: 1 }, st);
}

function applyCameraRig(
  tl: gsap.core.Timeline,
  camState: CameraState,
  marker: SceneMarker,
  CX: number,
  CY: number
): void {
  const st = marker.startTime;
  const dur = marker.duration;

  switch (marker.camera) {
    case "shake-impact":
      tl.fromTo(
        camState,
        { shakeAmp: 38 },
        {
          shakeAmp: 0,
          duration: 0.55,
          ease: "power3.out",
          immediateRender: false,
        },
        st
      );
      if (dur > 1.2) {
        tl.fromTo(
          camState,
          { shakeAmp: 24 },
          {
            shakeAmp: 0,
            duration: 0.4,
            ease: "power3.out",
            immediateRender: false,
          },
          st + 0.85
        );
      }
      break;
    case "rush-zoom":
      tl.fromTo(
        camState,
        { scale: 1.0, shakeAmp: 22 },
        {
          scale: 1.09,
          shakeAmp: 0,
          duration: Math.max(0.5, dur - 0.2),
          ease: "power1.inOut",
          immediateRender: false,
        },
        st
      );
      break;
    case "punch-hold":
      tl.fromTo(
        camState,
        { scale: 1.16, shakeAmp: 26 },
        {
          scale: 1.0,
          shakeAmp: 0,
          duration: 0.55,
          ease: "back.out(1.4)",
          immediateRender: false,
        },
        st
      );
      break;
    case "dutch-swing":
      tl.fromTo(
        camState,
        { scale: 1.05, rotation: -0.055 },
        {
          scale: 1.05,
          rotation: 0.055,
          duration: Math.max(0.6, dur),
          ease: "sine.inOut",
          immediateRender: false,
        },
        st
      );
      break;
    case "pulse-bounce":
      tl.fromTo(
        camState,
        { scale: 1.08, y: CY - 18 },
        {
          scale: 1.0,
          y: CY,
          duration: 0.45,
          ease: "bounce.out",
          immediateRender: false,
        },
        st
      );
      break;
    case "slow-drift":
      tl.fromTo(
        camState,
        { scale: 1.0, y: CY + 8 },
        {
          scale: 1.07,
          y: CY - 8,
          duration: Math.max(0.8, dur),
          ease: "none",
          immediateRender: false,
        },
        st
      );
      break;
    case "pendulum":
      tl.fromTo(
        camState,
        { scale: 1.06, x: CX - 26, rotation: -0.04 },
        {
          scale: 1.06,
          x: CX + 26,
          rotation: 0.04,
          duration: Math.max(0.8, dur * 0.5),
          yoyo: true,
          repeat: 1,
          ease: "sine.inOut",
          immediateRender: false,
        },
        st
      );
      break;
    case "zoom-out-reveal":
      tl.fromTo(
        camState,
        { scale: 1.28, shakeAmp: 12 },
        {
          scale: 1.0,
          shakeAmp: 0,
          duration: Math.max(0.6, dur * 0.75),
          ease: "power3.out",
          immediateRender: false,
        },
        st
      );
      break;
    case "handheld":
      tl.fromTo(
        camState,
        { scale: 1.04, x: CX - 10, y: CY + 8, rotation: -0.015 },
        {
          scale: 1.06,
          x: CX + 12,
          y: CY - 10,
          rotation: 0.018,
          duration: Math.max(0.6, dur * 0.5),
          yoyo: true,
          repeat: 1,
          ease: "sine.inOut",
          immediateRender: false,
        },
        st
      );
      break;
    case "snap-tilt":
      tl.fromTo(
        camState,
        { scale: 1.12, rotation: 0.09, shakeAmp: 18 },
        {
          scale: 1.0,
          rotation: 0,
          shakeAmp: 0,
          duration: 0.48,
          ease: "back.out(1.7)",
          immediateRender: false,
        },
        st
      );
      break;
    default:
      tl.fromTo(
        camState,
        { scale: 0.96, rotation: -0.025 },
        {
          scale: 1.04,
          rotation: 0.015,
          duration: dur,
          ease: "sine.inOut",
          immediateRender: false,
        },
        st
      );
      break;
  }
}

function applyHeadlineKinetic(
  tl: gsap.core.Timeline,
  inst: SceneRenderInstance
): void {
  const { marker, headlineObj } = inst;
  const st = marker.startTime;
  const step = marker.content.splitMode === "chars" ? 0.028 : 0.12;
  const style = marker.content.kineticStyle || "slam";

  headlineObj.units.forEach((u: KineticUnit, uIdx: number) => {
    const delay = st + 0.02 + uIdx * step;
    const targetX = u.node.x;
    const targetY = u.node.y;

    switch (style) {
      case "mask-reveal":
        tl.set(u.node, { y: targetY + 130, alpha: 0 }, 0);
        tl.fromTo(
          u.node,
          { y: targetY + 130, alpha: 0 },
          {
            y: targetY,
            alpha: 1,
            duration: 0.45,
            ease: "power4.out",
            immediateRender: false,
          },
          delay
        );
        break;
      case "elastic-pop":
        tl.set(
          u.node,
          { alpha: 0, rotation: uIdx % 2 === 0 ? -0.14 : 0.14 },
          0
        );
        tl.set(u.node.scale, { x: 0, y: 0 }, 0);
        tl.fromTo(
          u.node.scale,
          { x: 0, y: 0 },
          {
            x: 1,
            y: 1,
            duration: 0.56,
            ease: "elastic.out(1, 0.55)",
            immediateRender: false,
          },
          delay
        );
        tl.fromTo(
          u.node,
          { alpha: 0, rotation: uIdx % 2 === 0 ? -0.14 : 0.14 },
          {
            alpha: 1,
            rotation: 0,
            duration: 0.32,
            ease: "power2.out",
            immediateRender: false,
          },
          delay
        );
        break;
      case "glitch-snap": {
        const offsetX = uIdx % 2 === 0 ? -90 : 90;
        tl.set(u.node, { alpha: 0, x: targetX + offsetX }, 0);
        tl.fromTo(
          u.node,
          { alpha: 0, x: targetX + offsetX },
          {
            alpha: 1,
            x: targetX,
            duration: 0.22,
            ease: "steps(4)",
            immediateRender: false,
          },
          delay
        );
        break;
      }
      case "drop-bounce":
        tl.set(u.node, { alpha: 0, y: targetY - 190 }, 0);
        tl.fromTo(
          u.node,
          { alpha: 0, y: targetY - 190 },
          {
            alpha: 1,
            y: targetY,
            duration: 0.52,
            ease: "bounce.out",
            immediateRender: false,
          },
          delay
        );
        break;
      case "fade-up":
        tl.set(u.node, { alpha: 0, y: targetY + 56 }, 0);
        tl.fromTo(
          u.node,
          { alpha: 0, y: targetY + 56 },
          {
            alpha: 1,
            y: targetY,
            duration: 0.5,
            ease: "power3.out",
            immediateRender: false,
          },
          delay
        );
        break;
      case "scale-fade":
        tl.set(u.node, { alpha: 0 }, 0);
        tl.set(u.node.scale, { x: 0.58, y: 0.58 }, 0);
        tl.fromTo(
          u.node.scale,
          { x: 0.58, y: 0.58 },
          {
            x: 1,
            y: 1,
            duration: 0.52,
            ease: "power3.out",
            immediateRender: false,
          },
          delay
        );
        tl.fromTo(
          u.node,
          { alpha: 0 },
          {
            alpha: 1,
            duration: 0.42,
            ease: "power2.out",
            immediateRender: false,
          },
          delay
        );
        break;
      case "blur-in":
        tl.set(u.node, { alpha: 0, y: targetY - 18 }, 0);
        tl.set(u.node.scale, { x: 1.4, y: 1.4 }, 0);
        tl.fromTo(
          u.node.scale,
          { x: 1.4, y: 1.4 },
          {
            x: 1,
            y: 1,
            duration: 0.48,
            ease: "expo.out",
            immediateRender: false,
          },
          delay
        );
        tl.fromTo(
          u.node,
          { alpha: 0, y: targetY - 18 },
          {
            alpha: 1,
            y: targetY,
            duration: 0.4,
            ease: "power2.out",
            immediateRender: false,
          },
          delay
        );
        break;
      case "wave-rise": {
        const dir = uIdx % 2 === 0 ? 1 : -1;
        tl.set(
          u.node,
          { alpha: 0, y: targetY + 95 * dir, rotation: 0.12 * dir },
          0
        );
        tl.fromTo(
          u.node,
          { alpha: 0, y: targetY + 95 * dir, rotation: 0.12 * dir },
          {
            alpha: 1,
            y: targetY,
            rotation: 0,
            duration: 0.56,
            ease: "elastic.out(1, 0.72)",
            immediateRender: false,
          },
          delay
        );
        break;
      }
      case "type-slide":
        tl.set(u.node, { alpha: 0, x: targetX - 110 }, 0);
        tl.fromTo(
          u.node,
          { alpha: 0, x: targetX - 110 },
          {
            alpha: 1,
            x: targetX,
            duration: 0.36,
            ease: "power4.out",
            immediateRender: false,
          },
          delay
        );
        break;
      default:
        tl.set(u.node, { alpha: 0, y: targetY - 24 }, 0);
        tl.set(u.node.scale, { x: 2.6, y: 2.6 }, 0);
        tl.fromTo(
          u.node.scale,
          { x: 2.6, y: 2.6 },
          {
            x: 1,
            y: 1,
            duration: 0.32,
            ease: "back.out(1.6)",
            immediateRender: false,
          },
          delay
        );
        tl.fromTo(
          u.node,
          { alpha: 0, y: targetY - 24 },
          {
            alpha: 1,
            y: targetY,
            duration: 0.2,
            ease: "power3.out",
            immediateRender: false,
          },
          delay
        );
        break;
    }
  });
}

export function buildMasterTimeline(
  instances: SceneRenderInstance[],
  camState: CameraState,
  stageWidth: number,
  stageHeight: number,
  totalDuration: number
): gsap.core.Timeline {
  registerGsapPlugins();
  const tl = gsap.timeline({ paused: true });
  const CX = stageWidth * 0.5;
  const CY = stageHeight * 0.5;

  camState.x = CX;
  camState.y = CY;
  camState.scale = 1;
  camState.rotation = 0;
  camState.shakeAmp = 0;
  camState.portalBlur = 0;
  camState.flashAlpha = 0;

  tl.set(
    camState,
    {
      x: CX,
      y: CY,
      scale: 1,
      rotation: 0,
      shakeAmp: 0,
      portalBlur: 0,
      flashAlpha: 0,
    },
    0
  );

  instances.forEach((inst: SceneRenderInstance, idx: number) => {
    const prevInst = idx > 0 ? instances[idx - 1] : null;
    if (idx === 0) {
      tl.set(
        inst.container,
        { visible: true, alpha: 1, x: CX, y: CY, rotation: 0 },
        0
      );
      tl.set(inst.container.scale, { x: 1, y: 1 }, 0);
      inst.container.mask = null;
      inst.portalMask.visible = false;
    } else {
      applySceneTransition(tl, inst, prevInst, camState, stageWidth, stageHeight);
    }

    applyCameraRig(tl, camState, inst.marker, CX, CY);

    if (inst.mediaSprite) {
      const st = inst.marker.startTime;
      tl.set(inst.mediaInner, { alpha: 0 }, 0);
      tl.set(inst.mediaInner.scale, { x: 0.45, y: 0.45 }, 0);
      tl.fromTo(
        inst.mediaInner.scale,
        { x: 0.45, y: 0.45 },
        {
          x: 1,
          y: 1,
          duration: 0.65,
          ease: "elastic.out(1, 0.65)",
          immediateRender: false,
        },
        st + 0.02
      );
      tl.fromTo(
        inst.mediaInner,
        { alpha: 0 },
        { alpha: 1, duration: 0.22, immediateRender: false },
        st
      );
    }

    applyHeadlineKinetic(tl, inst);

    inst.sublineObj.nodes.forEach((row: PIXI.Container, rIdx: number) => {
      const targetY = row.y;
      tl.set(row, { alpha: 0, y: targetY + 45 }, 0);
      tl.set(row.scale, { x: 0.85, y: 0.85 }, 0);
      const rDelay = inst.marker.startTime + 0.22 + rIdx * 0.13;
      tl.fromTo(
        row,
        { alpha: 0, y: targetY + 45 },
        {
          alpha: 1,
          y: targetY,
          duration: 0.38,
          ease: "power3.out",
          immediateRender: false,
        },
        rDelay
      );
      tl.fromTo(
        row.scale,
        { x: 0.85, y: 0.85 },
        {
          x: 1,
          y: 1,
          duration: 0.38,
          ease: "back.out(1.5)",
          immediateRender: false,
        },
        rDelay
      );
    });
  });

  tl.set({}, {}, totalDuration);
  return tl;
}
