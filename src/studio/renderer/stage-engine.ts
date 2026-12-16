import * as PIXI from "pixi.js";
import {
  clamp,
  computeRotatedCoverScale,
  getStageDimensions,
  hexToInt,
} from "@studio/core/math";
import {
  createParticleSeedBank,
  evaluateCameraShakeAtTime,
} from "@studio/core/particles";
import {
  applySceneAudioReaction,
  evaluateActiveScenesAtTime,
  resolveVideoPlaybackState,
} from "@studio/core/timeline-math";
import type { MediaManager } from "@studio/media/media-manager";
import type {
  ActiveSceneState,
  AudioFrameSample,
  BackgroundShaderEngine,
  EffectiveAudioSample,
  ParticleSeedBank,
  ProjectScript,
  SceneLayerType,
  SceneMarker,
  SceneRenderInstance,
} from "@studio/types";
import { drawProceduralProductFrame } from "./procedural-product";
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
import {
  evaluateHeadlineKineticAtTime,
  evaluateLayerAnimationState,
  evaluateSceneCameraRig,
  evaluateSceneTransitionState,
} from "./timeline-builder";

export { requiresEngineRebuild } from "./scene-builder";

export interface StageHitTestResult {
  markerId: string;
  layer: SceneLayerType | "subline";
  currentX: number;
  currentY: number;
}

export class StageEngine {
  public app: PIXI.Application | null = null;
  public sceneInstances: SceneRenderInstance[] = [];

  private scenesLayer: PIXI.Container | null = null;
  private shaderPool: BackgroundShaderEngine[] = [];
  private sharedBlurFilter: PIXI.BlurFilter | null = null;
  private particleBank: ParticleSeedBank = { ambient: [], bursts: [] };
  private stageWidth = 1080;
  private stageHeight = 1920;
  private onAsyncFrameReady: (() => void) | null = null;
  private readonly activeVideoIds = new Set<string>();
  private readonly pendingVideoSeekTargets = new Map<string, number>();

