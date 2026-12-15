import * as PIXI from "pixi.js";
import gsap from "gsap";
import * as Mp4Muxer from "mp4-muxer";
import { ShortMotionCore } from "./core";
import { matchesAssetCategoryFilter } from "./core/assets-catalog";
import {
  clamp,
  computeRulerStep,
  formatTimecode,
  getStageDimensions,
  isColorBright,
  normalizeAngleDeg,
} from "./core/math";
import {
  createApparelPromoProjectScript,
  createDefaultProjectScript,
  validateAndNormalizeProjectScript,
} from "./core/presets";
import {
  buildPortableProjectJson,
  downloadProjectJsonOnly,
  exportProjectBundleZip,
} from "./export/bundle-exporter";
import { detectExportMode, VideoExporter } from "./export/video-exporter";
import { AudioManager } from "./media/audio-manager";
import { MediaManager } from "./media/media-manager";
import { StageEngine } from "./renderer/stage-engine";
import type {
  ActiveSceneState,
  AssetCategory,
  BackgroundWorld,
  EffectiveAudioSample,
  PresetId,
  ProjectScript,
  SidebarTab,
  SplitMode,
  StudioDomRefs,
  VideoAspectRatio,
} from "./types";
import { resolveDom } from "./ui/dom";

// Expose globals for compatibility with legacy CDN/external scripts
window.PIXI = PIXI;
window.gsap = gsap;
window.Mp4Muxer = Mp4Muxer;
window.ShortMotionCore = ShortMotionCore;

const LOOP_BASE_CLASS =
  "px-2.5 py-1 rounded text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ";
const LOOP_ON_CLASS = `${LOOP_BASE_CLASS}bg-studio-elevated text-studio-accent border-studio-accent/30`;
const LOOP_OFF_CLASS = `${LOOP_BASE_CLASS}bg-studio-surface text-slate-400 border-white/10`;

const TAB_BASE_CLASS =
  "flex-1 py-1.5 px-3 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ";
const TAB_ACTIVE_CLASS = `${TAB_BASE_CLASS}bg-studio-elevated text-white`;
const TAB_IDLE_CLASS = `${TAB_BASE_CLASS}text-slate-400 hover:text-white`;

const PRESET_BASE_CLASS =
  "hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ";
const PRESET_ACTIVE_CLASS = `${PRESET_BASE_CLASS}text-white font-semibold border-b border-studio-accent pb-0.5`;
const PRESET_IDLE_CLASS = `${PRESET_BASE_CLASS}text-slate-400 font-medium`;

const ASPECT_BASE_CLASS =
  "px-2.5 py-1 text-xs-tight font-semibold rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ";
const ASPECT_ACTIVE_CLASS = `${ASPECT_BASE_CLASS}bg-studio-elevated text-white`;
const ASPECT_IDLE_CLASS = `${ASPECT_BASE_CLASS}text-slate-400 hover:text-white`;

const FILTER_BASE_CLASS =
  "px-2 py-0.5 text-xs-tight rounded whitespace-nowrap shrink-0 cursor-pointer transition-colors ";
const FILTER_ACTIVE_CLASS = `${FILTER_BASE_CLASS}font-semibold bg-studio-elevated text-white`;
const FILTER_IDLE_CLASS = `${FILTER_BASE_CLASS}font-medium text-slate-400 hover:text-white`;

function parseRoundedTime(value: string | undefined, fallback: number, min: number): number {
  const n = Number.parseFloat(value ?? "");
  const safe = Number.isFinite(n) ? n : fallback;
  return Math.max(min, Math.round(safe * 1000) / 1000);
}

class ShortMotionStudio {
  private readonly mediaManager = new MediaManager();
  private readonly audioManager = new AudioManager();
  private readonly stageEngine = new StageEngine(this.mediaManager);
  private readonly exporter = new VideoExporter(
    this.stageEngine,
    this.mediaManager,
    this.audioManager
  );

  private dom!: StudioDomRefs;
  private activePreset: PresetId = "apparel";
  private activeAssetFilter: AssetCategory = "all";
  private script: ProjectScript = validateAndNormalizeProjectScript(
    createApparelPromoProjectScript()
  );
  private selectedMarkerId: string = this.script.markers[0].id;
  private currentTime = 0;
  private isPlaying = false;
  private loopEnabled = false;
  private lastRafTimestamp = 0;
  private lastTimecodeText = "";
  private lastActiveSceneText = "";
  private lastBassPct = -1;
  private lastMidPct = -1;
  private lastHighPct = -1;

  public async bootstrap(): Promise<void> {
    this.dom = resolveDom();
    if (!this.dom.stageViewport) return;

    this.updateExportModeBadge();
    this.wireUIEvents();
    this.initTimelineScrubbing();
    this.updateAspectRatioUI();
    this.syncWorkspace(false);

    await this.stageEngine.init(this.dom.stageViewport);
    this.stageEngine.setAsyncFrameReadyHandler(() => {
      if (!this.isPlaying && !this.exporter.isExporting) {
        this.renderAtTime(this.currentTime);
      }
    });

    await this.mediaManager.loadContainerAssets();
    await this.loadInitialAudio(true);

    this.refreshMediaLibraryUI();
    this.currentTime = 0.45;
    this.rebuildEngine();
    window.addEventListener("focus", () => {
      void this.syncContainerAssetsIfChanged();
    });
    document.body.setAttribute("data-studio-ready", "true");
  }

  private async syncContainerAssetsIfChanged(): Promise<void> {
    const changed = await this.mediaManager.syncContainerAssetsIfChanged();
    if (!changed) return;
    this.refreshMediaLibraryUI();
    this.rebuildEngine();
  }

  private setAspectRatio(ratio: VideoAspectRatio): void {
    if (this.script.aspectRatio === ratio) return;
    this.script.aspectRatio = ratio;
    this.updateAspectRatioUI();
    this.rebuildEngine();
  }

  private updateAspectRatioUI(): void {
    const dims = getStageDimensions(this.script.aspectRatio);
    const isWide = dims.aspectRatio === "16:9";
    if (this.dom.stageResolutionLabel) {
      this.dom.stageResolutionLabel.textContent = dims.label;
    }
    if (this.dom.stageViewport) {
      this.dom.stageViewport.className = isWide
        ? "relative w-full max-h-full aspect-[16/9] flex items-center justify-center"
        : "relative h-full max-w-full aspect-[9/16] flex items-center justify-center";
    }
    if (this.dom.btnAspect9x16) {
      this.dom.btnAspect9x16.setAttribute("aria-pressed", String(!isWide));
      this.dom.btnAspect9x16.className = !isWide
        ? ASPECT_ACTIVE_CLASS
        : ASPECT_IDLE_CLASS;
    }
    if (this.dom.btnAspect16x9) {
      this.dom.btnAspect16x9.setAttribute("aria-pressed", String(isWide));
      this.dom.btnAspect16x9.className = isWide
        ? ASPECT_ACTIVE_CLASS
        : ASPECT_IDLE_CLASS;
    }
  }

  private syncWorkspace(rebuild = true): void {
    this.renderMarkerInspectorList();
    this.syncInspectorInputs();
    this.renderTimelineTracks();
    if (rebuild) {
      this.rebuildEngine();
    }
  }

  private updateExportModeBadge(): void {
    if (!this.dom.exportModeIndicator) return;
    const mode = detectExportMode();
    this.dom.exportModeIndicator.textContent =
      mode === "mp4" ? "MP4 WebCodecs" : "WebM Offline [file://]";
  }

  private rebuildEngine(): void {
    this.stageEngine.rebuild(this.script);
    this.renderAtTime(this.currentTime);
  }

  private renderAtTime(t: number): void {
    this.currentTime = clamp(t, 0, this.script.duration);
    const audio = this.audioManager.getEffectiveAudio(
      this.currentTime,
      this.script.audioReactivity
    );
    const activeState = this.stageEngine.renderFrame(
      this.script,
      this.currentTime,
      audio,
      this.exporter.isExporting,
      this.isPlaying
    );
    this.updateTransportUI(activeState, audio);
  }

  private updateTransportUI(
    activeState: ActiveSceneState | null,
    audio: EffectiveAudioSample
  ): void {
    if (this.dom.timecodeDisplay) {
      const nextTc = `${formatTimecode(this.currentTime)} / ${formatTimecode(this.script.duration)}`;
      if (nextTc !== this.lastTimecodeText) {
        this.lastTimecodeText = nextTc;
        this.dom.timecodeDisplay.textContent = nextTc;
      }
    }
    if (this.dom.timelinePlayhead) {
      const pct =
        (this.currentTime / Math.max(0.01, this.script.duration)) * 100;
      this.dom.timelinePlayhead.style.left = `${clamp(pct, 0, 100)}%`;
    }
    if (activeState?.marker && this.dom.activeSceneIndicator) {
      const num = String(activeState.index + 1).padStart(2, "0");
      const nextScene = `${num}. ${activeState.marker.label}`;
      if (nextScene !== this.lastActiveSceneText) {
        this.lastActiveSceneText = nextScene;
        this.dom.activeSceneIndicator.textContent = nextScene;
      }
    }
    const bassPct = Math.round(clamp(audio.bass, 0, 1) * 100);
    if (this.dom.meterBass && bassPct !== this.lastBassPct) {
      this.lastBassPct = bassPct;
      this.dom.meterBass.style.width = `${bassPct}%`;
    }
    const midPct = Math.round(clamp(audio.mid, 0, 1) * 100);
    if (this.dom.meterMid && midPct !== this.lastMidPct) {
      this.lastMidPct = midPct;
      this.dom.meterMid.style.width = `${midPct}%`;
    }
    const highPct = Math.round(clamp(audio.high, 0, 1) * 100);
    if (this.dom.meterHigh && highPct !== this.lastHighPct) {
      this.lastHighPct = highPct;
      this.dom.meterHigh.style.width = `${highPct}%`;
    }
  }

