// @vitest-environment jsdom
import { afterEach, beforeEach, describe, test, vi } from "vitest";
import assert from "node:assert/strict";
import * as PIXI from "pixi.js";
import { BG_WORLD_OPTIONS, CAMERA_RIG_OPTIONS, KINETIC_STYLE_OPTIONS, PARTICLE_STYLE_OPTIONS, SCENE_EFFECT_OPTIONS, TRANSITION_OPTIONS } from "@studio/core/options";
import { createParticleSeedBank } from "@studio/core/particles";
import { createDefaultProjectScript, validateAndNormalizeProjectScript } from "@studio/core/presets";
import { MediaManager } from "@studio/media/media-manager";
import type { CameraState, EffectiveAudioSample, MediaAsset, ProjectScript, SceneMarker } from "@studio/types";
import { drawProceduralProductFrame } from "./procedural-product";
import { applySceneInstanceLive, buildSceneInstance, buildSceneTheme, computeSceneElementPositions, requiresEngineRebuild } from "./scene-builder";
import { renderDeterministicParticles, renderSceneEffectOverlay, renderVectorBackground } from "./scene-effects";
import { createBackgroundShaderEngine, WORLD_TO_INDEX } from "./shader-bg";
import { StageEngine } from "./stage-engine";
import { buildMasterTimeline, registerGsapPlugins } from "./timeline-builder";
import { createKineticHeadline, createSublineGroup } from "./typography";

interface MockCanvas2D {
  fillStyle: string | CanvasGradient;
  strokeStyle: string | CanvasGradient;
  lineWidth: number;
  font: string;
  textAlign: CanvasTextAlign;
  textBaseline: CanvasTextBaseline;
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
  scale: ReturnType<typeof vi.fn>;
  setTransform: ReturnType<typeof vi.fn>;
  measureText: (text: string) => {
    width: number;
    actualBoundingBoxAscent: number;
    actualBoundingBoxDescent: number;
    actualBoundingBoxLeft: number;
    actualBoundingBoxRight: number;
    fontBoundingBoxAscent: number;
    fontBoundingBoxDescent: number;
  };
  createLinearGradient: () => { addColorStop: ReturnType<typeof vi.fn> };
  createRadialGradient: () => { addColorStop: ReturnType<typeof vi.fn> };
}

function make2DContext(): MockCanvas2D {
  return {
    fillStyle: "#000000",
    strokeStyle: "#000000",
    lineWidth: 1,
    font: "700 40px sans-serif",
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
      width: Math.max(8, text.length * 18),
      actualBoundingBoxAscent: 24,
      actualBoundingBoxDescent: 6,
      actualBoundingBoxLeft: 0,
      actualBoundingBoxRight: Math.max(8, text.length * 18),
      fontBoundingBoxAscent: 28,
      fontBoundingBoxDescent: 8,
    }),
    createLinearGradient: () => ({ addColorStop: vi.fn() }),
    createRadialGradient: () => ({ addColorStop: vi.fn() }),
  };
}

let mock2d: MockCanvas2D;
let webglContextFactory: (() => WebGLRenderingContext | null) = () => null;

beforeEach(() => {
  if (!("CanvasRenderingContext2D" in globalThis)) {
    const MockCtor = function MockCanvasRenderingContext2D() {};
    (MockCtor.prototype as { letterSpacing?: string }).letterSpacing = "";
    Object.defineProperty(globalThis, "CanvasRenderingContext2D", {
      configurable: true,
      value: MockCtor,
    });
  }
  mock2d = make2DContext();
  webglContextFactory = () => null;

  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
    ((id: string): RenderingContext | null => {
      if (id === "2d") {
        return mock2d as unknown as CanvasRenderingContext2D;
      }
      if (id === "webgl" || id === "experimental-webgl") {
        return webglContextFactory() as unknown as RenderingContext | null;
      }
      return null;
    }) as HTMLCanvasElement["getContext"]
  );
});

afterEach(() => {
  vi.restoreAllMocks();
});

