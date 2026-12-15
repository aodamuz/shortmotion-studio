import * as PIXI from "pixi.js";
import { hexToInt, intColorToVec3, isColorBright } from "@studio/core/math";
import type { MediaManager } from "@studio/media/media-manager";
import type {
  CardSpec,
  ProjectScript,
  SceneMarker,
  SceneRenderInstance,
  SceneThemeCache,
} from "@studio/types";
import { WORLD_TO_INDEX } from "./shader-bg";
import { createKineticHeadline, createSublineGroup } from "./typography";

export function buildSceneTheme(marker: SceneMarker): SceneThemeCache {
  const bgHex = marker.content.bgColor || "#09060E";
  const accentHex = marker.content.accentColor || "#FF4D2E";
  const secHex = marker.content.secondaryColor || "#38BDF8";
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
    isLight: marker.type === "portal-climax" && isColorBright(bgCol),
    worldIndex:
      WORLD_TO_INDEX[marker.content.bgWorld] ??
      WORLD_TO_INDEX["sonic-shockwave"],
  };
}

export interface SceneElementPositions {
  mediaX: number;
  mediaY: number;
  headlineX: number;
  headlineY: number;
  sublineX: number;
  sublineY: number;
}

export function computeSceneElementPositions(
  marker: SceneMarker,
  stageWidth: number,
  stageHeight: number,
  hasMedia: boolean
): SceneElementPositions {
  const W = stageWidth;
  const H = stageHeight;
  const CX = W * 0.5;
  const CY = H * 0.5;
  const isWide = W > H;

  const mediaOffsetY = Number(marker.content.mediaOffsetY) || 0;
  const headlineOffsetY = Number(marker.content.headlineOffsetY) || 0;
  const sublineOffsetY = Number(marker.content.sublineOffsetY) || 0;

  const mediaX = isWide
    ? marker.type === "cta-closer"
      ? W * 0.72
      : W * 0.71
    : CX;
  const mediaY = isWide
    ? CY + mediaOffsetY
    : (marker.type === "cta-closer" ? 1310 : 955) + mediaOffsetY;

  let headlineX = CX;
  let headlineY = 840 + headlineOffsetY;
  let sublineX = CX;
  let sublineY = 1320 + sublineOffsetY;

  if (isWide) {
    if (
      hasMedia &&
      (marker.type === "product-showcase" || marker.type === "cta-closer")
    ) {
      headlineX = W * 0.31;
      headlineY = CY - 120 + headlineOffsetY;
      sublineX = W * 0.31;
      sublineY = CY + 190 + sublineOffsetY;
    } else {
      headlineX = CX;
      headlineY = CY - 95 + headlineOffsetY;
      sublineX = CX;
      sublineY = CY + 235 + sublineOffsetY;
    }
  } else {
    if (hasMedia && marker.type === "product-showcase") {
      headlineY = 290 + headlineOffsetY;
    } else if (marker.type === "cta-closer") {
      headlineY = (hasMedia ? 320 : 560) + headlineOffsetY;
    } else {
      headlineY = 840 + headlineOffsetY;
    }

    if (marker.type === "product-showcase") {
      sublineY = 1480 + sublineOffsetY;
    } else if (marker.type === "cta-closer") {
      sublineY = (hasMedia ? 635 : 880) + sublineOffsetY;
    } else {
      sublineY = 1320 + sublineOffsetY;
    }
  }

  return {
    mediaX,
    mediaY,
    headlineX,
    headlineY,
    sublineX,
    sublineY,
  };
}

