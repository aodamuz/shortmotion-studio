import * as PIXI from "pixi.js";
import gsap from "gsap";
import { CustomEase } from "gsap/CustomEase";
import { CustomWiggle } from "gsap/CustomWiggle";
import { EasePack, ExpoScaleEase } from "gsap/EasePack";
import {
  computeActiveSceneState,
  hexToInt,
  intColorToVec3,
  isColorBright,
} from "../core/math";
import {
  createParticleSeedBank,
  evaluateCameraShakeAtTime,
} from "../core/particles";
import type { MediaManager } from "../media/media-manager";
import type {
  ActiveSceneState,
  BackgroundShaderEngine,
  BgState,
  CameraState,
  CardSpec,
  EffectiveAudioSample,
  ParticleSeedBank,
  ProjectScript,
  SceneRenderInstance,
} from "../types";
import {
  renderDeterministicParticles,
  renderVectorBackground,
} from "./scene-effects";
import { createBackgroundShaderEngine, WORLD_TO_INDEX } from "./shader-bg";
import { createKineticHeadline, createSublineGroup } from "./typography";

let pluginsRegistered = false;

export function registerGsapPlugins(): void {
  if (pluginsRegistered) return;
  gsap.registerPlugin(CustomEase, CustomWiggle, EasePack, ExpoScaleEase);
  try {
    CustomWiggle.create("impactWiggle", { wiggles: 9, type: "easeOut" });
  } catch {
    // Fallback handled deterministically
  }
  pluginsRegistered = true;
}

export class StageEngine {
  public app: PIXI.Application | null = null;
  public sceneInstances: SceneRenderInstance[] = [];

  private bgShaderEngine: BackgroundShaderEngine | null = null;
  private bgGraphics: PIXI.Graphics | null = null;
  private bgAdditiveGraphics: PIXI.Graphics | null = null;
  private cameraContainer: PIXI.Container | null = null;
  private scenesLayer: PIXI.Container | null = null;
  private particleGraphics: PIXI.Graphics | null = null;
  private portalOverlayGraphics: PIXI.Graphics | null = null;
  private sharedBlurFilter: PIXI.BlurFilter | null = null;
  private particleBank: ParticleSeedBank = { ambient: [], bursts: [] };
  private masterTimeline: gsap.core.Timeline = gsap.timeline({ paused: true });

  private readonly camState: CameraState = {
    x: 540,
    y: 960,
    scale: 1,
    rotation: 0,
    shakeAmp: 0,
    portalBlur: 0,
    flashAlpha: 0,
  };

  private readonly bgState: BgState = {
    bgColor: 0x09060e,
    accentColor: 0xff4d2e,
    secondaryColor: 0xf59e0b,
    bgWorld: "sonic-shockwave",
    gridMode: "beams",
    pulse: 0,
  };

  constructor(private readonly mediaManager: MediaManager) {
    registerGsapPlugins();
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

    this.bgShaderEngine = createBackgroundShaderEngine(360, 640);
    const bgShaderSprite = new PIXI.Sprite(this.bgShaderEngine.texture);
    bgShaderSprite.width = 1080;
    bgShaderSprite.height = 1920;
    rootStage.addChild(bgShaderSprite);

    this.bgGraphics = new PIXI.Graphics();
    rootStage.addChild(this.bgGraphics);

    this.bgAdditiveGraphics = new PIXI.Graphics();
    this.bgAdditiveGraphics.blendMode = "add";
    rootStage.addChild(this.bgAdditiveGraphics);

    this.cameraContainer = new PIXI.Container();
    this.cameraContainer.pivot.set(540, 960);
    this.cameraContainer.position.set(540, 960);
    rootStage.addChild(this.cameraContainer);

    this.scenesLayer = new PIXI.Container();
    this.cameraContainer.addChild(this.scenesLayer);

    this.particleGraphics = new PIXI.Graphics();
    this.particleGraphics.blendMode = "add";
    rootStage.addChild(this.particleGraphics);

    this.portalOverlayGraphics = new PIXI.Graphics();
    rootStage.addChild(this.portalOverlayGraphics);
  }

  public get canvas(): HTMLCanvasElement | null {
    return this.app?.canvas ?? null;
  }

