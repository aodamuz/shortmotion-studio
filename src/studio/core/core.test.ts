import test from "node:test";
import assert from "node:assert/strict";
import {
  analyzePCMToEnvelopeBank,
  evaluateAudioAtTime,
  generateDemoBeatPCM,
  encodeMonoWavBuffer,
} from "./audio-analysis";
import {
  buildBundledAssetId,
  collectReferencedAssetIds,
  formatAssetDisplayName,
  inferAssetKindFromExtension,
  matchesAssetCategoryFilter,
  normalizeAssetCategory,
  sanitizeScriptForPortableJson,
  sanitizeUploadFileName,
} from "./assets-catalog";
import fs from "node:fs";
import path from "node:path";
import {
  clamp,
  clampFinite,
  computeActiveSceneState,
  computeRotatedCoverScale,
  formatTimecode,
  getStageDimensions,
  hexToInt,
  isColorBright,
  normalizeAngleDeg,
  normalizeAspectRatio,
  resolveGallerySlotIndex,
} from "./math";
import { BG_WORLD_OPTIONS, VALID_BG_WORLD_SET } from "./options";
import {
  createParticleSeedBank,
  evaluateCameraShakeAtTime,
  evaluateParticlesAtTime,
} from "./particles";
import {
  APPAREL_MEDIA_MANIFEST,
  createDefaultProjectScript,
  resolveBgWorld,
  validateAndNormalizeProjectScript,
} from "./presets";

test("math utilities handle clamping, finite clamping, colors, gallery slots, and timecode accurately", () => {
  assert.equal(clamp(-5, 0, 10), 0);
  assert.equal(clamp(15, 0, 10), 10);
  assert.equal(clampFinite(undefined, 0, 10, 4), 4);
  assert.equal(clampFinite(Number.NaN, 0, 10, 4), 4);
  assert.equal(clampFinite(99, 0, 10, 4), 10);
  assert.equal(clampFinite(-2, 0, 10, 4), 0);
  assert.equal(clampFinite(7, 0, 10, 4), 7);
  assert.equal(resolveGallerySlotIndex(0, 4, 1), 0);
  assert.equal(resolveGallerySlotIndex(1, 4, 1), 0);
  assert.equal(resolveGallerySlotIndex(3, 3, 0.1), 0);
  assert.equal(resolveGallerySlotIndex(3, 3, 1.5), 1);
  assert.equal(resolveGallerySlotIndex(3, 3, 2.9), 2);
  assert.equal(hexToInt("#fff"), 0xffffff);
  assert.equal(hexToInt("#000000"), 0x000000);
  assert.equal(isColorBright("#FFFFFF"), true);
  assert.equal(isColorBright("#09060E"), false);
  assert.equal(formatTimecode(65.234), "01:05.234");
});

test("options catalog matches valid background worlds and apparel manifest assets exist on disk", () => {
  assert.equal(VALID_BG_WORLD_SET.size, BG_WORLD_OPTIONS.length);
  for (const opt of BG_WORLD_OPTIONS) {
    assert.equal(VALID_BG_WORLD_SET.has(opt.value), true);
  }
  assert.ok(APPAREL_MEDIA_MANIFEST.length > 0);
  for (const item of APPAREL_MEDIA_MANIFEST) {
    const diskPath = path.resolve(process.cwd(), "storage/media", item.file);
    assert.equal(
      fs.existsSync(diskPath),
      true,
      `Missing apparel manifest file: ${diskPath}`
    );
  }
});

test("audio analysis produces flat contiguous spectrum buffer and evaluates smoothly", () => {
  const pcm = generateDemoBeatPCM(2, 22050);
  const bank = analyzePCMToEnvelopeBank(pcm.samples, pcm.sampleRate, pcm.duration);

  assert.equal(bank.spectrum instanceof Float32Array, true);
  assert.equal(bank.spectrum.length, bank.totalFrames * 24);
  assert.equal(bank.peaks.length, 240);
  assert.equal(bank.bassPeaks.length, 240);

  const sample = evaluateAudioAtTime(bank, 0.5);
  assert.equal(sample.active, true);
  assert.equal(sample.bins.length, 24);
  assert.ok(sample.bass >= 0 && sample.bass <= 1);
  assert.ok(sample.rms >= 0 && sample.rms <= 1);

  const wav = encodeMonoWavBuffer(pcm.samples.subarray(0, 100), pcm.sampleRate);
  assert.equal(wav.byteLength, 44 + 200);
});

