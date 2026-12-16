import { matchesAssetCategoryFilter } from "@studio/core/assets-catalog";
import { clamp } from "@studio/core/math";
import {
  createBlankProjectScript,
  createDemoProjectScript,
  validateAndNormalizeProjectScript,
} from "@studio/core/presets";
import {
  computeSnappedClipBounds,
  evaluateActiveScenesAtTime,
} from "@studio/core/timeline-math";
import {
  buildPortableProjectJson,
  downloadProjectJsonOnly,
  exportProjectBundleZip,
} from "@studio/export/bundle-exporter";
import { VideoExporter } from "@studio/export/video-exporter";
import { AudioManager } from "@studio/media/audio-manager";
import { MediaManager } from "@studio/media/media-manager";
import { requiresEngineRebuild, StageEngine } from "@studio/renderer/stage-engine";
import {
  formatActiveSceneLabel,
  playbackStore,
} from "@studio/store/playback-store";
import {
  type MediaPickerTarget,
  projectStore,
  toMediaAssetSummaries,
} from "@studio/store/project-store";
import {
  addAudioClipToScript,
  addMarkerToScript,
  createAudioClip,
  type MarkerPatch,
  removeAudioClipFromScript,
  removeMarkerFromScript,
  reorderLayerInMarker,
  updateAudioClipInScript,
  updateMarkerInScript,
} from "@studio/store/studio-helpers";
import type {
  ActiveSceneState,
  AudioClip,
  SceneLayerType,
  SidebarTab,
  VideoAspectRatio,
} from "@studio/types";

function buildLayerPositionPatch(
  layer: SceneLayerType | "subline",
  coords: { x?: number; y?: number }
): MarkerPatch | null {
  if (layer === "background") return null;
  if (layer === "subline") {
    return {
      layers: {
        text: {
          ...(coords.x !== undefined ? { sublineX: coords.x } : {}),
          ...(coords.y !== undefined ? { sublineY: coords.y } : {}),
        },
      },
    };
  }
  return { layers: { [layer]: coords } };
}

class StudioRuntime {
  private readonly mediaManager = new MediaManager();
  private readonly audioManager = new AudioManager();
  private readonly stageEngine = new StageEngine(this.mediaManager);
  private readonly exporter = new VideoExporter(
    this.stageEngine,
    this.mediaManager,
    this.audioManager
  );

  private bootstrapping = false;
  private bootstrapped = false;
  private lastRafTimestamp = 0;
  private rafId = 0;

  public getStageEngine(): StageEngine {
    return this.stageEngine;
  }

  public getAudioManager(): AudioManager {
    return this.audioManager;
  }

