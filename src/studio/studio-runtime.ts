import { matchesAssetCategoryFilter } from "@studio/core/assets-catalog";
import { clamp, computeActiveSceneState } from "@studio/core/math";
import {
  createApparelPromoProjectScript,
  createDefaultProjectScript,
  validateAndNormalizeProjectScript,
} from "@studio/core/presets";
import {
  buildPortableProjectJson,
  downloadProjectJsonOnly,
  exportProjectBundleZip,
} from "@studio/export/bundle-exporter";
import { detectExportMode, VideoExporter } from "@studio/export/video-exporter";
import { AudioManager } from "@studio/media/audio-manager";
import { MediaManager } from "@studio/media/media-manager";
import { requiresEngineRebuild, StageEngine } from "@studio/renderer/stage-engine";
import { playbackStore } from "@studio/store/playback-store";
import type { PlaybackStoreState } from "@studio/store/playback-store";
import { projectStore, type ProjectStoreState } from "@studio/store/project-store";
import {
  addMarkerToScript,
  formatActiveSceneLabel,
  type MarkerPatch,
  parseRoundedTime,
  removeMarkerFromScript,
  toMediaAssetSummaries,
  updateMarkerInScript,
} from "@studio/store/studio-helpers";
import type {
  ActiveSceneState,
  EffectiveAudioSample,
  PresetId,
  ProjectScript,
  SceneMarker,
  SidebarTab,
  VideoAspectRatio,
} from "@studio/types";

class StudioRuntime {
  private readonly mediaManager = new MediaManager();
  private readonly audioManager = new AudioManager();
  private readonly stageEngine = new StageEngine(this.mediaManager);
  private readonly exporter = new VideoExporter(
    this.stageEngine,
    this.mediaManager,
    this.audioManager
  );

  private waveformCanvas: HTMLCanvasElement | null = null;
  private bootstrapping = false;
  private bootstrapped = false;
  private lastRafTimestamp = 0;
  private rafId = 0;

  public async bootstrapStage(viewportEl: HTMLElement): Promise<void> {
    if (this.bootstrapped) {
      this.stageEngine.attachToViewport(viewportEl);
      this.renderAtTime(playbackStore.getState().currentTime);
      return;
    }
    if (this.bootstrapping) return;
    this.bootstrapping = true;

    try {
      const mode = detectExportMode();
      projectStore.setState({
        exportModeLabel: mode === "mp4" ? "MP4 WebCodecs" : "WebM Offline [file://]",
      });

      await this.stageEngine.init(viewportEl);
      this.stageEngine.setAsyncFrameReadyHandler(() => {
        const { isPlaying } = playbackStore.getState();
        if (!isPlaying && !this.exporter.isExporting) {
          this.renderAtTime(playbackStore.getState().currentTime);
        }
      });

      await this.mediaManager.loadContainerAssets();
      this.syncAssetsToStore();
      await this.loadInitialAudio(true);

      this.rebuildEngine(0.45);
      this.bootstrapped = true;
      projectStore.setState({ studioReady: true });
    } finally {
      this.bootstrapping = false;
    }
  }

  public attachWaveformCanvas(canvas: HTMLCanvasElement | null): void {
    this.waveformCanvas = canvas;
    this.audioManager.drawWaveform(canvas);
  }

  public redrawWaveform(): void {
    this.audioManager.drawWaveform(this.waveformCanvas);
  }

  private syncAssetsToStore(): void {
    projectStore.setState({
      assets: toMediaAssetSummaries(this.mediaManager.values()),
      assetsHydrated: true,
    });
  }

  public async syncContainerAssetsIfChanged(): Promise<void> {
    const changed = await this.mediaManager.syncContainerAssetsIfChanged();
    if (!changed) return;
    this.syncAssetsToStore();
    this.rebuildEngine();
  }

