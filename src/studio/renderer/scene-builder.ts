import * as PIXI from "pixi.js";
import { clamp, hexToInt, intColorToVec3, isColorBright } from "@studio/core/math";
import { DEFAULT_LAYER_ORDER } from "@studio/core/presets";
import type { MediaManager } from "@studio/media/media-manager";
import type {
  DraggableLayerHandle,
  MediaFrameStyle,
  MediaLayerConfig,
  ProjectScript,
  SceneLayerType,
  SceneMarker,
  SceneRenderInstance,
  SceneThemeCache,
} from "@studio/types";
import { drawProceduralProductFrame } from "./procedural-product";
import { WORLD_TO_INDEX } from "./shader-bg";
import { createKineticHeadline, createSublineGroup } from "./typography";

export function buildSceneTheme(marker: SceneMarker): SceneThemeCache {
  const bg = marker.layers.background;
  const txt = marker.layers.text;
  const bgHex = bg.color || "#090B12";
  const accentHex = bg.accentColor || txt.accentColor || marker.markerColor || "#FF4D2E";
  const secHex = bg.secondaryColor || "#38BDF8";
  const bgCol = hexToInt(bgHex);
  const accentCol = hexToInt(accentHex);
  const secCol = hexToInt(secHex);
  return {
    bgCol,
    accentCol,
    secCol,
    bgVec: intColorToVec3(bgCol),
    accentVec: intColorToVec3(accentCol),
    secVec: intColorToVec3(secCol),
    bgHex,
    accentHex,
    secHex,
    isLight: bg.mode !== "none" && isColorBright(bgCol),
    worldIndex:
      WORLD_TO_INDEX[bg.world] ?? WORLD_TO_INDEX["sonic-shockwave"],
  };
}

function buildMediaLayerVisuals(
  layerCfg: MediaLayerConfig,
  mediaManager: MediaManager,
  stageWidth: number,
  stageHeight: number
): {
  inner: PIXI.Container;
  sprite: PIXI.Sprite | null;
  mask: PIXI.Graphics | null;
  frame: PIXI.Graphics | null;
  halfW: number;
  halfH: number;
} {
  const inner = new PIXI.Container();
  if (!layerCfg.mediaId) {
    return { inner, sprite: null, mask: null, frame: null, halfW: 160, halfH: 160 };
  }

  const asset = mediaManager.get(layerCfg.mediaId);
  const tex = asset?.texture ?? null;
  if (!tex) {
    return { inner, sprite: null, mask: null, frame: null, halfW: 160, halfH: 160 };
  }

  const natW = Math.max(1, tex.source?.pixelWidth || tex.width || 600);
  const natH = Math.max(1, tex.source?.pixelHeight || tex.height || 800);
  const isWide = stageWidth > stageHeight;

  let boxW = stageWidth;
  let boxH = stageHeight;
  if (layerCfg.fitMode === "contain") {
    const maxW = stageWidth * (isWide ? 0.56 : 0.72);
    const maxH = stageHeight * (isWide ? 0.74 : 0.54);
    const s = Math.min(maxW / natW, maxH / natH);
    boxW = Math.round(natW * s);
    boxH = Math.round(natH * s);
  } else {
    boxW = stageWidth;
    boxH = stageHeight;
  }

  const sprite = new PIXI.Sprite(tex);
  sprite.anchor.set(0.5);
  const scale =
    layerCfg.fitMode === "cover"
      ? Math.max(boxW / natW, boxH / natH)
      : Math.min(boxW / natW, boxH / natH);
  sprite.scale.set(scale);

  const frameStyle: MediaFrameStyle = layerCfg.frameStyle || "none";
  const frameColorInt = hexToInt(layerCfg.frameColor || "#FF4D2E");
  let mask: PIXI.Graphics | null = null;
  let frame: PIXI.Graphics | null = null;

  if (frameStyle === "card") {
    const radius = 34;
    const shadow = new PIXI.Graphics();
    shadow
      .ellipse(0, boxH / 2 + 22, boxW * 0.4, 24)
      .fill({ color: 0x000000, alpha: 0.42 });
    inner.addChild(shadow);

    mask = new PIXI.Graphics();
    mask
      .roundRect(-boxW / 2, -boxH / 2, boxW, boxH, radius)
      .fill({ color: 0xffffff, alpha: 1 });
    inner.addChild(mask);
    sprite.mask = mask;
    inner.addChild(sprite);

    frame = new PIXI.Graphics();
    frame
      .roundRect(-boxW / 2, -boxH / 2, boxW, boxH, radius)
      .stroke({ color: frameColorInt, width: 5, alpha: 0.94 });
    frame
      .roundRect(-boxW / 2 + 6, -boxH / 2 + 6, boxW - 12, boxH - 12, Math.max(8, radius - 5))
      .stroke({ color: 0xffffff, width: 1.5, alpha: 0.25 });
    inner.addChild(frame);
  } else if (frameStyle === "border") {
    inner.addChild(sprite);
    frame = new PIXI.Graphics();
    frame
      .rect(-boxW / 2, -boxH / 2, boxW, boxH)
      .stroke({ color: frameColorInt, width: 5, alpha: 0.92 });
    inner.addChild(frame);
  } else {
    inner.addChild(sprite);
  }

  return {
    inner,
    sprite,
    mask,
    frame,
    halfW: boxW * 0.5,
    halfH: boxH * 0.5,
  };
}

