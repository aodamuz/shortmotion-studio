import * as PIXI from "pixi.js";
import gsap from "gsap";
import {
  clamp,
  computeActiveSceneState,
  computeRotatedCoverScale,
  getStageDimensions,
  resolveGallerySlotIndex,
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
  EffectiveAudioSample,
  ParticleSeedBank,
  ProjectScript,
  SceneMarker,
  SceneRenderInstance,
} from "@studio/types";
import {
  applySceneInstanceLive,
  buildSceneInstance,
  buildSceneTheme,
} from "./scene-builder";
import {
  type MarkerThemeColors,
  renderDeterministicParticles,
  renderSceneEffectOverlay,
  renderVectorBackground,
} from "./scene-effects";
import { createBackgroundShaderEngine } from "./shader-bg";
import { buildMasterTimeline, registerGsapPlugins } from "./timeline-builder";

export { requiresEngineRebuild } from "./scene-builder";
export { registerGsapPlugins };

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
    if (this.app) {
      this.attachToViewport(viewportEl);
      return;
    }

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
    this.app.ticker.stop();

    this.attachToViewport(viewportEl);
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
    this.bgMediaScrim
      .rect(0, 0, 1080, 1920)
      .fill({ color: 0x05070d, alpha: 0.36 });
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

  public attachToViewport(viewportEl: HTMLElement): void {
    const canvas = this.app?.canvas;
    if (canvas && canvas.parentElement !== viewportEl) {
      viewportEl.appendChild(canvas);
    }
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

    const shaderW = dims.aspectRatio === "16:9" ? 640 : 360;
    const shaderH = dims.aspectRatio === "16:9" ? 360 : 640;
    this.bgShaderEngine?.resize(shaderW, shaderH);

    if (this.bgLayerContainer) {
      this.bgLayerContainer.pivot.set(dims.cx, dims.cy);
      this.bgLayerContainer.position.set(dims.cx, dims.cy);
    }
    if (this.bgShaderSprite) {
      this.bgShaderSprite.position.set(dims.cx, dims.cy);
      this.bgShaderSprite.scale.set(
        Math.max(dims.width / shaderW, dims.height / shaderH)
      );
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

  public updateScriptLive(script: ProjectScript): void {
    if (this.sceneInstances.length !== script.markers.length) {
      this.rebuild(script);
      return;
    }
    this.syncStageDimensions(script);

    let burstColorsChanged = false;
    for (let i = 0; i < script.markers.length; i++) {
      const nextMarker = script.markers[i];
      const inst = this.sceneInstances[i];
      if (inst.marker.content.accentColor !== nextMarker.content.accentColor) {
        burstColorsChanged = true;
      }
      applySceneInstanceLive(inst, nextMarker, this.stageWidth, this.stageHeight);
    }

    if (burstColorsChanged) {
      this.particleBank = createParticleSeedBank(
        script.markers,
        110,
        42,
        this.stageWidth,
        this.stageHeight
      );
    }
  }

  public rebuild(script: ProjectScript): void {
    if (!this.app || !this.scenesLayer) return;
    this.syncStageDimensions(script);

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

    this.particleBank = createParticleSeedBank(
      script.markers,
      110,
      42,
      this.stageWidth,
      this.stageHeight
    );

    this.masterTimeline.kill();

    this.sceneInstances = script.markers.map(
      (marker: SceneMarker, idx: number) =>
      buildSceneInstance(
        marker,
        idx,
        this.stageWidth,
        this.stageHeight,
        this.scenesLayer!,
        this.mediaManager
      )
    );

    this.masterTimeline = buildMasterTimeline(
      this.sceneInstances,
      this.camState,
      this.stageWidth,
      this.stageHeight,
      script.duration
    );
  }

  public renderFrame(
    script: ProjectScript,
    t: number,
    audio: EffectiveAudioSample,
    isExporting: boolean,
    isPlaying: boolean = false
  ): ActiveSceneState | null {
    this.activeVideoIds.clear();
    this.masterTimeline.seek(t, false);

    for (const rec of this.sceneInstances) {
      if (!rec.container.visible && rec.container.mask) {
        rec.container.mask = null;
        rec.portalMask.visible = false;
      }
    }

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

    const bgSpeed = Number.isFinite(marker.content.bgSpeed)
      ? clamp(Number(marker.content.bgSpeed), 0.2, 3.0)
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
        bass: audio.bass,
        mid: audio.mid,
        high: audio.high,
        transient: audio.transient,
        isLight: cachedTheme.isLight,
      });
    }

    if (this.bgLayerContainer) {
      const bgDeg = marker.content.bgRotation ?? 0;
      this.bgLayerContainer.rotation = (bgDeg * Math.PI) / 180;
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
        audio,
        theme,
        this.stageWidth,
        this.stageHeight
      );
    }

    this.syncMediaAnd25DAtTime(t, audio, isExporting, isPlaying);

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
        audio,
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
        audio,
        cachedTheme.accentCol,
        cachedTheme.secCol,
        this.stageWidth,
        this.stageHeight,
        marker.content.sceneEffectIntensity ?? 1.0
      );
    }

    this.applyCameraAndOverlays(t, audio, isExporting);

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
        ? clamp(marker.content.bgMediaOpacity, 0, 1)
        : 0.75;
    this.bgMediaSprite.alpha = opacity;
    this.bgMediaSprite.visible = opacity > 0.01;
    this.bgMediaScrim.visible = opacity > 0.01;
    this.bgMediaScrim.alpha = Math.min(0.65, opacity * 0.55);
  }

  public syncMediaAnd25DAtTime(
    t: number,
    audio: EffectiveAudioSample,
    isExporting: boolean = false,
    isPlaying: boolean = false
  ): void {
    for (const rec of this.sceneInstances) {
      if (!rec.container.visible) continue;

      const textPulse = 1 + audio.bass * 0.045;
      for (const unit of rec.headlineObj.units) {
        if (unit.isHighlighted) {
          unit.pulseNode.scale.set(1.08 * textPulse);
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

      let popScale = 1;
      if (rec.cardSpec) {
        const loadedGallery = rec.loadedGalleryIds;
        if (loadedGallery.length > 0) {
          const slotIdx = resolveGallerySlotIndex(
            loadedGallery.length,
            rec.marker.duration,
            dt
          );
          const slotDur = Math.max(
            1.15,
            Math.max(0.2, rec.marker.duration) / loadedGallery.length
          );
          const slotLocal = dt - slotIdx * slotDur;
          const targetId = loadedGallery[slotIdx];
          const targetAsset = this.mediaManager.get(targetId);

          if (targetAsset?.texture && rec.activeGalleryId !== targetId) {
            rec.activeGalleryId = targetId;
            rec.mediaSprite.texture = targetAsset.texture;
            const nW = targetAsset.texture.width || 600;
            const nH = targetAsset.texture.height || 800;
            if (rec.mediaCard) {
              const iW = rec.cardSpec.width - 20;
              const iH = rec.cardSpec.height - 20;
              rec.mediaBaseScale = Math.max(iW / nW, iH / nH);
            } else {
              rec.mediaBaseScale = Math.min(
                rec.cardSpec.width / nW,
                rec.cardSpec.height / nH
              );
            }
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
      }

      if (rec.mediaCard) {
        rec.mediaCard.y = floatY;
        rec.mediaCard.rotation = tiltRot;
        rec.mediaCard.scale.set(popScale * (1 + audio.bass * 0.042));
      } else {
        rec.mediaSprite.y = floatY;
        rec.mediaSprite.rotation = tiltRot;
        if (rec.mediaBaseScale) {
          rec.mediaSprite.scale.set(
            rec.mediaBaseScale * popScale * (1 + audio.bass * 0.06)
          );
        }
      }

      if (rec.mediaHalo) {
        rec.mediaHalo.rotation = t * (0.65 + audio.mid * 0.55);
        rec.mediaHalo.scale.set(
          1 + 0.04 * Math.sin(t * 3.1) + audio.bass * 0.11
        );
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

    const audioShake =
      audio.transient > 0.42 ? (audio.transient - 0.42) * 18 : 0;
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

  public dispose(): void {
    this.masterTimeline.kill();
    this.pendingVideoSeekTargets.clear();
    this.activeVideoIds.clear();
    this.bgShaderEngine?.dispose();
    this.bgShaderEngine = null;
    if (this.app) {
      this.app.destroy(true, { children: true });
      this.app = null;
    }
    this.sceneInstances = [];
  }
}