test("particle evaluator reuses pooled slots and precomputes trig/color ints", () => {
  const script = createDefaultProjectScript();
  const bank = createParticleSeedBank(script.markers, 20, 10);

  assert.equal(bank.ambient.length, 20);
  assert.equal(typeof bank.bursts[0].accentColorInt, "number");
  assert.equal(typeof bank.bursts[0].particles[0].cosA, "number");
  assert.equal(typeof bank.bursts[0].particles[0].sinA, "number");

  const frameA = evaluateParticlesAtTime(bank, 0.2);
  const firstAmbientRef = frameA.ambient[0];
  const firstBurstRef = frameA.bursts[0];
  assert.ok(frameA.bursts.length > 0);

  const frameB = evaluateParticlesAtTime(bank, 0.4, frameA);
  assert.equal(frameB.ambient[0], firstAmbientRef);
  assert.equal(frameB.bursts[0], firstBurstRef);

  const zeroShake = evaluateCameraShakeAtTime(1.0, 0);
  assert.equal(zeroShake.dx, 0);
  assert.equal(zeroShake.dy, 0);
  assert.equal(zeroShake.drot, 0);
});

test("preset validation sorts markers and computes active scene state", () => {
  const script = validateAndNormalizeProjectScript(createDefaultProjectScript());
  const state = computeActiveSceneState(script.markers, 3.0);
  assert.ok(state);
  assert.equal(state.index, 1);
  assert.equal(state.marker.id, "scene-showcase");
});

test("preset validation preserves new bg worlds, sceneEffect, and clamps bgMediaOpacity", () => {
  const base = createDefaultProjectScript();
  base.markers[0].content.bgWorld = "cyber-matrix";
  base.markers[0].content.bgMediaId = "hero-bg-video";
  base.markers[0].content.bgMediaOpacity = 1.8;
  base.markers[0].content.sceneEffect = "scanlines";
  base.markers[1].content.bgWorld = "starfield-warp";
  base.markers[1].content.bgMediaOpacity = -0.5;

  const normalized = validateAndNormalizeProjectScript(base);
  assert.equal(normalized.markers[0].content.bgWorld, "cyber-matrix");
  assert.equal(normalized.markers[0].content.bgMediaId, "hero-bg-video");
  assert.equal(normalized.markers[0].content.bgMediaOpacity, 1);
  assert.equal(normalized.markers[0].content.sceneEffect, "scanlines");
  assert.equal(normalized.markers[1].content.bgWorld, "starfield-warp");
  assert.equal(normalized.markers[1].content.bgMediaOpacity, 0);

  assert.equal(resolveBgWorld({ bgWorld: "solar-flare" }, "kinetic-hook"), "solar-flare");
  assert.equal(resolveBgWorld({ bgWorld: "neon-equalizer" }, "kinetic-hook"), "neon-equalizer");
});

test("rotation helpers snap to 5-degree steps and compute cover scale without blank corners", () => {
  assert.equal(normalizeAngleDeg(0, 5), 0);
  assert.equal(normalizeAngleDeg(12, 5), 10);
  assert.equal(normalizeAngleDeg(13, 5), 15);
  assert.equal(normalizeAngleDeg(-20, 5), 0);
  assert.equal(normalizeAngleDeg(410, 5), 360);

  const scale0 = computeRotatedCoverScale(1080, 1920, 1080, 1920, 0);
  const scale90 = computeRotatedCoverScale(1080, 1920, 1080, 1920, 90);
  const scale45 = computeRotatedCoverScale(1080, 1920, 1080, 1920, 45);
  assert.ok(Math.abs(scale0 - 1) < 1e-6);
  assert.ok(Math.abs(scale90 - 1920 / 1080) < 1e-6);
  assert.ok(scale45 > scale90);

  const base = createDefaultProjectScript();
  base.markers[0].content.bgRotation = 47;
  base.markers[0].content.headlineRotation = 183;
  base.markers[0].content.sublineRotation = 272;
  base.markers[0].content.mediaRotation = 359;
  const normalized = validateAndNormalizeProjectScript(base);
  assert.equal(normalized.markers[0].content.bgRotation, 45);
  assert.equal(normalized.markers[0].content.headlineRotation, 185);
  assert.equal(normalized.markers[0].content.sublineRotation, 270);
  assert.equal(normalized.markers[0].content.mediaRotation, 360);
});

