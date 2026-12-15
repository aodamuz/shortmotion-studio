// @vitest-environment jsdom
import { afterEach, beforeEach, describe, test, vi } from "vitest";
import assert from "node:assert/strict";
import * as PIXI from "pixi.js";
import { encodeMonoWavBuffer, generateDemoBeatPCM } from "@studio/core/audio-analysis";
import { playbackStore } from "@studio/store/playback-store";
import { projectStore, type ProjectStoreState } from "@studio/store/project-store";
import { studioRuntime } from "./studio-runtime";
import type { BundledAssetsManifest } from "@studio/types";

beforeEach(() => {
  if (!("CanvasRenderingContext2D" in globalThis)) {
    const MockCtor = function MockCanvasRenderingContext2D() {};
    (MockCtor.prototype as { letterSpacing?: string }).letterSpacing = "";
    Object.defineProperty(globalThis, "CanvasRenderingContext2D", {
      configurable: true,
      value: MockCtor,
    });
  }
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
    ((contextId: string): RenderingContext | null => {
      if (contextId === "2d") {
        return {
          fillStyle: "#000000",
          strokeStyle: "#000000",
          lineWidth: 1,
          font: "700 32px sans-serif",
          textAlign: "center",
          textBaseline: "alphabetic",
          clearRect: vi.fn(),
          fillRect: vi.fn(),
          drawImage: vi.fn(),
          beginPath: vi.fn(),
          roundRect: vi.fn(),
          arc: vi.fn(),
          fill: vi.fn(),
          stroke: vi.fn(),
          save: vi.fn(),
          restore: vi.fn(),
          translate: vi.fn(),
          rotate: vi.fn(),
          clip: vi.fn(),
          fillText: vi.fn(),
          scale: vi.fn(),
          setTransform: vi.fn(),
          measureText: (text: string) => ({
            width: Math.max(8, text.length * 14),
            actualBoundingBoxAscent: 20,
            actualBoundingBoxDescent: 4,
            actualBoundingBoxLeft: 0,
            actualBoundingBoxRight: Math.max(8, text.length * 14),
            fontBoundingBoxAscent: 24,
            fontBoundingBoxDescent: 6,
          }),
          createLinearGradient: () => ({ addColorStop: vi.fn() }),
          createRadialGradient: () => ({ addColorStop: vi.fn() }),
        } as unknown as CanvasRenderingContext2D;
      }
      return null;
    }) as HTMLCanvasElement["getContext"]
  );

  vi.spyOn(HTMLMediaElement.prototype, "load").mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(async () => {});
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  URL.createObjectURL = vi.fn(() => "blob:runtime-test");
  URL.revokeObjectURL = vi.fn();

  const mockCanvas = document.createElement("canvas");
  const mockStage = new PIXI.Container();
  vi.spyOn(PIXI.Application.prototype, "init").mockImplementation(async function (
    this: PIXI.Application
  ) {
    Object.defineProperty(this, "canvas", { configurable: true, value: mockCanvas });
    Object.defineProperty(this, "stage", { configurable: true, value: mockStage });
    Object.defineProperty(this, "renderer", {
      configurable: true,
      value: { resize: vi.fn(), render: vi.fn() },
    });
    Object.defineProperty(this, "ticker", { configurable: true, value: { stop: vi.fn() } });
  });
});

afterEach(() => {
  studioRuntime.pause();
  vi.restoreAllMocks();
});