  private renderMarkerInspectorList(): void {
    if (this.dom.markerCountLabel) {
      this.dom.markerCountLabel.textContent = `${this.script.markers.length} ${this.script.markers.length === 1 ? "scene" : "scenes"}`;
    }
    if (this.dom.projectDurationBadge) {
      this.dom.projectDurationBadge.textContent = `${this.script.duration.toFixed(2)}s Master`;
    }
    if (this.dom.timelineDurationInfo) {
      this.dom.timelineDurationInfo.textContent = `Total ${this.script.duration.toFixed(3)}s`;
    }
    if (!this.dom.markerList) return;

    const fragment = document.createDocumentFragment();
    this.script.markers.forEach((m, idx) => {
      const isSelected = m.id === this.selectedMarkerId;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `w-full text-left p-2.5 rounded-lg border transition-colors cursor-pointer ${
        isSelected
          ? "bg-studio-elevated border-studio-accent/70 text-white"
          : "bg-studio-card border-white/10 text-slate-300 hover:border-white/25"
      }`;

      const headerRow = document.createElement("div");
      headerRow.className = "flex items-center justify-between gap-2";

      const leftTitle = document.createElement("div");
      leftTitle.className = "flex items-center gap-2 min-w-0";
      const swatch = document.createElement("span");
      swatch.className = "w-2.5 h-2.5 rounded-sm shrink-0";
      swatch.style.backgroundColor = m.markerColor || "#FF4D2E";
      const titleSpan = document.createElement("span");
      titleSpan.className = "text-xs font-semibold truncate";
      titleSpan.textContent = `${String(idx + 1).padStart(2, "0")}. ${m.label}`;
      leftTitle.appendChild(swatch);
      leftTitle.appendChild(titleSpan);

      const timeSpan = document.createElement("span");
      timeSpan.className =
        "text-xs-tight font-mono tabular-nums text-slate-400 shrink-0";
      timeSpan.textContent = `${m.startTime.toFixed(2)}s`;

      headerRow.appendChild(leftTitle);
      headerRow.appendChild(timeSpan);

      const metaRow = document.createElement("div");
      metaRow.className = "mt-1 text-xs-tight text-slate-400 truncate";
      metaRow.textContent = `${m.transition} · ${m.duration.toFixed(1)}s · ${m.content.headline.replace(/\|/g, " ")}`;

      btn.appendChild(headerRow);
      btn.appendChild(metaRow);

      btn.addEventListener("click", () => {
        this.selectedMarkerId = m.id;
        this.syncWorkspace(false);
        if (!this.isPlaying) {
          this.renderAtTime(m.startTime + Math.min(0.65, m.duration * 0.3));
        }
      });

      fragment.appendChild(btn);
    });
    this.dom.markerList.replaceChildren(fragment);
  }

  private syncInspectorInputs(): void {
    const marker =
      this.script.markers.find((m) => m.id === this.selectedMarkerId) ??
      this.script.markers[0];
    if (!marker) return;
    this.selectedMarkerId = marker.id;

    if (this.dom.editLabel) this.dom.editLabel.value = marker.label;
    if (this.dom.editStart) this.dom.editStart.value = String(marker.startTime);
    if (this.dom.editDuration) {
      this.dom.editDuration.value = String(marker.duration);
    }
    if (this.dom.editType) this.dom.editType.value = marker.type;
    if (this.dom.editTransition) {
      this.dom.editTransition.value = marker.transition;
    }
    if (this.dom.editCamera) this.dom.editCamera.value = marker.camera;
    if (this.dom.editSplit) {
      this.dom.editSplit.value = marker.content.splitMode || "words";
    }
    if (this.dom.editHeadline) {
      this.dom.editHeadline.value = marker.content.headline || "";
    }
    if (this.dom.editSubline) {
      this.dom.editSubline.value = marker.content.subline || "";
    }
    if (this.dom.editBgWorld) {
      this.dom.editBgWorld.value = marker.content.bgWorld || "sonic-shockwave";
    }
    const bgSpeed = Number.isFinite(marker.content.bgSpeed)
      ? clamp(Number(marker.content.bgSpeed), 0.2, 3)
      : 1;
    if (this.dom.editBgSpeed) this.dom.editBgSpeed.value = String(bgSpeed);
    if (this.dom.editBgSpeedLabel) {
      this.dom.editBgSpeedLabel.textContent = `${bgSpeed.toFixed(1)}×`;
    }
    if (this.dom.editKineticStyle) {
      this.dom.editKineticStyle.value = marker.content.kineticStyle || "slam";
    }
    if (this.dom.editHighlightStyle) {
      this.dom.editHighlightStyle.value = marker.content.highlightStyle || "pill";
    }
    if (this.dom.editSceneEffect) {
      this.dom.editSceneEffect.value = marker.content.sceneEffect || "none";
    }
    const fxInt = Number.isFinite(marker.content.sceneEffectIntensity)
      ? clamp(Number(marker.content.sceneEffectIntensity), 0, 2)
      : 1;
    if (this.dom.editSceneEffectIntensity) {
      this.dom.editSceneEffectIntensity.value = String(fxInt);
    }
    if (this.dom.editSceneEffectIntensityLabel) {
      this.dom.editSceneEffectIntensityLabel.textContent = `${Math.round(fxInt * 100)}%`;
    }
    if (this.dom.editParticleStyle) {
      this.dom.editParticleStyle.value = marker.content.particleStyle || "default";
    }
    const pDens = Number.isFinite(marker.content.particleDensity)
      ? clamp(Number(marker.content.particleDensity), 0, 2)
      : 1;
    if (this.dom.editParticleDensity) {
      this.dom.editParticleDensity.value = String(pDens);
    }
    if (this.dom.editParticleDensityLabel) {
      this.dom.editParticleDensityLabel.textContent = `${Math.round(pDens * 100)}%`;
    }
    if (this.dom.editAudioReactivity) {
      this.dom.editAudioReactivity.value = String(
        this.script.audioReactivity ?? 1
      );
    }
    if (this.dom.editSceneAudioReactivity) {
      this.dom.editSceneAudioReactivity.value =
        typeof marker.content.audioReactivity === "number"
          ? String(marker.content.audioReactivity)
          : "";
    }
    if (this.dom.editMediaId) {
      this.dom.editMediaId.value = marker.content.mediaId || "";
    }
    if (this.dom.editBgMediaId) {
      this.dom.editBgMediaId.value = marker.content.bgMediaId || "";
    }
    const bgOp =
      typeof marker.content.bgMediaOpacity === "number"
        ? clamp(marker.content.bgMediaOpacity, 0, 1)
        : 0.75;
    if (this.dom.editBgMediaOpacity) {
      this.dom.editBgMediaOpacity.value = String(bgOp);
    }
    if (this.dom.editBgMediaOpacityLabel) {
      this.dom.editBgMediaOpacityLabel.textContent = `${Math.round(bgOp * 100)}%`;
    }
    const hScale = Number.isFinite(marker.content.headlineScale)
      ? clamp(Number(marker.content.headlineScale), 0.5, 1.8)
      : 1;
    const mScale = Number.isFinite(marker.content.mediaScale)
      ? clamp(Number(marker.content.mediaScale), 0.5, 1.8)
      : 1;
    const hOffY = Number.isFinite(marker.content.headlineOffsetY)
      ? clamp(Number(marker.content.headlineOffsetY), -400, 400)
      : 0;
    const sOffY = Number.isFinite(marker.content.sublineOffsetY)
      ? clamp(Number(marker.content.sublineOffsetY), -400, 400)
      : 0;
    const mOffY = Number.isFinite(marker.content.mediaOffsetY)
      ? clamp(Number(marker.content.mediaOffsetY), -400, 400)
      : 0;
    if (this.dom.editHeadlineScale) this.dom.editHeadlineScale.value = String(hScale);
    if (this.dom.editHeadlineScaleLabel) this.dom.editHeadlineScaleLabel.textContent = `${hScale.toFixed(2)}×`;
    if (this.dom.editMediaScale) this.dom.editMediaScale.value = String(mScale);
    if (this.dom.editMediaScaleLabel) this.dom.editMediaScaleLabel.textContent = `${mScale.toFixed(2)}×`;
    if (this.dom.editHeadlineOffsetY) this.dom.editHeadlineOffsetY.value = String(hOffY);
    if (this.dom.editHeadlineOffsetYLabel) this.dom.editHeadlineOffsetYLabel.textContent = `${hOffY}px`;
    if (this.dom.editSublineOffsetY) this.dom.editSublineOffsetY.value = String(sOffY);
    if (this.dom.editSublineOffsetYLabel) this.dom.editSublineOffsetYLabel.textContent = `${sOffY}px`;
    if (this.dom.editMediaOffsetY) this.dom.editMediaOffsetY.value = String(mOffY);
    if (this.dom.editMediaOffsetYLabel) this.dom.editMediaOffsetYLabel.textContent = `${mOffY}px`;
    const bgRot = normalizeAngleDeg(marker.content.bgRotation, 5);
    const headlineRot = normalizeAngleDeg(marker.content.headlineRotation, 5);
    const sublineRot = normalizeAngleDeg(marker.content.sublineRotation, 5);
    const mediaRot = normalizeAngleDeg(marker.content.mediaRotation, 5);
    if (this.dom.editBgRotation) this.dom.editBgRotation.value = String(bgRot);
    if (this.dom.editBgRotationLabel) this.dom.editBgRotationLabel.textContent = `${bgRot}°`;
    if (this.dom.editHeadlineRotation) this.dom.editHeadlineRotation.value = String(headlineRot);
    if (this.dom.editHeadlineRotationLabel) this.dom.editHeadlineRotationLabel.textContent = `${headlineRot}°`;
    if (this.dom.editSublineRotation) this.dom.editSublineRotation.value = String(sublineRot);
    if (this.dom.editSublineRotationLabel) this.dom.editSublineRotationLabel.textContent = `${sublineRot}°`;
    if (this.dom.editMediaRotation) this.dom.editMediaRotation.value = String(mediaRot);
    if (this.dom.editMediaRotationLabel) this.dom.editMediaRotationLabel.textContent = `${mediaRot}°`;
    if (this.dom.editBgColor) {
      this.dom.editBgColor.value = marker.content.bgColor || "#09060E";
    }
    if (this.dom.editAccentColor) {
      this.dom.editAccentColor.value = marker.content.accentColor || "#FF4D2E";
    }
    if (this.dom.editSecondaryColor) {
      this.dom.editSecondaryColor.value =
        marker.content.secondaryColor || "#38BDF8";
    }
    if (this.dom.btnDeleteMarker) {
      this.dom.btnDeleteMarker.disabled = this.script.markers.length <= 1;
      this.dom.btnDeleteMarker.style.opacity =
        this.script.markers.length <= 1 ? "0.4" : "1";
    }
  }