test("aspect ratio helpers return exact 9:16 and 16:9 dimensions and preserve field", () => {
  assert.equal(normalizeAspectRatio(undefined), "9:16");
  assert.equal(normalizeAspectRatio("invalid"), "9:16");
  assert.equal(normalizeAspectRatio("16:9"), "16:9");

  const vertical = getStageDimensions("9:16");
  assert.equal(vertical.width, 1080);
  assert.equal(vertical.height, 1920);
  assert.equal(vertical.cx, 540);
  assert.equal(vertical.cy, 960);
  assert.equal(vertical.fileTag, "9x16");

  const wide = getStageDimensions("16:9");
  assert.equal(wide.width, 1920);
  assert.equal(wide.height, 1080);
  assert.equal(wide.cx, 960);
  assert.equal(wide.cy, 540);
  assert.equal(wide.fileTag, "16x9");

  const base = createDefaultProjectScript();
  base.aspectRatio = "16:9";
  const normalized = validateAndNormalizeProjectScript(base);
  assert.equal(normalized.aspectRatio, "16:9");
});

test("asset catalog helpers classify extensions, normalize folders, and filter categories", () => {
  assert.equal(inferAssetKindFromExtension("hero.jpg"), "image");
  assert.equal(inferAssetKindFromExtension("loop.mp4"), "video");
  assert.equal(inferAssetKindFromExtension("track.wav"), "audio");
  assert.equal(inferAssetKindFromExtension("notes.txt"), null);

  assert.equal(normalizeAssetCategory("backgrounds", "image"), "backgrounds");
  assert.equal(normalizeAssetCategory("bg", "image"), "backgrounds");
  assert.equal(normalizeAssetCategory("videos", "video"), "videos");
  assert.equal(normalizeAssetCategory("music", "audio"), "audio");
  assert.equal(normalizeAssetCategory("custom", "video"), "videos");
  assert.equal(normalizeAssetCategory("custom", "image"), "images");

  assert.equal(
    formatAssetDisplayName("estudio-luces_16x9.jpg"),
    "Estudio Luces 16x9"
  );
  assert.equal(
    buildBundledAssetId("backgrounds", "estudio-luces-16x9.jpg"),
    "backgrounds-estudio-luces-16x9"
  );

  assert.equal(matchesAssetCategoryFilter("backgrounds", "all"), true);
  assert.equal(matchesAssetCategoryFilter("backgrounds", "backgrounds"), true);
  assert.equal(matchesAssetCategoryFilter("images", "backgrounds"), false);
});

test("particle evaluator respects custom 16:9 stage bounds", () => {
  const script = createDefaultProjectScript();
  const bank = createParticleSeedBank(script.markers, 15, 8, 1920, 1080);
  const frame = evaluateParticlesAtTime(bank, 0.25, undefined, 1920, 1080);
  assert.equal(frame.ambient.length, 15);
  assert.ok(frame.ambient.every((p) => p.x >= -20 && p.x <= 1940));
  assert.ok(frame.ambient.every((p) => p.y >= -20 && p.y <= 1100));
});