export function createGradientTexture(
  width: number,
  height: number,
  colorA: string,
  colorB: string,
  gradientType: "linear" | "radial",
  angleDeg: number
): PIXI.Texture {
  const c = document.createElement("canvas");
  c.width = width;
  c.height = height;
  const ctx = c.getContext("2d")!;
  if (gradientType === "radial") {
    const grad = ctx.createRadialGradient(
      width * 0.5,
      height * 0.5,
      width * 0.05,
      width * 0.5,
      height * 0.5,
      Math.hypot(width, height) * 0.55
    );
    grad.addColorStop(0, colorB);
    grad.addColorStop(1, colorA);
    ctx.fillStyle = grad;
  } else {
    const rad = ((angleDeg - 90) * Math.PI) / 180;
    const dx = Math.cos(rad) * width * 0.5;
    const dy = Math.sin(rad) * height * 0.5;
    const grad = ctx.createLinearGradient(
      width * 0.5 - dx,
      height * 0.5 - dy,
      width * 0.5 + dx,
      height * 0.5 + dy
    );
    grad.addColorStop(0, colorA);
    grad.addColorStop(1, colorB);
    ctx.fillStyle = grad;
  }
  ctx.fillRect(0, 0, width, height);
  return new PIXI.Texture({
    source: new PIXI.CanvasSource({ resource: c, scaleMode: "linear" }),
  });
}

export function orderLayerContainersInCameraWrap(inst: SceneRenderInstance): void {
  const map: Record<SceneLayerType, PIXI.Container> = {
    background: inst.bgLayer,
    video: inst.videoContainer,
    image: inst.imageContainer,
    procedural: inst.proceduralContainer,
    text: inst.textContainer,
  };
  const order = inst.marker.layerOrder?.length
    ? inst.marker.layerOrder
    : DEFAULT_LAYER_ORDER;
  // Index 0 in layerOrder is top-most, so add reverse order before particles/overlays
  const reversed = [...order].reverse();
  let childPos = 0;
  for (const key of reversed) {
    const node = map[key];
    if (!node) continue;
    inst.cameraWrap.setChildIndex(node, childPos);
    childPos++;
  }
}

export function rebuildDragHandles(inst: SceneRenderInstance): void {
  const { marker, headlineObj, sublineObj } = inst;
  const handles: DraggableLayerHandle[] = [];
  const order = marker.layerOrder?.length ? marker.layerOrder : DEFAULT_LAYER_ORDER;

  for (const layerKey of order) {
    if (layerKey === "text") {
      if (marker.layers.text.visible) {
        if (marker.layers.text.subline.trim()) {
          handles.push({
            layer: "subline",
            container: sublineObj.container,
            halfW: 260 * (marker.layers.text.sublineScale || 1),
            halfH: 70 * (marker.layers.text.sublineScale || 1),
          });
        }
        if (marker.layers.text.headline.trim()) {
          const b = headlineObj.container.getLocalBounds();
          const hw = Math.max(180, (b.width || 420) * 0.55) * (marker.layers.text.scale || 1);
          const hh = Math.max(85, (b.height || 160) * 0.55) * (marker.layers.text.scale || 1);
          handles.push({
            layer: "text",
            container: headlineObj.container,
            halfW: hw,
            halfH: hh,
          });
        }
      }
    } else if (layerKey === "video") {
      if (marker.layers.video.visible && inst.videoSprite) {
        handles.push({
          layer: "video",
          container: inst.videoContainer,
          halfW: Math.max(140, inst.videoSprite.width * 0.5 * marker.layers.video.scale),
          halfH: Math.max(140, inst.videoSprite.height * 0.5 * marker.layers.video.scale),
        });
      }
    } else if (layerKey === "image") {
      if (marker.layers.image.visible && inst.imageSprite) {
        handles.push({
          layer: "image",
          container: inst.imageContainer,
          halfW: Math.max(140, inst.imageSprite.width * 0.5 * marker.layers.image.scale),
          halfH: Math.max(140, inst.imageSprite.height * 0.5 * marker.layers.image.scale),
        });
      }
    } else if (layerKey === "procedural") {
      if (marker.layers.procedural.visible && marker.layers.procedural.preset !== "none") {
        handles.push({
          layer: "procedural",
          container: inst.proceduralContainer,
          halfW: 240 * (marker.layers.procedural.scale || 1),
          halfH: 240 * (marker.layers.procedural.scale || 1),
        });
      }
    }
  }

  inst.dragHandles = handles;
}

