import * as PIXI from "pixi.js";
import gsap from "gsap";
import * as Mp4Muxer from "mp4-muxer";
import { ShortMotionCore } from "./core";
import {
  clamp,
  computeRulerStep,
  formatTimecode,
  isColorBright,
} from "./core/math";
import {
  createApparelPromoProjectScript,
  createDefaultProjectScript,
  validateAndNormalizeProjectScript,
} from "./core/presets";
import { detectExportMode, VideoExporter } from "./export/video-exporter";
import { AudioManager } from "./media/audio-manager";
import { MediaManager } from "./media/media-manager";
import { StageEngine } from "./renderer/stage-engine";
import type {
  ActiveSceneState,
  BackgroundWorld,
  EffectiveAudioSample,
  PresetId,
  ProjectScript,
  SidebarTab,
  SplitMode,
  StudioDomRefs,
} from "./types";
import { resolveDom } from "./ui/dom";

// Expose globals for compatibility with legacy CDN/external scripts
window.PIXI = PIXI;
window.gsap = gsap;
window.Mp4Muxer = Mp4Muxer;
window.ShortMotionCore = ShortMotionCore;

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
  private script: ProjectScript = validateAndNormalizeProjectScript(
    createApparelPromoProjectScript()
  );
  private selectedMarkerId: string = this.script.markers[0].id;
  private currentTime = 0;
  private isPlaying = false;
  private loopEnabled = true;
  private lastRafTimestamp = 0;

  public async bootstrap(): Promise<void> {
    this.dom = resolveDom();
    if (!this.dom.stageViewport) return;

    this.updateExportModeBadge();
    this.wireUIEvents();
    this.initTimelineScrubbing();
    this.refreshMediaLibraryUI();
    this.renderMarkerInspectorList();
    this.syncInspectorInputs();
    this.renderTimelineTracks();

    await this.stageEngine.init(this.dom.stageViewport);

    await Promise.all([
      this.mediaManager.preloadApparelAssets(),
      this.loadBundledPromoAudio(),
    ]);

    this.refreshMediaLibraryUI();
    this.rebuildEngine();
    this.renderAtTime(0.45);
    document.body.setAttribute("data-studio-ready", "true");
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
      this.exporter.isExporting
    );
    this.updateTransportUI(activeState, audio);
  }

  private updateTransportUI(
    activeState: ActiveSceneState | null,
    audio: EffectiveAudioSample
  ): void {
    if (this.dom.timecodeDisplay) {
      this.dom.timecodeDisplay.textContent = `${formatTimecode(this.currentTime)} / ${formatTimecode(this.script.duration)}`;
    }
    if (this.dom.timelinePlayhead) {
      const pct =
        (this.currentTime / Math.max(0.01, this.script.duration)) * 100;
      this.dom.timelinePlayhead.style.left = `${clamp(pct, 0, 100)}%`;
    }
    if (activeState?.marker && this.dom.activeSceneIndicator) {
      const num = String(activeState.index + 1).padStart(2, "0");
      this.dom.activeSceneIndicator.textContent = `${num}. ${activeState.marker.label}`;
    }
    if (this.dom.meterBass) {
      this.dom.meterBass.style.width = `${Math.round(clamp(audio.bass, 0, 1) * 100)}%`;
    }
    if (this.dom.meterMid) {
      this.dom.meterMid.style.width = `${Math.round(clamp(audio.mid, 0, 1) * 100)}%`;
    }
    if (this.dom.meterHigh) {
      this.dom.meterHigh.style.width = `${Math.round(clamp(audio.high, 0, 1) * 100)}%`;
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

    this.dom.markerList.innerHTML = "";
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
        this.renderMarkerInspectorList();
        this.syncInspectorInputs();
        this.renderTimelineTracks();
        if (!this.isPlaying) {
          this.renderAtTime(m.startTime + Math.min(0.65, m.duration * 0.3));
        }
      });

      this.dom.markerList!.appendChild(btn);
    });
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
    if (this.dom.editAudioReactivity) {
      this.dom.editAudioReactivity.value = String(
        this.script.audioReactivity ?? 1
      );
    }
    if (this.dom.editMediaId) {
      this.dom.editMediaId.value = marker.content.mediaId || "";
    }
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
    marker.startTime = Math.max(
      0,
      Math.round((Number.parseFloat(this.dom.editStart?.value || "0") || 0) * 1000) /
        1000
    );
    marker.duration = Math.max(
      0.4,
      Math.round(
        (Number.parseFloat(this.dom.editDuration?.value || "2") || 2.0) * 1000
      ) / 1000
    );
    marker.type = this.dom.editType?.value || marker.type;
    marker.transition = this.dom.editTransition?.value || marker.transition;
    marker.camera = this.dom.editCamera?.value || marker.camera;
    marker.content.splitMode = (this.dom.editSplit?.value ||
      "words") as SplitMode;
    marker.content.headline = this.dom.editHeadline?.value || "MOTION";
    marker.content.subline = this.dom.editSubline?.value || "";
    marker.content.bgWorld = (this.dom.editBgWorld?.value ||
      "sonic-shockwave") as BackgroundWorld;

    const nextMediaId = this.dom.editMediaId?.value || "";
    if (nextMediaId !== marker.content.mediaId) {
      marker.content.galleryMediaIds = nextMediaId ? [nextMediaId] : [];
    }
    marker.content.mediaId = nextMediaId;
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
      this.dom.timelineRuler.innerHTML = "";
      const step = computeRulerStep(total);
      for (let sec = 0; sec <= total; sec += step) {
        const tick = document.createElement("div");
        tick.className =
          "absolute top-0 bottom-0 border-l border-white/15 pl-1 text-2xs font-mono tabular-nums text-slate-400 flex items-center pointer-events-none";
        tick.style.left = `${(sec / total) * 100}%`;
        tick.textContent = `${sec}s`;
        this.dom.timelineRuler.appendChild(tick);
      }
    }

    if (!this.dom.timelineMarkersTrack) return;
    const track = this.dom.timelineMarkersTrack;
    track.innerHTML = "";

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

        const onMove = (moveEv: MouseEvent) => {
          const dx = moveEv.clientX - startX;
          const dt = (dx / Math.max(1, trackRect.width)) * total;
          let newTime = Math.max(0, Math.round((origStart + dt) * 1000) / 1000);
          newTime = Math.min(newTime, Math.max(0, this.script.duration - 0.4));
          m.startTime = newTime;
          chip.style.left = `${(m.startTime / total) * 100}%`;
          timeEl.textContent = `${m.startTime.toFixed(2)}s`;
          if (this.dom.editStart) this.dom.editStart.value = String(m.startTime);
          this.renderAtTime(this.currentTime);
        };

        const onUp = () => {
          window.removeEventListener("mousemove", onMove);
          window.removeEventListener("mouseup", onUp);
          this.script = validateAndNormalizeProjectScript(this.script);
          this.renderMarkerInspectorList();
          this.syncInspectorInputs();
          this.renderTimelineTracks();
          this.rebuildEngine();
        };

        window.addEventListener("mousemove", onMove);
        window.addEventListener("mouseup", onUp);
      });

      track.appendChild(chip);
    });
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

  private updateAudioUI(statusText: string, hasAudio: boolean): void {
    if (this.dom.audioStatusText) {
      this.dom.audioStatusText.textContent = statusText;
    }
    this.dom.btnClearAudio?.classList.toggle("hidden", !hasAudio);
    this.dom.waveformEmptyLabel?.classList.toggle("hidden", hasAudio);
    this.audioManager.drawWaveform(this.dom.waveformCanvas);
    if (this.stageEngine.app) {
      this.renderAtTime(this.currentTime);
    }
  }

  private loadDemoBeatAudio(): void {
    const state = this.audioManager.loadDemoBeat(this.script.duration);
    const dur = state.bank?.duration ?? this.script.duration;
    this.updateAudioUI(
      `Active: ${state.fileName} (${dur.toFixed(1)}s)`,
      true
    );
  }

  private async loadBundledPromoAudio(): Promise<void> {
    if (this.dom.audioStatusText) {
      this.dom.audioStatusText.textContent = "Analyzing promo_107bb0ea.wav...";
    }
    const loaded = await this.audioManager.loadBundledPromoAudio(
      this.script.duration
    );
    const state = this.audioManager.state;
    const dur = state.buffer?.duration ?? state.bank?.duration ?? this.script.duration;
    this.updateAudioUI(
      loaded
        ? `Loaded: ${state.fileName} (${dur.toFixed(1)}s)`
        : `Active: ${state.fileName} (${dur.toFixed(1)}s)`,
      true
    );
  }

  private async handleAudioFileUpload(file: File): Promise<void> {
    try {
      const state = await this.audioManager.loadFromFile(file);
      const dur = state.buffer?.duration ?? state.bank?.duration ?? 0;
      this.updateAudioUI(`Loaded: ${file.name} (${dur.toFixed(1)}s)`, true);
    } catch {
      if (this.dom.audioStatusText) {
        this.dom.audioStatusText.textContent = "Unable to decode audio file.";
      }
    }
  }

  private clearGuideAudio(): void {
    this.audioManager.clear();
    if (this.dom.audioFileInput) this.dom.audioFileInput.value = "";
    this.updateAudioUI("Silent deterministic mode active", false);
  }

  private refreshMediaLibraryUI(): void {
    if (!this.dom.mediaLibraryList || !this.dom.editMediaId) return;

    const prevSelectVal = this.dom.editMediaId.value;
    this.dom.mediaLibraryList.innerHTML = "";
    this.dom.editMediaId.innerHTML =
      '<option value="">None / Procedural Graphic</option>';

    const assets = this.mediaManager.values();
    if (this.dom.mediaCountLabel) {
      this.dom.mediaCountLabel.textContent = `${assets.length} ${assets.length === 1 ? "asset" : "assets"}`;
    }

    for (const asset of assets) {
      const opt = document.createElement("option");
      opt.value = asset.id;
      opt.textContent = `${asset.kind.toUpperCase()}: ${asset.name}`;
      this.dom.editMediaId.appendChild(opt);

      const card = document.createElement("div");
      card.className =
        "p-2.5 rounded-lg bg-studio-card border border-white/10 flex items-center justify-between gap-2";

      const info = document.createElement("div");
      info.className = "min-w-0";
      const title = document.createElement("div");
      title.className = "text-xs font-medium text-slate-200 truncate";
      title.textContent = asset.name;
      const meta = document.createElement("div");
      meta.className = "text-xs-tight font-mono text-slate-400 truncate";
      meta.textContent = `ID: ${asset.id} · ${asset.kind}`;
      info.appendChild(title);
      info.appendChild(meta);
      card.appendChild(info);

      const applyBtn = document.createElement("button");
      applyBtn.type = "button";
      applyBtn.className =
        "px-2.5 py-1 text-xs-tight font-semibold bg-studio-elevated hover:bg-studio-hover text-slate-100 rounded border border-white/10 shrink-0 cursor-pointer";
      applyBtn.textContent = "Use in Scene";
      applyBtn.addEventListener("click", () => {
        if (this.dom.editMediaId) this.dom.editMediaId.value = asset.id;
        this.applyInspectorEdit();
        this.switchSidebarTab("markers");
      });
      card.appendChild(applyBtn);

      this.dom.mediaLibraryList.appendChild(card);
    }

    this.dom.editMediaId.value = prevSelectVal;
    this.syncInspectorInputs();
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

    const audioEl = this.audioManager.state.element;
    if (audioEl) {
      audioEl.currentTime = Math.min(
        this.currentTime,
        audioEl.duration || this.currentTime
      );
      audioEl.play().catch(() => {});
    }
    requestAnimationFrame((now) => this.playbackStep(now));
  }

  private stopPlayback(): void {
    this.isPlaying = false;
    this.dom.iconPlay?.classList.remove("hidden");
    this.dom.iconPause?.classList.add("hidden");
    if (this.dom.playPauseLabel) this.dom.playPauseLabel.textContent = "Play";
    this.dom.btnPlayPause?.setAttribute("aria-label", "Play preview");
    this.audioManager.state.element?.pause();
  }

  private playbackStep(now: number): void {
    if (!this.isPlaying || this.exporter.isExporting) return;
    const dt = Math.min(0.1, (now - this.lastRafTimestamp) / 1000);
    this.lastRafTimestamp = now;
    let nextT = this.currentTime + dt;
    if (nextT >= this.script.duration) {
      if (this.loopEnabled) {
        nextT = 0;
        const audioEl = this.audioManager.state.element;
        if (audioEl) audioEl.currentTime = 0;
      } else {
        this.renderAtTime(this.script.duration);
        this.stopPlayback();
        return;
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
      this.dom.tabMarkers.className = `flex-1 py-1.5 px-3 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
        isMarkers
          ? "bg-studio-elevated text-white"
          : "text-slate-400 hover:text-white"
      }`;
    }
    if (this.dom.tabMedia) {
      this.dom.tabMedia.className = `flex-1 py-1.5 px-3 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
        !isMarkers
          ? "bg-studio-elevated text-white"
          : "text-slate-400 hover:text-white"
      }`;
    }
  }

  private updatePresetNavStyles(): void {
    if (this.dom.btnLoadApparelCampaign) {
      this.dom.btnLoadApparelCampaign.className = `${
        this.activePreset === "apparel"
          ? "text-white font-semibold border-b border-studio-accent pb-0.5 "
          : "text-slate-400 font-medium "
      }hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer`;
    }
    if (this.dom.btnResetDemo) {
      this.dom.btnResetDemo.className = `${
        this.activePreset === "demo"
          ? "text-white font-semibold border-b border-studio-accent pb-0.5 "
          : "text-slate-400 font-medium "
      }hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer`;
    }
  }

  private openJsonModal(): void {
    this.dom.jsonErrorMessage?.classList.add("hidden");
    if (this.dom.jsonEditorTextarea) {
      this.dom.jsonEditorTextarea.value = JSON.stringify(this.script, null, 2);
    }
    this.dom.modalScriptJson?.classList.remove("hidden");
  }

  private closeJsonModal(): void {
    this.dom.modalScriptJson?.classList.add("hidden");
  }

  private async startOfflineExport(): Promise<void> {
    if (this.exporter.isExporting || !this.stageEngine.app) return;
    this.stopPlayback();
    const fps: 30 | 60 = Number(this.dom.fpsSelector?.value) === 60 ? 60 : 30;

    await this.exporter.exportProject(this.script, fps, {
      onStart: (useMp4, targetFps, totalFrames) => {
        this.dom.modalExport?.classList.remove("hidden");
        if (this.dom.exportSubtitle) {
          this.dom.exportSubtitle.textContent = useMp4
            ? `Encoding 1080×1920 MP4 via WebCodecs (${targetFps} FPS)...`
            : `Encoding 1080×1920 WebM Offline (${targetFps} FPS)...`;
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
          ? "px-2.5 py-1 rounded text-xs font-medium bg-studio-elevated text-studio-accent border border-studio-accent/30 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          : "px-2.5 py-1 rounded text-xs font-medium bg-studio-surface text-slate-400 border border-white/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer";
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
      this.renderMarkerInspectorList();
      this.syncInspectorInputs();
      this.renderTimelineTracks();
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
      this.renderMarkerInspectorList();
      this.syncInspectorInputs();
      this.renderTimelineTracks();
      this.rebuildEngine();
      void this.loadBundledPromoAudio();
      this.renderAtTime(0);
    });

    this.dom.btnResetDemo?.addEventListener("click", () => {
      this.stopPlayback();
      this.activePreset = "demo";
      this.updatePresetNavStyles();
      this.script = validateAndNormalizeProjectScript(
        createDefaultProjectScript()
      );
      this.selectedMarkerId = this.script.markers[0].id;
      this.renderMarkerInspectorList();
      this.syncInspectorInputs();
      this.renderTimelineTracks();
      this.rebuildEngine();
      this.loadDemoBeatAudio();
      this.renderAtTime(0);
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
      this.dom.editAudioReactivity,
      this.dom.editMediaId,
      this.dom.editBgColor,
      this.dom.editAccentColor,
      this.dom.editSecondaryColor,
    ];
    for (const el of inspectorInputs) {
      el?.addEventListener("change", () => this.applyInspectorEdit());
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
      this.renderMarkerInspectorList();
      this.syncInspectorInputs();
      this.renderTimelineTracks();
      this.rebuildEngine();
      this.renderAtTime(newStart + 0.1);
    });

    this.dom.btnDeleteMarker?.addEventListener("click", () => {
      if (this.script.markers.length <= 1) return;
      this.script.markers = this.script.markers.filter(
        (m) => m.id !== this.selectedMarkerId
      );
      this.script = validateAndNormalizeProjectScript(this.script);
      this.selectedMarkerId = this.script.markers[0].id;
      this.renderMarkerInspectorList();
      this.syncInspectorInputs();
      this.renderTimelineTracks();
      this.rebuildEngine();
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
        this.renderMarkerInspectorList();
        this.syncInspectorInputs();
        this.renderTimelineTracks();
        this.rebuildEngine();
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
      await this.mediaManager.ingestFiles(files);
      this.refreshMediaLibraryUI();
      this.rebuildEngine();
    };

    this.dom.mediaDropzone?.addEventListener("click", () =>
      this.dom.mediaFileInput?.click()
    );
    this.dom.mediaDropzone?.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        this.dom.mediaFileInput?.click();
      }
    });
    this.dom.mediaDropzone?.addEventListener("dragover", (e) => {
      e.preventDefault();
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

    this.dom.btnExportVideo?.addEventListener("click", () => {
      void this.startOfflineExport();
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