  public rebuild(script: ProjectScript): void {
    if (!this.app || !this.scenesLayer) return;

    while (this.scenesLayer.children.length > 0) {
      const child = this.scenesLayer.removeChildAt(0);
      child.destroy({ children: true });
    }
    this.sceneInstances = [];
    this.particleBank = createParticleSeedBank(script.markers, 110, 42);

    this.masterTimeline.kill();
    this.masterTimeline = gsap.timeline({ paused: true });

    this.camState.x = 540;
    this.camState.y = 960;
    this.camState.scale = 1;
    this.camState.rotation = 0;
    this.camState.shakeAmp = 0;
    this.camState.portalBlur = 0;
    this.camState.flashAlpha = 0;

    this.masterTimeline.set(
      this.camState,
      {
        x: 540,
        y: 960,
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
      sceneContainer.pivot.set(540, 960);
      sceneContainer.position.set(540, 960);
      sceneContainer.visible = idx === 0;
      sceneContainer.alpha = idx === 0 ? 1 : 0;

      const portalMask = new PIXI.Graphics();
      portalMask.visible = false;
      this.scenesLayer!.addChild(sceneContainer);
      this.scenesLayer!.addChild(portalMask);

      const mediaContainer = new PIXI.Container();
      mediaContainer.position.set(
        540,
        marker.type === "cta-closer" ? 1310 : 955
      );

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
        const haloRad = isCta ? 275 : 340;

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
          const cardW = isCta ? 440 : 550;
          const cardH = isCta ? 585 : 730;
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
      if (mediaSprite && marker.type === "product-showcase") {
        headlineObj.container.position.set(540, 290);
      } else if (marker.type === "cta-closer") {
        headlineObj.container.position.set(540, mediaSprite ? 320 : 560);
      } else {
        headlineObj.container.position.set(540, 840);
      }
      sceneContainer.addChild(headlineObj.container);

      const sublineObj = createSublineGroup(marker);
      if (marker.type === "product-showcase") {
        sublineObj.container.position.set(540, 1480);
      } else if (marker.type === "cta-closer") {
        sublineObj.container.position.set(540, mediaSprite ? 635 : 880);
      } else {
        sublineObj.container.position.set(540, 1320);
      }
      sceneContainer.addChild(sublineObj.container);

      const prevRecord = idx > 0 ? this.sceneInstances[idx - 1] : null;
      this.sceneInstances.push({
        marker,
        container: sceneContainer,
        portalMask,
        mediaContainer,
        mediaSprite,
        mediaCard,
        mediaBadgeText,
        cardSpec,
        activeGalleryId: initialMediaId || "",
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
          { visible: false, alpha: 0, x: 540, y: 960, scale: 1, rotation: 0 },
          0
        );
        tl.set(sceneContainer.scale, { x: 1, y: 1 }, 0);
      }

      tl.to(
        this.bgState,
        {
          bgColor: hexToInt(marker.content.bgColor || "#070910"),
          accentColor: hexToInt(marker.content.accentColor || "#FF4D2E"),
          duration: 0.35,
          ease: "power2.out",
          immediateRender: false,
          onStart: () => {
            this.bgState.gridMode = marker.content.gridMode || "beams";
          },
        },
        st
      );

      if (idx > 0) {
        const trans = marker.transition;
        if (trans === "portal-x1000" && prevRecord) {
          const portalDur = Math.min(0.75, dur * 0.35);
          const portalStart = Math.max(0, st - portalDur * 0.55);
          const portalProxy = { u: 0 };

          tl.set(sceneContainer, { visible: true, alpha: 1 }, portalStart);
          const expoOutEase = ExpoScaleEase
            ? ExpoScaleEase.config(1, 1000)
            : "expo.in";
          const expoInEase = ExpoScaleEase
            ? ExpoScaleEase.config(0.012, 1)
            : "expo.out";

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
                  const rad = Math.max(24, 1350 * portalProxy.u ** 1.1);
                  portalMask.clear();
                  portalMask
                    .circle(540, 960, rad)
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
            { x: 540 },
            {
              x: -580,
              duration: 0.28,
              ease: "power3.in",
              immediateRender: false,
            },
            Math.max(0, st - 0.26)
          );
          tl.set(prevRecord.container, { visible: false }, st + 0.02);
          tl.fromTo(
            sceneContainer,
            { x: 1660 },
            {
              x: 540,
              duration: 0.42,
              ease: "expo.out",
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
        tl.set(mediaContainer, { alpha: 0 }, 0);
        tl.set(mediaContainer.scale, { x: 0.45, y: 0.45 }, 0);
        tl.fromTo(
          mediaContainer.scale,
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
    isExporting: boolean
  ): ActiveSceneState | null {
    this.masterTimeline.seek(t, false);
    const activeState = computeActiveSceneState(script.markers, t);
    const marker = activeState ? activeState.marker : script.markers[0];

    if (this.bgShaderEngine) {
      const bgCol = hexToInt(marker.content.bgColor || "#09060E");
      const accentCol = hexToInt(marker.content.accentColor || "#FF4D2E");
      const secCol = hexToInt(marker.content.secondaryColor || "#38BDF8");
      const worldIndex =
        WORLD_TO_INDEX[marker.content.bgWorld] ??
        WORLD_TO_INDEX["sonic-shockwave"];
      const isLight =
        marker.type === "portal-climax" && isColorBright(marker.content.bgColor);

      this.bgShaderEngine.render({
        time: t,
        worldIndex,
        bgVec: intColorToVec3(bgCol),
        accentVec: intColorToVec3(accentCol),
        secVec: intColorToVec3(secCol),
        bgHex: marker.content.bgColor || "#09060E",
        accentHex: marker.content.accentColor || "#FF4D2E",
        secHex: marker.content.secondaryColor || "#38BDF8",
        bass: audio.bass,
        mid: audio.mid,
        high: audio.high,
        transient: audio.transient,
        isLight,
      });
    }

    if (this.bgGraphics && this.bgAdditiveGraphics) {
      renderVectorBackground(
        this.bgGraphics,
        this.bgAdditiveGraphics,
        t,
        marker,
        audio
      );
    }

    this.syncMediaAnd25DAtTime(t, audio);

    if (this.particleGraphics) {
      renderDeterministicParticles(
        this.particleGraphics,
        this.particleBank,
        t,
        activeState,
        script.markers[0],
        audio
      );
    }

    this.applyCameraAndOverlays(t, audio, isExporting);

    if (this.app?.renderer) {
      this.app.renderer.render(this.app.stage);
    }

    return activeState;
  }

  public syncMediaAnd25DAtTime(t: number, audio: EffectiveAudioSample): void {
    for (const rec of this.sceneInstances) {
      if (!rec.container.visible) continue;

      const textPulse = 1 + audio.bass * 0.045;
      for (const unit of rec.headlineObj.units) {
        if (unit.isHighlighted && unit.node.alpha > 0.85) {
          unit.node.scale.set(1.08 * textPulse);
        }
      }

      if (!rec.mediaSprite) continue;

      const dt = Math.max(0, t - rec.marker.startTime);
      const floatY = Math.sin(t * 2.2) * 16 - audio.bass * 14;
      let tiltRot =
        Math.sin(t * 1.4) * 0.036 + audio.mid * 0.022 * Math.sin(t * 5.5);

      if (rec.mediaCard && rec.cardSpec) {
        const loadedGallery = rec.cardSpec.galleryIds.filter((gid) =>
          Boolean(this.mediaManager.get(gid)?.texture)
        );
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
            rec.mediaBadgeText.text = `${targetAsset.name.toUpperCase()}${suffix}`;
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
      if (
        activeAsset?.kind === "video" &&
        activeAsset.element instanceof HTMLVideoElement &&
        activeAsset.canvas &&
        activeAsset.ctx &&
        activeAsset.texture &&
        activeAsset.element.readyState >= 2
      ) {
        const vid = activeAsset.element;
        const vDur = Math.max(0.1, vid.duration || 5);
        const localT = dt % vDur;
        if (Math.abs(vid.currentTime - localT) > 0.03) {
          vid.currentTime = localT;
        }
        activeAsset.ctx.clearRect(
          0,
          0,
          activeAsset.canvas.width,
          activeAsset.canvas.height
        );
        activeAsset.ctx.drawImage(
          vid,
          0,
          0,
          activeAsset.canvas.width,
          activeAsset.canvas.height
        );
        activeAsset.texture.source.update();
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
      this.portalOverlayGraphics.clear();
      const totalFlash = Math.min(
        0.42,
        this.camState.flashAlpha +
          (audio.transient > 0.72 ? (audio.transient - 0.72) * 0.16 : 0)
      );
      if (totalFlash > 0.01) {
        this.portalOverlayGraphics
          .rect(0, 0, 1080, 1920)
          .fill({ color: 0xffffff, alpha: totalFlash });
      }
    }
  }
}