describe("StudioRuntime integration", () => {
  test("bootstraps stage, switches presets, edits markers, validates JSON, and controls playback", async () => {
    const manifest: BundledAssetsManifest = {
      root: "storage/media",
      categories: ["images", "backgrounds", "videos", "audio"],
      items: [],
    };
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify(manifest), { status: 200 }))
    );

    const viewport = document.createElement("div");
    await studioRuntime.bootstrapStage(viewport);
    assert.equal(projectStore.getState().studioReady, true);
    assert.equal(projectStore.getState().assetsHydrated, true);

    // Re-calling bootstrap attaches viewport without failing
    const viewport2 = document.createElement("div");
    await studioRuntime.bootstrapStage(viewport2);

    // Attach & redraw waveform
    const wfParent = document.createElement("div");
    wfParent.getBoundingClientRect = () =>
      ({ width: 320, height: 48, top: 0, left: 0, right: 320, bottom: 48, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;
    const wfCanvas = document.createElement("canvas");
    wfParent.appendChild(wfCanvas);
    studioRuntime.attachWaveformCanvas(wfCanvas);
    studioRuntime.redrawWaveform();

    // Presets & dimensions
    studioRuntime.loadPreset("demo");
    assert.equal(projectStore.getState().activePreset, "demo");
    assert.equal(projectStore.getState().script.markers.length, 4);

    studioRuntime.setAspectRatio("16:9");
    assert.equal(projectStore.getState().script.aspectRatio, "16:9");
    studioRuntime.setAspectRatio("16:9"); // no-op branch

    studioRuntime.setFps(60);
    assert.equal(projectStore.getState().script.fps, 60);
    studioRuntime.setFps(60); // no-op branch

    // Marker selection, live/structural updates, drag preview, add/delete
    const secondId = projectStore.getState().script.markers[1].id;
    studioRuntime.selectMarker(secondId, true);
    assert.equal(projectStore.getState().selectedMarkerId, secondId);
    studioRuntime.selectMarker("does-not-exist", true);
    assert.equal(projectStore.getState().selectedMarkerId, secondId);

    studioRuntime.updateSelectedMarker({ label: "Live Rename" });
    assert.equal(projectStore.getState().script.markers[1].label, "Live Rename");
    studioRuntime.updateSelectedMarker({ content: { headline: "UPDATED|TEXT" } });
    assert.equal(projectStore.getState().script.markers[1].content.headline, "UPDATED|TEXT");

    studioRuntime.previewMarkerStartTime(secondId, 2.2);
    assert.equal(projectStore.getState().script.markers[1].startTime, 2.2);
    studioRuntime.commitMarkerDrag();

    const prevCount = projectStore.getState().script.markers.length;
    studioRuntime.addMarker();
    assert.equal(projectStore.getState().script.markers.length, prevCount + 1);
    studioRuntime.deleteSelectedMarker();
    assert.equal(projectStore.getState().script.markers.length, prevCount);

    // Inspector open/step/close & portal jump & asset application
    studioRuntime.openSceneInspector(secondId);
    assert.equal(projectStore.getState().inspectorOpen, true);
    assert.equal(projectStore.getState().selectedMarkerId, secondId);
    studioRuntime.stepSelectedMarker(1);
    assert.equal(
      projectStore.getState().selectedMarkerId,
      projectStore.getState().script.markers[2].id
    );
    studioRuntime.stepSelectedMarker(-1);
    assert.equal(projectStore.getState().selectedMarkerId, secondId);
    studioRuntime.closeSceneInspector();
    assert.equal(projectStore.getState().inspectorOpen, false);

    studioRuntime.jumpToPortal();
    assert.equal(projectStore.getState().selectedMarkerId, "scene-portal");
    studioRuntime.applyAssetAsCardMedia("procedural-core", true);
    assert.equal(projectStore.getState().sidebarTab, "markers");
    assert.equal(projectStore.getState().script.markers[2].content.mediaFrameless, true);
    studioRuntime.applyAssetAsCardMedia("procedural-core", false);
    assert.equal(projectStore.getState().script.markers[2].content.mediaFrameless, undefined);
    studioRuntime.applyAssetAsBgMedia("");

    // Portable JSON get + apply valid/invalid
    const jsonText = studioRuntime.getPortableJsonText();
    assert.ok(jsonText.includes("UPDATED|TEXT"));
    assert.deepEqual(studioRuntime.applyScriptJson(jsonText), { ok: true });
    const badParse = studioRuntime.applyScriptJson("{invalid json");
    assert.equal(badParse.ok, false);
    const badSchema = studioRuntime.applyScriptJson(JSON.stringify({ markers: [] }));
    assert.equal(badSchema.ok, false);

    // Transport controls
    studioRuntime.toggleLoop();
    assert.equal(playbackStore.getState().loopEnabled, true);
    studioRuntime.toggleMute();
    assert.equal(playbackStore.getState().isMuted, true);
    studioRuntime.scrubToRatio(0.5);
    assert.ok(playbackStore.getState().currentTime > 0);
    studioRuntime.jumpToStart();
    assert.equal(playbackStore.getState().currentTime, 0);

    // Play / pause with RAF mock
    const rafMock = vi.spyOn(window, "requestAnimationFrame").mockImplementation(() => 77);
    const cancelRafMock = vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => {});
    studioRuntime.togglePlay();
    assert.equal(playbackStore.getState().isPlaying, true);
    assert.equal(rafMock.mock.calls.length, 1);
    studioRuntime.togglePlay();
    assert.equal(playbackStore.getState().isPlaying, false);
    assert.equal(cancelRafMock.mock.calls.length, 1);

    // Audio controls: demo beat, clear, upload success + failure
    studioRuntime.loadDemoBeat();
    assert.equal(projectStore.getState().audioStatus.hasAudio, true);
    studioRuntime.clearAudio();
    assert.equal(projectStore.getState().audioStatus.hasAudio, false);

    const pcm = generateDemoBeatPCM(1, 22050);
    const wav = encodeMonoWavBuffer(pcm.samples, pcm.sampleRate);
    class MockAudioContext {
      public decodeAudioData = vi.fn(async () => ({
        duration: 1,
        sampleRate: 22050,
        getChannelData: () => pcm.samples,
      }));
      public close = vi.fn(async () => {});
    }
    Object.defineProperty(window, "AudioContext", {
      configurable: true,
      writable: true,
      value: MockAudioContext,
    });
    await studioRuntime.uploadAudioFile(new File([wav], "beat.wav", { type: "audio/wav" }));
    assert.equal(projectStore.getState().audioStatus.hasAudio, true);

    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    await studioRuntime.uploadAudioFile(new File([], "empty.wav", { type: "audio/wav" }));
    assert.match(projectStore.getState().audioStatus.text, /Unable to load empty\.wav/);
    assert.equal(errorSpy.mock.calls.length, 1);

    // Media ingest (empty, unsupported) + refresh + export
    await studioRuntime.ingestMediaFiles(null);
    await studioRuntime.ingestMediaFiles([new File([new Uint8Array([1])], "doc.txt", { type: "text/plain" })]);
    assert.equal(projectStore.getState().mediaUploadStatus?.isError, true);

    await studioRuntime.refreshContainerAssets();
    assert.match(projectStore.getState().mediaUploadStatus?.message || "", /Synced/);

    studioRuntime.exportJsonOnly();
    studioRuntime.exportBundleZip();

    // Offline export progress, cancel, & error handling
    Object.defineProperty(window, "isSecureContext", { configurable: true, value: false });
    Object.defineProperty(window, "WebMWriter", { configurable: true, value: undefined });
    await studioRuntime.startOfflineExport();
    assert.equal(projectStore.getState().exportProgress.open, false);
    assert.match(projectStore.getState().mediaUploadStatus?.message || "", /Export error/);

    // Successful offline export + cancel
    class MockWebMWriter {
      public addFrame = vi.fn();
      public complete = vi.fn(async () => new Blob([new Uint8Array([1])], { type: "video/webm" }));
    }
    Object.defineProperty(window, "WebMWriter", { configurable: true, value: MockWebMWriter });
    studioRuntime.setFps(30);
    studioRuntime.applyScriptJson(
      JSON.stringify({
        ...projectStore.getState().script,
        duration: 0.2,
        markers: [{ ...projectStore.getState().script.markers[0], startTime: 0, duration: 0.4 }],
      })
    );
    projectStore.setState((s: ProjectStoreState) => ({ script: { ...s.script, duration: 0.2 } }));
    await studioRuntime.startOfflineExport();
    assert.equal(projectStore.getState().exportProgress.open, false);
    studioRuntime.cancelOfflineExport();

    // Container audio load success & failure
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(wav, { status: 200 }))
    );
    await studioRuntime.loadContainerAudio("audio-c1", "/api/media/audio/c1.wav", "c1.wav", "C1");
    assert.equal(projectStore.getState().script.audioAssetId, "audio-c1");

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(null, { status: 404 }))
    );
    await studioRuntime.loadContainerAudio("audio-bad", "/api/media/audio/bad.wav", "bad.wav", "Bad");
    assert.equal(projectStore.getState().audioStatus.text, "Unable to decode audio track.");

    // switchSidebarTab("media") & syncContainerAssetsIfChanged
    studioRuntime.switchSidebarTab("media");
    assert.equal(projectStore.getState().sidebarTab, "media");
    await studioRuntime.syncContainerAssetsIfChanged();

    // playbackStep RAF progression, loop wrap, and auto-pause at duration end
    const rafCallbacks: FrameRequestCallback[] = [];
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb: FrameRequestCallback) => {
      rafCallbacks.push(cb);
      return rafCallbacks.length;
    });
    let perfTime = 1000;
    vi.spyOn(performance, "now").mockImplementation(() => perfTime);

    playbackStore.setState({ loopEnabled: true, isPlaying: false, currentTime: 0 });
    studioRuntime.play();
    assert.equal(playbackStore.getState().isPlaying, true);
    perfTime += 50;
    rafCallbacks.shift()?.(perfTime);
    assert.ok(playbackStore.getState().currentTime > 0);

    // Loop wrap when nextT >= duration
    playbackStore.setState({ currentTime: projectStore.getState().script.duration - 0.01 });
    perfTime += 50;
    rafCallbacks.shift()?.(perfTime);
    assert.equal(playbackStore.getState().currentTime, 0);
    assert.equal(playbackStore.getState().isPlaying, true);

    // Stop at end when loop disabled
    playbackStore.setState({
      loopEnabled: false,
      currentTime: projectStore.getState().script.duration - 0.01,
    });
    perfTime += 50;
    rafCallbacks.shift()?.(perfTime);
    assert.equal(playbackStore.getState().isPlaying, false);
  });
});
