// @vitest-environment jsdom
import { afterEach, beforeEach, describe, test, vi } from "vitest";
import assert from "node:assert/strict";
import * as PIXI from "pixi.js";
import { encodeMonoWavBuffer, generateDemoBeatPCM } from "@studio/core/audio-analysis";
import { AudioManager } from "./audio-manager";
import { MediaManager, resolveBundledAssetUrl } from "./media-manager";
import type { BundledAssetEntry, BundledAssetsManifest, MediaAsset } from "@studio/types";

interface MockCanvas2D {
  fillStyle: string | CanvasGradient;
  strokeStyle: string | CanvasGradient;
  lineWidth: number;
  font: string;
  textAlign: CanvasTextAlign;
  clearRect: ReturnType<typeof vi.fn>;
  fillRect: ReturnType<typeof vi.fn>;
  drawImage: ReturnType<typeof vi.fn>;
  beginPath: ReturnType<typeof vi.fn>;
  roundRect: ReturnType<typeof vi.fn>;
  arc: ReturnType<typeof vi.fn>;
  fill: ReturnType<typeof vi.fn>;
  stroke: ReturnType<typeof vi.fn>;
  save: ReturnType<typeof vi.fn>;
  restore: ReturnType<typeof vi.fn>;
  translate: ReturnType<typeof vi.fn>;
  rotate: ReturnType<typeof vi.fn>;
  clip: ReturnType<typeof vi.fn>;
  fillText: ReturnType<typeof vi.fn>;
  measureText: (text: string) => { width: number };
  createLinearGradient: () => { addColorStop: ReturnType<typeof vi.fn> };
  createRadialGradient: () => { addColorStop: ReturnType<typeof vi.fn> };
}

function createMock2DContext(): MockCanvas2D {
  return {
    fillStyle: "#000000",
    strokeStyle: "#000000",
    lineWidth: 1,
    font: "12px sans-serif",
    textAlign: "center",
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
    measureText: (text: string) => ({ width: text.length * 10 }),
    createLinearGradient: () => ({ addColorStop: vi.fn() }),
    createRadialGradient: () => ({ addColorStop: vi.fn() }),
  };
}

let mockCtx2d: MockCanvas2D;
let objectUrlCounter = 0;