export function buildSceneInstance(
  marker: SceneMarker,
  idx: number,
  stageWidth: number,
  stageHeight: number,
  scenesLayer: PIXI.Container,
  mediaManager: MediaManager
): SceneRenderInstance {
  const W = stageWidth;
  const H = stageHeight;
  const CX = W * 0.5;
  const CY = H * 0.5;
  const isWide = W > H;

  const sceneContainer = new PIXI.Container();
  sceneContainer.pivot.set(CX, CY);
  sceneContainer.position.set(CX, CY);
  sceneContainer.visible = idx === 0;
  sceneContainer.alpha = idx === 0 ? 1 : 0;

  const portalMask = new PIXI.Graphics();
  portalMask.visible = false;
  scenesLayer.addChild(sceneContainer);
  scenesLayer.addChild(portalMask);

  const mediaContainer = new PIXI.Container();
  const mediaInner = new PIXI.Container();
  mediaContainer.addChild(mediaInner);

  const mediaTargetScale = Number(marker.content.mediaScale) || 1;
  mediaContainer.scale.set(mediaTargetScale);

  let mediaSprite: PIXI.Sprite | null = null;
  let mediaShadow: PIXI.Graphics | null = null;
  let mediaHalo: PIXI.Graphics | null = null;
  let mediaCard: PIXI.Container | null = null;
  let mediaBadgeText: PIXI.Text | null = null;
  let cardSpec: CardSpec | null = null;
  let mediaBaseScale = 1;

  const galleryIds = marker.content.galleryMediaIds.length
    ? marker.content.galleryMediaIds.slice()
    : marker.content.mediaId
      ? [marker.content.mediaId]
      : [];
  if (marker.content.mediaId && !galleryIds.includes(marker.content.mediaId)) {
    galleryIds.unshift(marker.content.mediaId);
  }
  const initialMediaId = galleryIds[0] || marker.content.mediaId;
  const mediaAsset = initialMediaId
    ? mediaManager.get(initialMediaId)
    : undefined;
  const firstAvailableGalleryId = galleryIds.find((gid: string) =>
    Boolean(mediaManager.get(gid))
  );

  if (mediaAsset || firstAvailableGalleryId) {
    const accentInt = hexToInt(marker.content.accentColor || "#38BDF8");
    const secInt = hexToInt(marker.content.secondaryColor || "#F59E0B");
    const isCta = marker.type === "cta-closer";
    const haloRad = isWide ? (isCta ? 235 : 275) : isCta ? 275 : 340;

    mediaHalo = new PIXI.Graphics();
    mediaHalo
      .circle(0, 0, haloRad)
      .stroke({ color: accentInt, width: 3, alpha: 0.45 });
    mediaHalo
      .circle(0, 0, haloRad + 54)
      .stroke({ color: secInt, width: 1.5, alpha: 0.28 });
    mediaHalo
      .arc(0, 0, haloRad - 38, -0.4, 0.9)
      .stroke({ color: 0xffffff, width: 5, alpha: 0.85 });
    mediaHalo
      .arc(0, 0, haloRad - 38, Math.PI - 0.4, Math.PI + 0.9)
      .stroke({ color: accentInt, width: 5, alpha: 0.95 });
    mediaInner.addChild(mediaHalo);

    const primaryAsset =
      mediaAsset ??
      (firstAvailableGalleryId
        ? mediaManager.get(firstAvailableGalleryId)
        : undefined);
    const isProcedural = primaryAsset?.kind === "procedural";
    const isFrameless = !isProcedural && Boolean(marker.content.mediaFrameless);

    if (isProcedural) {
      mediaShadow = new PIXI.Graphics();
      mediaShadow
        .ellipse(0, isCta ? 235 : 275, 190, 34)
        .fill({ color: 0x000000, alpha: 0.42 });
      mediaInner.addChild(mediaShadow);

      const procTex = mediaManager.ensureProceduralProductTexture();
      mediaSprite = new PIXI.Sprite(procTex);
      mediaSprite.anchor.set(0.5);
      const maxDim = isCta ? 420 : 580;
      const pW = mediaSprite.texture.width || 600;
      const pH = mediaSprite.texture.height || 600;
      mediaBaseScale = Math.min(maxDim / pW, maxDim / pH);
      mediaSprite.scale.set(mediaBaseScale);
      mediaInner.addChild(mediaSprite);
    } else if (isFrameless) {
      const maxW = isWide ? (isCta ? 440 : 540) : isCta ? 460 : 600;
      const maxH = isWide ? (isCta ? 520 : 620) : isCta ? 580 : 720;
      cardSpec = { width: maxW, height: maxH, pad: 0, galleryIds };

      mediaShadow = new PIXI.Graphics();
      mediaShadow
        .ellipse(0, Math.round(maxH * 0.42), Math.round(maxW * 0.36), 30)
        .fill({ color: 0x000000, alpha: 0.36 });
      mediaInner.addChild(mediaShadow);

      const initialTex = primaryAsset?.texture ?? PIXI.Texture.WHITE;
      mediaSprite = new PIXI.Sprite(initialTex);
      mediaSprite.anchor.set(0.5);
      const natW = initialTex.width || 600;
      const natH = initialTex.height || 600;
      mediaBaseScale = Math.min(maxW / natW, maxH / natH);
      mediaSprite.scale.set(mediaBaseScale);
      mediaInner.addChild(mediaSprite);
    } else {
      const cardW = isWide ? (isCta ? 400 : 480) : isCta ? 440 : 550;
      const cardH = isWide ? (isCta ? 520 : 620) : isCta ? 585 : 730;
      const cardRadius = 38;
      cardSpec = { width: cardW, height: cardH, pad: 10, galleryIds };

      mediaShadow = new PIXI.Graphics();
      mediaShadow
        .ellipse(0, cardH / 2 + 28, cardW * 0.42, 34)
        .fill({ color: 0x000000, alpha: 0.48 });
      mediaInner.addChild(mediaShadow);

      mediaCard = new PIXI.Container();
      const cardBg = new PIXI.Graphics();
      cardBg
        .roundRect(-cardW / 2, -cardH / 2, cardW, cardH, cardRadius)
        .fill({ color: 0x0b0f1a, alpha: 0.96 });
      mediaCard.addChild(cardBg);

      const innerW = cardW - 20;
      const innerH = cardH - 20;
      const cardMask = new PIXI.Graphics();
      cardMask
        .roundRect(
          -innerW / 2,
          -innerH / 2,
          innerW,
          innerH,
          cardRadius - 8
        )
        .fill({ color: 0xffffff, alpha: 1 });
      mediaCard.addChild(cardMask);

      const initialTex = primaryAsset?.texture ?? PIXI.Texture.WHITE;
      mediaSprite = new PIXI.Sprite(initialTex);
      mediaSprite.anchor.set(0.5);
      const natW = initialTex.width || 600;
      const natH = initialTex.height || 800;
      mediaBaseScale = Math.max(innerW / natW, innerH / natH);
      mediaSprite.scale.set(mediaBaseScale);
      mediaSprite.mask = cardMask;
      mediaCard.addChild(mediaSprite);

      const cardOverlay = new PIXI.Graphics();
      cardOverlay
        .roundRect(-innerW / 2, innerH / 2 - 110, innerW, 110, 22)
        .fill({ color: 0x05070d, alpha: 0.72 });
      cardOverlay.mask = cardMask;
      mediaCard.addChild(cardOverlay);

      const cardFrame = new PIXI.Graphics();
      cardFrame
        .roundRect(-cardW / 2, -cardH / 2, cardW, cardH, cardRadius)
        .stroke({ color: accentInt, width: 5, alpha: 0.92 });
      cardFrame
        .roundRect(
          -cardW / 2 + 6,
          -cardH / 2 + 6,
          cardW - 12,
          cardH - 12,
          cardRadius - 5
        )
        .stroke({ color: 0xffffff, width: 1.5, alpha: 0.28 });
      mediaCard.addChild(cardFrame);

      mediaBadgeText = new PIXI.Text({
        text: primaryAsset ? primaryAsset.name.toUpperCase() : "COLECCIÓN",
        style: new PIXI.TextStyle({
          fontFamily: "Outfit, sans-serif",
          fontSize: isCta ? 24 : 27,
          fontWeight: "700",
          fill: 0xffffff,
          letterSpacing: 1.5,
        }),
      });
      mediaBadgeText.anchor.set(0.5);
      mediaBadgeText.position.set(0, innerH / 2 - 52);
      mediaCard.addChild(mediaBadgeText);

      mediaInner.addChild(mediaCard);
    }
  }
  sceneContainer.addChild(mediaContainer);

  const headlineObj = createKineticHeadline(marker);
  const sublineObj = createSublineGroup(marker);

  const headlineScale = Number(marker.content.headlineScale) || 1;
  headlineObj.container.scale.set(headlineScale);

  const positions = computeSceneElementPositions(
    marker,
    W,
    H,
    Boolean(mediaSprite)
  );
  mediaContainer.position.set(positions.mediaX, positions.mediaY);
  headlineObj.container.position.set(positions.headlineX, positions.headlineY);
  sublineObj.container.position.set(positions.sublineX, positions.sublineY);

  sceneContainer.addChild(headlineObj.container);
  sceneContainer.addChild(sublineObj.container);

  const loadedGalleryIds = galleryIds.filter((gid: string) =>
    Boolean(mediaManager.get(gid)?.texture)
  );
  const initialBadgeText = mediaBadgeText?.text ?? "";

  return {
    marker,
    theme: buildSceneTheme(marker),
    container: sceneContainer,
    portalMask,
    mediaContainer,
    mediaInner,
    mediaSprite,
    mediaCard,
    mediaBadgeText,
    cardSpec,
    loadedGalleryIds,
    activeGalleryId: initialMediaId || "",
    lastBadgeText: initialBadgeText,
    mediaBaseScale,
    mediaHalo,
    headlineObj,
    sublineObj,
  };
}