  private applyInspectorEdit(): void {
    const marker = this.script.markers.find(
      (m) => m.id === this.selectedMarkerId
    );
    if (!marker) return;

    marker.label = this.dom.editLabel?.value.trim() || "Scene";
    marker.startTime = parseRoundedTime(this.dom.editStart?.value, 0, 0);
    marker.duration = parseRoundedTime(this.dom.editDuration?.value, 2.0, 0.4);
    marker.type = this.dom.editType?.value || marker.type;
    marker.transition = this.dom.editTransition?.value || marker.transition;
    marker.camera = this.dom.editCamera?.value || marker.camera;
    marker.content.splitMode = (this.dom.editSplit?.value ||
      "words") as SplitMode;
    marker.content.headline = this.dom.editHeadline?.value || "MOTION";
    marker.content.subline = this.dom.editSubline?.value || "";
    marker.content.bgWorld = (this.dom.editBgWorld?.value ||
      "sonic-shockwave") as BackgroundWorld;
    const parsedBgSpeed = Number.parseFloat(this.dom.editBgSpeed?.value ?? "1");
    marker.content.bgSpeed = Number.isFinite(parsedBgSpeed)
      ? clamp(parsedBgSpeed, 0.2, 3)
      : 1;
    if (this.dom.editBgSpeedLabel) {
      this.dom.editBgSpeedLabel.textContent = `${marker.content.bgSpeed.toFixed(1)}×`;
    }
    marker.content.kineticStyle = this.dom.editKineticStyle?.value || "slam";
    marker.content.highlightStyle = this.dom.editHighlightStyle?.value || "pill";
    marker.content.sceneEffect = this.dom.editSceneEffect?.value || "none";
    const parsedFxInt = Number.parseFloat(
      this.dom.editSceneEffectIntensity?.value ?? "1"
    );
    marker.content.sceneEffectIntensity = Number.isFinite(parsedFxInt)
      ? clamp(parsedFxInt, 0, 2)
      : 1;
    if (this.dom.editSceneEffectIntensityLabel) {
      this.dom.editSceneEffectIntensityLabel.textContent = `${Math.round(marker.content.sceneEffectIntensity * 100)}%`;
    }
    marker.content.particleStyle = this.dom.editParticleStyle?.value || "default";
    const parsedPDens = Number.parseFloat(
      this.dom.editParticleDensity?.value ?? "1"
    );
    marker.content.particleDensity = Number.isFinite(parsedPDens)
      ? clamp(parsedPDens, 0, 2)
      : 1;
    if (this.dom.editParticleDensityLabel) {
      this.dom.editParticleDensityLabel.textContent = `${Math.round(marker.content.particleDensity * 100)}%`;
    }
    const rawSceneReact = this.dom.editSceneAudioReactivity?.value ?? "";
    if (rawSceneReact === "") {
      delete marker.content.audioReactivity;
    } else {
      const parsedSceneReact = Number.parseFloat(rawSceneReact);
      if (Number.isFinite(parsedSceneReact)) {
        marker.content.audioReactivity = clamp(parsedSceneReact, 0, 2);
      }
    }

    const nextMediaId = this.dom.editMediaId?.value || "";
    if (nextMediaId !== marker.content.mediaId) {
      marker.content.galleryMediaIds = nextMediaId ? [nextMediaId] : [];
    }
    marker.content.mediaId = nextMediaId;
    marker.content.bgMediaId = this.dom.editBgMediaId?.value || "";
    const parsedOpacity = Number.parseFloat(
      this.dom.editBgMediaOpacity?.value ?? "0.75"
    );
    marker.content.bgMediaOpacity = Number.isFinite(parsedOpacity)
      ? clamp(parsedOpacity, 0, 1)
      : 0.75;
    if (this.dom.editBgMediaOpacityLabel) {
      this.dom.editBgMediaOpacityLabel.textContent = `${Math.round(marker.content.bgMediaOpacity * 100)}%`;
    }
    const parsedHScale = Number.parseFloat(this.dom.editHeadlineScale?.value ?? "1");
    marker.content.headlineScale = Number.isFinite(parsedHScale)
      ? clamp(parsedHScale, 0.5, 1.8)
      : 1;
    const parsedMScale = Number.parseFloat(this.dom.editMediaScale?.value ?? "1");
    marker.content.mediaScale = Number.isFinite(parsedMScale)
      ? clamp(parsedMScale, 0.5, 1.8)
      : 1;
    const parsedHOffY = Number.parseFloat(this.dom.editHeadlineOffsetY?.value ?? "0");
    marker.content.headlineOffsetY = Number.isFinite(parsedHOffY)
      ? clamp(parsedHOffY, -400, 400)
      : 0;
    const parsedSOffY = Number.parseFloat(this.dom.editSublineOffsetY?.value ?? "0");
    marker.content.sublineOffsetY = Number.isFinite(parsedSOffY)
      ? clamp(parsedSOffY, -400, 400)
      : 0;
    const parsedMOffY = Number.parseFloat(this.dom.editMediaOffsetY?.value ?? "0");
    marker.content.mediaOffsetY = Number.isFinite(parsedMOffY)
      ? clamp(parsedMOffY, -400, 400)
      : 0;
    if (this.dom.editHeadlineScaleLabel) this.dom.editHeadlineScaleLabel.textContent = `${marker.content.headlineScale.toFixed(2)}×`;
    if (this.dom.editMediaScaleLabel) this.dom.editMediaScaleLabel.textContent = `${marker.content.mediaScale.toFixed(2)}×`;
    if (this.dom.editHeadlineOffsetYLabel) this.dom.editHeadlineOffsetYLabel.textContent = `${marker.content.headlineOffsetY}px`;
    if (this.dom.editSublineOffsetYLabel) this.dom.editSublineOffsetYLabel.textContent = `${marker.content.sublineOffsetY}px`;
    if (this.dom.editMediaOffsetYLabel) this.dom.editMediaOffsetYLabel.textContent = `${marker.content.mediaOffsetY}px`;
    marker.content.bgRotation = normalizeAngleDeg(this.dom.editBgRotation?.value, 5);
    marker.content.headlineRotation = normalizeAngleDeg(this.dom.editHeadlineRotation?.value, 5);
    marker.content.sublineRotation = normalizeAngleDeg(this.dom.editSublineRotation?.value, 5);
    marker.content.mediaRotation = normalizeAngleDeg(this.dom.editMediaRotation?.value, 5);
    if (this.dom.editBgRotationLabel) {
      this.dom.editBgRotationLabel.textContent = `${marker.content.bgRotation}°`;
    }
    if (this.dom.editHeadlineRotationLabel) {
      this.dom.editHeadlineRotationLabel.textContent = `${marker.content.headlineRotation}°`;
    }
    if (this.dom.editSublineRotationLabel) {
      this.dom.editSublineRotationLabel.textContent = `${marker.content.sublineRotation}°`;
    }
    if (this.dom.editMediaRotationLabel) {
      this.dom.editMediaRotationLabel.textContent = `${marker.content.mediaRotation}°`;
    }
    marker.content.bgColor = this.dom.editBgColor?.value || "#09060E";
    marker.content.accentColor = this.dom.editAccentColor?.value || "#FF4D2E";
    marker.content.secondaryColor =
      this.dom.editSecondaryColor?.value || "#38BDF8";
    marker.markerColor = marker.content.accentColor;
    marker.content.textColor =
      marker.type === "portal-climax" && isColorBright(marker.content.bgColor)
        ? "#0B1221"
        : "#FFFFFF";
    marker.content.gridMode =
      marker.content.bgWorld === "hyper-tunnel"
        ? "perspective-grid"
        : marker.content.bgWorld === "acoustic-chamber"
          ? "halo"
          : "beams";

    const parsedReact = Number.parseFloat(
      this.dom.editAudioReactivity?.value || "1"
    );
    this.script.audioReactivity = Number.isFinite(parsedReact)
      ? parsedReact
      : 1.0;

    this.script = validateAndNormalizeProjectScript(this.script);
    this.renderMarkerInspectorList();
    this.renderTimelineTracks();
    this.rebuildEngine();
  }