const ACTIVE_AUDIO: EffectiveAudioSample = {
  active: true,
  reactivity: 1.2,
  bass: 0.8,
  mid: 0.6,
  high: 0.7,
  rms: 0.65,
  transient: 0.85,
  bins: new Array<number>(24).fill(0.5),
};

const INACTIVE_AUDIO: EffectiveAudioSample = {
  active: false,
  reactivity: 1.0,
  bass: 0,
  mid: 0,
  high: 0,
  rms: 0,
  transient: 0,
  bins: new Array<number>(24).fill(0),
};

describe("procedural-product & typography & scene-builder", () => {
  test("drawProceduralProductFrame renders hardware core without throwing", () => {
    drawProceduralProductFrame(
      mock2d as unknown as CanvasRenderingContext2D,
      760,
      760,
      1.25,
      "#38BDF8"
    );
    assert.ok(mock2d.roundRect.mock.calls.length >= 3);
    assert.ok(mock2d.arc.mock.calls.length >= 6);
    assert.ok(mock2d.fillText.mock.calls.length === 1);
  });

  test("createKineticHeadline and createSublineGroup cover words, chars, mask-reveal, and highlight styles", () => {
    const base = validateAndNormalizeProjectScript(createDefaultProjectScript());

    // Words + pill/solid/underline/plain
    for (const style of ["pill", "solid", "underline", "plain"] as const) {
      const marker: SceneMarker = {
        ...base.markers[0],
        content: {
          ...base.markers[0].content,
          headline: "ONE|TWO|THREE",
          highlightWords: ["TWO"],
          highlightStyle: style,
          splitMode: "words",
          kineticStyle: style === "solid" ? "mask-reveal" : "slam",
        },
      };
      const hk = createKineticHeadline(marker);
      assert.equal(hk.units.length, 3);
      assert.equal(hk.units[1].isHighlighted, true);
    }

    // Chars + product-showcase + CTA subline
    const charMarker: SceneMarker = {
      ...base.markers[3],
      type: "cta-closer",
      content: {
        ...base.markers[3].content,
        splitMode: "chars",
        subline: "BUY NOW,FREE SHIPPING",
      },
    };
    const charHk = createKineticHeadline(charMarker);
    assert.ok(charHk.units.length > 5);
    const sub = createSublineGroup(charMarker);
    assert.equal(sub.nodes.length, 2);

    const emptySub = createSublineGroup({
      ...charMarker,
      content: { ...charMarker.content, subline: "" },
    });
    assert.equal(emptySub.nodes.length, 0);
  });

  test("scene-builder builds themes, positions, procedural/card instances, live updates, and rebuild detection", () => {
    const script = validateAndNormalizeProjectScript(createDefaultProjectScript());
    const mm = new MediaManager();
    (mm as unknown as { assets: Map<string, MediaAsset> }).assets.set("img-tee", {
      id: "img-tee",
      name: "Tee",
      kind: "image",
      category: "images",
      source: "container",
      url: "/api/media/images/tee.jpg",
      element: null,
      texture: PIXI.Texture.WHITE,
    });

    const layer = new PIXI.Container();
    // 0: no media
    const inst0 = buildSceneInstance(script.markers[0], 0, 1080, 1920, layer, mm);
    assert.equal(inst0.mediaSprite, null);
    assert.equal(inst0.container.visible, true);

    // 1: procedural-core
    const inst1 = buildSceneInstance(script.markers[1], 1, 1080, 1920, layer, mm);
    assert.ok(inst1.mediaSprite);
    assert.equal(inst1.mediaCard, null);
    assert.equal(inst1.container.visible, false);

    // 2: image card + gallery in CTA closer & 16:9
    const cardMarker: SceneMarker = {
      ...script.markers[3],
      content: {
        ...script.markers[3].content,
        mediaId: "img-tee",
        galleryMediaIds: ["img-tee"],
      },
    };
    const instCard = buildSceneInstance(cardMarker, 2, 1920, 1080, layer, mm);
    assert.ok(instCard.mediaCard);
    assert.ok(instCard.mediaBadgeText);
    assert.deepEqual(instCard.loadedGalleryIds, ["img-tee"]);

    applySceneInstanceLive(
      instCard,
      {
        ...cardMarker,
        content: {
          ...cardMarker.content,
          mediaScale: 1.3,
          headlineScale: 1.2,
          mediaRotation: 45,
          headlineRotation: 15,
          sublineRotation: 30,
        },
      },
      1920,
      1080
    );
    assert.ok(Math.abs(instCard.mediaContainer.scale.x - 1.3) < 1e-6);

    const lightPortalTheme = buildSceneTheme(script.markers[2]);
    assert.equal(lightPortalTheme.isLight, true);

    const ctaNoMedia = computeSceneElementPositions(script.markers[0], 1080, 1920, false);
    assert.equal(ctaNoMedia.headlineY, 840);
    const ctaWide = computeSceneElementPositions(script.markers[3], 1920, 1080, false);
    assert.equal(ctaWide.headlineX, 960);

    // requiresEngineRebuild extra structural checks
    const durChanged: ProjectScript = { ...script, duration: 99 };
    assert.equal(requiresEngineRebuild(script, durChanged), true);
    const lessMarkers: ProjectScript = { ...script, markers: script.markers.slice(0, 2) };
    assert.equal(requiresEngineRebuild(script, lessMarkers), true);
    const transChanged = structuredClone(script);
    transChanged.markers[1].transition = "glitch-cut";
    assert.equal(requiresEngineRebuild(script, transChanged), true);

    const framelessMarker: SceneMarker = {
      ...cardMarker,
      content: {
        ...cardMarker.content,
        mediaFrameless: true,
      },
    };
    const instFrameless = buildSceneInstance(framelessMarker, 3, 1080, 1920, layer, mm);
    assert.ok(instFrameless.mediaSprite);
    assert.equal(instFrameless.mediaCard, null);
    assert.equal(instFrameless.mediaBadgeText, null);
    assert.ok(instFrameless.cardSpec);

    const framelessToggled = structuredClone(script);
    framelessToggled.markers[0].content.mediaFrameless = true;
    assert.equal(requiresEngineRebuild(script, framelessToggled), true);
  });
});