  public async refreshContainerAssets(): Promise<void> {
    projectStore.getState().setMediaUploadStatus({
      message: "Refreshing assets...",
      isError: false,
    });
    await this.mediaManager.loadContainerAssets(true);
    this.syncAssetsToStore();
    this.rebuildEngine();
    const count = Math.max(0, this.mediaManager.size - 1);
    const msg = `Synced ${count} asset${count === 1 ? "" : "s"}.`;
    projectStore.getState().setMediaUploadStatus({
      message: msg,
      isError: false,
    });
    window.setTimeout(() => {
      if (projectStore.getState().mediaUploadStatus?.message === msg) {
        projectStore.getState().setMediaUploadStatus(null);
      }
    }, 3000);
  }

  public switchSidebarTab(tab: SidebarTab): void {
    projectStore.getState().setSidebarTab(tab);
    if (tab === "media") {
      void this.syncContainerAssetsIfChanged();
    }
  }

  public setAspectRatio(ratio: VideoAspectRatio): void {
    const { script } = projectStore.getState();
    if (script.aspectRatio === ratio) return;
    projectStore.setState({
      script: { ...script, aspectRatio: ratio },
    });
    this.rebuildEngine();
  }

  public setFps(fps: 30 | 60): void {
    const { script } = projectStore.getState();
    if (script.fps === fps) return;
    projectStore.setState({
      script: { ...script, fps },
    });
  }

  public loadPreset(preset: PresetId): void {
    this.pause();
    const raw =
      preset === "apparel"
        ? createApparelPromoProjectScript()
        : createDefaultProjectScript();
    const nextScript = validateAndNormalizeProjectScript(raw);
    projectStore.setState({
      activePreset: preset,
      script: nextScript,
      selectedMarkerId: nextScript.markers[0].id,
      inspectorOpen: false,
    });
    this.rebuildEngine(0);
    if (preset === "apparel") {
      void this.loadInitialAudio();
    } else {
      this.loadDemoBeat();
    }
  }

  public selectMarker(
    markerId: string,
    seekIfStopped: boolean = false
  ): void {
    const { script } = projectStore.getState();
    const marker = script.markers.find((m: SceneMarker) => m.id === markerId);
    if (!marker) return;
    projectStore.setState({ selectedMarkerId: markerId });
    if (seekIfStopped && !playbackStore.getState().isPlaying) {
      this.renderAtTime(
        marker.startTime + Math.min(0.65, marker.duration * 0.3)
      );
    }
  }

  public openSceneInspector(markerId?: string): void {
    const { script, selectedMarkerId } = projectStore.getState();
    const targetId = markerId ?? selectedMarkerId;
    const marker =
      script.markers.find((m: SceneMarker) => m.id === targetId) ??
      script.markers[0];
    if (!marker) return;
    projectStore.setState({
      sidebarTab: "markers",
      selectedMarkerId: marker.id,
      inspectorOpen: true,
    });
    if (!playbackStore.getState().isPlaying) {
      this.renderAtTime(
        marker.startTime + Math.min(0.65, marker.duration * 0.3)
      );
    }
  }

  public closeSceneInspector(): void {
    projectStore.setState({ inspectorOpen: false });
  }

  public stepSelectedMarker(delta: -1 | 1): void {
    const { script, selectedMarkerId } = projectStore.getState();
    if (script.markers.length <= 1) return;
    const idx = Math.max(
      0,
      script.markers.findIndex((m: SceneMarker) => m.id === selectedMarkerId)
    );
    const nextIdx =
      (idx + delta + script.markers.length) % script.markers.length;
    const nextMarker = script.markers[nextIdx];
    if (!nextMarker) return;
    this.selectMarker(nextMarker.id, true);
  }

  public updateSelectedMarker(
    patch: MarkerPatch,
    globalAudioReactivity?: number
  ): void {
    const { script, selectedMarkerId } = projectStore.getState();
    const nextScript = updateMarkerInScript(
      script,
      selectedMarkerId,
      patch,
      globalAudioReactivity
    );
    projectStore.setState({ script: nextScript });
    if (requiresEngineRebuild(script, nextScript)) {
      this.rebuildEngine();
    } else if (this.stageEngine.app) {
      this.stageEngine.updateScriptLive(nextScript);
      this.renderAtTime(playbackStore.getState().currentTime);
    }
  }