beforeEach(() => {
  objectUrlCounter = 0;
  mockCtx2d = createMock2DContext();

  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
    ((contextId: string): RenderingContext | null => {
      if (contextId === "2d") {
        return mockCtx2d as unknown as CanvasRenderingContext2D;
      }
      return null;
    }) as HTMLCanvasElement["getContext"]
  );

  vi.spyOn(HTMLMediaElement.prototype, "load").mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});

  URL.createObjectURL = vi.fn(() => `blob:mock-${++objectUrlCounter}`);
  URL.revokeObjectURL = vi.fn();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("AudioManager", () => {
  test("manages demo beat, reactivity clamping, mute toggle, and clear/dispose", () => {
    const am = new AudioManager();

    const silent = am.getEffectiveAudio(0.5, 1.0);
    assert.equal(silent.active, false);
    assert.equal(silent.bass, 0);

    const state = am.loadDemoBeat(4);
    assert.equal(state.isDemo, true);
    assert.ok(state.bank);
    assert.ok(state.peaks && state.peaks.length === 240);
    assert.ok(state.element);
    assert.equal(state.element?.loop, true);

    const zeroReact = am.getEffectiveAudio(0.5, 0);
    assert.equal(zeroReact.active, true);
    assert.equal(zeroReact.bass, 0);

    const nanReact = am.getEffectiveAudio(0.5, Number.NaN);
    assert.equal(nanReact.reactivity, 1.0);

    const active = am.getEffectiveAudio(0.5, 5.0);
    assert.equal(active.active, true);
    assert.ok(active.bass <= 1.5);
    assert.ok(active.mid <= 1.5);
    assert.ok(active.high <= 1.5);

    assert.equal(am.toggleMute(), true);
    assert.equal(am.state.element?.muted, true);
    assert.equal(am.toggleMute(), false);
    assert.equal(am.state.element?.muted, false);

    am.dispose();
    assert.equal(am.state.fileName, "");
    assert.equal(am.state.bank, null);
    assert.equal(am.state.element, null);
  });

  test("decodes audio files via AudioContext, handles HTMLAudioElement fallback, and rejects empty files", async () => {
    const am = new AudioManager();

    // Empty file rejection
    const emptyFile = new File([], "empty.wav", { type: "audio/wav" });
    await assert.rejects(() => am.loadFromFile(emptyFile), /Empty audio file/);

    // Successful decode via AudioContext mock
    const pcm = generateDemoBeatPCM(1, 22050);
    const wav = encodeMonoWavBuffer(pcm.samples, pcm.sampleRate);

    class MockAudioContext {
      public decodeAudioData = vi.fn(async () => ({
        duration: 1.0,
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

    const validFile = new File([wav], "beat.wav", { type: "audio/wav" });
    const loadedState = await am.loadFromFile(validFile);
    assert.equal(loadedState.fileName, "beat.wav");
    assert.ok(loadedState.bank);
    assert.ok(loadedState.buffer);

    // Fallback when decodeAudioData throws
    class FailingAudioContext {
      public decodeAudioData = vi.fn(async () => {
        throw new Error("decode failed");
      });
      public close = vi.fn(async () => {});
    }
    Object.defineProperty(window, "AudioContext", {
      configurable: true,
      writable: true,
      value: FailingAudioContext,
    });
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(am, "createAudioElement").mockImplementation((url: string, loop: boolean = false) => {
      const el = document.createElement("audio");
      el.loop = loop;
      el.src = url;
      Object.defineProperty(el, "readyState", { value: 2 });
      return el;
    });

    const fallbackState = await am.loadFromFile(validFile);
    assert.equal(fallbackState.buffer, null);
    assert.equal(fallbackState.bank, null);
    assert.equal(warnSpy.mock.calls.length, 1);

    am.dispose();
  });

  test("loadFromUrl, loadBundledPromoAudio, and drawWaveform handle success and network errors", async () => {
    const am = new AudioManager();

    // Non-ok response -> false
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(null, { status: 404 }))
    );
    assert.equal(await am.loadFromUrl("/api/media/audio/missing.wav", "missing.wav"), false);

    // Too small payload -> false
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(new Uint8Array(10), { status: 200 }))
    );
    assert.equal(await am.loadFromUrl("/api/media/audio/tiny.wav", "tiny.wav"), false);

    // Fallback to demo beat when loadBundledPromoAudio fails
    const fellBack = await am.loadBundledPromoAudio(6);
    assert.equal(fellBack, false);
    assert.equal(am.state.isDemo, true);

    // Success on valid wav response
    const pcm = generateDemoBeatPCM(1, 22050);
    const wav = encodeMonoWavBuffer(pcm.samples, pcm.sampleRate);
    class MockAudioContext {
      public decodeAudioData = vi.fn(async () => ({
        duration: 1.0,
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
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(wav, { status: 200 }))
    );
    assert.equal(await am.loadBundledPromoAudio(6), true);
    assert.equal(am.state.fileName, "promo.wav");

    // drawWaveform with null canvas vs attached canvas
    am.drawWaveform(null);
    const parent = document.createElement("div");
    parent.getBoundingClientRect = () =>
      ({ width: 420, height: 80, top: 0, left: 0, right: 420, bottom: 80, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;
    const canvas = document.createElement("canvas");
    parent.appendChild(canvas);
    am.drawWaveform(canvas);
    assert.equal(canvas.width, 420);
    assert.equal(canvas.height, 80);
    assert.ok(mockCtx2d.fillRect.mock.calls.length > 0);

    // Clear removes peaks and still clears waveform
    am.clear();
    mockCtx2d.fillRect.mockClear();
    am.drawWaveform(canvas);
    assert.equal(mockCtx2d.fillRect.mock.calls.length, 0);
  });
});

describe("MediaManager", () => {
  test("initializes procedural core, creates procedural texture, and resolves bundled URLs", () => {
    assert.equal(
      resolveBundledAssetUrl("hero shot.png", "images"),
      "/api/media/images/hero%20shot.png"
    );
    assert.equal(
      resolveBundledAssetUrl("beat.wav"),
      "/api/media/audio/beat.wav"
    );

    const mm = new MediaManager();
    assert.equal(mm.size, 1);
    const core = mm.get("procedural-core");
    assert.ok(core);
    assert.equal(core.kind, "procedural");
    assert.equal(mm.values().length, 1);
    assert.equal(mm.getMap().size, 1);

    const tex1 = mm.ensureProceduralProductTexture();
    const tex2 = mm.ensureProceduralProductTexture();
    assert.equal(tex1, tex2);
    assert.ok(mockCtx2d.roundRect.mock.calls.length > 0);

    mm.dispose();
    assert.equal(mm.size, 0);
  });

  test("syncContainerAssetsIfChanged and loadContainerAssets apply manifests and skip unchanged", async () => {
    const mm = new MediaManager();

    const OriginalImage = window.Image;
    class MockImage {
      public onload: (() => void) | null = null;
      public onerror: (() => void) | null = null;
      public naturalWidth = 400;
      public naturalHeight = 400;
      public width = 400;
      public height = 400;
      private _src = "";
      public set src(value: string) {
        this._src = value;
        queueMicrotask(() => {
          if (this._src.includes("broken")) {
            this.onerror?.();
          } else {
            this.onload?.();
          }
        });
      }
      public get src(): string {
        return this._src;
      }
    }
    Object.defineProperty(window, "Image", {
      configurable: true,
      writable: true,
      value: MockImage,
    });

    const item1: BundledAssetEntry = {
      id: "images-tee",
      name: "Tee",
      fileName: "tee.jpg",
      category: "images",
      kind: "image",
      url: "/api/media/images/tee.jpg",
      relativePath: "media/images/tee.jpg",
      sizeBytes: 500,
      mtimeMs: 1000,
      source: "container",
    };
    const audioItem: BundledAssetEntry = {
      id: "audio-beat",
      name: "Beat",
      fileName: "beat.wav",
      category: "audio",
      kind: "audio",
      url: "/api/media/audio/beat.wav",
      relativePath: "media/audio/beat.wav",
      sizeBytes: 900,
      mtimeMs: 1000,
      source: "container",
    };

    const manifest1: BundledAssetsManifest = {
      root: "storage/media",
      categories: ["images", "backgrounds", "videos", "audio"],
      items: [item1, audioItem],
    };

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify(manifest1), { status: 200 }))
    );

    const loadedManifest = await mm.loadContainerAssets();
    assert.ok(loadedManifest);
    assert.equal(mm.size, 3);
    assert.equal(mm.getBundledAudio().length, 1);

    // Same signature -> returns false without reload
    assert.equal(await mm.syncContainerAssetsIfChanged(), false);

    // Remove image from manifest -> sync removes it
    const manifest2: BundledAssetsManifest = {
      root: "storage/media",
      categories: ["images", "backgrounds", "videos", "audio"],
      items: [audioItem],
    };
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify(manifest2), { status: 200 }))
    );
    assert.equal(await mm.syncContainerAssetsIfChanged(), true);
    assert.equal(mm.get("images-tee"), undefined);
    assert.ok(mm.get("audio-beat"));

    Object.defineProperty(window, "Image", {
      configurable: true,
      writable: true,
      value: OriginalImage,
    });
    mm.dispose();
  });

  test("ingestFiles, registerAudioFile, pauseAllVideos, drawVideoFrame, and getAssetBlob handle success & errors", async () => {
    const mm = new MediaManager();
    const OriginalImage = window.Image;
    class MockImage {
      public onload: (() => void) | null = null;
      public onerror: (() => void) | null = null;
      public width = 200;
      public height = 200;
      private _src = "";
      public set src(value: string) {
        this._src = value;
        queueMicrotask(() => {
          if (this._src.includes("fail")) {
            this.onerror?.();
          } else {
            this.onload?.();
          }
        });
      }
      public get src(): string {
        return this._src;
      }
    }
    Object.defineProperty(window, "Image", {
      configurable: true,
      writable: true,
      value: MockImage,
    });

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes("/api/upload-asset")) {
          return new Response(
            JSON.stringify({
              id: "images-photo",
              name: "Photo",
              fileName: "photo.png",
              category: "images",
              kind: "image",
              url: "/api/media/images/photo.png",
              relativePath: "media/images/photo.png",
              sizeBytes: 3,
              mtimeMs: 111,
              source: "container",
            }),
            { status: 200 }
          );
        }
        return new Response(new Uint8Array([1, 2, 3]), { status: 200 });
      })
    );

    const badFile = new File([new Uint8Array([1])], "readme.txt", { type: "text/plain" });
    const imgFile = new File([new Uint8Array([1, 2, 3])], "photo.png", { type: "image/png" });
    const audioFile = new File([new Uint8Array([4, 5, 6])], "song.wav", { type: "audio/wav" });

    const added = await mm.ingestFiles([badFile, imgFile, audioFile]);
    assert.equal(added.length, 2);
    assert.equal(mm.lastIngestErrors.length, 1);
    assert.match(mm.lastIngestErrors[0], /unsupported file format/);

    const imgAsset = mm.get(added[0])!;
    const fileBlob = await mm.getAssetBlob(imgAsset);
    assert.ok(fileBlob);

    const remoteOnlyAsset: MediaAsset = {
      id: "remote",
      name: "Remote",
      kind: "image",
      category: "images",
      source: "container",
      url: "/api/media/images/remote.png",
      element: null,
      texture: null,
    };
    const fetchedBlob = await mm.getAssetBlob(remoteOnlyAsset);
    assert.ok(fetchedBlob);

    // pauseAllVideos & drawVideoFrame
    const vidEl = document.createElement("video");
    let pausedState = false;
    Object.defineProperty(vidEl, "paused", { get: () => pausedState });
    Object.defineProperty(vidEl, "readyState", { value: 3 });
    Object.defineProperty(vidEl, "videoWidth", { value: 320 });
    Object.defineProperty(vidEl, "videoHeight", { value: 240 });
    vidEl.pause = vi.fn(() => {
      pausedState = true;
    });

    const vidCanvas = document.createElement("canvas");
    vidCanvas.width = 100;
    vidCanvas.height = 100;
    const vidTex = {
      source: {
        resize: vi.fn(),
        update: vi.fn(),
      },
      destroy: vi.fn(),
    } as unknown as PIXI.Texture;

    const vidAsset: MediaAsset = {
      id: "vid-1",
      name: "Clip",
      kind: "video",
      category: "videos",
      source: "container",
      url: "/api/media/videos/clip.mp4",
      element: vidEl,
      canvas: vidCanvas,
      ctx: mockCtx2d as unknown as CanvasRenderingContext2D,
      texture: vidTex,
    };
    (mm as unknown as { assets: Map<string, MediaAsset> }).assets.set("vid-1", vidAsset);

    mm.drawVideoFrame(vidAsset);
    assert.equal(vidCanvas.width, 320);
    assert.equal(vidCanvas.height, 240);
    assert.equal(mockCtx2d.drawImage.mock.calls.length, 1);

    mm.pauseAllVideos(new Set(["vid-1"]));
    assert.equal(pausedState, false);
    mm.pauseAllVideos();
    assert.equal(pausedState, true);

    Object.defineProperty(window, "Image", {
      configurable: true,
      writable: true,
      value: OriginalImage,
    });
    mm.dispose();
  });

  test("handles video ingest, decode failures, upload fallback, preloadApparelAssets, and getAssetBlob errors", async () => {
    const mm = new MediaManager();
    const OriginalImage = window.Image;
    class MockImage {
      public onload: (() => void) | null = null;
      public onerror: (() => void) | null = null;
      public width = 200;
      public height = 200;
      private _src = "";
      public set src(value: string) {
        this._src = value;
        queueMicrotask(() => {
          if (this._src.includes("broken") || this._src.includes("blob:")) {
            this.onerror?.();
          } else {
            this.onload?.();
          }
        });
      }
      public get src(): string {
        return this._src;
      }
    }
    Object.defineProperty(window, "Image", {
      configurable: true,
      writable: true,
      value: MockImage,
    });

    // Mock video element creation to emit loadeddata or error
    const origCreateElement = document.createElement.bind(document);
    vi.spyOn(document, "createElement").mockImplementation(((tagName: string) => {
      const el = origCreateElement(tagName);
      if (tagName === "video") {
        let srcVal = "";
        Object.defineProperty(el, "src", {
          configurable: true,
          get: () => srcVal,
          set: (val: string) => {
            srcVal = val;
            queueMicrotask(() => {
              if (val.includes("bad-video")) {
                el.dispatchEvent(new Event("error"));
              } else {
                Object.defineProperty(el, "videoWidth", { configurable: true, value: 320 });
                Object.defineProperty(el, "videoHeight", { configurable: true, value: 240 });
                Object.defineProperty(el, "readyState", { configurable: true, value: 3 });
                Object.defineProperty(el, "duration", { configurable: true, value: 4 });
                el.dispatchEvent(new Event("loadeddata"));
              }
            });
          },
        });
      }
      return el;
    }) as typeof document.createElement);

    // Upload endpoint fails (500) -> fallback to local session blob URLs + preloadApparelAssets
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes("/api/assets.json")) {
          return new Response(null, { status: 500 });
        }
        return new Response(null, { status: 500 });
      })
    );

    // loadContainerAssets falls back to preloadApparelAssets on non-ok fetch
    const manifestNull = await mm.loadContainerAssets();
    assert.equal(manifestNull, null);
    assert.ok(mm.size >= 4);

    // Ingest valid video + broken image + audio when server upload returns 500
    const okVideo = new File([new Uint8Array([1, 2, 3])], "loop.mp4", { type: "video/mp4" });
    const badVideo = new File([new Uint8Array([1, 2])], "bad-video.mp4", { type: "video/mp4" });
    const badImg = new File([new Uint8Array([1, 2])], "broken.png", { type: "image/png" });
    const audio = new File([new Uint8Array([1, 2, 3])], "session.wav", { type: "audio/wav" });

    // Trigger error for badVideo via objectUrl containing "bad-video"
    let blobIdx = 0;
    URL.createObjectURL = vi.fn((f: Blob | MediaSource) => {
      const name = f instanceof File ? f.name : `item-${++blobIdx}`;
      return `blob:${name}`;
    });

    const added = await mm.ingestFiles([okVideo, badVideo, badImg, audio]);
    assert.ok(added.includes("videos-loop"));
    assert.ok(added.includes("audio-session"));
    assert.equal(mm.get("videos-loop")?.source, "uploaded");
    assert.equal(mm.get("audio-session")?.source, "uploaded");
    assert.ok(mm.lastIngestErrors.length >= 2);

    // getAssetBlob edge cases (empty url & failed fetch)
    assert.equal(
      await mm.getAssetBlob({
        id: "empty-url",
        name: "Empty",
        kind: "image",
        category: "images",
        source: "container",
        url: "",
        element: null,
        texture: null,
      }),
      null
    );
    assert.equal(
      await mm.getAssetBlob({
        id: "fail-fetch",
        name: "Fail",
        kind: "image",
        category: "images",
        source: "container",
        url: "/api/media/images/fail.png",
        element: null,
        texture: null,
      }),
      null
    );

    Object.defineProperty(window, "Image", {
      configurable: true,
      writable: true,
      value: OriginalImage,
    });
    mm.dispose();
  });
});