  private renderTimelineTracks(): void {
    const total = Math.max(1, this.script.duration);

    if (this.dom.timelineRuler) {
      const rulerFrag = document.createDocumentFragment();
      const step = computeRulerStep(total);
      for (let sec = 0; sec <= total; sec += step) {
        const tick = document.createElement("div");
        tick.className =
          "absolute top-0 bottom-0 border-l border-white/15 pl-1 text-2xs font-mono tabular-nums text-slate-400 flex items-center pointer-events-none";
        tick.style.left = `${(sec / total) * 100}%`;
        tick.textContent = `${sec}s`;
        rulerFrag.appendChild(tick);
      }
      this.dom.timelineRuler.replaceChildren(rulerFrag);
    }

    if (!this.dom.timelineMarkersTrack) return;
    const track = this.dom.timelineMarkersTrack;
    const trackFrag = document.createDocumentFragment();

    this.script.markers.forEach((m, idx) => {
      const leftPct = (m.startTime / total) * 100;
      const widthPct = Math.max(4, (m.duration / total) * 100);
      const isSelected = m.id === this.selectedMarkerId;

      const chip = document.createElement("div");
      chip.setAttribute("data-marker-id", m.id);
      chip.setAttribute("role", "button");
      chip.setAttribute("tabindex", "0");
      chip.setAttribute(
        "aria-label",
        `Marker ${m.label} at ${m.startTime.toFixed(2)} seconds`
      );
      chip.className = `absolute top-1.5 bottom-1.5 rounded-md border px-2 flex flex-col justify-center overflow-hidden cursor-grab active:cursor-grabbing transition-shadow ${
        isSelected
          ? "bg-studio-active border-white/60 z-20 shadow-lg"
          : "bg-studio-surface border-white/15 hover:border-white/35 z-10"
      }`;
      chip.style.left = `${leftPct}%`;
      chip.style.width = `${Math.min(widthPct, 100 - leftPct)}%`;

      const topBar = document.createElement("div");
      topBar.className = "h-1 w-full rounded-full mb-1 shrink-0";
      topBar.style.backgroundColor = m.markerColor || "#FF4D2E";

      const labelRow = document.createElement("div");
      labelRow.className =
        "flex items-center justify-between gap-1.5 text-xs-tight leading-none";
      const nameEl = document.createElement("span");
      nameEl.className = "font-semibold text-slate-100 truncate";
      nameEl.textContent = `${idx + 1}. ${m.label}`;
      const timeEl = document.createElement("span");
      timeEl.className = "font-mono tabular-nums text-slate-400 shrink-0";
      timeEl.textContent = `${m.startTime.toFixed(2)}s`;
      labelRow.appendChild(nameEl);
      labelRow.appendChild(timeEl);

      chip.appendChild(topBar);
      chip.appendChild(labelRow);

      chip.addEventListener("mousedown", (ev) => {
        ev.stopPropagation();
        this.selectedMarkerId = m.id;
        this.renderMarkerInspectorList();
        this.syncInspectorInputs();

        const startX = ev.clientX;
        const origStart = m.startTime;
        const trackRect = track.getBoundingClientRect();
        let dragRaf = 0;

        const onMove = (moveEv: MouseEvent) => {
          const dx = moveEv.clientX - startX;
          const dt = (dx / Math.max(1, trackRect.width)) * total;
          let newTime = Math.max(0, Math.round((origStart + dt) * 1000) / 1000);
          newTime = Math.min(newTime, Math.max(0, this.script.duration - 0.4));
          m.startTime = newTime;
          chip.style.left = `${(m.startTime / total) * 100}%`;
          timeEl.textContent = `${m.startTime.toFixed(2)}s`;
          if (this.dom.editStart) this.dom.editStart.value = String(m.startTime);
          if (!dragRaf) {
            dragRaf = window.requestAnimationFrame(() => {
              dragRaf = 0;
              this.renderAtTime(this.currentTime);
            });
          }
        };

        const onUp = () => {
          if (dragRaf) {
            window.cancelAnimationFrame(dragRaf);
            dragRaf = 0;
          }
          window.removeEventListener("mousemove", onMove);
          window.removeEventListener("mouseup", onUp);
          this.script = validateAndNormalizeProjectScript(this.script);
          this.syncWorkspace();
        };

        window.addEventListener("mousemove", onMove);
        window.addEventListener("mouseup", onUp);
      });

      trackFrag.appendChild(chip);
    });
    track.replaceChildren(trackFrag);
  }

  private initTimelineScrubbing(): void {
    const area = this.dom.timelineTracksArea;
    if (!area) return;

    let scrubbing = false;
    const scrubFromEvent = (ev: MouseEvent) => {
      const rect = area.getBoundingClientRect();
      const ratio = clamp(
        (ev.clientX - rect.left) / Math.max(1, rect.width),
        0,
        1
      );
      if (this.isPlaying) this.stopPlayback();
      this.renderAtTime(ratio * this.script.duration);
    };

    area.addEventListener("mousedown", (ev) => {
      const target = ev.target as HTMLElement | null;
      if (target?.closest("[data-marker-id]") || target?.closest("button")) {
        return;
      }
      scrubbing = true;
      scrubFromEvent(ev);
    });

    window.addEventListener("mousemove", (ev) => {
      if (!scrubbing) return;
      scrubFromEvent(ev);
    });

    window.addEventListener("mouseup", () => {
      scrubbing = false;
    });
  }

  private updateAudioUI(
    statusText: string,
    hasAudio: boolean,
    skipRender = false
  ): void {
    if (this.dom.audioStatusText) {
      this.dom.audioStatusText.textContent = statusText;
    }
    this.dom.btnClearAudio?.classList.toggle("hidden", !hasAudio);
    this.dom.waveformEmptyLabel?.classList.toggle("hidden", hasAudio);
    this.audioManager.drawWaveform(this.dom.waveformCanvas);
    if (!skipRender && this.stageEngine.app) {
      this.renderAtTime(this.currentTime);
    }
  }

  private loadDemoBeatAudio(): void {
    const state = this.audioManager.loadDemoBeat(this.script.duration);
    delete this.script.audioAssetId;
    delete this.script.audioPath;
    const dur = state.bank?.duration ?? this.script.duration;
    this.updateAudioUI(
      `Active: ${state.fileName} (${dur.toFixed(1)}s)`,
      true
    );
  }

  private async loadInitialAudio(skipRender = false): Promise<void> {
    const bundledAudio = this.mediaManager.getBundledAudio();
    if (bundledAudio.length > 0) {
      const first = bundledAudio[0];
      if (this.dom.audioStatusText) {
        this.dom.audioStatusText.textContent = `Loading ${first.fileName}...`;
      }
      const ok = await this.audioManager.loadFromUrl(first.url, first.fileName);
      if (ok) {
        this.script.audioAssetId = first.id;
        this.script.audioPath = first.relativePath
          ? `/${first.relativePath.replace(/^\/+/, "")}`
          : first.url;
        const dur =
          this.audioManager.state.buffer?.duration ??
          this.audioManager.state.bank?.duration ??
          this.script.duration;
        this.updateAudioUI(
          `Loaded: ${first.name} (${dur.toFixed(1)}s)`,
          true,
          skipRender
        );
        return;
      }
    }
    await this.loadBundledPromoAudio(skipRender);
  }

  private async loadContainerAudio(
    id: string,
    url: string,
    fileName: string,
    displayName: string,
    relativePath?: string
  ): Promise<void> {
    if (this.dom.audioStatusText) {
      this.dom.audioStatusText.textContent = `Loading ${fileName}...`;
    }
    const ok = await this.audioManager.loadFromUrl(url, fileName);
    if (ok) {
      this.script.audioAssetId = id;
      this.script.audioPath = relativePath
        ? `/${relativePath.replace(/^\/+/, "")}`
        : url;
      const dur =
        this.audioManager.state.buffer?.duration ??
        this.audioManager.state.bank?.duration ??
        this.script.duration;
      this.updateAudioUI(`Loaded: ${displayName} (${dur.toFixed(1)}s)`, true);
    } else if (this.dom.audioStatusText) {
      this.dom.audioStatusText.textContent = "Unable to decode audio track.";
    }
  }