describe("scene-effects & timeline-builder & shader-bg", () => {
  test("renderVectorBackground, renderSceneEffectOverlay, and renderDeterministicParticles cover all variants", () => {
    const script = validateAndNormalizeProjectScript(createDefaultProjectScript());
    const g = new PIXI.Graphics();
    const ga = new PIXI.Graphics();

    for (const worldOpt of BG_WORLD_OPTIONS) {
      const m: SceneMarker = {
        ...script.markers[0],
        type: worldOpt.value === "hyper-tunnel" ? "portal-climax" : "kinetic-hook",
        content: {
          ...script.markers[0].content,
          bgWorld: worldOpt.value,
          bgColor: worldOpt.value === "hyper-tunnel" ? "#FFFFFF" : "#09060E",
        },
      };
      renderVectorBackground(g, ga, 1.2, m, ACTIVE_AUDIO, undefined, 1080, 1920);
      renderVectorBackground(g, ga, 0.4, m, INACTIVE_AUDIO, undefined, 1920, 1080);
    }

    // Fallback unknown world branch
    const fallbackMarker: SceneMarker = {
      ...script.markers[0],
      content: {
        ...script.markers[0].content,
        bgWorld: "unknown-world" as SceneMarker["content"]["bgWorld"],
      },
    };
    renderVectorBackground(g, ga, 1.0, fallbackMarker, ACTIVE_AUDIO);

    const effG = new PIXI.Graphics();
    for (const effOpt of SCENE_EFFECT_OPTIONS) {
      renderSceneEffectOverlay(
        effG,
        effOpt.value,
        1.1,
        ACTIVE_AUDIO,
        0xff4d2e,
        0x38bdf8,
        1080,
        1920,
        1.2
      );
    }
    renderSceneEffectOverlay(effG, "scanlines", 1.0, ACTIVE_AUDIO, 0xff4d2e, 0x38bdf8, 1080, 1920, 0);

    const pg = new PIXI.Graphics();
    const bank = createParticleSeedBank(script.markers, 16, 8, 1080, 1920);
    for (const pOpt of PARTICLE_STYLE_OPTIONS) {
      const m: SceneMarker = {
        ...script.markers[0],
        content: {
          ...script.markers[0].content,
          particleStyle: pOpt.value,
          particleDensity: pOpt.value === "default" ? 1.5 : 1.0,
        },
      };
      renderDeterministicParticles(
        pg,
        bank,
        0.2,
        { index: 0, marker: m, prevMarker: null, dt: 0.2, progress: 0.1 },
        m,
        ACTIVE_AUDIO
      );
    }
  });

  test("buildMasterTimeline covers all transitions, camera rigs, and kinetic styles", () => {
    registerGsapPlugins();
    registerGsapPlugins(); // idempotent check

    const mm = new MediaManager();
    const layer = new PIXI.Container();
    const base = validateAndNormalizeProjectScript(createDefaultProjectScript());

    const totalCount = Math.max(
      TRANSITION_OPTIONS.length,
      CAMERA_RIG_OPTIONS.length,
      KINETIC_STYLE_OPTIONS.length
    );
    const markers: SceneMarker[] = [];
    for (let i = 0; i < totalCount + 1; i++) {
      const template = base.markers[i % base.markers.length];
      markers.push({
        ...structuredClone(template),
        id: `m-${i}`,
        startTime: i * 1.6,
        duration: 1.6,
        transition:
          i === totalCount
            ? "custom-cut"
            : TRANSITION_OPTIONS[i % TRANSITION_OPTIONS.length].value,
        camera:
          i === totalCount
            ? "default-orbit"
            : CAMERA_RIG_OPTIONS[i % CAMERA_RIG_OPTIONS.length].value,
        content: {
          ...structuredClone(template.content),
          kineticStyle:
            i === totalCount
              ? "default-slam"
              : KINETIC_STYLE_OPTIONS[i % KINETIC_STYLE_OPTIONS.length].value,
          mediaId: i % 2 === 0 ? "procedural-core" : "",
        },
      });
    }

    const instances = markers.map((m: SceneMarker, idx: number) =>
      buildSceneInstance(m, idx, 1080, 1920, layer, mm)
    );
    const camState: CameraState = {
      x: 540,
      y: 960,
      scale: 1,
      rotation: 0,
      shakeAmp: 0,
      portalBlur: 0,
      flashAlpha: 0,
    };

    const tl = buildMasterTimeline(
      instances,
      camState,
      1080,
      1920,
      markers.length * 1.6
    );
    for (let t = 0; t <= markers.length * 1.6; t += 0.4) {
      tl.seek(t, false);
    }
    assert.ok(tl.duration() >= markers.length * 1.6);
    tl.kill();
  });

  test("shader-bg supports 2D fallback and mocked WebGL rendering + error paths", () => {
    assert.equal(Object.keys(WORLD_TO_INDEX).length, BG_WORLD_OPTIONS.length);

    // 1. 2D fallback path
    const engine2d = createBackgroundShaderEngine(360, 640);
    engine2d.render({
      time: 1.0,
      worldIndex: 0,
      bgVec: [0, 0, 0],
      accentVec: [1, 0, 0],
      secVec: [0, 1, 1],
      bgHex: "#000000",
      accentHex: "#FF0000",
      secHex: "#00FFFF",
      bass: 0.5,
      mid: 0.4,
      high: 0.3,
      transient: 0.2,
      isLight: false,
    });
    engine2d.resize(360, 640); // no-op same size
    engine2d.resize(640, 360);
    assert.equal(engine2d.canvas.width, 640);
    engine2d.dispose();

    // 2. WebGL path
    const mockGl = {
      VERTEX_SHADER: 0x8b31,
      FRAGMENT_SHADER: 0x8b30,
      COMPILE_STATUS: 0x8b81,
      ARRAY_BUFFER: 0x8892,
      STATIC_DRAW: 0x88e4,
      FLOAT: 0x1406,
      TRIANGLE_STRIP: 0x0005,
      createShader: vi.fn(() => ({})),
      shaderSource: vi.fn(),
      compileShader: vi.fn(),
      getShaderParameter: vi.fn(() => true),
      getShaderInfoLog: vi.fn(() => ""),
      createProgram: vi.fn(() => ({})),
      attachShader: vi.fn(),
      linkProgram: vi.fn(),
      useProgram: vi.fn(),
      createBuffer: vi.fn(() => ({})),
      bindBuffer: vi.fn(),
      bufferData: vi.fn(),
      getAttribLocation: vi.fn(() => 0),
      enableVertexAttribArray: vi.fn(),
      vertexAttribPointer: vi.fn(),
      getUniformLocation: vi.fn(() => ({})),
      viewport: vi.fn(),
      uniform2f: vi.fn(),
      uniform1f: vi.fn(),
      uniform3fv: vi.fn(),
      uniform4f: vi.fn(),
      drawArrays: vi.fn(),
      deleteBuffer: vi.fn(),
      deleteShader: vi.fn(),
      deleteProgram: vi.fn(),
    } as unknown as WebGLRenderingContext;

    webglContextFactory = () => mockGl;
    const glEngine = createBackgroundShaderEngine(360, 640);
    const params = {
      time: 0.5,
      worldIndex: 2,
      bgVec: [0, 0, 0] as [number, number, number],
      accentVec: [1, 0, 0] as [number, number, number],
      secVec: [0, 0, 1] as [number, number, number],
      bgHex: "#000000",
      accentHex: "#FF0000",
      secHex: "#0000FF",
      bass: 0.4,
      mid: 0.3,
      high: 0.2,
      transient: 0.1,
      isLight: true,
    };
    glEngine.render(params);
    glEngine.render({ ...params, time: 0.6 }); // uniform cache hit
    glEngine.resize(640, 360);
    assert.equal((mockGl.drawArrays as ReturnType<typeof vi.fn>).mock.calls.length, 2);
    glEngine.dispose();
    glEngine.dispose(); // idempotent

    // 3. Shader allocation failure throws
    webglContextFactory = () =>
      ({
        ...mockGl,
        createShader: vi.fn(() => null),
      }) as unknown as WebGLRenderingContext;
    assert.throws(() => createBackgroundShaderEngine(), /allocate WebGL shader/);
  });
});