export function applySceneInstanceLive(
  inst: SceneRenderInstance,
  updatedMarker: SceneMarker,
  stageWidth: number,
  stageHeight: number
): void {
  inst.marker = updatedMarker;
  inst.theme = buildSceneTheme(updatedMarker);

  const positions = computeSceneElementPositions(
    updatedMarker,
    stageWidth,
    stageHeight,
    Boolean(inst.mediaSprite)
  );
  inst.mediaContainer.position.set(positions.mediaX, positions.mediaY);
  inst.mediaContainer.scale.set(Number(updatedMarker.content.mediaScale) || 1);
  inst.mediaContainer.rotation =
    ((updatedMarker.content.mediaRotation ?? 0) * Math.PI) / 180;

  inst.headlineObj.container.position.set(
    positions.headlineX,
    positions.headlineY
  );
  inst.headlineObj.container.scale.set(
    Number(updatedMarker.content.headlineScale) || 1
  );
  inst.headlineObj.container.rotation =
    ((updatedMarker.content.headlineRotation ?? 0) * Math.PI) / 180;

  inst.sublineObj.container.position.set(
    positions.sublineX,
    positions.sublineY
  );
  inst.sublineObj.container.rotation =
    ((updatedMarker.content.sublineRotation ?? 0) * Math.PI) / 180;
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
  if (prev.duration !== next.duration) return true;
  if (prev.markers.length !== next.markers.length) return true;

  for (let i = 0; i < next.markers.length; i++) {
    const a = prev.markers[i];
    const b = next.markers[i];
    if (
      a.id !== b.id ||
      a.startTime !== b.startTime ||
      a.duration !== b.duration ||
      a.type !== b.type ||
      a.transition !== b.transition ||
      a.camera !== b.camera
    ) {
      return true;
    }

    const ca = a.content;
    const cb = b.content;
    if (
      ca.headline !== cb.headline ||
      ca.subline !== cb.subline ||
      ca.splitMode !== cb.splitMode ||
      ca.kineticStyle !== cb.kineticStyle ||
      (ca.highlightStyle || "pill") !== (cb.highlightStyle || "pill") ||
      ca.textColor !== cb.textColor ||
      ca.accentColor !== cb.accentColor ||
      ((Boolean(ca.mediaId) || (ca.galleryMediaIds?.length ?? 0) > 0) &&
        ca.secondaryColor !== cb.secondaryColor) ||
      ca.mediaId !== cb.mediaId ||
      Boolean(ca.mediaFrameless) !== Boolean(cb.mediaFrameless) ||
      !stringArraysEqual(ca.highlightWords || [], cb.highlightWords || []) ||
      !stringArraysEqual(ca.galleryMediaIds || [], cb.galleryMediaIds || [])
    ) {
      return true;
    }
  }

  return false;
}
