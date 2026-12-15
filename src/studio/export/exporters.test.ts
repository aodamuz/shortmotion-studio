// @vitest-environment jsdom
import { afterEach, beforeEach, describe, test, vi } from "vitest";
import assert from "node:assert/strict";
import JSZip from "jszip";
import * as PIXI from "pixi.js";
import { createDefaultProjectScript, validateAndNormalizeProjectScript } from "@studio/core/presets";
import type { AudioManager } from "@studio/media/audio-manager";
import { MediaManager } from "@studio/media/media-manager";
import type { StageEngine } from "@studio/renderer/stage-engine";
import type { EffectiveAudioSample, MediaAsset, ProjectScript } from "@studio/types";
import {
  buildPortableProjectJson,
  downloadProjectJsonOnly,
  exportProjectBundleZip,
} from "./bundle-exporter";
import { detectExportMode, VideoExporter } from "./video-exporter";

let createdBlobs: Array<{ blob: Blob; name: string }> = [];

beforeEach(() => {
  createdBlobs = [];
  URL.createObjectURL = vi.fn((obj: Blob | MediaSource) => {
    createdBlobs.push({ blob: obj as Blob, name: `blob-${createdBlobs.length}` });
    return `blob:test-${createdBlobs.length}`;
  });
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("bundle-exporter", () => {
  test("buildPortableProjectJson and downloadProjectJsonOnly strip blob URLs and trigger download", () => {
    const mm = new MediaManager();
    const script = validateAndNormalizeProjectScript(createDefaultProjectScript());
    script.audioAssetId = "audio-beat";
    script.audioPath = "blob:http://localhost/audio";

    (mm as unknown as { assets: Map<string, MediaAsset> }).assets.set("audio-beat", {
      id: "audio-beat",
      name: "Beat",
      fileName: "beat.wav",
      kind: "audio",
      category: "audio",
      source: "container",
      url: "/api/media/audio/beat.wav",
      relativePath: "media/audio/beat.wav",
      element: null,
      texture: null,
    });

    const portable = buildPortableProjectJson(script, mm);
    assert.equal(portable.audioPath, "/api/media/audio/beat.wav");

    const fileName = downloadProjectJsonOnly(script, mm);
    assert.equal(fileName, "shortmotion-9x16-project.json");
    assert.equal(createdBlobs.length, 1);
  });

  test("exportProjectBundleZip bundles available assets, skips procedural-core, and reports missing IDs", async () => {
    const mm = new MediaManager();
    const script = validateAndNormalizeProjectScript(createDefaultProjectScript());
    script.aspectRatio = "16:9";
    script.markers[0].content.mediaId = "images-tee";
    script.markers[0].content.galleryMediaIds = ["images-tee", "missing-asset-id"];
    script.markers[1].content.mediaId = "procedural-core";

    const file = new File([new Uint8Array([1, 2, 3, 4])], "tee.jpg", { type: "image/jpeg" });
    (mm as unknown as { assets: Map<string, MediaAsset> }).assets.set("images-tee", {
      id: "images-tee",
      name: "Tee",
      fileName: "tee.jpg",
      kind: "image",
      category: "images",
      source: "container",
      url: "/api/media/images/tee.jpg",
      relativePath: "media/images/tee.jpg",
      file,
      element: null,
      texture: null,
    });

    const res = await exportProjectBundleZip(script, mm);
    assert.equal(res.fileName, "shortmotion-16x9-bundle.zip");
    assert.equal(res.bundledCount, 1);
    assert.deepEqual(res.missingIds, ["missing-asset-id"]);

    const zipBlob = createdBlobs[0].blob;
    const loadedZip = await JSZip.loadAsync(await zipBlob.arrayBuffer());
    assert.ok(loadedZip.file("project.json"));
    assert.ok(loadedZip.file("README.txt"));
    assert.ok(loadedZip.file("media/images/tee.jpg"));
    const readme = await loadedZip.file("README.txt")!.async("string");
    assert.match(readme, /missing-asset-id/);
  });
});

describe("video-exporter", () => {
  function makeStubStageAndAudio(canvas: HTMLCanvasElement | null): {
    stage: StageEngine;
    mm: MediaManager;
    am: AudioManager;
  } {
    const mm = new MediaManager();
    const stage = {
      canvas,
      sceneInstances: [],
      renderFrame: vi.fn(),
    } as unknown as StageEngine;
    const am = {
      getEffectiveAudio: vi.fn(
        (): EffectiveAudioSample => ({
          active: false,
          reactivity: 1,
          bass: 0,
          mid: 0,
          high: 0,
          rms: 0,
          transient: 0,
          bins: [],
        })
      ),
    } as unknown as AudioManager;
    return { stage, mm, am };
  }

  test("detectExportMode switches between mp4 and webm based on WebCodecs availability", () => {
    Object.defineProperty(window, "isSecureContext", { configurable: true, value: false });
    assert.equal(detectExportMode(), "webm");

    Object.defineProperty(window, "isSecureContext", { configurable: true, value: true });
    Object.defineProperty(window, "VideoEncoder", { configurable: true, value: function MockVE() {} });
    Object.defineProperty(window, "VideoFrame", { configurable: true, value: function MockVF() {} });
    assert.equal(detectExportMode(), "mp4");

    Object.defineProperty(window, "VideoEncoder", { configurable: true, value: undefined });
    Object.defineProperty(window, "VideoFrame", { configurable: true, value: undefined });
  });

  test("VideoExporter handles WebM export, cancellation, missing WebMWriter error, and no-canvas guard", async () => {
    const canvas = document.createElement("canvas");
    const { stage, mm, am } = makeStubStageAndAudio(canvas);
    const exporter = new VideoExporter(stage, mm, am);

    const script: ProjectScript = validateAndNormalizeProjectScript({
      ...createDefaultProjectScript(),
      duration: 0.1,
      markers: [{ ...createDefaultProjectScript().markers[0], duration: 0.4 }],
    });
    script.duration = 0.1; // 3 frames at 30fps

    Object.defineProperty(window, "isSecureContext", { configurable: true, value: false });

    // Missing WebMWriter triggers onError and onFinish
    Object.defineProperty(window, "WebMWriter", { configurable: true, value: undefined });
    const errors: string[] = [];
    let finishedCount = 0;
    await exporter.exportProject(script, 30, {
      onStart: vi.fn(),
      onProgress: vi.fn(),
      onError: (msg: string) => errors.push(msg),
      onFinish: () => {
        finishedCount += 1;
      },
    });
    assert.equal(errors.length, 1);
    assert.match(errors[0], /WebMWriter/);
    assert.equal(finishedCount, 1);
    assert.equal(exporter.isExporting, false);

    // Valid WebM export
    const addedFrames: HTMLCanvasElement[] = [];
    class MockWebMWriter {
      public addFrame(c: HTMLCanvasElement): void {
        addedFrames.push(c);
      }
      public async complete(): Promise<Blob> {
        return new Blob([new Uint8Array([1, 2, 3])], { type: "video/webm" });
      }
    }
    Object.defineProperty(window, "WebMWriter", { configurable: true, value: MockWebMWriter });
    const progressPct: number[] = [];
    await exporter.exportProject(script, 30, {
      onStart: vi.fn(),
      onProgress: (_f: number, _t: number, p: number) => progressPct.push(p),
      onError: (msg: string) => {
        throw new Error(msg);
      },
      onFinish: () => {
        finishedCount += 1;
      },
    });
    assert.equal(addedFrames.length, 3);
    assert.deepEqual(progressPct, [33, 67, 100]);
    assert.equal(createdBlobs.length, 1);

    // Cancel mid-export does not download
    createdBlobs = [];
    await exporter.exportProject(script, 30, {
      onStart: vi.fn(),
      onProgress: () => exporter.cancel(),
      onError: vi.fn(),
      onFinish: vi.fn(),
    });
    assert.equal(createdBlobs.length, 0);

    // No canvas guard
    const { stage: noCanvasStage } = makeStubStageAndAudio(null);
    const noCanvasExporter = new VideoExporter(noCanvasStage, mm, am);
    const onStartSpy = vi.fn();
    await noCanvasExporter.exportProject(script, 30, {
      onStart: onStartSpy,
      onProgress: vi.fn(),
      onError: vi.fn(),
      onFinish: vi.fn(),
    });
    assert.equal(onStartSpy.mock.calls.length, 0);
  });

  test("VideoExporter supports WebCodecs MP4 export and syncs video assets", async () => {
    const canvas = document.createElement("canvas");
    const { stage, mm, am } = makeStubStageAndAudio(canvas);
    const vidEl = document.createElement("video");
    Object.defineProperty(vidEl, "readyState", { value: 3 });
    Object.defineProperty(vidEl, "duration", { value: 4 });
    Object.defineProperty(vidEl, "paused", { value: true });

    const vidAsset: MediaAsset = {
      id: "vid-bg",
      name: "BG",
      kind: "video",
      category: "videos",
      source: "container",
      url: "/api/media/videos/bg.mp4",
      element: vidEl,
      canvas: document.createElement("canvas"),
      ctx: {} as CanvasRenderingContext2D,
      texture: PIXI.Texture.WHITE,
    };
    (mm as unknown as { assets: Map<string, MediaAsset> }).assets.set("vid-bg", vidAsset);
    const drawSpy = vi.spyOn(mm, "drawVideoFrame").mockImplementation(() => {});

    const script = validateAndNormalizeProjectScript(createDefaultProjectScript());
    script.duration = 0.1;
    script.markers[0].content.bgMediaId = "vid-bg";
    (stage.sceneInstances as unknown as Array<{ marker: typeof script.markers[0]; loadedGalleryIds: string[] }>).push({
      marker: script.markers[0],
      loadedGalleryIds: [],
    });

    Object.defineProperty(window, "isSecureContext", { configurable: true, value: true });
    class MockEncodedVideoChunk {
      public type: string;
      public timestamp: number;
      public duration: number | null;
      public byteLength: number;
      constructor(init: { type: string; timestamp: number; duration?: number; data: Uint8Array }) {
        this.type = init.type;
        this.timestamp = init.timestamp;
        this.duration = init.duration ?? null;
        this.byteLength = init.data.byteLength;
      }
      public copyTo(dest: BufferSource): void {
        new Uint8Array(dest as ArrayBuffer).set([0, 0, 0, 1]);
      }
    }
    class MockVideoFrame {
      public close = vi.fn();
      constructor(public source: HTMLCanvasElement, public init: { timestamp: number; duration: number }) {}
    }
    class MockVideoEncoder {
      public static isConfigSupported = vi.fn(async () => ({ supported: true }));
      public encodeQueueSize = 0;
      public state: CodecState = "configured";
      constructor(
        private init: {
          output: (chunk: EncodedVideoChunk, meta?: EncodedVideoChunkMetadata) => void;
        }
      ) {}
      public configure = vi.fn();
      public encode = vi.fn((_frame: MockVideoFrame) => {
        this.init.output(
          new MockEncodedVideoChunk({
            type: "key",
            timestamp: 0,
            duration: 33333,
            data: new Uint8Array([0, 0, 0, 1]),
          }) as unknown as EncodedVideoChunk,
          {
            decoderConfig: {
              codec: "avc1.64002a",
              codedWidth: 1080,
              codedHeight: 1920,
              colorSpace: {
                primaries: "bt709",
                transfer: "bt709",
                matrix: "bt709",
                fullRange: false,
              },
            },
          }
        );
      });
      public flush = vi.fn(async () => {});
      public close = vi.fn(() => {
        this.state = "closed";
      });
    }

    Object.defineProperty(window, "EncodedVideoChunk", { configurable: true, value: MockEncodedVideoChunk });
    Object.defineProperty(window, "VideoFrame", { configurable: true, value: MockVideoFrame });
    Object.defineProperty(window, "VideoEncoder", { configurable: true, value: MockVideoEncoder });

    const exporter = new VideoExporter(stage, mm, am);
    let startedMp4 = false;
    await exporter.exportProject(script, 30, {
      onStart: (useMp4: boolean) => {
        startedMp4 = useMp4;
      },
      onProgress: vi.fn(),
      onError: (msg: string) => {
        throw new Error(msg);
      },
      onFinish: vi.fn(),
    });

    assert.equal(startedMp4, true);
    assert.ok(drawSpy.mock.calls.length > 0);
    assert.equal(createdBlobs.length, 1);

    // Encoder error triggers onError and closes encoder safely
    class ErrorVideoEncoder {
      public static isConfigSupported = vi.fn(async () => ({ supported: true }));
      public encodeQueueSize = 0;
      public state: CodecState = "configured";
      constructor(
        private init: {
          error: (err: DOMException) => void;
        }
      ) {}
      public configure = vi.fn();
      public encode = vi.fn(() => {
        this.init.error(new DOMException("encode boom", "EncodingError"));
      });
      public flush = vi.fn(async () => {});
      public close = vi.fn(() => {
        this.state = "closed";
      });
    }
    Object.defineProperty(window, "VideoEncoder", { configurable: true, value: ErrorVideoEncoder });
    let capturedErr = "";
    await exporter.exportProject(script, 30, {
      onStart: vi.fn(),
      onProgress: vi.fn(),
      onError: (msg: string) => {
        capturedErr = msg;
      },
      onFinish: vi.fn(),
    });
    assert.match(capturedErr, /encode boom/);

    Object.defineProperty(window, "EncodedVideoChunk", { configurable: true, value: undefined });
    Object.defineProperty(window, "VideoFrame", { configurable: true, value: undefined });
    Object.defineProperty(window, "VideoEncoder", { configurable: true, value: undefined });
  });
});