describe("StageEngine", () => {
  test("initializes, rebuilds, updates live, syncs dimensions/media/videos, and disposes cleanly", async () => {
    const mm = new MediaManager();
    const engine = new StageEngine(mm);

    const mockCanvas = document.createElement("canvas");
    const mockStage = new PIXI.Container();
    const mockRenderer = {
      resize: vi.fn(),
      render: vi.fn(),
    };
    const mockTicker = { stop: vi.fn() };

    vi.spyOn(PIXI.Application.prototype, "init").mockImplementation(async function (
      this: PIXI.Application
    ) {
      Object.defineProperty(this, "canvas", { configurable: true, value: mockCanvas });
      Object.defineProperty(this, "stage", { configurable: true, value: mockStage });
      Object.defineProperty(this, "renderer", { configurable: true, value: mockRenderer });
      Object.defineProperty(this, "ticker", { configurable: true, value: mockTicker });
    });
    vi.spyOn(PIXI.Application.prototype, "destroy").mockImplementation(() => {});

    const viewport = document.createElement("div");
    await engine.init(viewport);
    assert.equal(engine.canvas, mockCanvas);
    assert.equal(mockCanvas.parentElement, viewport);

    // Calling init again only re-attaches
    const viewport2 = document.createElement("div");
    await engine.init(viewport2);
    assert.equal(mockCanvas.parentElement, viewport2);

    // Add background video & gallery image assets
    const vidEl = document.createElement("video");
    Object.defineProperty(vidEl, "readyState", { value: 3 });
    Object.defineProperty(vidEl, "duration", { value: 4 });
    let isPaused = true;
    Object.defineProperty(vidEl, "paused", { get: () => isPaused });
    vidEl.play = vi.fn(async () => {
      isPaused = false;
    });
    vidEl.pause = vi.fn(() => {
      isPaused = true;
    });

    const vidAsset: MediaAsset = {
      id: "bg-vid",
      name: "BG Vid",
      kind: "video",
      category: "videos",
      source: "container",
      url: "/api/media/videos/bg.mp4",
      element: vidEl,
      canvas: document.createElement("canvas"),
      ctx: mock2d as unknown as CanvasRenderingContext2D,
      texture: PIXI.Texture.WHITE,
      duration: 4,
    };
    const imgA: MediaAsset = {
      id: "img-a",
      name: "Img A",
      kind: "image",
      category: "images",
      source: "container",
      url: "/api/media/images/a.jpg",
      element: null,
      texture: PIXI.Texture.WHITE,
    };
    const imgB: MediaAsset = {
      id: "img-b",
      name: "Img B",
      kind: "image",
      category: "images",
      source: "container",
      url: "/api/media/images/b.jpg",
      element: null,
      texture: PIXI.Texture.WHITE,
    };
    (mm as unknown as { assets: Map<string, MediaAsset> }).assets.set("bg-vid", vidAsset);
    (mm as unknown as { assets: Map<string, MediaAsset> }).assets.set("img-a", imgA);
    (mm as unknown as { assets: Map<string, MediaAsset> }).assets.set("img-b", imgB);

    const script = validateAndNormalizeProjectScript(createDefaultProjectScript());
    script.markers[0].content.bgMediaId = "bg-vid";
    script.markers[0].content.galleryMediaIds = ["img-a", "img-b"];
    script.markers[0].content.mediaId = "img-a";
    script.markers[0].content.sceneEffect = "vignette-heavy";

    engine.rebuild(script);
    assert.equal(engine.sceneInstances.length, script.markers.length);

    const asyncCb = vi.fn();
    engine.setAsyncFrameReadyHandler(asyncCb);

    // Render frame while playing & not exporting
    const st0 = engine.renderFrame(script, 0.2, ACTIVE_AUDIO, false, true);
    assert.ok(st0);
    assert.equal(mockRenderer.render.mock.calls.length, 1);

    // Render second gallery slot while paused (triggers seek listener if currentTime differs)
    engine.renderFrame(script, 1.8, ACTIVE_AUDIO, false, false);

    // Trigger portal blur & flash overlay while exporting at portal transition
    const portalTime = script.markers[2].startTime;
    engine.renderFrame(script, portalTime, ACTIVE_AUDIO, true, false);

    // Live script update (same marker count, changed accentColor triggers new particleBank)
    const liveScript = structuredClone(script);
    liveScript.aspectRatio = "16:9";
    liveScript.markers[0].content.accentColor = "#10B981";
    engine.updateScriptLive(liveScript);
    assert.equal(mockRenderer.resize.mock.calls.at(-1)?.[0], 1920);
    assert.equal(mockRenderer.resize.mock.calls.at(-1)?.[1], 1080);

    // Frameless PNG gallery cycling inside StageEngine
    const framelessScript = structuredClone(script);
    framelessScript.markers[0].content.mediaFrameless = true;
    engine.rebuild(framelessScript);
    assert.equal(engine.sceneInstances[0].mediaCard, null);
    engine.renderFrame(framelessScript, 0.2, ACTIVE_AUDIO, false, false);
    engine.renderFrame(framelessScript, 1.8, ACTIVE_AUDIO, false, false);
    assert.equal(engine.sceneInstances[0].activeGalleryId, "img-b");

    // Marker count change triggers full rebuild inside updateScriptLive
    const shorterScript = { ...liveScript, markers: liveScript.markers.slice(0, 2) };
    engine.updateScriptLive(shorterScript);
    assert.equal(engine.sceneInstances.length, 2);

    engine.dispose();
    assert.equal(engine.app, null);
    assert.equal(engine.sceneInstances.length, 0);
  });
});