  private async loadBundledPromoAudio(skipRender = false): Promise<void> {
    if (this.dom.audioStatusText) {
      this.dom.audioStatusText.textContent = "Analyzing promo_107bb0ea.wav...";
    }
    const loaded = await this.audioManager.loadBundledPromoAudio(
      this.script.duration
    );
    const state = this.audioManager.state;
    const dur =
      state.buffer?.duration ?? state.bank?.duration ?? this.script.duration;
    this.updateAudioUI(
      loaded
        ? `Loaded: ${state.fileName} (${dur.toFixed(1)}s)`
        : `Active: ${state.fileName} (${dur.toFixed(1)}s)`,
      true,
      skipRender
    );
  }

  private async handleAudioFileUpload(file: File): Promise<void> {
    const wasPlaying = this.isPlaying;
    if (wasPlaying) this.stopPlayback();
    if (this.dom.audioStatusText) {
      this.dom.audioStatusText.textContent = `Loading ${file.name}...`;
    }
    try {
      const state = await this.audioManager.loadFromFile(file);
      const audioAsset = await this.mediaManager.registerAudioFile(file);
      this.script.audioAssetId = audioAsset.id;
      this.script.audioPath = audioAsset.relativePath
        ? `/${audioAsset.relativePath.replace(/^\/+/, "")}`
        : undefined;
      this.refreshMediaLibraryUI();
      const dur =
        state.buffer?.duration ??
        state.bank?.duration ??
        (Number.isFinite(state.element?.duration) ? state.element!.duration : 0);
      const savedLabel =
        audioAsset.source === "container"
          ? `Active: ${audioAsset.name}`
          : `Active (session): ${file.name}`;
      const durLabel = dur > 0 ? ` (${dur.toFixed(1)}s)` : "";
      const fallbackNote = state.bank ? "" : " · audio-only";
      this.updateAudioUI(`${savedLabel}${durLabel}${fallbackNote}`, true);
      if (wasPlaying) {
        this.startPlayback();
      }
    } catch (err) {
      console.error("Audio upload failed:", err);
      if (this.dom.audioStatusText) {
        this.dom.audioStatusText.textContent = `Unable to load ${file.name}. Try MP3, WAV, or OGG.`;
      }
    } finally {
      if (this.dom.audioFileInput) {
        this.dom.audioFileInput.value = "";
      }
    }
  }

  private clearGuideAudio(): void {
    this.audioManager.clear();
    delete this.script.audioAssetId;
    delete this.script.audioPath;
    if (this.dom.audioFileInput) this.dom.audioFileInput.value = "";
    this.updateAudioUI("Silent deterministic mode active", false);
  }

  private setMediaUploadStatus(message: string, isError = false): void {
    const el = this.dom.mediaUploadStatus;
    if (!el) return;
    if (!message) {
      el.textContent = "";
      el.classList.add("hidden");
      return;
    }
    el.textContent = message;
    el.classList.remove("hidden", "text-slate-400", "text-rose-400", "text-emerald-400");
    el.classList.add(isError ? "text-rose-400" : "text-emerald-400");
  }

  private setAssetFilter(filter: AssetCategory): void {
    this.activeAssetFilter = filter;
    const allTabs =
      this.dom.assetFilterBar?.querySelectorAll("[data-asset-filter]") ?? [];
    allTabs.forEach((tab) => {
      const el = tab as HTMLButtonElement;
      const active = el.dataset.assetFilter === filter;
      el.setAttribute("aria-selected", String(active));
      el.className = active ? FILTER_ACTIVE_CLASS : FILTER_IDLE_CLASS;
    });
  }

  private refreshMediaLibraryUI(): void {
    if (!this.dom.mediaLibraryList || !this.dom.editMediaId) return;

    const prevSelectVal = this.dom.editMediaId.value;
    const prevBgSelectVal = this.dom.editBgMediaId?.value || "";
    const optionsFrag = document.createDocumentFragment();
    const defaultOpt = document.createElement("option");
    defaultOpt.value = "";
    defaultOpt.textContent = "None / Procedural Graphic";
    optionsFrag.appendChild(defaultOpt);

    const bgOptionsFrag = document.createDocumentFragment();
    const defaultBgOpt = document.createElement("option");
    defaultBgOpt.value = "";
    defaultBgOpt.textContent = "None (Shader / Color Only)";
    bgOptionsFrag.appendChild(defaultBgOpt);

    const listFrag = document.createDocumentFragment();
    const assets = this.mediaManager.values();
    const filteredAssets = assets.filter((asset) =>
      matchesAssetCategoryFilter(
        asset.category,
        this.activeAssetFilter,
        Boolean(asset.uploaded || asset.source === "uploaded")
      )
    );
    if (this.dom.mediaCountLabel) {
      this.dom.mediaCountLabel.textContent = `${filteredAssets.length} of ${assets.length}`;
    }

    for (const asset of assets) {
      if (asset.kind !== "audio") {
        const opt = document.createElement("option");
        opt.value = asset.id;
        opt.textContent = `${asset.category.toUpperCase()}: ${asset.name}`;
        optionsFrag.appendChild(opt);
      }

      if (asset.kind === "image" || asset.kind === "video") {
        const bgOpt = document.createElement("option");
        bgOpt.value = asset.id;
        bgOpt.textContent = `${asset.kind === "video" ? "VIDEO" : asset.category === "backgrounds" ? "BG" : "IMG"}: ${asset.name}`;
        bgOptionsFrag.appendChild(bgOpt);
      }
    }

    if (filteredAssets.length === 0) {
      const empty = document.createElement("div");
      empty.className =
        "p-4 rounded-lg border border-dashed border-white/10 text-center text-xs-tight text-slate-400";
      empty.textContent =
        this.activeAssetFilter === "videos"
          ? "No videos in public/assets/videos/ yet. Drop files there or click Upload Media."
          : this.activeAssetFilter === "uploaded"
            ? "No custom files uploaded yet. Click Upload Media to add your own."
            : "No resources in this category.";
      listFrag.appendChild(empty);
    }

    for (const asset of filteredAssets) {
      const card = document.createElement("div");
      card.className =
        "p-2 rounded-lg bg-studio-card border border-white/10 flex items-center gap-2.5";

      if (asset.kind === "image" && asset.url) {
        const thumb = document.createElement("img");
        const cacheBustedUrl = asset.mtimeMs
          ? `${asset.url}${asset.url.includes("?") ? "&" : "?"}v=${asset.mtimeMs}`
          : asset.url;
        thumb.src = asset.objectUrl || cacheBustedUrl;
        thumb.alt = asset.name;
        thumb.loading = "lazy";
        thumb.referrerPolicy = "no-referrer";
        thumb.className =
          "w-11 h-11 rounded object-cover bg-studio-surface shrink-0";
        thumb.onerror = () => {
          thumb.classList.add("hidden");
        };
        card.appendChild(thumb);
      } else {
        const placeholder = document.createElement("div");
        placeholder.className =
          "w-11 h-11 rounded bg-studio-surface border border-white/10 flex items-center justify-center text-2xs font-mono text-slate-400 shrink-0";
        placeholder.textContent =
          asset.kind === "audio"
            ? "WAV"
            : asset.kind === "video"
              ? "VID"
              : "3D";
        card.appendChild(placeholder);
      }

      const body = document.createElement("div");
      body.className = "min-w-0 flex-1 flex flex-col gap-1.5";

      const info = document.createElement("div");
      info.className = "min-w-0";
      const title = document.createElement("div");
      title.className = "text-xs font-medium text-slate-200 truncate";
      title.textContent = asset.name;
      const meta = document.createElement("div");
      meta.className = "text-2xs text-slate-400 truncate";
      meta.textContent = `${asset.category} · ${asset.uploaded ? "uploaded" : asset.source}`;
      info.appendChild(title);
      info.appendChild(meta);
      body.appendChild(info);

      const actions = document.createElement("div");
      actions.className = "flex items-center gap-1.5 flex-wrap";

      if (asset.kind === "audio") {
        const useAudioBtn = document.createElement("button");
        useAudioBtn.type = "button";
        useAudioBtn.className =
          "px-2 py-0.5 text-2xs font-semibold bg-studio-elevated hover:bg-studio-hover text-sky-300 rounded border border-sky-500/30 shrink-0 cursor-pointer";
        useAudioBtn.textContent = "Use Audio";
        useAudioBtn.addEventListener("click", () => {
          const audioUrl = asset.mtimeMs
            ? `${asset.url}${asset.url.includes("?") ? "&" : "?"}v=${asset.mtimeMs}`
            : asset.url;
          void this.loadContainerAudio(
            asset.id,
            audioUrl,
            asset.fileName || asset.name,
            asset.name,
            asset.relativePath
          );
        });
        actions.appendChild(useAudioBtn);
      } else {
        const jumpToSelectedMarkerIfOutside = () => {
          const marker =
            this.script.markers.find((m) => m.id === this.selectedMarkerId) ??
            this.script.markers[0];
          if (
            marker &&
            !this.isPlaying &&
            (this.currentTime < marker.startTime ||
              this.currentTime >= marker.startTime + marker.duration)
          ) {
            this.currentTime =
              marker.startTime + Math.min(0.45, marker.duration * 0.3);
          }
        };

        const applyBtn = document.createElement("button");
        applyBtn.type = "button";
        applyBtn.className =
          "px-2 py-0.5 text-2xs font-semibold bg-studio-elevated hover:bg-studio-hover text-slate-100 rounded border border-white/10 shrink-0 cursor-pointer";
        applyBtn.textContent = "Card Media";
        applyBtn.addEventListener("click", () => {
          jumpToSelectedMarkerIfOutside();
          if (this.dom.editMediaId) this.dom.editMediaId.value = asset.id;
          this.applyInspectorEdit();
          this.switchSidebarTab("markers");
        });
        actions.appendChild(applyBtn);

        if (asset.kind === "image" || asset.kind === "video") {
          const bgBtn = document.createElement("button");
          bgBtn.type = "button";
          bgBtn.className =
            "px-2 py-0.5 text-2xs font-semibold bg-studio-surface hover:bg-studio-elevated text-sky-300 rounded border border-sky-500/30 shrink-0 cursor-pointer";
          bgBtn.textContent = "Set as Bg";
          bgBtn.addEventListener("click", () => {
            jumpToSelectedMarkerIfOutside();
            if (this.dom.editBgMediaId) this.dom.editBgMediaId.value = asset.id;
            this.applyInspectorEdit();
            this.switchSidebarTab("markers");
          });
          actions.appendChild(bgBtn);
        }
      }

      body.appendChild(actions);
      card.appendChild(body);
      listFrag.appendChild(card);
    }

    this.dom.editMediaId.replaceChildren(optionsFrag);
    this.dom.editMediaId.value = prevSelectVal;
    if (this.dom.editBgMediaId) {
      this.dom.editBgMediaId.replaceChildren(bgOptionsFrag);
      this.dom.editBgMediaId.value = prevBgSelectVal;
    }
    this.dom.mediaLibraryList.replaceChildren(listFrag);
    this.syncInspectorInputs();
  }