export function buildSceneInstance(
  marker: SceneMarker,
  _idx: number,
  stageWidth: number,
  stageHeight: number,
  scenesLayer: PIXI.Container,
  mediaManager: MediaManager
): SceneRenderInstance {
  const W = stageWidth;
  const H = stageHeight;
  const CX = W * 0.5;
  const CY = H * 0.5;

  const container = new PIXI.Container();
  container.pivot.set(CX, CY);
  container.position.set(CX, CY);
  container.visible = false;
  container.alpha = 0;

  const transitionWrap = new PIXI.Container();
  transitionWrap.pivot.set(CX, CY);
  transitionWrap.position.set(CX, CY);
  container.addChild(transitionWrap);

  const cameraWrap = new PIXI.Container();
  cameraWrap.pivot.set(CX, CY);
  cameraWrap.position.set(CX, CY);
  transitionWrap.addChild(cameraWrap);

  const portalMask = new PIXI.Graphics();
  portalMask.visible = false;

  scenesLayer.addChild(container);
  scenesLayer.addChild(portalMask);

  // 1. Background layer
  const bgLayer = new PIXI.Container();
  bgLayer.pivot.set(CX, CY);
  bgLayer.position.set(CX, CY);

  const bgSolidGraphics = new PIXI.Graphics();
  bgLayer.addChild(bgSolidGraphics);

  const bgGradientSprite = new PIXI.Sprite(PIXI.Texture.EMPTY);
  bgGradientSprite.anchor.set(0.5);
  bgGradientSprite.position.set(CX, CY);
  bgGradientSprite.visible = false;
  bgLayer.addChild(bgGradientSprite);

  const bgShaderSprite = new PIXI.Sprite(PIXI.Texture.EMPTY);
  bgShaderSprite.anchor.set(0.5);
  bgShaderSprite.position.set(CX, CY);
  bgShaderSprite.visible = false;
  bgLayer.addChild(bgShaderSprite);

  const bgMediaSprite = new PIXI.Sprite(PIXI.Texture.EMPTY);
  bgMediaSprite.anchor.set(0.5);
  bgMediaSprite.position.set(CX, CY);
  bgMediaSprite.visible = false;
  bgLayer.addChild(bgMediaSprite);

  const bgMediaScrim = new PIXI.Graphics();
  bgMediaScrim
    .rect(0, 0, W, H)
    .fill({ color: 0x05070d, alpha: 0.35 });
  bgMediaScrim.visible = false;
  bgLayer.addChild(bgMediaScrim);

  const bgVectorGraphics = new PIXI.Graphics();
  bgLayer.addChild(bgVectorGraphics);

  const bgAdditiveGraphics = new PIXI.Graphics();
  bgAdditiveGraphics.blendMode = "add";
  bgLayer.addChild(bgAdditiveGraphics);

  // 2. Video layer
  const videoContainer = new PIXI.Container();
  const builtVideo = buildMediaLayerVisuals(
    marker.layers.video,
    mediaManager,
    W,
    H
  );
  videoContainer.addChild(builtVideo.inner);

  // 3. Image layer
  const imageContainer = new PIXI.Container();
  const builtImage = buildMediaLayerVisuals(
    marker.layers.image,
    mediaManager,
    W,
    H
  );
  imageContainer.addChild(builtImage.inner);

  // 4. Procedural 3D layer
  const proceduralContainer = new PIXI.Container();
  const proceduralInner = new PIXI.Container();
  proceduralContainer.addChild(proceduralInner);
  let proceduralCanvas: HTMLCanvasElement | null = null;
  let proceduralCtx: CanvasRenderingContext2D | null = null;
  let proceduralSprite: PIXI.Sprite | null = null;

  if (marker.layers.procedural.preset !== "none") {
    proceduralCanvas = document.createElement("canvas");
    proceduralCanvas.width = 760;
    proceduralCanvas.height = 760;
    proceduralCtx = proceduralCanvas.getContext("2d");
    if (proceduralCtx) {
      drawProceduralProductFrame(
        proceduralCtx,
        760,
        760,
        0,
        marker.layers.procedural.primaryColor,
        marker.layers.procedural.secondaryColor,
        marker.layers.procedural.preset
      );
      const tex = new PIXI.Texture({
        source: new PIXI.CanvasSource({
          resource: proceduralCanvas,
          scaleMode: "linear",
        }),
      });
      proceduralSprite = new PIXI.Sprite(tex);
      proceduralSprite.anchor.set(0.5);
      proceduralSprite.scale.set(0.75);
      proceduralInner.addChild(proceduralSprite);
    }
  }

  // 5. Text layer
  const textContainer = new PIXI.Container();
  const headlineObj = createKineticHeadline(marker);
  const sublineObj = createSublineGroup(marker);
  textContainer.addChild(headlineObj.container);
  textContainer.addChild(sublineObj.container);

  cameraWrap.addChild(bgLayer);
  cameraWrap.addChild(videoContainer);
  cameraWrap.addChild(imageContainer);
  cameraWrap.addChild(proceduralContainer);
  cameraWrap.addChild(textContainer);

  const particleGraphics = new PIXI.Graphics();
  particleGraphics.blendMode = "add";
  cameraWrap.addChild(particleGraphics);

  const effectOverlayGraphics = new PIXI.Graphics();
  cameraWrap.addChild(effectOverlayGraphics);

  const flashOverlayGraphics = new PIXI.Graphics();
  transitionWrap.addChild(flashOverlayGraphics);

  const inst: SceneRenderInstance = {
    marker,
    theme: buildSceneTheme(marker),
    container,
    transitionWrap,
    cameraWrap,
    portalMask,
    bgLayer,
    bgSolidGraphics,
    bgGradientSprite,
    bgShaderSprite,
    bgMediaSprite,
    bgMediaScrim,
    bgVectorGraphics,
    bgAdditiveGraphics,
    videoContainer,
    videoInner: builtVideo.inner,
    videoSprite: builtVideo.sprite,
    videoMask: builtVideo.mask,
    videoFrame: builtVideo.frame,
    imageContainer,
    imageInner: builtImage.inner,
    imageSprite: builtImage.sprite,
    imageMask: builtImage.mask,
    imageFrame: builtImage.frame,
    proceduralContainer,
    proceduralInner,
    proceduralCanvas,
    proceduralCtx,
    proceduralSprite,
    textContainer,
    headlineObj,
    sublineObj,
    particleGraphics,
    effectOverlayGraphics,
    flashOverlayGraphics,
    dragHandles: [],
  };

  orderLayerContainersInCameraWrap(inst);
  applySceneInstanceLive(inst, marker, W, H);
  rebuildDragHandles(inst);
  return inst;
}