  constructor(private readonly mediaManager: MediaManager) {}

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
      backgroundColor: 0x05070d,
      preserveDrawingBuffer: true,
      antialias: true,
      resolution: 1,
      autoDensity: false,
    });
    this.app.ticker.stop();

    this.attachToViewport(viewportEl);

    this.scenesLayer = new PIXI.Container();
    this.app.stage.addChild(this.scenesLayer);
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

  public get dimensions(): { width: number; height: number } {
    return { width: this.stageWidth, height: this.stageHeight };
  }

  private getPooledShaderEngine(slotIndex: number): BackgroundShaderEngine {
    const shaderW = this.stageWidth > this.stageHeight ? 640 : 360;
    const shaderH = this.stageWidth > this.stageHeight ? 360 : 640;
    while (this.shaderPool.length <= slotIndex) {
      this.shaderPool.push(createBackgroundShaderEngine(shaderW, shaderH));
    }
    return this.shaderPool[slotIndex];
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
    for (const eng of this.shaderPool) {
      eng.resize(shaderW, shaderH);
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
      if (inst.marker.markerColor !== nextMarker.markerColor) {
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

    this.particleBank = createParticleSeedBank(
      script.markers,
      110,
      42,
      this.stageWidth,
      this.stageHeight
    );

    this.sceneInstances = script.markers.map((marker, idx) =>
      buildSceneInstance(
        marker,
        idx,
        this.stageWidth,
        this.stageHeight,
        this.scenesLayer!,
        this.mediaManager
      )
    );
  }

  public hitTestStageLayer(
    stageX: number,
    stageY: number,
    preferredMarkerId?: string
  ): StageHitTestResult | null {
    const CX = this.stageWidth * 0.5;
    const CY = this.stageHeight * 0.5;

    // Inspect visible scenes top-most first (reverse scenesLayer draw order)
    const visibleInstances: SceneRenderInstance[] = [];
    if (this.scenesLayer) {
      for (const inst of this.sceneInstances) {
        if (inst.container.visible) visibleInstances.push(inst);
      }
      visibleInstances.sort((a, b) => {
        if (preferredMarkerId) {
          if (a.marker.id === preferredMarkerId && b.marker.id !== preferredMarkerId) return 1;
          if (b.marker.id === preferredMarkerId && a.marker.id !== preferredMarkerId) return -1;
        }
        return (
          this.scenesLayer!.getChildIndex(a.container) -
          this.scenesLayer!.getChildIndex(b.container)
        );
      });
    }

    for (let s = visibleInstances.length - 1; s >= 0; s--) {
      const inst = visibleInstances[s];
      for (const handle of inst.dragHandles) {
        const layerCfg = inst.marker.layers;
        let lx = 0;
        let ly = 0;
        if (handle.layer === "text") {
          lx = layerCfg.text.x;
          ly = layerCfg.text.y;
        } else if (handle.layer === "subline") {
          lx = layerCfg.text.sublineX;
          ly = layerCfg.text.sublineY;
        } else if (handle.layer === "video") {
          lx = layerCfg.video.x;
          ly = layerCfg.video.y;
        } else if (handle.layer === "image") {
          lx = layerCfg.image.x;
          ly = layerCfg.image.y;
        } else if (handle.layer === "procedural") {
          lx = layerCfg.procedural.x;
          ly = layerCfg.procedural.y;
        }

        const cx = CX + lx;
        const cy = CY + ly;
        if (
          Math.abs(stageX - cx) <= Math.max(85, handle.halfW) &&
          Math.abs(stageY - cy) <= Math.max(60, handle.halfH)
        ) {
          return {
            markerId: inst.marker.id,
            layer: handle.layer,
            currentX: lx,
            currentY: ly,
          };
        }
      }
    }

    return null;
  }

  public renderFrame(
    script: ProjectScript,
    t: number,
    rawAudio: AudioFrameSample,
    isExporting: boolean,
    isPlaying = false
  ): { activeState: ActiveSceneState | null; topAudio: EffectiveAudioSample } {
    this.activeVideoIds.clear();

    for (const inst of this.sceneInstances) {
      inst.container.visible = false;
      inst.container.alpha = 0;
      inst.container.mask = null;
      inst.portalMask.visible = false;
    }

    const activeState = evaluateActiveScenesAtTime(script.markers, t);
    const activeEntries = activeState?.activeEntries ?? [];
    const instanceById = new Map<string, SceneRenderInstance>();
    for (const inst of this.sceneInstances) {
      instanceById.set(inst.marker.id, inst);
    }

    let shaderSlot = 0;
    let topAudio: EffectiveAudioSample = applySceneAudioReaction(
      rawAudio,
      activeState?.marker,
      script.audioReactivity
    );

    // Draw bottom-to-top so top channels (lower trackIndex) naturally render on top
    for (let i = 0; i < activeEntries.length; i++) {
      const entry = activeEntries[i];
      const inst = instanceById.get(entry.marker.id);
      if (!inst) continue;

      if (this.scenesLayer) {
        // Keep scene container drawn in exact drawSorted order (portalMask right after)
        this.scenesLayer.addChild(inst.container);
        this.scenesLayer.addChild(inst.portalMask);
      }

      const sceneAudio = applySceneAudioReaction(
        rawAudio,
        entry.marker,
        script.audioReactivity
      );
      if (i === activeEntries.length - 1) {
        topAudio = sceneAudio;
      }

      this.renderSceneInstanceAtTime(
        inst,
        entry.marker,
        entry.dt,
        entry.overlapAlpha,
        t,
        sceneAudio,
        isExporting,
        isPlaying,
        entry.index === 0,
        () => this.getPooledShaderEngine(Math.min(3, shaderSlot++))
      );
    }

    if (!isExporting) {
      this.mediaManager.pauseAllVideos(this.activeVideoIds);
    }

    if (this.app?.renderer) {
      this.app.renderer.render(this.app.stage);
    }

    // Recompute drag handles after visible positions settled
    for (const entry of activeEntries) {
      const inst = instanceById.get(entry.marker.id);
      if (inst) {
        // Keep approximate handle bounds refreshed
        const b = inst.headlineObj.container.getLocalBounds();
        for (const h of inst.dragHandles) {
          if (h.layer === "text") {
            h.halfW =
              Math.max(180, (b.width || 420) * 0.55) *
              (inst.marker.layers.text.scale || 1);
            h.halfH =
              Math.max(85, (b.height || 160) * 0.55) *
              (inst.marker.layers.text.scale || 1);
          }
        }
      }
    }

    return { activeState, topAudio };
  }

  private renderSceneInstanceAtTime(
    inst: SceneRenderInstance,
    marker: SceneMarker,
    dt: number,
    overlapAlpha: number,
    globalTime: number,
    audio: EffectiveAudioSample,
    isExporting: boolean,
    isPlaying: boolean,
    isFirstScene: boolean,
    claimShaderEngine: () => BackgroundShaderEngine
  ): void {
    const CX = this.stageWidth * 0.5;
    const CY = this.stageHeight * 0.5;
    const targets = marker.audioReaction.targets;

    const audioBg: EffectiveAudioSample = targets.bgAndParticles
      ? audio
      : { ...audio, reactivity: 0, bass: 0, mid: 0, high: 0, rms: 0, transient: 0 };

    // 1. Transition & Portal mask
    const trans = evaluateSceneTransitionState(
      marker.transition,
      dt,
      marker.duration,
      overlapAlpha,
      this.stageWidth,
      this.stageHeight,
      isFirstScene
    );
    inst.container.visible = trans.alpha > 0.005;
    inst.container.alpha = trans.alpha;
    inst.transitionWrap.position.set(CX + trans.dx, CY + trans.dy);
    inst.transitionWrap.scale.set(trans.scale);
    inst.transitionWrap.rotation = trans.rotation;

    if (trans.maskKind === "circle" && trans.maskProgress < 0.98) {
      const rad = Math.max(
        24,
        Math.hypot(CX, CY) * 1.25 * Math.pow(trans.maskProgress, 1.05)
      );
      inst.portalMask.clear();
      inst.portalMask.circle(CX, CY, rad).fill({ color: 0xffffff, alpha: 1 });
      inst.portalMask.visible = true;
      inst.container.mask = inst.portalMask;
    } else if (trans.maskKind === "diamond" && trans.maskProgress < 0.98) {
      const s = Math.max(24, Math.hypot(CX, CY) * 1.45 * trans.maskProgress);
      inst.portalMask.clear();
      inst.portalMask
        .poly([CX, CY - s, CX + s, CY, CX, CY + s, CX - s, CY])
        .closePath()
        .fill({ color: 0xffffff, alpha: 1 });
      inst.portalMask.visible = true;
      inst.container.mask = inst.portalMask;
    } else {
      inst.container.mask = null;
      inst.portalMask.visible = false;
    }

    // 2. Camera rig + Audio reactivity (scalePulse, shake, rotateSwing, bounceY)
    const cam = evaluateSceneCameraRig(marker.camera, dt, marker.duration);
    const audioShakeAmp = targets.shake
      ? audio.transient > 0.36
        ? (audio.transient - 0.36) * 20
        : 0
      : 0;
    const shake = evaluateCameraShakeAtTime(
      globalTime,
      cam.shakeAmp + audioShakeAmp
    );
    const beatZoom = targets.scalePulse ? 1 + audio.bass * 0.042 : 1;
    const swingRot = targets.rotateSwing
      ? Math.sin(globalTime * 4.2) * audio.mid * 0.032
      : 0;
    const bounceOffsetY = targets.bounceY ? -audio.bass * 22 : 0;

    inst.cameraWrap.position.set(
      CX + cam.dx + shake.dx,
      CY + cam.dy + shake.dy + bounceOffsetY
    );
    inst.cameraWrap.scale.set(cam.scale * beatZoom);
    inst.cameraWrap.rotation = cam.rotation + shake.drot + swingRot;

    if (isExporting && trans.portalBlur > 0.35) {
      if (!this.sharedBlurFilter) {
        this.sharedBlurFilter = new PIXI.BlurFilter({
          strength: trans.portalBlur,
          quality: 2,
        });
      }
      this.sharedBlurFilter.strength = trans.portalBlur;
      inst.cameraWrap.filters = [this.sharedBlurFilter];
    } else if (inst.cameraWrap.filters) {
      inst.cameraWrap.filters = null;
    }

    // 3. Background layer (solid / gradient / animated shader / media)
    const bg = marker.layers.background;
    const bgAnim = evaluateLayerAnimationState(
      bg.animation,
      dt,
      marker.duration,
      bg.animSpeed,
      bg.animIntensity
    );
    if (bg.visible && bg.mode !== "none") {
      inst.bgLayer.visible = true;
      inst.bgLayer.alpha = clamp(bg.opacity * bgAnim.alpha, 0, 1);
      const bgDeg = bg.rotation || 0;
      const baseCover = computeRotatedCoverScale(
        this.stageWidth,
        this.stageHeight,
        this.stageWidth,
        this.stageHeight,
        bgDeg
      );
      inst.bgLayer.position.set(CX + bgAnim.dx, CY + bgAnim.dy);
      inst.bgLayer.rotation = (bgDeg * Math.PI) / 180 + bgAnim.rotation;
      inst.bgLayer.scale.set(
        baseCover * bgAnim.scaleX,
        baseCover * bgAnim.scaleY
      );
    } else {
      inst.bgLayer.visible = false;
    }

    if (bg.visible && bg.mode === "animated") {
      const shaderEng = claimShaderEngine();
      const speed = clamp(bg.speed || 1, 0.2, 3.0);
      const theme = inst.theme ?? buildSceneTheme(marker);
      shaderEng.render({
        time: globalTime * speed,
        worldIndex: theme.worldIndex,
        bgVec: theme.bgVec,
        accentVec: theme.accentVec,
        secVec: theme.secVec,
        bgHex: theme.bgHex,
        accentHex: theme.accentHex,
        secHex: theme.secHex,
        bass: audioBg.bass,
        mid: audioBg.mid,
        high: audioBg.high,
        transient: audioBg.transient,
        isLight: theme.isLight,
      });
      inst.bgShaderSprite.texture = shaderEng.texture;
      inst.bgShaderSprite.width = this.stageWidth;
      inst.bgShaderSprite.height = this.stageHeight;
      inst.bgShaderSprite.position.set(CX, CY);
      inst.bgShaderSprite.visible = true;

      const vecTheme: MarkerThemeColors = {
        accentCol: theme.accentCol,
        secCol: theme.secCol,
        isLight: theme.isLight,
      };
      renderVectorBackground(
        inst.bgVectorGraphics,
        inst.bgAdditiveGraphics,
        globalTime * speed,
        marker,
        audioBg,
        vecTheme,
        this.stageWidth,
        this.stageHeight
      );
    } else {
      inst.bgShaderSprite.visible = false;
      inst.bgVectorGraphics.clear();
      inst.bgAdditiveGraphics.clear();
    }

    if (bg.visible && bg.mode === "media" && bg.mediaId) {
      const bgAsset = this.mediaManager.get(bg.mediaId);
      if (bgAsset?.texture) {
        if (bgAsset.kind === "video") {
          this.syncVideoAssetFrame(
            bgAsset,
            dt,
            marker.duration,
            bgAsset.duration,
            isPlaying,
            isExporting
          );
        }
        inst.bgMediaSprite.texture = bgAsset.texture;
        const nW = Math.max(
          1,
          bgAsset.texture.source?.pixelWidth ||
            bgAsset.texture.width ||
            this.stageWidth
        );
        const nH = Math.max(
          1,
          bgAsset.texture.source?.pixelHeight ||
            bgAsset.texture.height ||
            this.stageHeight
        );
        const s =
          bg.fitMode === "contain"
            ? Math.min(this.stageWidth / nW, this.stageHeight / nH)
            : Math.max(this.stageWidth / nW, this.stageHeight / nH);
        inst.bgMediaSprite.scale.set(s);
        inst.bgMediaSprite.position.set(CX, CY);
        inst.bgMediaSprite.visible = true;
        inst.bgMediaScrim.visible = true;
        inst.bgMediaScrim.alpha = 0.28;
      } else {
        inst.bgMediaSprite.visible = false;
        inst.bgMediaScrim.visible = false;
      }
    } else {
      inst.bgMediaSprite.visible = false;
      inst.bgMediaScrim.visible = false;
    }

    // 4. Video layer (normal vs stretch-to-loop)
    const vidCfg = marker.layers.video;
    if (vidCfg.visible && vidCfg.mediaId && inst.videoSprite) {
      const vidAsset = this.mediaManager.get(vidCfg.mediaId);
      if (vidAsset?.texture) {
        if (vidAsset.kind === "video") {
          this.syncVideoAssetFrame(
            vidAsset,
            dt,
            marker.duration,
            vidCfg.naturalDuration ?? vidAsset.duration,
            isPlaying,
            isExporting
          );
        }
        if (inst.videoSprite.texture !== vidAsset.texture) {
          inst.videoSprite.texture = vidAsset.texture;
        }
      }
      const vAnim = evaluateLayerAnimationState(
        vidCfg.animation,
        dt,
        marker.duration,
        vidCfg.animSpeed,
        vidCfg.animIntensity
      );
      const pulse = targets.scalePulse ? 1 + audio.bass * 0.032 : 1;
      inst.videoContainer.visible = vAnim.alpha > 0.005;
      inst.videoContainer.position.set(CX + vidCfg.x + vAnim.dx, CY + vidCfg.y + vAnim.dy);
      inst.videoContainer.scale.set(
        vidCfg.scale * vAnim.scaleX * pulse,
        vidCfg.scale * vAnim.scaleY * pulse
      );
      inst.videoContainer.rotation =
        (vidCfg.rotation * Math.PI) / 180 + vAnim.rotation;
      inst.videoContainer.alpha = clamp(vidCfg.opacity * vAnim.alpha, 0, 1);
    } else {
      inst.videoContainer.visible = false;
    }

    // 5. Image layer
    const imgCfg = marker.layers.image;
    if (imgCfg.visible && imgCfg.mediaId && inst.imageSprite) {
      const imgAsset = this.mediaManager.get(imgCfg.mediaId);
      if (imgAsset?.texture && inst.imageSprite.texture !== imgAsset.texture) {
        inst.imageSprite.texture = imgAsset.texture;
      }
      const iAnim = evaluateLayerAnimationState(
        imgCfg.animation,
        dt,
        marker.duration,
        imgCfg.animSpeed,
        imgCfg.animIntensity
      );
      const pulse = targets.scalePulse ? 1 + audio.bass * 0.04 : 1;
      inst.imageContainer.visible = iAnim.alpha > 0.005;
      inst.imageContainer.position.set(CX + imgCfg.x + iAnim.dx, CY + imgCfg.y + iAnim.dy);
      inst.imageContainer.scale.set(
        imgCfg.scale * iAnim.scaleX * pulse,
        imgCfg.scale * iAnim.scaleY * pulse
      );
      inst.imageContainer.rotation =
        (imgCfg.rotation * Math.PI) / 180 + iAnim.rotation;
      inst.imageContainer.alpha = clamp(imgCfg.opacity * iAnim.alpha, 0, 1);
    } else {
      inst.imageContainer.visible = false;
    }

    // 6. Procedural 3D graphics layer (real-time redraw + animations)
    const procCfg = marker.layers.procedural;
    if (
      procCfg.visible &&
      procCfg.preset !== "none" &&
      inst.proceduralCtx &&
      inst.proceduralSprite
    ) {
      drawProceduralProductFrame(
        inst.proceduralCtx,
        760,
        760,
        globalTime,
        procCfg.primaryColor,
        procCfg.secondaryColor,
        procCfg.preset,
        audio
      );
      inst.proceduralSprite.texture.source.update();
      const pAnim = evaluateLayerAnimationState(
        procCfg.animation,
        dt,
        marker.duration,
        procCfg.animSpeed,
        procCfg.animIntensity
      );
      const pulse = targets.scalePulse ? 1 + audio.bass * 0.065 : 1;
      inst.proceduralContainer.visible = pAnim.alpha > 0.005;
      inst.proceduralContainer.position.set(
        CX + procCfg.x + pAnim.dx,
        CY + procCfg.y + pAnim.dy
      );
      inst.proceduralContainer.scale.set(
        procCfg.scale * pAnim.scaleX * pulse,
        procCfg.scale * pAnim.scaleY * pulse
      );
      inst.proceduralContainer.rotation =
        (procCfg.rotation * Math.PI) / 180 + pAnim.rotation;
      inst.proceduralContainer.alpha = clamp(procCfg.opacity * pAnim.alpha, 0, 1);
    } else {
      inst.proceduralContainer.visible = false;
    }

    // 7. Text layer (headline + subline freely positioned + kinetic + layer animation)
    const txtCfg = marker.layers.text;
    if (txtCfg.visible) {
      const tAnim = evaluateLayerAnimationState(
        txtCfg.animation,
        dt,
        marker.duration,
        txtCfg.animSpeed,
        txtCfg.animIntensity
      );
      inst.textContainer.visible = tAnim.alpha > 0.005;
      inst.textContainer.alpha = clamp(txtCfg.opacity * tAnim.alpha, 0, 1);

      evaluateHeadlineKineticAtTime(
        marker,
        inst.headlineObj,
        inst.sublineObj,
        dt
      );
      const textPulse = targets.scalePulse ? 1 + audio.bass * 0.045 : 1;
      for (const unit of inst.headlineObj.units) {
        if (unit.isHighlighted) {
          unit.pulseNode.scale.set(1.08 * textPulse);
        }
      }

      inst.headlineObj.container.position.set(
        CX + txtCfg.x + tAnim.dx,
        CY + txtCfg.y + tAnim.dy
      );
      inst.headlineObj.container.scale.set(
        txtCfg.scale * tAnim.scaleX,
        txtCfg.scale * tAnim.scaleY
      );
      inst.headlineObj.container.rotation =
        (txtCfg.rotation * Math.PI) / 180 + tAnim.rotation;

      inst.sublineObj.container.position.set(
        CX + txtCfg.sublineX + tAnim.dx,
        CY + txtCfg.sublineY + tAnim.dy
      );
      inst.sublineObj.container.scale.set(
        txtCfg.sublineScale * tAnim.scaleX,
        txtCfg.sublineScale * tAnim.scaleY
      );
      inst.sublineObj.container.rotation =
        (txtCfg.sublineRotation * Math.PI) / 180 + tAnim.rotation;
    } else {
      inst.textContainer.visible = false;
    }

    // 8. Per-scene Particles & Effects overlays
    const theme = inst.theme ?? buildSceneTheme(marker);
    const vecTheme: MarkerThemeColors = {
      accentCol: theme.accentCol,
      secCol: theme.secCol,
      isLight: theme.isLight,
    };

    renderDeterministicParticles(
      inst.particleGraphics,
      this.particleBank,
      globalTime,
      marker,
      audioBg,
      vecTheme,
      this.stageWidth,
      this.stageHeight
    );

    renderSceneEffectOverlay(
      inst.effectOverlayGraphics,
      marker.sceneEffect || "none",
      globalTime,
      audio,
      theme.accentCol,
      theme.secCol,
      this.stageWidth,
      this.stageHeight,
      marker.sceneEffectIntensity ?? 1.0
    );

    // 9. Audio glow flash + transition flash overlay
    const audioFlash = targets.glowFlash
      ? audio.transient > 0.68
        ? (audio.transient - 0.68) * 0.22
        : 0
      : 0;
    const totalFlash = clamp(trans.flashAlpha + audioFlash, 0, 0.45);
    inst.flashOverlayGraphics.clear();
    if (totalFlash > 0.01) {
      const flashCol = audioFlash > trans.flashAlpha
        ? hexToInt(marker.markerColor || "#FFFFFF")
        : 0xffffff;
      inst.flashOverlayGraphics
        .rect(0, 0, this.stageWidth, this.stageHeight)
        .fill({ color: flashCol, alpha: totalFlash });
    }
  }

  private syncVideoAssetFrame(
    asset: NonNullable<ReturnType<MediaManager["get"]>>,
    dtInScene: number,
    sceneDuration: number,
    declaredNaturalDuration: number | undefined,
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
    vid.playsInline = true;

    const rawDur =
      Number.isFinite(vid.duration) && vid.duration > 0
        ? vid.duration
        : declaredNaturalDuration || asset.duration || 5;
    const natDur = Math.max(0.1, rawDur);

    const pbState = resolveVideoPlaybackState(dtInScene, sceneDuration, natDur);
    // Only loop the underlying <video> element when scene duration exceeds video length
    vid.loop = pbState.isLooping;

    if (isExporting) {
      if (!vid.paused) vid.pause();
      if (vid.readyState >= 2) {
        this.mediaManager.drawVideoFrame(asset);
      }
      return;
    }

    if (vid.readyState < 2) return;

    const localT = pbState.mediaTime;
    const atClampedTail =
      !pbState.isLooping && dtInScene >= Math.max(0, natDur - 0.04);

    if (isPlaying && !atClampedTail) {
      this.pendingVideoSeekTargets.delete(asset.id);
      if (vid.paused) {
        const diff = Math.abs(vid.currentTime - localT);
        if (diff > 0.12 && diff < Math.max(0.2, natDur - 0.12)) {
          vid.currentTime = localT;
        }
        vid.play().catch(() => {});
      } else {
        const diff = Math.abs(vid.currentTime - localT);
        if (diff > 0.45 && diff < Math.max(0.5, natDur - 0.45)) {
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
    const clampedTarget = Math.min(localT, Math.max(0, natDur - 0.02));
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

  public dispose(): void {
    this.pendingVideoSeekTargets.clear();
    this.activeVideoIds.clear();
    for (const eng of this.shaderPool) {
      eng.dispose();
    }
    this.shaderPool = [];
    if (this.app) {
      this.app.destroy(true, { children: true });
      this.app = null;
    }
    this.sceneInstances = [];
  }
}