  private getAudioDuration(): number {
    const st = this.audioManager.state;
    const elDur = st.element?.duration;
    if (typeof elDur === "number" && Number.isFinite(elDur) && elDur > 0) {
      return elDur;
    }
    return st.buffer?.duration ?? st.bank?.duration ?? 0;
  }

  private syncAudioElementToTime(t: number, ensurePlay = false): void {
    const audioEl = this.audioManager.state.element;
    if (!audioEl) return;
    const audioDur = this.getAudioDuration();
    const shouldLoop = Boolean(this.audioManager.state.isDemo || audioEl.loop);
    if (audioDur > 0) {
      if (shouldLoop) {
        audioEl.currentTime = t % audioDur;
      } else if (t >= audioDur) {
        audioEl.currentTime = audioDur;
        audioEl.pause();
        return;
      } else {
        audioEl.currentTime = Math.max(0, t);
      }
    } else {
      audioEl.currentTime = Math.max(0, t);
    }
    if (ensurePlay) {
      audioEl.play().catch(() => {});
    }
  }

  private startPlayback(): void {
    if (this.exporter.isExporting || this.isPlaying) return;
    if (this.currentTime >= this.script.duration - 0.01) {
      this.currentTime = 0;
    }
    this.isPlaying = true;
    this.lastRafTimestamp = performance.now();
    this.dom.iconPlay?.classList.add("hidden");
    this.dom.iconPause?.classList.remove("hidden");
    if (this.dom.playPauseLabel) this.dom.playPauseLabel.textContent = "Pause";
    this.dom.btnPlayPause?.setAttribute("aria-label", "Pause preview");

    this.syncAudioElementToTime(this.currentTime, true);
    requestAnimationFrame((now) => this.playbackStep(now));
  }

  private stopPlayback(): void {
    this.isPlaying = false;
    this.dom.iconPlay?.classList.remove("hidden");
    this.dom.iconPause?.classList.add("hidden");
    if (this.dom.playPauseLabel) this.dom.playPauseLabel.textContent = "Play";
    this.dom.btnPlayPause?.setAttribute("aria-label", "Play preview");
    this.audioManager.state.element?.pause();
    this.mediaManager.pauseAllVideos();
  }

  private playbackStep(now: number): void {
    if (!this.isPlaying || this.exporter.isExporting) return;
    const dt = Math.min(0.1, (now - this.lastRafTimestamp) / 1000);
    this.lastRafTimestamp = now;
    let nextT = this.currentTime + dt;
    if (nextT >= this.script.duration) {
      if (this.loopEnabled) {
        nextT = 0;
        this.syncAudioElementToTime(0, true);
      } else {
        this.renderAtTime(this.script.duration);
        this.stopPlayback();
        return;
      }
    } else {
      const audioEl = this.audioManager.state.element;
      if (audioEl && !audioEl.muted) {
        const audioDur = this.getAudioDuration();
        const shouldLoop = Boolean(this.audioManager.state.isDemo || audioEl.loop);
        if (audioDur > 0 && (shouldLoop || nextT < audioDur - 0.05)) {
          const targetT = shouldLoop ? nextT % audioDur : nextT;
          const drift = Math.abs(audioEl.currentTime - targetT);
          if (drift > 0.35 && drift < audioDur - 0.35) {
            audioEl.currentTime = targetT;
          }
          if (audioEl.paused) {
            audioEl.play().catch(() => {});
          }
        }
      }
    }
    this.renderAtTime(nextT);
    requestAnimationFrame((ts) => this.playbackStep(ts));
  }

  private switchSidebarTab(tabName: SidebarTab): void {
    const isMarkers = tabName === "markers";
    this.dom.panelMarkers?.classList.toggle("hidden", !isMarkers);
    this.dom.panelMarkers?.classList.toggle("flex", isMarkers);
    this.dom.panelMedia?.classList.toggle("hidden", isMarkers);
    this.dom.panelMedia?.classList.toggle("flex", !isMarkers);
    this.dom.tabMarkers?.setAttribute("aria-pressed", String(isMarkers));
    this.dom.tabMedia?.setAttribute("aria-pressed", String(!isMarkers));
    if (this.dom.tabMarkers) {
      this.dom.tabMarkers.className = isMarkers
        ? TAB_ACTIVE_CLASS
        : TAB_IDLE_CLASS;
    }
    if (this.dom.tabMedia) {
      this.dom.tabMedia.className = !isMarkers
        ? TAB_ACTIVE_CLASS
        : TAB_IDLE_CLASS;
    }
    if (!isMarkers) {
      void this.syncContainerAssetsIfChanged();
    }
  }

  private updatePresetNavStyles(): void {
    if (this.dom.btnLoadApparelCampaign) {
      this.dom.btnLoadApparelCampaign.className =
        this.activePreset === "apparel"
          ? PRESET_ACTIVE_CLASS
          : PRESET_IDLE_CLASS;
    }
    if (this.dom.btnResetDemo) {
      this.dom.btnResetDemo.className =
        this.activePreset === "demo"
          ? PRESET_ACTIVE_CLASS
          : PRESET_IDLE_CLASS;
    }
  }

  private openJsonModal(): void {
    this.dom.jsonErrorMessage?.classList.add("hidden");
    const portable = buildPortableProjectJson(this.script, this.mediaManager);
    if (this.dom.jsonEditorTextarea) {
      this.dom.jsonEditorTextarea.value = JSON.stringify(portable, null, 2);
    }
    this.dom.modalScriptJson?.classList.remove("hidden");
  }

  private setExportMenuOpen(open: boolean): void {
    if (!this.dom.exportMenu || !this.dom.btnExportMenu) return;
    this.dom.exportMenu.classList.toggle("hidden", !open);
    this.dom.btnExportMenu.setAttribute("aria-expanded", String(open));
  }

  private closeJsonModal(): void {
    this.dom.modalScriptJson?.classList.add("hidden");
  }

  private async startOfflineExport(): Promise<void> {
    if (this.exporter.isExporting || !this.stageEngine.app) return;
    this.stopPlayback();
    const fps: 30 | 60 = Number(this.dom.fpsSelector?.value) === 60 ? 60 : 30;

    await this.exporter.exportProject(this.script, fps, {
      onStart: (useMp4, targetFps, totalFrames, width, height) => {
        this.dom.modalExport?.classList.remove("hidden");
        if (this.dom.exportSubtitle) {
          this.dom.exportSubtitle.textContent = useMp4
            ? `Encoding ${width}×${height} MP4 via WebCodecs (${targetFps} FPS)...`
            : `Encoding ${width}×${height} WebM Offline (${targetFps} FPS)...`;
        }
        if (this.dom.exportFrameCounter) {
          this.dom.exportFrameCounter.textContent = `Frame 0 / ${totalFrames}`;
        }
        if (this.dom.exportPercent) this.dom.exportPercent.textContent = "0%";
        if (this.dom.exportProgressBar) {
          this.dom.exportProgressBar.style.width = "0%";
        }
        if (this.dom.exportStatusDetail) {
          this.dom.exportStatusDetail.textContent =
            "Deterministic frame-by-frame capture in progress. UI editing locked.";
        }
      },
      onProgress: (frame, totalFrames, pct) => {
        if (this.dom.exportFrameCounter) {
          this.dom.exportFrameCounter.textContent = `Frame ${frame} / ${totalFrames}`;
        }
        if (this.dom.exportPercent) {
          this.dom.exportPercent.textContent = `${pct}%`;
        }
        if (this.dom.exportProgressBar) {
          this.dom.exportProgressBar.style.width = `${pct}%`;
        }
      },
      onError: (msg) => {
        if (this.dom.exportStatusDetail) {
          this.dom.exportStatusDetail.textContent = `Export error: ${msg}`;
        }
      },
      onFinish: () => {
        this.dom.modalExport?.classList.add("hidden");
        this.renderAtTime(0);
      },
    });
  }