  public previewMarkerStartTime(markerId: string, rawStartTime: number): void {
    const { script } = projectStore.getState();
    const clampedStart = clamp(
      parseRoundedTime(rawStartTime, 0, 0),
      0,
      Math.max(0, script.duration - 0.4)
    );
    const nextMarkers = script.markers.map((m: SceneMarker) =>
      m.id === markerId ? { ...m, startTime: clampedStart } : m
    );
    projectStore.setState({
      script: { ...script, markers: nextMarkers },
    });
    this.renderAtTime(playbackStore.getState().currentTime);
  }

  public commitMarkerDrag(): void {
    const { script } = projectStore.getState();
    const normalized = validateAndNormalizeProjectScript(script);
    projectStore.setState({ script: normalized });
    this.rebuildEngine();
  }

  public addMarker(): void {
    const { script } = projectStore.getState();
    const { script: nextScript, newMarker } = addMarkerToScript(script);
    projectStore.setState({
      script: nextScript,
      selectedMarkerId: newMarker.id,
      inspectorOpen: true,
    });
    this.rebuildEngine(newMarker.startTime + 0.1);
  }

  public deleteSelectedMarker(): void {
    const { script, selectedMarkerId } = projectStore.getState();
    const res = removeMarkerFromScript(script, selectedMarkerId);
    if (!res) return;
    projectStore.setState({
      script: res.script,
      selectedMarkerId: res.nextSelectedId,
    });
    this.rebuildEngine();
  }

  public jumpToPortal(): void {
    this.pause();
    const { script } = projectStore.getState();
    const portalScene =
      script.markers.find(
        (m: SceneMarker) => m.transition === "portal-x1000"
      ) ||
      script.markers[2] ||
      script.markers[0];
    if (!portalScene) return;
    projectStore.setState({ selectedMarkerId: portalScene.id });
    this.renderAtTime(Math.max(0, portalScene.startTime - 0.12));
  }

  public getPortableJsonText(): string {
    const { script } = projectStore.getState();
    const portable = buildPortableProjectJson(script, this.mediaManager);
    return JSON.stringify(portable, null, 2);
  }