test("portable JSON helpers sanitize filenames, collect asset IDs, and reject blob URLs", () => {
  assert.equal(
    sanitizeUploadFileName("C:\\tmp\\Mi Foto Final (2).PNG"),
    "mi-foto-final-2.png"
  );
  assert.equal(sanitizeUploadFileName("beat_promo.MP3"), "beat_promo.mp3");

  const base = createDefaultProjectScript();
  base.audioAssetId = "audio-studio-beat-128bpm";
  base.audioPath = "blob:http://localhost:3000/temp-audio";
  base.assetPaths = {
    "temp-img": "blob:http://localhost:3000/temp-img",
  };
  base.markers[0].content.mediaId = "images-camiseta-roja";
  base.markers[0].content.bgMediaId = "backgrounds-estudio-luces";
  base.markers[0].content.galleryMediaIds = [
    "images-camiseta-roja",
    "images-hoodie-arena",
  ];

  const refs = collectReferencedAssetIds(base);
  assert.ok(refs.includes("audio-studio-beat-128bpm"));
  assert.ok(refs.includes("images-camiseta-roja"));
  assert.ok(refs.includes("backgrounds-estudio-luces"));
  assert.ok(refs.includes("images-hoodie-arena"));

  const assetsMap = new Map([
    [
      "audio-studio-beat-128bpm",
      {
        id: "audio-studio-beat-128bpm",
        category: "audio" as const,
        kind: "audio" as const,
        fileName: "studio-beat-128bpm.wav",
        name: "Studio Beat",
        url: "/assets/audio/studio-beat-128bpm.wav",
        relativePath: "assets/audio/studio-beat-128bpm.wav",
      },
    ],
    [
      "images-camiseta-roja",
      {
        id: "images-camiseta-roja",
        category: "images" as const,
        kind: "image" as const,
        fileName: "camiseta-roja.jpg",
        name: "Camiseta Roja",
        url: "blob:http://localhost:3000/should-never-appear",
        relativePath: "assets/images/camiseta-roja.jpg",
      },
    ],
  ]);

  const portable = sanitizeScriptForPortableJson(base, assetsMap);
  assert.equal(portable.audioPath, "/assets/audio/studio-beat-128bpm.wav");
  assert.equal(
    portable.assetPaths?.["images-camiseta-roja"],
    "/assets/images/camiseta-roja.jpg"
  );
  assert.equal(portable.assetPaths?.["temp-img"], undefined);
  assert.equal(JSON.stringify(portable).includes("blob:"), false);

  const normalized = validateAndNormalizeProjectScript(base);
  assert.equal(normalized.audioPath, undefined);
  assert.equal(normalized.assetPaths, undefined);
});

test("expanded effects and per-scene flexibility fields normalize and clamp correctly", () => {
  const base = createDefaultProjectScript();
  base.markers[0].content.bgWorld = "retro-sunset";
  base.markers[0].content.bgSpeed = 9.0;
  base.markers[0].content.highlightStyle = "solid";
  base.markers[0].content.sceneEffect = "hud-brackets";
  base.markers[0].content.sceneEffectIntensity = 3.5;
  base.markers[0].content.particleStyle = "bokeh";
  base.markers[0].content.particleDensity = -1.0;
  base.markers[0].content.audioReactivity = 1.6;
  base.markers[0].content.headlineScale = 2.4;
  base.markers[0].content.mediaScale = 0.2;
  base.markers[0].content.headlineOffsetY = -999;
  base.markers[0].content.sublineOffsetY = 999;
  base.markers[0].content.mediaOffsetY = 120;

  base.markers[1].content.bgWorld = "vortex-spiral";
  base.markers[2].content.bgWorld = "plasma-waves";
  base.markers[3].content.bgWorld = "glitch-grid";

  const normalized = validateAndNormalizeProjectScript(base);
  const c0 = normalized.markers[0].content;
  assert.equal(c0.bgWorld, "retro-sunset");
  assert.equal(c0.bgSpeed, 3.0);
  assert.equal(c0.highlightStyle, "solid");
  assert.equal(c0.sceneEffect, "hud-brackets");
  assert.equal(c0.sceneEffectIntensity, 2.0);
  assert.equal(c0.particleStyle, "bokeh");
  assert.equal(c0.particleDensity, 0);
  assert.equal(c0.audioReactivity, 1.6);
  assert.equal(c0.headlineScale, 1.8);
  assert.equal(c0.mediaScale, 0.5);
  assert.equal(c0.headlineOffsetY, -400);
  assert.equal(c0.sublineOffsetY, 400);
  assert.equal(c0.mediaOffsetY, 120);

  assert.equal(resolveBgWorld({ bgWorld: "vortex-spiral" }, "kinetic-hook"), "vortex-spiral");
  assert.equal(resolveBgWorld({ bgWorld: "plasma-waves" }, "kinetic-hook"), "plasma-waves");
  assert.equal(resolveBgWorld({ bgWorld: "glitch-grid" }, "kinetic-hook"), "glitch-grid");
});



