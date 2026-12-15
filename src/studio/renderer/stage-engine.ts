import * as PIXI from "pixi.js";
import gsap from "gsap";
import { ExpoScaleEase } from "gsap/EasePack";
import {
  computeActiveSceneState,
  computeRotatedCoverScale,
  getStageDimensions,
  hexToInt,
  intColorToVec3,
  isColorBright,
} from "@studio/core/math";
import {
  createParticleSeedBank,
  evaluateCameraShakeAtTime,
} from "@studio/core/particles";
import type { MediaManager } from "@studio/media/media-manager";
import type {
  ActiveSceneState,
  BackgroundShaderEngine,
  CameraState,
  CardSpec,
  EffectiveAudioSample,
  ParticleSeedBank,
  ProjectScript,
  SceneMarker,
  SceneRenderInstance,
  SceneThemeCache,
} from "@studio/types";
import {
  type MarkerThemeColors,
  renderDeterministicParticles,
  renderSceneEffectOverlay,
  renderVectorBackground,
} from "./scene-effects";
import { createBackgroundShaderEngine, WORLD_TO_INDEX } from "./shader-bg";
import { createKineticHeadline, createSublineGroup } from "./typography";

let pluginsRegistered = false;

export function registerGsapPlugins(): void {
  if (pluginsRegistered) return;
  gsap.registerPlugin(ExpoScaleEase);
  pluginsRegistered = true;
}