  public async bootstrapStage(viewportEl: HTMLElement): Promise<void> {
    if (this.bootstrapped) {
      this.stageEngine.attachToViewport(viewportEl);
      this.renderAtTime(playbackStore.getState().currentTime);
      return;
    }
    if (this.bootstrapping) return;
    this.bootstrapping = true;

    try {
      await this.stageEngine.init(viewportEl);
      this.stageEngine.setAsyncFrameReadyHandler(() => {
        const { isPlaying } = playbackStore.getState();
        if (!isPlaying && !this.exporter.isExporting) {
          this.renderAtTime(playbackStore.getState().currentTime);
        }
      });

      await this.mediaManager.loadContainerAssets();
      this.syncAssetsToStore();

      // Default project starts completely blank cleanly without preloading audio
      const blank = validateAndNormalizeProjectScript(createBlankProjectScript());
      projectStore.setState({
        isDemoLoaded: false,
        script: blank,
        selectedMarkerId: blank.markers[0].id,
        selectedAudioClipId: null,
        sceneChannelCount: 1,
        audioChannelCount: 1,
      });

      this.rebuildEngine(0);
      this.bootstrapped = true;
      projectStore.setState({ studioReady: true });
    } finally {
      this.bootstrapping = false;
    }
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
      message: "Sincronizando galería...",
      isError: false,
    });
    await this.mediaManager.loadContainerAssets(true);
    this.syncAssetsToStore();
    this.rebuildEngine();
    const count = Math.max(0, this.mediaManager.size - 1);
    const msg = `Galería lista (${count} archivo${count === 1 ? "" : "s"}).`;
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

  public loadBlankProject(): void {
    this.pause();
    this.audioManager.clearAll();
    const blank = validateAndNormalizeProjectScript(createBlankProjectScript());
    projectStore.setState({
      isDemoLoaded: false,
      script: blank,
      selectedMarkerId: blank.markers[0].id,
      selectedAudioClipId: null,
      selectedLayer: "text",
      inspectorFocus: "text",
      sceneChannelCount: 1,
      audioChannelCount: 1,
    });
    this.rebuildEngine(0);
  }

  public loadDemoProject(): void {
    this.pause();
    const demo = validateAndNormalizeProjectScript(createDemoProjectScript());
    this.audioManager.ensureDemoBeatAsset(demo.duration);
    const maxSceneTrack = demo.markers.reduce(
      (max, m) => Math.max(max, m.trackIndex),
      0
    );
    const maxAudioTrack = demo.audioTracks.reduce(
      (max, a) => Math.max(max, a.trackIndex),
      0
    );
    projectStore.setState({
      isDemoLoaded: true,
      script: demo,
      selectedMarkerId: demo.markers[0].id,
      selectedAudioClipId: null,
      selectedLayer: "text",
      inspectorFocus: "text",
      sceneChannelCount: Math.max(1, maxSceneTrack + 1),
      audioChannelCount: Math.max(1, maxAudioTrack + 1),
    });
    this.rebuildEngine(0);
    void this.audioManager
      .syncClips(demo.audioTracks, this.mediaManager)
      .then(() => {
        const promoDecoded = this.audioManager.getDecodedAsset("audio-promo");
        if (promoDecoded && !promoDecoded.isDemo && promoDecoded.duration > 1) {
          const natDur = Math.round(promoDecoded.duration * 1000) / 1000;
          const current = projectStore.getState().script;
          const promoClip = current.audioTracks.find(
            (c) => c.id === "audio-promo-main"
          );
          if (promoClip) {
            this.updateAudioClip(promoClip.id, {
              naturalDuration: natDur,
              duration: Math.max(promoClip.duration, Math.min(natDur, 90)),
            });
          }
        }
        projectStore.getState().bumpAudioDecodeVersion();
        this.renderAtTime(playbackStore.getState().currentTime);
      });
  }

  public selectMarker(markerId: string, seekIfStopped = false): void {
    const { script, inspectorFocus } = projectStore.getState();
    const marker = script.markers.find((m) => m.id === markerId);
    if (!marker) return;
    projectStore.setState({
      selectedMarkerId: markerId,
      selectedAudioClipId: null,
      inspectorFocus: inspectorFocus === "audio-clip" ? "text" : inspectorFocus,
    });
    if (seekIfStopped && !playbackStore.getState().isPlaying) {
      this.renderAtTime(
        marker.startTime + Math.min(0.65, marker.duration * 0.3)
      );
    }
  }

  public selectAudioClip(clipId: string): void {
    const { script } = projectStore.getState();
    const clip = script.audioTracks.find((c) => c.id === clipId);
    if (!clip) return;
    projectStore.setState({
      selectedAudioClipId: clipId,
      inspectorFocus: "audio-clip",
      sidebarTab: "scenes",
    });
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
    const maxTrack = nextScript.markers.reduce(
      (m, s) => Math.max(m, s.trackIndex),
      0
    );
    projectStore.setState((prev) => ({
      script: nextScript,
      sceneChannelCount: Math.max(prev.sceneChannelCount, maxTrack + 1),
    }));
    if (requiresEngineRebuild(script, nextScript)) {
      this.rebuildEngine();
    } else if (this.stageEngine.app) {
      this.stageEngine.updateScriptLive(nextScript);
      this.renderAtTime(playbackStore.getState().currentTime);
    }
  }

  public moveStageLayerCoords(
    markerId: string,
    layer: SceneLayerType | "subline",
    x: number,
    y: number
  ): void {
    const { script } = projectStore.getState();
    const patch = buildLayerPositionPatch(layer, {
      x: Math.round(clamp(x, -1200, 1200)),
      y: Math.round(clamp(y, -1200, 1200)),
    });
    if (!patch) return;

    const nextScript = updateMarkerInScript(script, markerId, patch);
    projectStore.setState({
      script: nextScript,
      selectedMarkerId: markerId,
      selectedLayer: layer === "subline" ? "text" : layer,
      inspectorFocus: layer === "subline" ? "text" : layer,
    });
    if (this.stageEngine.app) {
      this.stageEngine.updateScriptLive(nextScript);
      this.renderAtTime(playbackStore.getState().currentTime);
    }
  }

  public centerSelectedLayer(
    layer: SceneLayerType | "subline",
    axis: "both" | "x" | "y"
  ): void {
    const patch = buildLayerPositionPatch(layer, {
      ...(axis === "both" || axis === "x" ? { x: 0 } : {}),
      ...(axis === "both" || axis === "y" ? { y: 0 } : {}),
    });
    if (patch) {
      this.updateSelectedMarker(patch);
    }
  }

  public moveSelectedLayerInOrder(
    layer: SceneLayerType,
    direction: "up" | "down"
  ): void {
    const { script, selectedMarkerId } = projectStore.getState();
    const marker =
      script.markers.find((m) => m.id === selectedMarkerId) ??
      script.markers[0];
    if (!marker) return;
    const nextOrder = reorderLayerInMarker(marker, layer, direction);
    this.updateSelectedMarker({ layerOrder: nextOrder });
  }

  public toggleLayerVisibility(layer: SceneLayerType): void {
    const { script, selectedMarkerId } = projectStore.getState();
    const marker =
      script.markers.find((m) => m.id === selectedMarkerId) ??
      script.markers[0];
    if (!marker) return;
    const current = marker.layers[layer].visible;
    this.updateSelectedMarker({
      layers: { [layer]: { visible: !current } },
    });
  }

  public collectSnapCandidates(
    excludeId?: string,
    includePlayhead = true
  ): number[] {
    const { script } = projectStore.getState();
    const pts = [0, script.duration];
    if (includePlayhead) {
      pts.push(playbackStore.getState().currentTime);
    }
    for (const m of script.markers) {
      if (m.id === excludeId) continue;
      pts.push(m.startTime, m.startTime + m.duration);
    }
    for (const a of script.audioTracks) {
      if (a.id === excludeId) continue;
      pts.push(a.startTime, a.startTime + a.duration);
    }
    return pts;
  }

  public previewMarkerTimelineDrag(
    markerId: string,
    rawStartTime: number,
    rawDuration: number,
    trackIndex: number,
    snapMode: "move" | "resize-left" | "resize-right" | "none",
    thresholdSec = 0.22
  ): void {
    const { script, snapEnabled } = projectStore.getState();
    const orig = script.markers.find((m) => m.id === markerId);
    if (!orig) return;

    const bounds = computeSnappedClipBounds({
      origStartTime: orig.startTime,
      origDuration: orig.duration,
      rawStartTime,
      rawDuration,
      candidates: snapEnabled ? this.collectSnapCandidates(markerId, true) : [],
      snapEnabled,
      snapMode,
      thresholdSec,
    });

    const nextTrack = Math.max(0, Math.floor(trackIndex));
    const nextMarkers = script.markers.map((m) =>
      m.id === markerId
        ? {
            ...m,
            startTime: bounds.startTime,
            duration: bounds.duration,
            trackIndex: nextTrack,
          }
        : m
    );
    const maxEnd = Math.max(script.duration, bounds.startTime + bounds.duration);
    projectStore.setState((prev) => ({
      snapGuideTime: bounds.snapGuideTime,
      sceneChannelCount: Math.max(prev.sceneChannelCount, nextTrack + 1),
      script: {
        ...script,
        duration: Math.round(maxEnd * 1000) / 1000,
        markers: nextMarkers,
      },
    }));
    if (this.stageEngine.app) {
      this.stageEngine.updateScriptLive(projectStore.getState().script);
      this.renderAtTime(playbackStore.getState().currentTime);
    }
  }

  public commitTimelineDrag(): void {
    const { script } = projectStore.getState();
    const normalized = validateAndNormalizeProjectScript(script);
    projectStore.setState({
      script: normalized,
      snapGuideTime: null,
    });
    if (this.stageEngine.app) {
      this.stageEngine.updateScriptLive(normalized);
      this.renderAtTime(playbackStore.getState().currentTime);
    }
  }

  public previewAudioClipDrag(
    clipId: string,
    rawStartTime: number,
    rawDuration: number,
    trackIndex: number,
    snapMode: "move" | "resize-left" | "resize-right" | "none",
    thresholdSec = 0.22
  ): void {
    const { script, snapEnabled } = projectStore.getState();
    const orig = script.audioTracks.find((c) => c.id === clipId);
    if (!orig) return;

    const bounds = computeSnappedClipBounds({
      origStartTime: orig.startTime,
      origDuration: orig.duration,
      rawStartTime,
      rawDuration,
      candidates: snapEnabled ? this.collectSnapCandidates(clipId, true) : [],
      snapEnabled,
      snapMode,
      thresholdSec,
    });

    const nextTrack = Math.max(0, Math.floor(trackIndex));
    const nextTracks = script.audioTracks.map((c) =>
      c.id === clipId
        ? {
            ...c,
            startTime: bounds.startTime,
            duration: bounds.duration,
            trackIndex: nextTrack,
          }
        : c
    );
    const maxEnd = Math.max(script.duration, bounds.startTime + bounds.duration);
    projectStore.setState((prev) => ({
      snapGuideTime: bounds.snapGuideTime,
      audioChannelCount: Math.max(prev.audioChannelCount, nextTrack + 1),
      script: {
        ...script,
        duration: Math.round(maxEnd * 1000) / 1000,
        audioTracks: nextTracks,
      },
    }));
  }

  public addMarker(trackIndex = 0): void {
    const { script } = projectStore.getState();
    const { script: nextScript, newMarker } = addMarkerToScript(
      script,
      undefined,
      trackIndex
    );
    projectStore.setState((prev) => ({
      script: nextScript,
      selectedMarkerId: newMarker.id,
      selectedAudioClipId: null,
      sceneChannelCount: Math.max(prev.sceneChannelCount, trackIndex + 1),
    }));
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

  public async addAudioClipFromAsset(
    assetId: string,
    trackIndex = 0,
    startTime?: number
  ): Promise<void> {
    const { script } = projectStore.getState();
    let label = "Clip de Audio";
    let assetPath: string | undefined;
    let natDur: number | undefined;

    if (assetId === "demo-beat") {
      label = "Demo Beat 128 BPM";
      const dec = this.audioManager.ensureDemoBeatAsset(script.duration);
      natDur = dec.duration;
    } else {
      const asset = this.mediaManager.get(assetId);
      if (asset) {
        label = asset.name;
        if (asset.relativePath) {
          assetPath = `/${asset.relativePath.replace(/^\/+/, "")}`;
        }
      }
      const placeholderClip: AudioClip = {
        id: "tmp",
        label,
        assetId,
        assetPath,
        startTime: 0,
        duration: 6,
        trackIndex,
        volume: 1,
        fadeIn: 0,
        fadeOut: 0,
      };
      const decoded = await this.audioManager.ensureClipAssetLoaded(
        placeholderClip,
        this.mediaManager
      );
      if (decoded?.duration) {
        natDur = decoded.duration;
      }
    }

    const latest = projectStore.getState().script;
    const clip = createAudioClip(latest, {
      label,
      assetId,
      assetPath,
      trackIndex,
      startTime,
      naturalDuration: natDur,
      duration: natDur ? Math.min(Math.max(4, natDur), Math.max(6, latest.duration)) : undefined,
    });
    const nextScript = addAudioClipToScript(latest, clip);
    projectStore.setState((prev) => ({
      script: nextScript,
      selectedAudioClipId: clip.id,
      inspectorFocus: "audio-clip",
      audioChannelCount: Math.max(prev.audioChannelCount, clip.trackIndex + 1),
      audioDecodeVersion: prev.audioDecodeVersion + 1,
    }));
    this.renderAtTime(playbackStore.getState().currentTime);
  }

  public updateAudioClip(clipId: string, patch: Partial<AudioClip>): void {
    const { script } = projectStore.getState();
    const nextScript = updateAudioClipInScript(script, clipId, patch);
    projectStore.setState((prev) => ({
      script: nextScript,
      audioChannelCount: Math.max(
        prev.audioChannelCount,
        nextScript.audioTracks.reduce((m, c) => Math.max(m, c.trackIndex), 0) + 1
      ),
    }));
    this.renderAtTime(playbackStore.getState().currentTime);
  }

  public deleteAudioClip(clipId: string): void {
    const { script, selectedAudioClipId } = projectStore.getState();
    const nextScript = removeAudioClipFromScript(script, clipId);
    projectStore.setState({
      script: nextScript,
      selectedAudioClipId:
        selectedAudioClipId === clipId ? null : selectedAudioClipId,
      inspectorFocus: selectedAudioClipId === clipId ? "text" : projectStore.getState().inspectorFocus,
    });
    this.renderAtTime(playbackStore.getState().currentTime);
  }

  public openMediaPicker(target: MediaPickerTarget): void {
    projectStore.getState().setMediaPickerTarget(target);
    void this.syncContainerAssetsIfChanged();
  }

  public closeMediaPicker(): void {
    projectStore.getState().setMediaPickerTarget(null);
  }

  public async assignMediaPickerAsset(assetId: string): Promise<void> {
    const target = projectStore.getState().mediaPickerTarget;
    if (!target) return;
    const asset = assetId ? this.mediaManager.get(assetId) : undefined;

    if (target.mode === "background") {
      this.updateSelectedMarker({
        layers: {
          background: {
            mode: assetId ? "media" : "none",
            mediaId: assetId,
          },
        },
      });
    } else if (target.mode === "video") {
      const natDur =
        asset?.kind === "video" && asset.duration && asset.duration > 0
          ? Math.round(asset.duration * 1000) / 1000
          : undefined;
      this.updateSelectedMarker({
        layers: {
          video: {
            mediaId: assetId,
            naturalDuration: natDur,
            visible: true,
          },
        },
      });
    } else if (target.mode === "image") {
      this.updateSelectedMarker({
        layers: {
          image: {
            mediaId: assetId,
            visible: true,
          },
        },
      });
    } else if (target.mode === "audio-clip") {
      if (target.clipId && assetId) {
        const decoded = await this.audioManager.ensureClipAssetLoaded(
          {
            id: target.clipId,
            label: asset?.name || "Audio",
            assetId,
            startTime: 0,
            duration: 4,
            trackIndex: 0,
            volume: 1,
            fadeIn: 0,
            fadeOut: 0,
          },
          this.mediaManager
        );
        this.updateAudioClip(target.clipId, {
          assetId,
          label: asset?.name || (assetId === "demo-beat" ? "Demo Beat 128 BPM" : "Audio"),
          naturalDuration: decoded?.duration,
        });
        projectStore.getState().bumpAudioDecodeVersion();
      } else if (assetId) {
        await this.addAudioClipFromAsset(assetId, 0);
      }
    }

    this.closeMediaPicker();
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
      const parsed = JSON.parse(rawJson);
      const nextScript = validateAndNormalizeProjectScript(parsed);
      const nextTime = clamp(
        playbackStore.getState().currentTime,
        0,
        nextScript.duration
      );
      const maxSceneTrack = nextScript.markers.reduce(
        (m, s) => Math.max(m, s.trackIndex),
        0
      );
      const maxAudioTrack = nextScript.audioTracks.reduce(
        (m, c) => Math.max(m, c.trackIndex),
        0
      );
      projectStore.setState({
        script: nextScript,
        selectedMarkerId: nextScript.markers[0].id,
        selectedAudioClipId: null,
        sceneChannelCount: Math.max(1, maxSceneTrack + 1),
        audioChannelCount: Math.max(1, maxAudioTrack + 1),
        jsonModalOpen: false,
      });
      void this.audioManager
        .syncClips(nextScript.audioTracks, this.mediaManager)
        .then(() => {
          projectStore.getState().bumpAudioDecodeVersion();
          this.renderAtTime(playbackStore.getState().currentTime);
        });
      this.rebuildEngine(nextTime);
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : "JSON inválido",
      };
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
    const rawAudio = this.audioManager.getMixedAudioAtTime(
      script.audioTracks,
      clampedTime
    );
    const { isPlaying } = playbackStore.getState();

    let activeState: ActiveSceneState | null = evaluateActiveScenesAtTime(
      script.markers,
      clampedTime
    );

    if (this.stageEngine.app) {
      const res = this.stageEngine.renderFrame(
        script,
        clampedTime,
        rawAudio,
        this.exporter.isExporting,
        isPlaying
      );
      activeState = res.activeState;
    }

    this.syncPlaybackStore(clampedTime, activeState);
  }

  private syncPlaybackStore(
    time: number,
    activeState: ActiveSceneState | null
  ): void {
    const prev = playbackStore.getState();
    const nextIndex = activeState ? activeState.index : prev.activeSceneIndex;
    const nextLabel = activeState?.marker
      ? formatActiveSceneLabel(activeState.index, activeState.marker)
      : prev.activeSceneLabel;

    if (
      prev.currentTime === time &&
      prev.activeSceneIndex === nextIndex &&
      prev.activeSceneLabel === nextLabel
    ) {
      return;
    }

    playbackStore.setState({
      currentTime: time,
      activeSceneIndex: nextIndex,
      activeSceneLabel: nextLabel,
    });
  }

  public play(): void {
    const { isPlaying, currentTime } = playbackStore.getState();
    const { script } = projectStore.getState();
    if (this.exporter.isExporting || isPlaying) return;

    const startTime =
      currentTime >= script.duration - 0.01 ? 0 : currentTime;
    this.lastRafTimestamp = performance.now();
    playbackStore.setState({ isPlaying: true, currentTime: startTime });

    void this.audioManager.syncClips(script.audioTracks, this.mediaManager).then(() => {
      if (playbackStore.getState().isPlaying) {
        this.audioManager.startPlayback(
          projectStore.getState().script.audioTracks,
          playbackStore.getState().currentTime
        );
      }
    });
    this.audioManager.startPlayback(script.audioTracks, startTime);
    this.rafId = window.requestAnimationFrame((now) => this.playbackStep(now));
  }

  public pause(): void {
    if (this.rafId) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    if (playbackStore.getState().isPlaying) {
      playbackStore.setState({ isPlaying: false });
    }
    this.audioManager.stopPlayback();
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
    playbackStore.setState((s) => ({ loopEnabled: !s.loopEnabled }));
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

  public async ingestMediaFiles(
    files: FileList | File[] | null,
    preferredCategory?: "images" | "backgrounds" | "videos" | "audio"
  ): Promise<string[]> {
    if (!files || files.length === 0) return [];
    const arr = Array.from(files);
    const { setMediaUploadStatus, setAssetFilter } = projectStore.getState();

    setMediaUploadStatus({
      message: `Subiendo ${arr.length} archivo${arr.length === 1 ? "" : "s"}...`,
      isError: false,
    });

    const addedIds = await this.mediaManager.ingestFiles(
      arr,
      preferredCategory ?? projectStore.getState().activeAssetFilter
    );

    if (addedIds.length > 0) {
      for (const id of addedIds) {
        const asset = this.mediaManager.get(id);
        if (asset?.kind === "audio" && asset.file) {
          this.audioManager.invalidateAsset(asset.id);
          const buf = await asset.file.arrayBuffer();
          const decoded = await this.audioManager.decodeFromArrayBuffer(
            asset.id,
            buf,
            asset.fileName || asset.name,
            asset.url
          );
          if (decoded && decoded.duration > 1) {
            const natDur = Math.round(decoded.duration * 1000) / 1000;
            const matchingClips = projectStore
              .getState()
              .script.audioTracks.filter((c) => c.assetId === asset.id);
            for (const clip of matchingClips) {
              this.updateAudioClip(clip.id, {
                naturalDuration: natDur,
                duration: Math.max(clip.duration, Math.min(natDur, 90)),
              });
            }
          }
          projectStore.getState().bumpAudioDecodeVersion();
        }
      }

      const currentFilter = projectStore.getState().activeAssetFilter;
      const anyVisibleInFilter = addedIds.some((id) => {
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
      return addedIds;
    }

    if (addedIds.length > 0) {
      const msg = `${addedIds.length} archivo${addedIds.length === 1 ? "" : "s"} añadido${addedIds.length === 1 ? "" : "s"} a la galería.`;
      setMediaUploadStatus({ message: msg, isError: false });
      window.setTimeout(() => {
        if (projectStore.getState().mediaUploadStatus?.message === msg) {
          setMediaUploadStatus(null);
        }
      }, 3500);
    } else {
      setMediaUploadStatus(null);
    }

    return addedIds;
  }

  public async startOfflineExport(): Promise<void> {
    if (this.exporter.isExporting || !this.stageEngine.app) return;
    this.pause();
    const { script } = projectStore.getState();
    const fps: 30 | 60 = script.fps === 60 ? 60 : 30;

    await this.exporter.exportProject(script, fps, {
      onStart: (useMp4, targetFps, totalFrames, width, height) => {
        projectStore.setState({
          exportProgress: {
            open: true,
            subtitle: useMp4
              ? `Codificando MP4 ${width}×${height} (${targetFps} FPS) con audio...`
              : `Codificando WebM ${width}×${height} (${targetFps} FPS)...`,
            frameCounter: `Frame 0 / ${totalFrames}`,
            percent: 0,
            detail: "Captura determinística fotograma a fotograma en curso.",
          },
        });
      },
      onProgress: (frame, totalFrames, pct) => {
        projectStore.setState((s) => ({
          exportProgress: {
            ...s.exportProgress,
            frameCounter: `Frame ${frame} / ${totalFrames}`,
            percent: pct,
          },
        }));
      },
      onError: (msg) => {
        projectStore.getState().setMediaUploadStatus({
          message: `Error al exportar: ${msg}`,
          isError: true,
        });
      },
      onFinish: () => {
        projectStore.setState((s) => ({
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
        message: "No se pudo generar el ZIP portable.",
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
        this.audioManager.startPlayback(script.audioTracks, 0);
      } else {
        this.renderAtTime(script.duration);
        this.pause();
        return;
      }
    }

    this.renderAtTime(nextT);
    this.rafId = window.requestAnimationFrame((ts) => this.playbackStep(ts));
  }
}

export const studioRuntime = new StudioRuntime();