  public applyScriptJson(
    rawJson: string
  ): { ok: true } | { ok: false; error: string } {
    try {
      const parsed: unknown = JSON.parse(rawJson);
      const nextScript = validateAndNormalizeProjectScript(parsed);
      const nextTime = clamp(
        playbackStore.getState().currentTime,
        0,
        nextScript.duration
      );
      projectStore.setState({
        script: nextScript,
        selectedMarkerId: nextScript.markers[0].id,
        jsonModalOpen: false,
      });
      this.rebuildEngine(nextTime);
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : "Invalid JSON",
      };
    }
  }

  public applyAssetAsCardMedia(assetId: string, frameless?: boolean): void {
    this.jumpToSelectedMarkerIfOutside();
    this.updateSelectedMarker({
      content: {
        mediaId: assetId,
        ...(frameless !== undefined ? { mediaFrameless: frameless } : {}),
      },
    });
    this.switchSidebarTab("markers");
  }

  public applyAssetAsBgMedia(assetId: string): void {
    this.jumpToSelectedMarkerIfOutside();
    this.updateSelectedMarker({ content: { bgMediaId: assetId } });
    this.switchSidebarTab("markers");
  }

  private jumpToSelectedMarkerIfOutside(): void {
    const { script, selectedMarkerId } = projectStore.getState();
    const { isPlaying, currentTime } = playbackStore.getState();
    const marker =
      script.markers.find((m: SceneMarker) => m.id === selectedMarkerId) ??
      script.markers[0];
    if (
      marker &&
      !isPlaying &&
      (currentTime < marker.startTime ||
        currentTime >= marker.startTime + marker.duration)
    ) {
      playbackStore.setState({
        currentTime: marker.startTime + Math.min(0.45, marker.duration * 0.3),
      });
    }
  }

  public rebuildEngine(overrideTime?: number): void {
    const { script } = projectStore.getState();
    if (!this.stageEngine.app) return;
    this.stageEngine.rebuild(script);
    const targetTime =
      overrideTime !== undefined
        ? overrideTime
        : playbackStore.getState().currentTime;
    this.renderAtTime(targetTime);
  }

  public renderAtTime(t: number): void {
    const { script } = projectStore.getState();
    const clampedTime = clamp(t, 0, script.duration);
    const activePreview = computeActiveSceneState(script.markers, clampedTime);
    const activeMarker = activePreview?.marker ?? script.markers[0];
    const sceneReact = activeMarker?.content.audioReactivity;
    const effectiveReactivity =
      typeof sceneReact === "number" && Number.isFinite(sceneReact)
        ? sceneReact
        : script.audioReactivity;

    const audio = this.audioManager.getEffectiveAudio(
      clampedTime,
      effectiveReactivity
    );
    const { isPlaying } = playbackStore.getState();
    const activeState = this.stageEngine.app
      ? this.stageEngine.renderFrame(
          script,
          clampedTime,
          audio,
          this.exporter.isExporting,
          isPlaying
        )
      : null;

    this.syncPlaybackStore(clampedTime, activeState, audio);
  }

  private syncPlaybackStore(
    time: number,
    activeState: ActiveSceneState | null,
    audio: EffectiveAudioSample
  ): void {
    const prev = playbackStore.getState();
    const nextBass = Math.round(clamp(audio.bass, 0, 1) * 100);
    const nextMid = Math.round(clamp(audio.mid, 0, 1) * 100);
    const nextHigh = Math.round(clamp(audio.high, 0, 1) * 100);

    const nextIndex = activeState ? activeState.index : prev.activeSceneIndex;
    const nextLabel = activeState?.marker
      ? formatActiveSceneLabel(activeState.index, activeState.marker)
      : prev.activeSceneLabel;

    if (
      prev.currentTime === time &&
      prev.activeSceneIndex === nextIndex &&
      prev.activeSceneLabel === nextLabel &&
      prev.bassPct === nextBass &&
      prev.midPct === nextMid &&
      prev.highPct === nextHigh
    ) {
      return;
    }

    playbackStore.setState({
      currentTime: time,
      activeSceneIndex: nextIndex,
      activeSceneLabel: nextLabel,
      bassPct: nextBass,
      midPct: nextMid,
      highPct: nextHigh,
    });
  }

  private getAudioDuration(): number {
    const st = this.audioManager.state;
    const elDur = st.element?.duration;
    if (typeof elDur === "number" && Number.isFinite(elDur) && elDur > 0) {
      return elDur;
    }
    return st.buffer?.duration ?? st.bank?.duration ?? 0;
  }

  private syncAudioElementToTime(
    t: number,
    ensurePlay: boolean = false
  ): void {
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

  public play(): void {
    const { isPlaying, currentTime } = playbackStore.getState();
    const { script } = projectStore.getState();
    if (this.exporter.isExporting || isPlaying) return;

    const startTime =
      currentTime >= script.duration - 0.01 ? 0 : currentTime;
    this.lastRafTimestamp = performance.now();
    playbackStore.setState({ isPlaying: true, currentTime: startTime });

    this.syncAudioElementToTime(startTime, true);
    this.rafId = window.requestAnimationFrame((now: number) =>
      this.playbackStep(now)
    );
  }

  public pause(): void {
    if (this.rafId) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    if (playbackStore.getState().isPlaying) {
      playbackStore.setState({ isPlaying: false });
    }
    this.audioManager.state.element?.pause();
    this.mediaManager.pauseAllVideos();
  }

  public togglePlay(): void {
    if (playbackStore.getState().isPlaying) {
      this.pause();
    } else {
      this.play();
    }
  }

  public jumpToStart(): void {
    this.pause();
    this.renderAtTime(0);
  }

  public toggleLoop(): void {
    playbackStore.setState((s: PlaybackStoreState) => ({
      loopEnabled: !s.loopEnabled,
    }));
  }

  public scrubToRatio(ratio: number): void {
    if (playbackStore.getState().isPlaying) {
      this.pause();
    }
    const { script } = projectStore.getState();
    this.renderAtTime(clamp(ratio, 0, 1) * script.duration);
  }

  public toggleMute(): void {
    const muted = this.audioManager.toggleMute();
    playbackStore.setState({ isMuted: muted });
  }

  private updateAudioStatus(
    text: string,
    hasAudio: boolean,
    skipRender: boolean = false
  ): void {
    projectStore.setState({
      audioStatus: { text, hasAudio },
    });
    this.audioManager.drawWaveform(this.waveformCanvas);
    if (!skipRender && this.stageEngine.app) {
      this.renderAtTime(playbackStore.getState().currentTime);
    }
  }

  public loadDemoBeat(): void {
    const { script } = projectStore.getState();
    const state = this.audioManager.loadDemoBeat(script.duration);
    const nextScript: ProjectScript = { ...script };
    delete nextScript.audioAssetId;
    delete nextScript.audioPath;
    projectStore.setState({ script: nextScript });
    const dur = state.bank?.duration ?? nextScript.duration;
    this.updateAudioStatus(
      `Active: ${state.fileName} (${dur.toFixed(1)}s)`,
      true
    );
  }

  private async loadStoredAudioTrack(
    id: string,
    url: string,
    fileName: string,
    displayName: string,
    relativePath?: string,
    skipRender: boolean = false
  ): Promise<boolean> {
    projectStore.setState({
      audioStatus: {
        text: `Loading ${fileName}...`,
        hasAudio: projectStore.getState().audioStatus.hasAudio,
      },
    });
    const ok = await this.audioManager.loadFromUrl(url, fileName);
    if (!ok) return false;

    const nextPath = relativePath
      ? `/${relativePath.replace(/^\/+/, "")}`
      : url;
    projectStore.setState({
      script: {
        ...projectStore.getState().script,
        audioAssetId: id,
        audioPath: nextPath,
      },
    });
    const dur =
      this.audioManager.state.buffer?.duration ??
      this.audioManager.state.bank?.duration ??
      projectStore.getState().script.duration;
    this.updateAudioStatus(
      `Loaded: ${displayName} (${dur.toFixed(1)}s)`,
      true,
      skipRender
    );
    return true;
  }

  public async loadInitialAudio(skipRender: boolean = false): Promise<void> {
    const bundledAudio = this.mediaManager.getBundledAudio();
    if (bundledAudio.length > 0) {
      const first = bundledAudio[0];
      const ok = await this.loadStoredAudioTrack(
        first.id,
        first.url,
        first.fileName,
        first.name,
        first.relativePath,
        skipRender
      );
      if (ok) return;
    }
    await this.loadBundledPromoAudio(skipRender);
  }

  private async loadBundledPromoAudio(
    skipRender: boolean = false
  ): Promise<void> {
    const { script } = projectStore.getState();
    projectStore.setState({
      audioStatus: {
        text: "Analyzing promo.wav...",
        hasAudio: projectStore.getState().audioStatus.hasAudio,
      },
    });
    const loaded = await this.audioManager.loadBundledPromoAudio(
      script.duration
    );
    const state = this.audioManager.state;
    const dur =
      state.buffer?.duration ?? state.bank?.duration ?? script.duration;
    this.updateAudioStatus(
      loaded
        ? `Loaded: ${state.fileName} (${dur.toFixed(1)}s)`
        : `Active: ${state.fileName} (${dur.toFixed(1)}s)`,
      true,
      skipRender
    );
  }

  public async loadContainerAudio(
    id: string,
    url: string,
    fileName: string,
    displayName: string,
    relativePath?: string
  ): Promise<void> {
    const ok = await this.loadStoredAudioTrack(
      id,
      url,
      fileName,
      displayName,
      relativePath,
      false
    );
    if (!ok) {
      projectStore.setState({
        audioStatus: {
          text: "Unable to decode audio track.",
          hasAudio: projectStore.getState().audioStatus.hasAudio,
        },
      });
    }
  }

  public async uploadAudioFile(file: File): Promise<void> {
    const wasPlaying = playbackStore.getState().isPlaying;
    if (wasPlaying) this.pause();
    projectStore.setState({
      audioStatus: {
        text: `Loading ${file.name}...`,
        hasAudio: projectStore.getState().audioStatus.hasAudio,
      },
    });
    try {
      const state = await this.audioManager.loadFromFile(file);
      const audioAsset = await this.mediaManager.registerAudioFile(file);
      const nextScript: ProjectScript = {
        ...projectStore.getState().script,
        audioAssetId: audioAsset.id,
      };
      if (audioAsset.relativePath) {
        nextScript.audioPath = `/${audioAsset.relativePath.replace(/^\/+/, "")}`;
      } else {
        delete nextScript.audioPath;
      }
      projectStore.setState({ script: nextScript });
      this.syncAssetsToStore();

      const dur =
        state.buffer?.duration ??
        state.bank?.duration ??
        (Number.isFinite(state.element?.duration)
          ? state.element!.duration
          : 0);
      const savedLabel =
        audioAsset.source === "container"
          ? `Active: ${audioAsset.name}`
          : `Active (session): ${file.name}`;
      const durLabel = dur > 0 ? ` (${dur.toFixed(1)}s)` : "";
      const fallbackNote = state.bank ? "" : " · audio-only";
      this.updateAudioStatus(`${savedLabel}${durLabel}${fallbackNote}`, true);
      if (wasPlaying) {
        this.play();
      }
    } catch (err) {
      console.error("Audio upload failed:", err);
      projectStore.setState({
        audioStatus: {
          text: `Unable to load ${file.name}. Try MP3, WAV, or OGG.`,
          hasAudio: projectStore.getState().audioStatus.hasAudio,
        },
      });
    }
  }

  public clearAudio(): void {
    this.audioManager.clear();
    const nextScript: ProjectScript = { ...projectStore.getState().script };
    delete nextScript.audioAssetId;
    delete nextScript.audioPath;
    projectStore.setState({ script: nextScript });
    this.updateAudioStatus("Silent deterministic mode active", false);
  }

  public async ingestMediaFiles(files: FileList | File[] | null): Promise<void> {
    if (!files || files.length === 0) return;
    const arr = Array.from(files);
    const { setMediaUploadStatus, setAssetFilter } = projectStore.getState();

    setMediaUploadStatus({
      message: `Uploading ${arr.length} file${arr.length === 1 ? "" : "s"}...`,
      isError: false,
    });

    const audioFiles = arr.filter(
      (f: File) =>
        f.type.startsWith("audio/") ||
        /\.(mp3|wav|m4a|ogg|aac|flac)$/i.test(f.name)
    );
    const nonAudioFiles = arr.filter((f: File) => !audioFiles.includes(f));
    const addedIds: string[] = [];

    if (nonAudioFiles.length > 0) {
      const ids = await this.mediaManager.ingestFiles(
        nonAudioFiles,
        projectStore.getState().activeAssetFilter
      );
      addedIds.push(...ids);
    }

    if (audioFiles.length > 0) {
      await this.uploadAudioFile(audioFiles[0]);
      if (audioFiles.length > 1) {
        const extraIds = await this.mediaManager.ingestFiles(
          audioFiles.slice(1),
          "audio"
        );
        addedIds.push(...extraIds);
      }
    }

    if (addedIds.length > 0) {
      const currentFilter = projectStore.getState().activeAssetFilter;
      const anyVisibleInFilter = addedIds.some((id: string) => {
        const a = this.mediaManager.get(id);
        return a
          ? matchesAssetCategoryFilter(
              a.category,
              currentFilter,
              Boolean(a.uploaded || a.source === "uploaded")
            )
          : false;
      });
      if (!anyVisibleInFilter) {
        setAssetFilter("all");
      }
    }

    this.syncAssetsToStore();
    this.rebuildEngine();

    if (this.mediaManager.lastIngestErrors.length > 0) {
      setMediaUploadStatus({
        message: this.mediaManager.lastIngestErrors.join(" · "),
        isError: true,
      });
      return;
    }

    const totalOk = addedIds.length + (audioFiles.length > 0 ? 1 : 0);
    if (totalOk > 0) {
      const msg = `Uploaded ${totalOk} file${totalOk === 1 ? "" : "s"} to library.`;
      setMediaUploadStatus({ message: msg, isError: false });
      window.setTimeout(() => {
        if (projectStore.getState().mediaUploadStatus?.message === msg) {
          setMediaUploadStatus(null);
        }
      }, 4000);
    } else {
      setMediaUploadStatus(null);
    }
  }

  public async startOfflineExport(): Promise<void> {
    if (this.exporter.isExporting || !this.stageEngine.app) return;
    this.pause();
    const { script } = projectStore.getState();
    const fps: 30 | 60 = script.fps === 60 ? 60 : 30;

    await this.exporter.exportProject(script, fps, {
      onStart: (
        useMp4: boolean,
        targetFps: 30 | 60,
        totalFrames: number,
        width: number,
        height: number
      ) => {
        projectStore.setState({
          exportProgress: {
            open: true,
            subtitle: useMp4
              ? `Encoding ${width}×${height} MP4 via WebCodecs (${targetFps} FPS)...`
              : `Encoding ${width}×${height} WebM Offline (${targetFps} FPS)...`,
            frameCounter: `Frame 0 / ${totalFrames}`,
            percent: 0,
            detail:
              "Deterministic frame-by-frame capture in progress. UI editing locked.",
          },
        });
      },
      onProgress: (frame: number, totalFrames: number, pct: number) => {
        projectStore.setState((s: ProjectStoreState) => ({
          exportProgress: {
            ...s.exportProgress,
            frameCounter: `Frame ${frame} / ${totalFrames}`,
            percent: pct,
          },
        }));
      },
      onError: (msg: string) => {
        projectStore.getState().setMediaUploadStatus({
          message: `Export error: ${msg}`,
          isError: true,
        });
      },
      onFinish: () => {
        projectStore.setState((s: ProjectStoreState) => ({
          exportProgress: {
            ...s.exportProgress,
            open: false,
          },
        }));
        this.renderAtTime(0);
      },
    });
  }

  public cancelOfflineExport(): void {
    this.exporter.cancel();
  }

  public exportBundleZip(): void {
    const { script } = projectStore.getState();
    void exportProjectBundleZip(script, this.mediaManager).catch(() => {
      projectStore.getState().setMediaUploadStatus({
        message: "Unable to generate ZIP bundle.",
        isError: true,
      });
    });
  }

  public exportJsonOnly(): void {
    const { script } = projectStore.getState();
    downloadProjectJsonOnly(script, this.mediaManager);
  }

  private playbackStep(now: number): void {
    const { isPlaying, currentTime, loopEnabled } = playbackStore.getState();
    const { script } = projectStore.getState();
    if (!isPlaying || this.exporter.isExporting) return;

    const dt = Math.min(0.1, (now - this.lastRafTimestamp) / 1000);
    this.lastRafTimestamp = now;
    let nextT = currentTime + dt;

    if (nextT >= script.duration) {
      if (loopEnabled) {
        nextT = 0;
        this.syncAudioElementToTime(0, true);
      } else {
        this.renderAtTime(script.duration);
        this.pause();
        return;
      }
    } else {
      const audioEl = this.audioManager.state.element;
      if (audioEl && !audioEl.muted) {
        const audioDur = this.getAudioDuration();
        const shouldLoop = Boolean(
          this.audioManager.state.isDemo || audioEl.loop
        );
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
    this.rafId = window.requestAnimationFrame((ts: number) =>
      this.playbackStep(ts)
    );
  }
}

export const studioRuntime = new StudioRuntime();