export function applySceneInstanceLive(
  inst: SceneRenderInstance,
  updatedMarker: SceneMarker,
  stageWidth: number,
  stageHeight: number
): void {
  const prevOrder = inst.marker.layerOrder;
  inst.marker = updatedMarker;
  inst.theme = buildSceneTheme(updatedMarker);

  if (
    prevOrder.length !== updatedMarker.layerOrder.length ||
    prevOrder.some((v, idx) => v !== updatedMarker.layerOrder[idx])
  ) {
    orderLayerContainersInCameraWrap(inst);
  }

  const CX = stageWidth * 0.5;
  const CY = stageHeight * 0.5;

  const { background, video, image, procedural, text } = updatedMarker.layers;

  // Background visibility & solid/gradient baseline
  inst.bgLayer.visible = background.visible && background.mode !== "none";
  inst.bgLayer.alpha = clamp(background.opacity, 0, 1);

  inst.bgSolidGraphics.clear();
  if (background.visible && background.mode === "solid") {
    inst.bgSolidGraphics
      .rect(0, 0, stageWidth, stageHeight)
      .fill({ color: hexToInt(background.color || "#090B12"), alpha: 1 });
  }

  if (background.visible && background.mode === "gradient") {
    const key = `${background.color}|${background.secondaryColor}|${background.gradientType}|${background.gradientAngle}|${stageWidth}x${stageHeight}`;
    const spriteWithKey = inst.bgGradientSprite as PIXI.Sprite & {
      __gradKey?: string;
    };
    if (spriteWithKey.__gradKey !== key) {
      if (inst.bgGradientSprite.texture !== PIXI.Texture.EMPTY) {
        inst.bgGradientSprite.texture.destroy(true);
      }
      inst.bgGradientSprite.texture = createGradientTexture(
        256,
        Math.round((256 * stageHeight) / Math.max(1, stageWidth)),
        background.color,
        background.secondaryColor,
        background.gradientType,
        background.gradientAngle
      );
      spriteWithKey.__gradKey = key;
    }
    inst.bgGradientSprite.width = stageWidth;
    inst.bgGradientSprite.height = stageHeight;
    inst.bgGradientSprite.position.set(CX, CY);
    inst.bgGradientSprite.visible = true;
  } else {
    inst.bgGradientSprite.visible = false;
  }

  // Video layer transforms
  inst.videoContainer.visible = video.visible && Boolean(inst.videoSprite);
  inst.videoContainer.position.set(CX + video.x, CY + video.y);
  inst.videoContainer.scale.set(clamp(video.scale, 0.15, 3));
  inst.videoContainer.rotation = (video.rotation * Math.PI) / 180;
  inst.videoContainer.alpha = clamp(video.opacity, 0, 1);

  // Image layer transforms
  inst.imageContainer.visible = image.visible && Boolean(inst.imageSprite);
  inst.imageContainer.position.set(CX + image.x, CY + image.y);
  inst.imageContainer.scale.set(clamp(image.scale, 0.15, 3));
  inst.imageContainer.rotation = (image.rotation * Math.PI) / 180;
  inst.imageContainer.alpha = clamp(image.opacity, 0, 1);

  // Procedural 3D layer transforms
  inst.proceduralContainer.visible =
    procedural.visible && procedural.preset !== "none" && Boolean(inst.proceduralSprite);
  inst.proceduralContainer.position.set(CX + procedural.x, CY + procedural.y);
  inst.proceduralContainer.scale.set(clamp(procedural.scale, 0.15, 3));
  inst.proceduralContainer.rotation = (procedural.rotation * Math.PI) / 180;
  inst.proceduralContainer.alpha = clamp(procedural.opacity, 0, 1);

  // Text layer transforms
  inst.textContainer.visible = text.visible;
  inst.textContainer.alpha = clamp(text.opacity, 0, 1);
  inst.headlineObj.container.position.set(CX + text.x, CY + text.y);
  inst.headlineObj.container.scale.set(clamp(text.scale, 0.2, 3));
  inst.headlineObj.container.rotation = (text.rotation * Math.PI) / 180;

  inst.sublineObj.container.position.set(
    CX + text.sublineX,
    CY + text.sublineY
  );
  inst.sublineObj.container.scale.set(clamp(text.sublineScale, 0.2, 3));
  inst.sublineObj.container.rotation = (text.sublineRotation * Math.PI) / 180;

  rebuildDragHandles(inst);
}