  private wireUIEvents(): void {
    this.dom.tabMarkers?.addEventListener("click", () =>
      this.switchSidebarTab("markers")
    );
    this.dom.tabMedia?.addEventListener("click", () =>
      this.switchSidebarTab("media")
    );
    this.dom.btnAspect9x16?.addEventListener("click", () =>
      this.setAspectRatio("9:16")
    );
    this.dom.btnAspect16x9?.addEventListener("click", () =>
      this.setAspectRatio("16:9")
    );

    this.dom.btnPlayPause?.addEventListener("click", () => {
      if (this.isPlaying) this.stopPlayback();
      else this.startPlayback();
    });

    this.dom.btnJumpStart?.addEventListener("click", () => {
      this.stopPlayback();
      this.renderAtTime(0);
    });

    this.dom.btnToggleLoop?.addEventListener("click", () => {
      this.loopEnabled = !this.loopEnabled;
      this.dom.btnToggleLoop?.setAttribute(
        "aria-pressed",
        String(this.loopEnabled)
      );
      if (this.dom.btnToggleLoop) {
        this.dom.btnToggleLoop.textContent = this.loopEnabled
          ? "Loop On"
          : "Loop Off";
        this.dom.btnToggleLoop.className = this.loopEnabled
          ? LOOP_ON_CLASS
          : LOOP_OFF_CLASS;
      }
    });

    this.dom.btnJumpPortal?.addEventListener("click", () => {
      this.stopPlayback();
      const portalScene =
        this.script.markers.find((m) => m.transition === "portal-x1000") ||
        this.script.markers[2] ||
        this.script.markers[0];
      if (!portalScene) return;
      this.selectedMarkerId = portalScene.id;
      this.syncWorkspace(false);
      this.renderAtTime(Math.max(0, portalScene.startTime - 0.12));
    });

    this.dom.btnLoadApparelCampaign?.addEventListener("click", () => {
      this.stopPlayback();
      this.activePreset = "apparel";
      this.updatePresetNavStyles();
      this.script = validateAndNormalizeProjectScript(
        createApparelPromoProjectScript()
      );
      this.selectedMarkerId = this.script.markers[0].id;
      this.currentTime = 0;
      this.updateAspectRatioUI();
      this.syncWorkspace();
      void this.loadInitialAudio();
    });

    this.dom.btnResetDemo?.addEventListener("click", () => {
      this.stopPlayback();
      this.activePreset = "demo";
      this.updatePresetNavStyles();
      this.script = validateAndNormalizeProjectScript(
        createDefaultProjectScript()
      );
      this.selectedMarkerId = this.script.markers[0].id;
      this.currentTime = 0;
      this.updateAspectRatioUI();
      this.syncWorkspace();
      this.loadDemoBeatAudio();
    });
    this.updatePresetNavStyles();

    const inspectorInputs: Array<HTMLElement | null> = [
      this.dom.editLabel,
      this.dom.editStart,
      this.dom.editDuration,
      this.dom.editType,
      this.dom.editTransition,
      this.dom.editCamera,
      this.dom.editSplit,
      this.dom.editHeadline,
      this.dom.editSubline,
      this.dom.editBgWorld,
      this.dom.editBgSpeed,
      this.dom.editKineticStyle,
      this.dom.editHighlightStyle,
      this.dom.editSceneEffect,
      this.dom.editSceneEffectIntensity,
      this.dom.editParticleStyle,
      this.dom.editParticleDensity,
      this.dom.editAudioReactivity,
      this.dom.editSceneAudioReactivity,
      this.dom.editMediaId,
      this.dom.editBgMediaId,
      this.dom.editBgMediaOpacity,
      this.dom.editHeadlineScale,
      this.dom.editMediaScale,
      this.dom.editHeadlineOffsetY,
      this.dom.editSublineOffsetY,
      this.dom.editMediaOffsetY,
      this.dom.editBgRotation,
      this.dom.editHeadlineRotation,
      this.dom.editSublineRotation,
      this.dom.editMediaRotation,
      this.dom.editBgColor,
      this.dom.editAccentColor,
      this.dom.editSecondaryColor,
    ];
    for (const el of inspectorInputs) {
      el?.addEventListener("change", () => this.applyInspectorEdit());
    }
    const liveSliders: Array<[HTMLInputElement | null, HTMLElement | null, (v: string) => string]> = [
      [this.dom.editBgMediaOpacity, this.dom.editBgMediaOpacityLabel, (v) => `${Math.round(Number(v) * 100)}%`],
      [this.dom.editBgSpeed, this.dom.editBgSpeedLabel, (v) => `${Number(v).toFixed(1)}×`],
      [this.dom.editSceneEffectIntensity, this.dom.editSceneEffectIntensityLabel, (v) => `${Math.round(Number(v) * 100)}%`],
      [this.dom.editParticleDensity, this.dom.editParticleDensityLabel, (v) => `${Math.round(Number(v) * 100)}%`],
      [this.dom.editHeadlineScale, this.dom.editHeadlineScaleLabel, (v) => `${Number(v).toFixed(2)}×`],
      [this.dom.editMediaScale, this.dom.editMediaScaleLabel, (v) => `${Number(v).toFixed(2)}×`],
      [this.dom.editHeadlineOffsetY, this.dom.editHeadlineOffsetYLabel, (v) => `${Math.round(Number(v))}px`],
      [this.dom.editSublineOffsetY, this.dom.editSublineOffsetYLabel, (v) => `${Math.round(Number(v))}px`],
      [this.dom.editMediaOffsetY, this.dom.editMediaOffsetYLabel, (v) => `${Math.round(Number(v))}px`],
    ];
    for (const [input, label, fmt] of liveSliders) {
      input?.addEventListener("input", () => {
        if (label) label.textContent = fmt(input.value);
        this.applyInspectorEdit();
      });
    }
    const rotationControls: Array<[HTMLInputElement | null, HTMLElement | null]> = [
      [this.dom.editBgRotation, this.dom.editBgRotationLabel],
      [this.dom.editHeadlineRotation, this.dom.editHeadlineRotationLabel],
      [this.dom.editSublineRotation, this.dom.editSublineRotationLabel],
      [this.dom.editMediaRotation, this.dom.editMediaRotationLabel],
    ];
    for (const [input, label] of rotationControls) {
      input?.addEventListener("input", () => {
        if (label) label.textContent = `${normalizeAngleDeg(input.value, 5)}°`;
        this.applyInspectorEdit();
      });
    }

    this.dom.btnAddMarker?.addEventListener("click", () => {
      const last = this.script.markers[this.script.markers.length - 1];
      const newStart = last
        ? Math.round((last.startTime + last.duration) * 100) / 100
        : 0;
      const newId = `scene-${Date.now().toString().slice(-4)}`;
      this.script.markers.push({
        id: newId,
        label: "New Beat",
        startTime: newStart,
        duration: 2.5,
        type: "kinetic-hook",
        transition: "impact-zoom",
        camera: "shake-impact",
        markerColor: "#10B981",
        content: {
          headline: "BOLD|MOTION|READY",
          highlightWords: ["MOTION"],
          subline: "CUSTOM BEAT,9:16 VERTICAL",
          splitMode: "words",
          kineticStyle: "slam",
          bgColor: "#0A0F1A",
          accentColor: "#10B981",
          secondaryColor: "#38BDF8",
          textColor: "#FFFFFF",
          bgWorld: "liquid-prism",
          gridMode: "beams",
          mediaId: "",
          galleryMediaIds: [],
        },
      });
      this.script.duration = Math.max(this.script.duration, newStart + 2.5);
      this.script = validateAndNormalizeProjectScript(this.script);
      this.selectedMarkerId = newId;
      this.currentTime = newStart + 0.1;
      this.syncWorkspace();
    });

    this.dom.btnDeleteMarker?.addEventListener("click", () => {
      if (this.script.markers.length <= 1) return;
      this.script.markers = this.script.markers.filter(
        (m) => m.id !== this.selectedMarkerId
      );
      this.script = validateAndNormalizeProjectScript(this.script);
      this.selectedMarkerId = this.script.markers[0].id;
      this.syncWorkspace();
    });

    this.dom.btnOpenScriptModal?.addEventListener("click", () =>
      this.openJsonModal()
    );
    this.dom.btnOpenJsonInline?.addEventListener("click", () =>
      this.openJsonModal()
    );
    this.dom.btnCloseJsonModal?.addEventListener("click", () =>
      this.closeJsonModal()
    );
    this.dom.btnCancelJson?.addEventListener("click", () =>
      this.closeJsonModal()
    );
    this.dom.btnCopyJson?.addEventListener("click", () => {
      if (this.dom.jsonEditorTextarea && navigator.clipboard?.writeText) {
        navigator.clipboard
          .writeText(this.dom.jsonEditorTextarea.value)
          .catch(() => {});
      }
      if (this.dom.btnCopyJson) {
        this.dom.btnCopyJson.textContent = "Copied";
        window.setTimeout(() => {
          if (this.dom.btnCopyJson) {
            this.dom.btnCopyJson.textContent = "Copy JSON";
          }
        }, 1200);
      }
    });
    this.dom.btnApplyJson?.addEventListener("click", () => {
      try {
        const parsed = JSON.parse(this.dom.jsonEditorTextarea?.value || "");
        this.script = validateAndNormalizeProjectScript(parsed);
        this.selectedMarkerId = this.script.markers[0].id;
        this.currentTime = clamp(this.currentTime, 0, this.script.duration);
        if (this.dom.fpsSelector) {
          this.dom.fpsSelector.value = String(this.script.fps);
        }
        this.updateAspectRatioUI();
        this.syncWorkspace();
        this.closeJsonModal();
      } catch (err) {
        if (this.dom.jsonErrorMessage) {
          this.dom.jsonErrorMessage.textContent =
            err instanceof Error ? err.message : "Invalid JSON";
          this.dom.jsonErrorMessage.classList.remove("hidden");
        }
      }
    });

    const handleFiles = async (files: FileList | null) => {
      if (!files?.length) return;
      const arr = Array.from(files);
      this.setMediaUploadStatus(
        `Uploading ${arr.length} file${arr.length === 1 ? "" : "s"}...`
      );
      const audioFiles = arr.filter(
        (f) =>
          f.type.startsWith("audio/") ||
          /\.(mp3|wav|m4a|ogg|aac|flac)$/i.test(f.name)
      );
      const nonAudioFiles = arr.filter((f) => !audioFiles.includes(f));
      const addedIds: string[] = [];

      if (nonAudioFiles.length > 0) {
        const ids = await this.mediaManager.ingestFiles(
          nonAudioFiles,
          this.activeAssetFilter
        );
        addedIds.push(...ids);
      }
      if (audioFiles.length > 0) {
        // Automatically activate the uploaded audio file as the project track
        await this.handleAudioFileUpload(audioFiles[0]);
        if (audioFiles.length > 1) {
          const extraAudioIds = await this.mediaManager.ingestFiles(
            audioFiles.slice(1),
            "audio"
          );
          addedIds.push(...extraAudioIds);
        }
      }
      if (this.dom.mediaFileInput) {
        this.dom.mediaFileInput.value = "";
      }

      if (addedIds.length > 0) {
        const anyVisibleInFilter = addedIds.some((id) => {
          const a = this.mediaManager.get(id);
          return a
            ? matchesAssetCategoryFilter(
                a.category,
                this.activeAssetFilter,
                Boolean(a.uploaded || a.source === "uploaded")
              )
            : false;
        });
        if (!anyVisibleInFilter) {
          this.setAssetFilter("all");
        }
      }

      this.refreshMediaLibraryUI();
      this.rebuildEngine();

      if (this.mediaManager.lastIngestErrors.length > 0) {
        this.setMediaUploadStatus(
          this.mediaManager.lastIngestErrors.join(" · "),
          true
        );
      } else {
        const totalOk = addedIds.length + (audioFiles.length > 0 ? 1 : 0);
        if (totalOk > 0) {
          this.setMediaUploadStatus(
            `Uploaded ${totalOk} file${totalOk === 1 ? "" : "s"} to library.`
          );
          window.setTimeout(() => {
            if (
              this.dom.mediaUploadStatus?.textContent?.startsWith("Uploaded ")
            ) {
              this.setMediaUploadStatus("");
            }
          }, 4000);
        } else {
          this.setMediaUploadStatus("");
        }
      }
    };

    this.dom.btnUploadMedia?.addEventListener("click", () =>
      this.dom.mediaFileInput?.click()
    );
    this.dom.btnUploadAudio?.addEventListener("click", () =>
      this.dom.audioFileInput?.click()
    );
    this.dom.btnRefreshAssets?.addEventListener("click", () => {
      this.setMediaUploadStatus("Refreshing assets...");
      void this.mediaManager.loadContainerAssets(true).then(() => {
        this.refreshMediaLibraryUI();
        this.rebuildEngine();
        const count = Math.max(0, this.mediaManager.size - 1);
        this.setMediaUploadStatus(`Synced ${count} asset${count === 1 ? "" : "s"}.`);
        window.setTimeout(() => {
          if (this.dom.mediaUploadStatus?.textContent?.startsWith("Synced ")) {
            this.setMediaUploadStatus("");
          }
        }, 3000);
      });
    });
    this.dom.assetFilterBar?.addEventListener("click", (e) => {
      const btn = (e.target as HTMLElement | null)?.closest(
        "[data-asset-filter]"
      ) as HTMLButtonElement | null;
      if (!btn) return;
      const filter = (btn.dataset.assetFilter || "all") as AssetCategory;
      this.setAssetFilter(filter);
      this.refreshMediaLibraryUI();
    });

    this.dom.mediaDropzone?.addEventListener("click", (e) => {
      if (e.target === this.dom.mediaFileInput) return;
      this.dom.mediaFileInput?.click();
    });
    this.dom.mediaDropzone?.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        this.dom.mediaFileInput?.click();
      }
    });
    this.dom.mediaDropzone?.addEventListener("dragover", (e) => {
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
      this.dom.mediaDropzone?.classList.add("border-studio-accent");
    });
    this.dom.mediaDropzone?.addEventListener("dragleave", () => {
      this.dom.mediaDropzone?.classList.remove("border-studio-accent");
    });
    this.dom.mediaDropzone?.addEventListener("drop", (e) => {
      e.preventDefault();
      this.dom.mediaDropzone?.classList.remove("border-studio-accent");
      void handleFiles(e.dataTransfer?.files ?? null);
    });
    document.addEventListener("dragover", (e) => {
      if (e.dataTransfer?.types?.includes("Files")) {
        e.preventDefault();
      }
    });
    document.addEventListener("drop", (e) => {
      if (
        e.dataTransfer?.types?.includes("Files") &&
        !this.dom.mediaDropzone?.contains(e.target as Node | null)
      ) {
        e.preventDefault();
      }
    });
    this.dom.mediaFileInput?.addEventListener("change", () => {
      void handleFiles(this.dom.mediaFileInput?.files ?? null);
    });

    this.dom.audioFileInput?.addEventListener("change", () => {
      const file = this.dom.audioFileInput?.files?.[0];
      if (file) void this.handleAudioFileUpload(file);
    });
    this.dom.btnQuickLoadAudio?.addEventListener("click", () => {
      this.switchSidebarTab("media");
      this.dom.audioFileInput?.click();
    });
    this.dom.btnLoadDemoAudio?.addEventListener("click", () =>
      this.loadDemoBeatAudio()
    );
    this.dom.btnPanelDemoAudio?.addEventListener("click", () =>
      this.loadDemoBeatAudio()
    );
    this.dom.btnClearAudio?.addEventListener("click", () =>
      this.clearGuideAudio()
    );
    this.dom.btnToggleMute?.addEventListener("click", () => {
      const muted = this.audioManager.toggleMute();
      this.dom.btnToggleMute?.setAttribute("aria-pressed", String(muted));
      if (this.dom.btnToggleMute) {
        this.dom.btnToggleMute.textContent = muted ? "Muted" : "Audio On";
      }
    });

    this.dom.btnExportMenu?.addEventListener("click", (e) => {
      e.stopPropagation();
      const isHidden = this.dom.exportMenu?.classList.contains("hidden") ?? true;
      this.setExportMenuOpen(isHidden);
    });
    document.addEventListener("click", (e) => {
      const target = e.target as Node | null;
      if (
        this.dom.exportMenu &&
        !this.dom.exportMenu.classList.contains("hidden") &&
        !this.dom.exportMenu.contains(target) &&
        !this.dom.btnExportMenu?.contains(target)
      ) {
        this.setExportMenuOpen(false);
      }
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        this.setExportMenuOpen(false);
      }
    });
    this.dom.btnExportVideo?.addEventListener("click", () => {
      this.setExportMenuOpen(false);
      void this.startOfflineExport();
    });
    this.dom.btnExportBundleZip?.addEventListener("click", () => {
      this.setExportMenuOpen(false);
      void exportProjectBundleZip(this.script, this.mediaManager).catch(() => {
        if (this.dom.exportStatusDetail) {
          this.dom.exportStatusDetail.textContent = "Unable to generate ZIP bundle.";
        }
      });
    });
    this.dom.btnExportJsonOnly?.addEventListener("click", () => {
      this.setExportMenuOpen(false);
      downloadProjectJsonOnly(this.script, this.mediaManager);
    });
    this.dom.btnCancelExport?.addEventListener("click", () => {
      this.exporter.cancel();
    });

    window.addEventListener("resize", () => {
      this.audioManager.drawWaveform(this.dom.waveformCanvas);
    });
  }
}

const studio = new ShortMotionStudio();
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => {
    void studio.bootstrap();
  });
} else {
  void studio.bootstrap();
}