function buildSceneTheme(marker: SceneMarker): SceneThemeCache {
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

export class StageEngine {
  public app: PIXI.Application | null = null;
  public sceneInstances: SceneRenderInstance[] = [];

  private bgLayerContainer: PIXI.Container | null = null;
  private bgShaderEngine: BackgroundShaderEngine | null = null;
  private bgShaderSprite: PIXI.Sprite | null = null;
  private bgMediaSprite: PIXI.Sprite | null = null;
  private bgMediaScrim: PIXI.Graphics | null = null;
  private activeBgMediaId = "";
  private bgGraphics: PIXI.Graphics | null = null;
  private bgAdditiveGraphics: PIXI.Graphics | null = null;
  private cameraContainer: PIXI.Container | null = null;
  private scenesLayer: PIXI.Container | null = null;
  private particleGraphics: PIXI.Graphics | null = null;
  private effectOverlayGraphics: PIXI.Graphics | null = null;
  private portalOverlayGraphics: PIXI.Graphics | null = null;
  private sharedBlurFilter: PIXI.BlurFilter | null = null;
  private hadPortalFlash = false;
  private particleBank: ParticleSeedBank = { ambient: [], bursts: [] };
  private masterTimeline: gsap.core.Timeline = gsap.timeline({ paused: true });
  private stageWidth = 1080;
  private stageHeight = 1920;
  private onAsyncFrameReady: (() => void) | null = null;
  private readonly activeVideoIds = new Set<string>();
  private readonly pendingVideoSeekTargets = new Map<string, number>();

  private readonly camState: CameraState = {
    x: 540,
    y: 960,
    scale: 1,
    rotation: 0,
    shakeAmp: 0,
    portalBlur: 0,
    flashAlpha: 0,
  };

  constructor(private readonly mediaManager: MediaManager) {
    registerGsapPlugins();
  }

  public setAsyncFrameReadyHandler(handler: (() => void) | null): void {
    this.onAsyncFrameReady = handler;
  }

  public async init(viewportEl: HTMLElement): Promise<void> {
    this.app = new PIXI.Application();
    await this.app.init({
      width: 1080,
      height: 1920,
      backgroundColor: 0x070910,
      preserveDrawingBuffer: true,
      antialias: true,
      resolution: 1,
      autoDensity: false,
    });
    // Deterministic manual rendering only (no competing ticker loop)
    this.app.ticker.stop();

    viewportEl.appendChild(this.app.canvas);
    const rootStage = this.app.stage;

    this.bgLayerContainer = new PIXI.Container();
    this.bgLayerContainer.pivot.set(540, 960);
    this.bgLayerContainer.position.set(540, 960);
    rootStage.addChild(this.bgLayerContainer);

    this.bgShaderEngine = createBackgroundShaderEngine(360, 640);
    this.bgShaderSprite = new PIXI.Sprite(this.bgShaderEngine.texture);
    this.bgShaderSprite.anchor.set(0.5);
    this.bgShaderSprite.position.set(540, 960);
    this.bgShaderSprite.width = 1080;
    this.bgShaderSprite.height = 1920;
    this.bgLayerContainer.addChild(this.bgShaderSprite);

    this.bgMediaSprite = new PIXI.Sprite(PIXI.Texture.EMPTY);
    this.bgMediaSprite.anchor.set(0.5, 0);
    this.bgMediaSprite.position.set(540, 0);
    this.bgMediaSprite.visible = false;
    this.bgLayerContainer.addChild(this.bgMediaSprite);

    this.bgMediaScrim = new PIXI.Graphics();
    this.bgMediaScrim.rect(0, 0, 1080, 1920).fill({ color: 0x05070d, alpha: 0.36 });
    this.bgMediaScrim.visible = false;
    rootStage.addChild(this.bgMediaScrim);

    this.bgGraphics = new PIXI.Graphics();
    this.bgLayerContainer.addChild(this.bgGraphics);

    this.bgAdditiveGraphics = new PIXI.Graphics();
    this.bgAdditiveGraphics.blendMode = "add";
    this.bgLayerContainer.addChild(this.bgAdditiveGraphics);

    this.cameraContainer = new PIXI.Container();
    this.cameraContainer.pivot.set(540, 960);
    this.cameraContainer.position.set(540, 960);
    rootStage.addChild(this.cameraContainer);

    this.scenesLayer = new PIXI.Container();
    this.cameraContainer.addChild(this.scenesLayer);

    this.particleGraphics = new PIXI.Graphics();
    this.particleGraphics.blendMode = "add";
    rootStage.addChild(this.particleGraphics);

    this.effectOverlayGraphics = new PIXI.Graphics();
    rootStage.addChild(this.effectOverlayGraphics);

    this.portalOverlayGraphics = new PIXI.Graphics();
    rootStage.addChild(this.portalOverlayGraphics);
  }

  public get canvas(): HTMLCanvasElement | null {
    return this.app?.canvas ?? null;
  }

  private syncStageDimensions(script: ProjectScript): void {
    if (!this.app) return;
    const dims = getStageDimensions(script.aspectRatio);
    if (dims.width === this.stageWidth && dims.height === this.stageHeight) {
      return;
    }
    this.stageWidth = dims.width;
    this.stageHeight = dims.height;
    this.app.renderer.resize(dims.width, dims.height);

    if (this.bgLayerContainer) {
      this.bgLayerContainer.pivot.set(dims.cx, dims.cy);
      this.bgLayerContainer.position.set(dims.cx, dims.cy);
    }
    if (this.bgShaderSprite) {
      this.bgShaderSprite.position.set(dims.cx, dims.cy);
      const texW = this.bgShaderSprite.texture.width || 360;
      const texH = this.bgShaderSprite.texture.height || 640;
      const shaderCover = Math.max(dims.width / texW, dims.height / texH);
      this.bgShaderSprite.scale.set(shaderCover);
    }
    if (this.bgMediaSprite) {
      this.bgMediaSprite.anchor.set(0.5, 0);
      this.bgMediaSprite.position.set(dims.cx, 0);
      this.activeBgMediaId = "";
    }
    if (this.bgMediaScrim) {
      this.bgMediaScrim.clear();
      this.bgMediaScrim
        .rect(0, 0, dims.width, dims.height)
        .fill({ color: 0x05070d, alpha: 0.36 });
    }
    if (this.cameraContainer) {
      this.cameraContainer.pivot.set(dims.cx, dims.cy);
      this.cameraContainer.position.set(dims.cx, dims.cy);
    }
  }

  public rebuild(script: ProjectScript): void {
    if (!this.app || !this.scenesLayer) return;
    this.syncStageDimensions(script);

    const W = this.stageWidth;
    const H = this.stageHeight;
    const CX = W * 0.5;
    const CY = H * 0.5;
    const isWide = W > H;

    while (this.scenesLayer.children.length > 0) {
      const child = this.scenesLayer.removeChildAt(0);
      child.destroy({ children: true });
    }
    this.sceneInstances = [];
    this.activeBgMediaId = "";
    if (this.bgMediaSprite) {
      this.bgMediaSprite.texture = PIXI.Texture.EMPTY;
      this.bgMediaSprite.visible = false;
    }
    this.particleBank = createParticleSeedBank(script.markers, 110, 42, W, H);

    this.masterTimeline.kill();
    this.masterTimeline = gsap.timeline({ paused: true });

    this.camState.x = CX;
    this.camState.y = CY;
    this.camState.scale = 1;
    this.camState.rotation = 0;
    this.camState.shakeAmp = 0;
    this.camState.portalBlur = 0;
    this.camState.flashAlpha = 0;

    this.masterTimeline.set(
      this.camState,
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

    const tl = this.masterTimeline;

    script.markers.forEach((marker, idx) => {
      const sceneContainer = new PIXI.Container();
      sceneContainer.pivot.set(CX, CY);
      sceneContainer.position.set(CX, CY);
      sceneContainer.visible = idx === 0;
      sceneContainer.alpha = idx === 0 ? 1 : 0;

      const portalMask = new PIXI.Graphics();
      portalMask.visible = false;
      this.scenesLayer!.addChild(sceneContainer);
      this.scenesLayer!.addChild(portalMask);

      const mediaOffsetY = Number(marker.content.mediaOffsetY) || 0;
      const mediaContainer = new PIXI.Container();
      if (isWide) {
        mediaContainer.position.set(
          marker.type === "cta-closer" ? W * 0.72 : W * 0.71,
          CY + mediaOffsetY
        );
      } else {
        mediaContainer.position.set(
          CX,
          (marker.type === "cta-closer" ? 1310 : 955) + mediaOffsetY
        );
      }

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
      if (
        marker.content.mediaId &&
        !galleryIds.includes(marker.content.mediaId)
      ) {
        galleryIds.unshift(marker.content.mediaId);
      }
      const initialMediaId = galleryIds[0] || marker.content.mediaId;
      const mediaAsset = initialMediaId
        ? this.mediaManager.get(initialMediaId)
        : undefined;
      const firstAvailableGalleryId = galleryIds.find((gid) =>
        Boolean(this.mediaManager.get(gid))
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
        mediaContainer.addChild(mediaHalo);

        const primaryAsset =
          mediaAsset ??
          (firstAvailableGalleryId
            ? this.mediaManager.get(firstAvailableGalleryId)
            : undefined);
        const isProcedural = primaryAsset?.kind === "procedural";

        if (isProcedural) {
          mediaShadow = new PIXI.Graphics();
          mediaShadow
            .ellipse(0, isCta ? 235 : 275, 190, 34)
            .fill({ color: 0x000000, alpha: 0.42 });
          mediaContainer.addChild(mediaShadow);

          const procTex = this.mediaManager.ensureProceduralProductTexture();
          mediaSprite = new PIXI.Sprite(procTex);
          mediaSprite.anchor.set(0.5);
          const maxDim = isCta ? 420 : 580;
          const pW = mediaSprite.texture.width || 600;
          const pH = mediaSprite.texture.height || 600;
          mediaBaseScale = Math.min(maxDim / pW, maxDim / pH);
          mediaSprite.scale.set(mediaBaseScale);
          mediaContainer.addChild(mediaSprite);
        } else {
          const cardW = isWide ? (isCta ? 400 : 480) : isCta ? 440 : 550;
          const cardH = isWide ? (isCta ? 520 : 620) : isCta ? 585 : 730;
          const cardRadius = 38;
          cardSpec = { width: cardW, height: cardH, pad: 10, galleryIds };

          mediaShadow = new PIXI.Graphics();
          mediaShadow
            .ellipse(0, cardH / 2 + 28, cardW * 0.42, 34)
            .fill({ color: 0x000000, alpha: 0.48 });
          mediaContainer.addChild(mediaShadow);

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

          mediaContainer.addChild(mediaCard);
        }
      }
      sceneContainer.addChild(mediaContainer);

      const headlineObj = createKineticHeadline(marker);
      const sublineObj = createSublineGroup(marker);

      const headlineOffsetY = Number(marker.content.headlineOffsetY) || 0;
      const sublineOffsetY = Number(marker.content.sublineOffsetY) || 0;
      const headlineScale = Number(marker.content.headlineScale) || 1;
      headlineObj.container.scale.set(headlineScale);

      if (isWide) {
        if (mediaSprite && (marker.type === "product-showcase" || marker.type === "cta-closer")) {
          headlineObj.container.position.set(W * 0.31, CY - 120 + headlineOffsetY);
          sublineObj.container.position.set(W * 0.31, CY + 190 + sublineOffsetY);
        } else {
          headlineObj.container.position.set(CX, CY - 95 + headlineOffsetY);
          sublineObj.container.position.set(CX, CY + 235 + sublineOffsetY);
        }
      } else {
        if (mediaSprite && marker.type === "product-showcase") {
          headlineObj.container.position.set(CX, 290 + headlineOffsetY);
        } else if (marker.type === "cta-closer") {
          headlineObj.container.position.set(CX, (mediaSprite ? 320 : 560) + headlineOffsetY);
        } else {
          headlineObj.container.position.set(CX, 840 + headlineOffsetY);
        }

        if (marker.type === "product-showcase") {
          sublineObj.container.position.set(CX, 1480 + sublineOffsetY);
        } else if (marker.type === "cta-closer") {
          sublineObj.container.position.set(CX, (mediaSprite ? 635 : 880) + sublineOffsetY);
        } else {
          sublineObj.container.position.set(CX, 1320 + sublineOffsetY);
        }
      }
      sceneContainer.addChild(headlineObj.container);
      sceneContainer.addChild(sublineObj.container);

      const loadedGalleryIds = galleryIds.filter((gid) =>
        Boolean(this.mediaManager.get(gid)?.texture)
      );
      const initialBadgeText = mediaBadgeText?.text ?? "";
      const prevRecord = idx > 0 ? this.sceneInstances[idx - 1] : null;
      this.sceneInstances.push({
        marker,
        theme: buildSceneTheme(marker),
        container: sceneContainer,
        portalMask,
        mediaContainer,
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
      });

      const st = marker.startTime;
      const dur = marker.duration;

      if (idx > 0) {
        tl.set(
          sceneContainer,
          { visible: false, alpha: 0, x: CX, y: CY, scale: 1, rotation: 0 },
          0
        );
        tl.set(sceneContainer.scale, { x: 1, y: 1 }, 0);

        const trans = marker.transition;
        if (trans === "portal-x1000" && prevRecord) {
          const portalDur = Math.min(0.75, dur * 0.35);
          const portalStart = Math.max(0, st - portalDur * 0.55);
          const portalProxy = { u: 0 };

          tl.set(sceneContainer, { visible: true, alpha: 1 }, portalStart);
          const expoOutEase = ExpoScaleEase.config(1, 1000);
          const expoInEase = ExpoScaleEase.config(0.012, 1);

          tl.fromTo(
            prevRecord.container.scale,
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
            prevRecord.container,
            { alpha: 1 },
            {
              alpha: 0,
              duration: portalDur * 0.65,
              ease: "power2.in",
              immediateRender: false,
            },
            portalStart + portalDur * 0.25
          );
          tl.set(
            prevRecord.container,
            { visible: false },
            portalStart + portalDur
          );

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
                if (portalProxy.u > 0.01 && portalProxy.u < 0.98) {
                  const rad = Math.max(
                    24,
                    Math.hypot(CX, CY) * 1.25 * portalProxy.u ** 1.1
                  );
                  portalMask.clear();
                  portalMask
                    .circle(CX, CY, rad)
                    .fill({ color: 0xffffff, alpha: 1 });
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
            this.camState,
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
        } else if (trans === "impact-zoom" && prevRecord) {
          tl.set(sceneContainer, { visible: true, alpha: 1 }, st);
          tl.fromTo(
            prevRecord.container.scale,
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
            prevRecord.container,
            { alpha: 0, duration: 0.18, immediateRender: false },
            Math.max(0, st - 0.18)
          );
          tl.set(prevRecord.container, { visible: false }, st + 0.01);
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
        } else if (trans === "whip-slide" && prevRecord) {
          tl.set(sceneContainer, { visible: true, alpha: 1 }, st);
          tl.fromTo(
            prevRecord.container,
            { x: CX },
            {
              x: -CX - 40,
              duration: 0.28,
              ease: "power3.in",
              immediateRender: false,
            },
            Math.max(0, st - 0.26)
          );
          tl.set(prevRecord.container, { visible: false }, st + 0.02);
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
        } else if (trans === "flash-cut" && prevRecord) {
          tl.set(prevRecord.container, { visible: false, alpha: 0 }, st);
          tl.set(sceneContainer, { visible: true, alpha: 1 }, st);
          tl.fromTo(
            this.camState,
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
        } else if (trans === "spin-zoom" && prevRecord) {
          tl.set(sceneContainer, { visible: true, alpha: 1 }, st);
          tl.fromTo(
            prevRecord.container,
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
            prevRecord.container.scale,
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
          tl.set(prevRecord.container, { visible: false }, st + 0.02);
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
        } else if (trans === "iris-reveal" && prevRecord) {
          const irisProxy = { u: 0 };
          const irisStart = Math.max(0, st - 0.16);
          const irisDur = Math.min(0.55, dur * 0.4);
          tl.set(sceneContainer, { visible: true, alpha: 1 }, irisStart);
          tl.set(prevRecord.container, { visible: false, alpha: 0 }, irisStart + irisDur);
          tl.fromTo(
            irisProxy,
            { u: 0 },
            {
              u: 1,
              duration: irisDur,
              ease: "power3.out",
              immediateRender: false,
              onUpdate: () => {
                if (irisProxy.u > 0.01 && irisProxy.u < 0.98) {
                  const rad = Math.max(18, Math.hypot(CX, CY) * 1.18 * irisProxy.u);
                  portalMask.clear();
                  portalMask
                    .circle(CX, CY, rad)
                    .fill({ color: 0xffffff, alpha: 1 });
                  portalMask.visible = true;
                  sceneContainer.mask = portalMask;
                } else {
                  sceneContainer.mask = null;
                  portalMask.visible = false;
                }
              },
            },
            irisStart
          );
        } else if (trans === "whip-vertical" && prevRecord) {
          tl.set(sceneContainer, { visible: true, alpha: 1 }, st);
          tl.fromTo(
            prevRecord.container,
            { y: CY },
            {
              y: -CY - 60,
              duration: 0.28,
              ease: "power3.in",
              immediateRender: false,
            },
            Math.max(0, st - 0.26)
          );
          tl.set(prevRecord.container, { visible: false }, st + 0.02);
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
        } else if (trans === "cross-dissolve" && prevRecord) {
          const fadeDur = Math.min(0.6, dur * 0.4);
          const fadeStart = Math.max(0, st - fadeDur * 0.5);
          tl.set(sceneContainer, { visible: true, alpha: 0 }, fadeStart);
          tl.fromTo(
            prevRecord.container,
            { alpha: 1 },
            { alpha: 0, duration: fadeDur, ease: "power1.inOut", immediateRender: false },
            fadeStart
          );
          tl.set(prevRecord.container, { visible: false }, fadeStart + fadeDur);
          tl.fromTo(
            sceneContainer,
            { alpha: 0 },
            { alpha: 1, duration: fadeDur, ease: "power1.inOut", immediateRender: false },
            fadeStart
          );
        } else if (trans === "zoom-blur-out" && prevRecord) {
          tl.set(sceneContainer, { visible: true, alpha: 0 }, st);
          tl.fromTo(
            prevRecord.container.scale,
            { x: 1, y: 1 },
            { x: 0.45, y: 0.45, duration: 0.28, ease: "power3.in", immediateRender: false },
            Math.max(0, st - 0.24)
          );
          tl.fromTo(
            prevRecord.container,
            { alpha: 1 },
            { alpha: 0, duration: 0.22, immediateRender: false },
            Math.max(0, st - 0.2)
          );
          tl.set(prevRecord.container, { visible: false }, st + 0.02);
          tl.fromTo(
            sceneContainer.scale,
            { x: 1.5, y: 1.5 },
            { x: 1, y: 1, duration: 0.44, ease: "expo.out", immediateRender: false },
            st
          );
          tl.fromTo(
            sceneContainer,
            { alpha: 0 },
            { alpha: 1, duration: 0.28, ease: "power2.out", immediateRender: false },
            st
          );
          tl.fromTo(
            this.camState,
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
        } else if (trans === "diamond-wipe" && prevRecord) {
          const diaProxy = { u: 0 };
          const diaStart = Math.max(0, st - 0.16);
          const diaDur = Math.min(0.55, dur * 0.4);
          tl.set(sceneContainer, { visible: true, alpha: 1 }, diaStart);
          tl.set(prevRecord.container, { visible: false, alpha: 0 }, diaStart + diaDur);
          tl.fromTo(
            diaProxy,
            { u: 0 },
            {
              u: 1,
              duration: diaDur,
              ease: "power3.out",
              immediateRender: false,
              onUpdate: () => {
                if (diaProxy.u > 0.01 && diaProxy.u < 0.98) {
                  const s = Math.max(24, Math.hypot(CX, CY) * 1.45 * diaProxy.u);
                  portalMask.clear();
                  portalMask
                    .poly([CX, CY - s, CX + s, CY, CX, CY + s, CX - s, CY])
                    .closePath()
                    .fill({ color: 0xffffff, alpha: 1 });
                  portalMask.visible = true;
                  sceneContainer.mask = portalMask;
                } else {
                  sceneContainer.mask = null;
                  portalMask.visible = false;
                }
              },
            },
            diaStart
          );
        } else if (trans === "glitch-cut" && prevRecord) {
          tl.set(prevRecord.container, { visible: false, alpha: 0 }, st);
          tl.set(sceneContainer, { visible: true, alpha: 1, x: CX - 75 }, st);
          tl.fromTo(
            sceneContainer,
            { x: CX - 75 },
            {
              x: CX,
              duration: 0.24,
              ease: "steps(4)",
              immediateRender: false,
            },
            st
          );
          tl.fromTo(
            this.camState,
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
        } else {
          if (prevRecord) {
            tl.set(prevRecord.container, { visible: false, alpha: 0 }, st);
          }
          tl.set(sceneContainer, { visible: true, alpha: 1 }, st);
        }
      }

      if (marker.camera === "shake-impact") {
        tl.fromTo(
          this.camState,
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
            this.camState,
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
      } else if (marker.camera === "rush-zoom") {
        tl.fromTo(
          this.camState,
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
      } else if (marker.camera === "punch-hold") {
        tl.fromTo(
          this.camState,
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
      } else if (marker.camera === "dutch-swing") {
        tl.fromTo(
          this.camState,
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
      } else if (marker.camera === "pulse-bounce") {
        tl.fromTo(
          this.camState,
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
      } else if (marker.camera === "slow-drift") {
        tl.fromTo(
          this.camState,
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
      } else if (marker.camera === "pendulum") {
        tl.fromTo(
          this.camState,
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
      } else if (marker.camera === "zoom-out-reveal") {
        tl.fromTo(
          this.camState,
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
      } else if (marker.camera === "handheld") {
        tl.fromTo(
          this.camState,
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
      } else if (marker.camera === "snap-tilt") {
        tl.fromTo(
          this.camState,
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
      } else {
        tl.fromTo(
          this.camState,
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
      }

      if (mediaSprite) {
        const mediaTargetScale = Number(marker.content.mediaScale) || 1;
        tl.set(mediaContainer, { alpha: 0 }, 0);
        tl.set(
          mediaContainer.scale,
          { x: 0.45 * mediaTargetScale, y: 0.45 * mediaTargetScale },
          0
        );
        tl.fromTo(
          mediaContainer.scale,
          { x: 0.45 * mediaTargetScale, y: 0.45 * mediaTargetScale },
          {
            x: mediaTargetScale,
            y: mediaTargetScale,
            duration: 0.65,
            ease: "elastic.out(1, 0.65)",
            immediateRender: false,
          },
          st + 0.02
        );
        tl.fromTo(
          mediaContainer,
          { alpha: 0 },
          { alpha: 1, duration: 0.22, immediateRender: false },
          st
        );
      }

      const step = marker.content.splitMode === "chars" ? 0.028 : 0.12;
      headlineObj.units.forEach((u, uIdx) => {
        const delay = st + 0.02 + uIdx * step;
        const style = marker.content.kineticStyle || "slam";
        if (style === "mask-reveal") {
          tl.set(u.node, { y: 130, alpha: 0 }, 0);
          tl.fromTo(
            u.node,
            { y: 130, alpha: 0 },
            {
              y: 0,
              alpha: 1,
              duration: 0.45,
              ease: "power4.out",
              immediateRender: false,
            },
            delay
          );
        } else if (style === "elastic-pop") {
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
              x: u.isHighlighted ? 1.08 : 1,
              y: u.isHighlighted ? 1.08 : 1,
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
        } else if (style === "glitch-snap") {
          const offsetX = uIdx % 2 === 0 ? -90 : 90;
          tl.set(u.node, { alpha: 0, x: u.node.x + offsetX }, 0);
          tl.fromTo(
            u.node,
            { alpha: 0, x: u.node.x + offsetX },
            {
              alpha: 1,
              x: u.node.x,
              duration: 0.22,
              ease: "steps(4)",
              immediateRender: false,
            },
            delay
          );
        } else if (style === "drop-bounce") {
          const targetY = u.node.y;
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
        } else if (style === "fade-up") {
          const targetY = u.node.y;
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
        } else if (style === "scale-fade") {
          tl.set(u.node, { alpha: 0 }, 0);
          tl.set(u.node.scale, { x: 0.58, y: 0.58 }, 0);
          tl.fromTo(
            u.node.scale,
            { x: 0.58, y: 0.58 },
            {
              x: u.isHighlighted ? 1.08 : 1,
              y: u.isHighlighted ? 1.08 : 1,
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
        } else if (style === "blur-in") {
          const targetY = u.node.y;
          tl.set(u.node, { alpha: 0, y: targetY - 18 }, 0);
          tl.set(u.node.scale, { x: 1.4, y: 1.4 }, 0);
          tl.fromTo(
            u.node.scale,
            { x: 1.4, y: 1.4 },
            {
              x: u.isHighlighted ? 1.08 : 1,
              y: u.isHighlighted ? 1.08 : 1,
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
        } else if (style === "wave-rise") {
          const targetY = u.node.y;
          const dir = uIdx % 2 === 0 ? 1 : -1;
          tl.set(u.node, { alpha: 0, y: targetY + 95 * dir, rotation: 0.12 * dir }, 0);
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
        } else if (style === "type-slide") {
          const targetX = u.node.x;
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
        } else {
          tl.set(u.node, { alpha: 0, y: -24 }, 0);
          tl.set(u.node.scale, { x: 2.6, y: 2.6 }, 0);
          tl.fromTo(
            u.node.scale,
            { x: 2.6, y: 2.6 },
            {
              x: u.isHighlighted ? 1.08 : 1,
              y: u.isHighlighted ? 1.08 : 1,
              duration: 0.32,
              ease: "back.out(1.6)",
              immediateRender: false,
            },
            delay
          );
          tl.fromTo(
            u.node,
            { alpha: 0, y: -24 },
            {
              alpha: 1,
              y: 0,
              duration: 0.2,
              ease: "power3.out",
              immediateRender: false,
            },
            delay
          );
        }
      });

      sublineObj.nodes.forEach((row, rIdx) => {
        const targetY = row.y;
        tl.set(row, { alpha: 0, y: targetY + 45 }, 0);
        tl.set(row.scale, { x: 0.85, y: 0.85 }, 0);
        const rDelay = st + 0.22 + rIdx * 0.13;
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

    tl.set({}, {}, script.duration);
  }

  public renderFrame(
    script: ProjectScript,
    t: number,
    audio: EffectiveAudioSample,
    isExporting: boolean,
    isPlaying = false
  ): ActiveSceneState | null {
    this.activeVideoIds.clear();
    this.masterTimeline.seek(t, false);
    const activeState = computeActiveSceneState(script.markers, t);
    const activeIdx = activeState ? activeState.index : 0;
    const activeInst = this.sceneInstances[activeIdx];
    const marker = activeState ? activeState.marker : script.markers[0];
    const cachedTheme = activeInst?.theme ?? buildSceneTheme(marker);
    const theme: MarkerThemeColors = {
      accentCol: cachedTheme.accentCol,
      secCol: cachedTheme.secCol,
      isLight: cachedTheme.isLight,
    };

    // Allow per-scene audio reactivity override
    const sceneReact = marker.content.audioReactivity;
    const effAudio: EffectiveAudioSample =
      typeof sceneReact === "number" && Number.isFinite(sceneReact)
        ? {
            ...audio,
            bass: audio.bass * (sceneReact / Math.max(0.001, audio.reactivity || 1)),
            mid: audio.mid * (sceneReact / Math.max(0.001, audio.reactivity || 1)),
            high: audio.high * (sceneReact / Math.max(0.001, audio.reactivity || 1)),
            rms: audio.rms * (sceneReact / Math.max(0.001, audio.reactivity || 1)),
            transient: audio.transient * (sceneReact / Math.max(0.001, audio.reactivity || 1)),
            reactivity: sceneReact,
          }
        : audio;

    const bgSpeed = Number.isFinite(marker.content.bgSpeed)
      ? Math.max(0.2, Math.min(3.0, Number(marker.content.bgSpeed)))
      : 1.0;

    if (this.bgShaderEngine) {
      this.bgShaderEngine.render({
        time: t * bgSpeed,
        worldIndex: cachedTheme.worldIndex,
        bgVec: cachedTheme.bgVec,
        accentVec: cachedTheme.accentVec,
        secVec: cachedTheme.secVec,
        bgHex: cachedTheme.bgHex,
        accentHex: cachedTheme.accentHex,
        secHex: cachedTheme.secHex,
        bass: effAudio.bass,
        mid: effAudio.mid,
        high: effAudio.high,
        transient: effAudio.transient,
        isLight: cachedTheme.isLight,
      });
    }

    if (this.bgLayerContainer) {
      const bgDeg = marker.content.bgRotation ?? 0;
      const bgRad = (bgDeg * Math.PI) / 180;
      this.bgLayerContainer.rotation = bgRad;
      const cover = computeRotatedCoverScale(
        this.stageWidth,
        this.stageHeight,
        this.stageWidth,
        this.stageHeight,
        bgDeg
      );
      this.bgLayerContainer.scale.set(cover);
    }

    this.syncBackgroundMedia(marker, t, isExporting, isPlaying);

    if (this.bgGraphics && this.bgAdditiveGraphics) {
      renderVectorBackground(
        this.bgGraphics,
        this.bgAdditiveGraphics,
        t * bgSpeed,
        marker,
        effAudio,
        theme,
        this.stageWidth,
        this.stageHeight
      );
    }

    this.syncMediaAnd25DAtTime(t, effAudio, isExporting, isPlaying);

    if (!isExporting) {
      this.mediaManager.pauseAllVideos(this.activeVideoIds);
    }

    if (this.particleGraphics) {
      renderDeterministicParticles(
        this.particleGraphics,
        this.particleBank,
        t,
        activeState,
        script.markers[0],
        effAudio,
        theme,
        this.stageWidth,
        this.stageHeight
      );
    }

    if (this.effectOverlayGraphics) {
      renderSceneEffectOverlay(
        this.effectOverlayGraphics,
        marker.content.sceneEffect || "none",
        t,
        effAudio,
        cachedTheme.accentCol,
        cachedTheme.secCol,
        this.stageWidth,
        this.stageHeight,
        marker.content.sceneEffectIntensity ?? 1.0
      );
    }

    this.applyCameraAndOverlays(t, effAudio, isExporting);

    if (this.app?.renderer) {
      this.app.renderer.render(this.app.stage);
    }

    return activeState;
  }

  private syncVideoElementForFrame(
    asset: NonNullable<ReturnType<MediaManager["get"]>>,
    dtInScene: number,
    isPlaying: boolean,
    isExporting: boolean
  ): void {
    if (
      asset.kind !== "video" ||
      !(asset.element instanceof HTMLVideoElement)
    ) {
      return;
    }

    this.activeVideoIds.add(asset.id);
    const vid = asset.element;
    vid.muted = true;
    vid.loop = true;
    vid.playsInline = true;

    if (isExporting) {
      if (!vid.paused) vid.pause();
      if (vid.readyState >= 2) {
        this.mediaManager.drawVideoFrame(asset);
      }
      return;
    }

    if (vid.readyState < 2) return;

    const rawDur =
      Number.isFinite(vid.duration) && vid.duration > 0
        ? vid.duration
        : asset.duration || 5;
    const vDur = Math.max(0.1, rawDur);
    const localT = ((dtInScene % vDur) + vDur) % vDur;

    if (isPlaying) {
      this.pendingVideoSeekTargets.delete(asset.id);
      if (vid.paused) {
        const diff = Math.abs(vid.currentTime - localT);
        if (diff > 0.12 && diff < Math.max(0.2, vDur - 0.12)) {
          vid.currentTime = localT;
        }
        vid.play().catch(() => {});
      } else {
        const diff = Math.abs(vid.currentTime - localT);
        if (diff > 0.45 && diff < Math.max(0.5, vDur - 0.45)) {
          vid.currentTime = localT;
        }
      }
      if (!vid.seeking) {
        this.mediaManager.drawVideoFrame(asset);
      }
      return;
    }

    // Paused / scrubbing mode
    if (!vid.paused) {
      vid.pause();
    }
    const clampedTarget = Math.min(localT, Math.max(0, vDur - 0.02));
    const diff = Math.abs(vid.currentTime - clampedTarget);
    if (diff > 0.04) {
      const pending = this.pendingVideoSeekTargets.get(asset.id);
      if (
        !vid.seeking ||
        pending === undefined ||
        Math.abs(pending - clampedTarget) > 0.08
      ) {
        this.pendingVideoSeekTargets.set(asset.id, clampedTarget);
        const onSeeked = () => {
          vid.removeEventListener("seeked", onSeeked);
          this.pendingVideoSeekTargets.delete(asset.id);
          this.mediaManager.drawVideoFrame(asset);
          this.onAsyncFrameReady?.();
        };
        vid.addEventListener("seeked", onSeeked, { once: true });
        vid.currentTime = clampedTarget;
      }
    } else if (!vid.seeking) {
      this.mediaManager.drawVideoFrame(asset);
    }
  }

  private syncBackgroundMedia(
    marker: SceneMarker,
    t: number,
    isExporting: boolean,
    isPlaying: boolean
  ): void {
    if (!this.bgMediaSprite || !this.bgMediaScrim) return;
    const bgId = marker.content.bgMediaId || "";
    const asset = bgId ? this.mediaManager.get(bgId) : undefined;
    if (!asset?.texture) {
      this.bgMediaSprite.visible = false;
      this.bgMediaScrim.visible = false;
      this.activeBgMediaId = "";
      return;
    }

    const dt = Math.max(0, t - marker.startTime);
    this.syncVideoElementForFrame(asset, dt, isPlaying, isExporting);

    if (
      this.activeBgMediaId !== bgId ||
      this.bgMediaSprite.texture !== asset.texture
    ) {
      this.activeBgMediaId = bgId;
      this.bgMediaSprite.texture = asset.texture;
    }

    // Enforce cover top-center alignment & uniform aspect-preserving scale
    const nW = Math.max(
      1,
      asset.texture.source?.pixelWidth || asset.texture.width || this.stageWidth
    );
    const nH = Math.max(
      1,
      asset.texture.source?.pixelHeight || asset.texture.height || this.stageHeight
    );
    const coverScale = Math.max(this.stageWidth / nW, this.stageHeight / nH);
    this.bgMediaSprite.anchor.set(0.5, 0);
    this.bgMediaSprite.position.set(this.stageWidth * 0.5, 0);
    this.bgMediaSprite.rotation = 0;
    this.bgMediaSprite.scale.set(coverScale);

    const opacity =
      typeof marker.content.bgMediaOpacity === "number"
        ? Math.max(0, Math.min(1, marker.content.bgMediaOpacity))
        : 0.75;
    this.bgMediaSprite.alpha = opacity;
    this.bgMediaSprite.visible = opacity > 0.01;
    this.bgMediaScrim.visible = opacity > 0.01;
    this.bgMediaScrim.alpha = Math.min(0.65, opacity * 0.55);
  }

  public syncMediaAnd25DAtTime(
    t: number,
    audio: EffectiveAudioSample,
    isExporting = false,
    isPlaying = false
  ): void {
    for (const rec of this.sceneInstances) {
      if (!rec.container.visible) continue;

      const textPulse = 1 + audio.bass * 0.045;
      for (const unit of rec.headlineObj.units) {
        if (unit.isHighlighted && unit.node.alpha > 0.85) {
          unit.node.scale.set(1.08 * textPulse);
        }
      }

      rec.headlineObj.container.rotation =
        ((rec.marker.content.headlineRotation ?? 0) * Math.PI) / 180;
      rec.sublineObj.container.rotation =
        ((rec.marker.content.sublineRotation ?? 0) * Math.PI) / 180;
      rec.mediaContainer.rotation =
        ((rec.marker.content.mediaRotation ?? 0) * Math.PI) / 180;

      if (!rec.mediaSprite) continue;

      const dt = Math.max(0, t - rec.marker.startTime);
      const floatY = Math.sin(t * 2.2) * 16 - audio.bass * 14;
      let tiltRot =
        Math.sin(t * 1.4) * 0.036 + audio.mid * 0.022 * Math.sin(t * 5.5);

      if (rec.mediaCard && rec.cardSpec) {
        const loadedGallery = rec.loadedGalleryIds;
        let popScale = 1;
        if (loadedGallery.length > 0) {
          const slotDur = Math.max(
            0.5,
            rec.marker.duration / loadedGallery.length
          );
          const slotIdx = Math.min(
            loadedGallery.length - 1,
            Math.floor(dt / slotDur)
          );
          const slotLocal = dt - slotIdx * slotDur;
          const targetId = loadedGallery[slotIdx];
          const targetAsset = this.mediaManager.get(targetId);

          if (targetAsset?.texture && rec.activeGalleryId !== targetId) {
            rec.activeGalleryId = targetId;
            rec.mediaSprite.texture = targetAsset.texture;
            const iW = rec.cardSpec.width - 20;
            const iH = rec.cardSpec.height - 20;
            const nW = targetAsset.texture.width || 600;
            const nH = targetAsset.texture.height || 800;
            rec.mediaBaseScale = Math.max(iW / nW, iH / nH);
            rec.mediaSprite.scale.set(rec.mediaBaseScale);
          }

          if (rec.mediaBadgeText && targetAsset) {
            const suffix =
              loadedGallery.length > 1
                ? `  ·  ${slotIdx + 1}/${loadedGallery.length}`
                : "";
            const nextBadge = `${targetAsset.name.toUpperCase()}${suffix}`;
            if (rec.lastBadgeText !== nextBadge) {
              rec.lastBadgeText = nextBadge;
              rec.mediaBadgeText.text = nextBadge;
            }
          }

          if (loadedGallery.length > 1 && slotLocal < 0.28) {
            const p = slotLocal / 0.28;
            popScale = 0.88 + 0.12 * (1 - (1 - p) ** 3);
            tiltRot += (slotIdx % 2 === 0 ? -1 : 1) * (1 - p) * 0.06;
          }
        }
        rec.mediaCard.y = floatY;
        rec.mediaCard.rotation = tiltRot;
        rec.mediaCard.scale.set(popScale * (1 + audio.bass * 0.042));
      } else {
        rec.mediaSprite.y = floatY;
        rec.mediaSprite.rotation = tiltRot;
        if (rec.mediaBaseScale) {
          rec.mediaSprite.scale.set(
            rec.mediaBaseScale * (1 + audio.bass * 0.06)
          );
        }
      }

      if (rec.mediaHalo) {
        rec.mediaHalo.rotation = t * (0.65 + audio.mid * 0.55);
        rec.mediaHalo.scale.set(1 + 0.04 * Math.sin(t * 3.1) + audio.bass * 0.11);
      }

      const activeAsset = this.mediaManager.get(
        rec.activeGalleryId || rec.marker.content.mediaId
      );
      if (activeAsset?.kind === "video") {
        this.syncVideoElementForFrame(activeAsset, dt, isPlaying, isExporting);
      }
    }
  }

  private applyCameraAndOverlays(
    t: number,
    audio: EffectiveAudioSample,
    isExporting: boolean
  ): void {
    if (!this.cameraContainer || !this.scenesLayer) return;

    const audioShake = audio.transient > 0.42 ? (audio.transient - 0.42) * 18 : 0;
    const shake = evaluateCameraShakeAtTime(
      t,
      this.camState.shakeAmp + audioShake
    );
    const beatZoom = 1 + audio.bass * 0.032;
    this.cameraContainer.position.set(
      this.camState.x + shake.dx,
      this.camState.y + shake.dy
    );
    this.cameraContainer.scale.set(this.camState.scale * beatZoom);
    this.cameraContainer.rotation = this.camState.rotation + shake.drot;

    if (isExporting && this.camState.portalBlur > 0.35) {
      if (!this.sharedBlurFilter) {
        this.sharedBlurFilter = new PIXI.BlurFilter({
          strength: this.camState.portalBlur,
          quality: 2,
        });
      }
      this.sharedBlurFilter.strength = this.camState.portalBlur;
      this.scenesLayer.filters = [this.sharedBlurFilter];
    } else if (this.scenesLayer.filters) {
      this.scenesLayer.filters = null;
    }

    if (this.portalOverlayGraphics) {
      const totalFlash = Math.min(
        0.42,
        this.camState.flashAlpha +
          (audio.transient > 0.72 ? (audio.transient - 0.72) * 0.16 : 0)
      );
      if (totalFlash > 0.01) {
        this.portalOverlayGraphics.clear();
        this.portalOverlayGraphics
          .rect(0, 0, this.stageWidth, this.stageHeight)
          .fill({ color: 0xffffff, alpha: totalFlash });
        this.hadPortalFlash = true;
      } else if (this.hadPortalFlash) {
        this.portalOverlayGraphics.clear();
        this.hadPortalFlash = false;
      }
    }
  }
}