function stringArraysEqual(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

export function requiresEngineRebuild(
  prev: ProjectScript | null,
  next: ProjectScript
): boolean {
  if (!prev) return true;
  if (prev.aspectRatio !== next.aspectRatio) return true;
  if (prev.markers.length !== next.markers.length) return true;

  for (let i = 0; i < next.markers.length; i++) {
    const a = prev.markers[i];
    const b = next.markers[i];
    if (a.id !== b.id) return true;

    const va = a.layers.video;
    const vb = b.layers.video;
    if (
      va.mediaId !== vb.mediaId ||
      va.fitMode !== vb.fitMode ||
      va.frameStyle !== vb.frameStyle ||
      va.frameColor !== vb.frameColor
    ) {
      return true;
    }

    const ia = a.layers.image;
    const ib = b.layers.image;
    if (
      ia.mediaId !== ib.mediaId ||
      ia.fitMode !== ib.fitMode ||
      ia.frameStyle !== ib.frameStyle ||
      ia.frameColor !== ib.frameColor
    ) {
      return true;
    }

    const pa = a.layers.procedural;
    const pb = b.layers.procedural;
    if ((pa.preset === "none") !== (pb.preset === "none")) {
      return true;
    }

    const ta = a.layers.text;
    const tb = b.layers.text;
    if (
      ta.headline !== tb.headline ||
      ta.subline !== tb.subline ||
      ta.splitMode !== tb.splitMode ||
      ta.kineticStyle !== tb.kineticStyle ||
      ta.highlightStyle !== tb.highlightStyle ||
      ta.textColor !== tb.textColor ||
      ta.accentColor !== tb.accentColor ||
      !stringArraysEqual(ta.highlightWords || [], tb.highlightWords || [])
    ) {
      return true;
    }
  }

  return false;
}
