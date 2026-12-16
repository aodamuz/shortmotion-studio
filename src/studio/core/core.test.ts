import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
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
import {
  clamp,
  clampFinite,
  computeRotatedCoverScale,
  formatTimecode,
  getStageDimensions,
  hexToInt,
  isColorBright,
  normalizeAngleDeg,
  normalizeAspectRatio,
} from "./math";
import { BG_WORLD_OPTIONS, VALID_BG_WORLD_SET } from "./options";
import {
  createParticleSeedBank,
  evaluateCameraShakeAtTime,
  evaluateParticlesAtTime,
} from "./particles";
import {
  APPAREL_MEDIA_MANIFEST,
  createBlankProjectScript,
  createBlankSceneMarker,
  createDemoProjectScript,
  resolveBgWorld,
  validateAndNormalizeProjectScript,
} from "./presets";
import {
  applySceneAudioReaction,
  computeAudioClipGain,
  computeSnappedClipBounds,
  evaluateActiveScenesAtTime,
  mixAudioEnvelopesAtTime,
  resolveMagneticSnap,
  resolveVideoPlaybackState,
} from "./timeline-math";

test("math utilities handle clamping, finite clamping, colors, rotation cover, and timecode", () => {
  assert.equal(clamp(-5, 0, 10), 0);
  assert.equal(clamp(15, 0, 10), 10);
  assert.equal(clampFinite(undefined, 0, 10, 4), 4);
  assert.equal(clampFinite(Number.NaN, 0, 10, 4), 4);
  assert.equal(clampFinite(99, 0, 10, 4), 10);
  assert.equal(clampFinite(-2, 0, 10, 4), 0);
  assert.equal(clampFinite(7, 0, 10, 4), 7);
  assert.equal(hexToInt("#fff"), 0xffffff);
  assert.equal(hexToInt("#000000"), 0x000000);
  assert.equal(isColorBright("#FFFFFF"), true);
  assert.equal(isColorBright("#09060E"), false);
  assert.equal(formatTimecode(65.234), "01:05.234");

  assert.equal(normalizeAngleDeg(0, 5), 0);
  assert.equal(normalizeAngleDeg(12, 5), 10);
  assert.equal(normalizeAngleDeg(13, 5), 15);
  assert.equal(normalizeAngleDeg(-22, 5), -20);
  assert.equal(normalizeAngleDeg(-410, 5), -360);
  assert.equal(normalizeAngleDeg(410, 5), 360);

  const scale0 = computeRotatedCoverScale(1080, 1920, 1080, 1920, 0);
  const scale90 = computeRotatedCoverScale(1080, 1920, 1080, 1920, 90);
  const scale45 = computeRotatedCoverScale(1080, 1920, 1080, 1920, 45);
  assert.ok(Math.abs(scale0 - 1) < 1e-6);
  assert.ok(Math.abs(scale90 - 1920 / 1080) < 1e-6);
  assert.ok(scale45 > scale90);
});

test("options catalog matches valid background worlds and bundled media files exist", () => {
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
      `Missing manifest file: ${diskPath}`
    );
  }
});

test("blank project starts empty and demo project includes layered scenes and audio track", () => {
  const blank = createBlankProjectScript();
  assert.equal(blank.version, 2);
  assert.equal(blank.markers.length, 1);
  assert.equal(blank.audioTracks.length, 0);
  assert.equal(blank.markers[0].layers.background.mode, "none");
  assert.equal(blank.markers[0].layers.text.headline, "");
  assert.equal(blank.markers[0].layers.video.mediaId, "");
  assert.equal(blank.markers[0].layers.image.mediaId, "");
  assert.equal(blank.markers[0].layers.procedural.preset, "none");

  const demo = validateAndNormalizeProjectScript(createDemoProjectScript());
  assert.equal(demo.version, 2);
  assert.equal(demo.markers.length, 10);
  assert.equal(demo.audioTracks.length, 3);
  assert.equal(demo.audioTracks[0].assetId, "audio-promo");
  assert.equal(demo.audioTracks[0].fadeIn, 0);
  assert.equal(demo.audioTracks[0].fadeOut, 0);
  assert.ok(demo.markers.some((m) => m.trackIndex === 1));
  assert.ok(demo.markers.some((m) => m.layers.background.mode === "none"));
  assert.ok(demo.markers.some((m) => m.audioReaction.enabled === false));
});

test("resolveMagneticSnap snaps inside threshold and allows free breakaway beyond threshold", () => {
  const candidates = [0, 3.2, 6.4, 9.4];

  const snapped = resolveMagneticSnap(3.11, candidates, 0.18, 0, 20);
  assert.equal(snapped.didSnap, true);
  assert.equal(snapped.snappedTime, 3.2);
  assert.equal(snapped.snapLineTime, 3.2);

  const breakaway = resolveMagneticSnap(3.45, candidates, 0.18, 0, 20);
  assert.equal(breakaway.didSnap, false);
  assert.equal(breakaway.snappedTime, 3.45);
  assert.equal(breakaway.snapLineTime, null);

  const disabled = resolveMagneticSnap(3.19, candidates, 0, 0, 20);
  assert.equal(disabled.didSnap, false);
  assert.equal(disabled.snappedTime, 3.19);

  const movedBounds = computeSnappedClipBounds({
    origStartTime: 0,
    origDuration: 2,
    rawStartTime: 3.1,
    rawDuration: 2,
    candidates,
    snapEnabled: true,
    snapMode: "move",
    thresholdSec: 0.22,
  });
  assert.equal(movedBounds.startTime, 3.2);
  assert.equal(movedBounds.duration, 2);
  assert.equal(movedBounds.snapGuideTime, 3.2);

  const resizedLeft = computeSnappedClipBounds({
    origStartTime: 4,
    origDuration: 2.4,
    rawStartTime: 3.12,
    rawDuration: 3.28,
    candidates,
    snapEnabled: true,
    snapMode: "resize-left",
    thresholdSec: 0.22,
  });
  assert.equal(resizedLeft.startTime, 3.2);
  assert.equal(resizedLeft.duration, 3.2);
  assert.equal(resizedLeft.snapGuideTime, 3.2);
});

test("resolveVideoPlaybackState plays normally without loop until duration exceeds natural duration", () => {
  // Normal: 4s video in 3.5s scene -> no loop
  const normal = resolveVideoPlaybackState(2.2, 3.5, 4.0);
  assert.equal(normal.isLooping, false);
  assert.equal(normal.loopCount, 0);
  assert.equal(normal.mediaTime, 2.2);

  // Exact match: 4s video in 4s scene -> still no loop
  const exact = resolveVideoPlaybackState(3.9, 4.0, 4.0);
  assert.equal(exact.isLooping, false);
  assert.equal(exact.loopCount, 0);

  // Stretched: 2s video in 5s scene -> loops up to scene end (dt=4.5s => loop 2, 0.5s)
  const stretched = resolveVideoPlaybackState(4.5, 5.0, 2.0);
  assert.equal(stretched.isLooping, true);
  assert.equal(stretched.loopCount, 2);
  assert.ok(Math.abs(stretched.mediaTime - 0.5) < 1e-6);

  // Clamped at scene end
  const pastEnd = resolveVideoPlaybackState(7.0, 5.0, 2.0);
  assert.equal(pastEnd.isLooping, true);
  assert.ok(Math.abs(pastEnd.mediaTime - 1.0) < 1e-6);
});

test("evaluateActiveScenesAtTime enforces top-down channel priority and automatic overlap fade", () => {
  const sBottom = createBlankSceneMarker("s-bottom", "Canal 1 (Fondo)", 0, 5, 1);
  sBottom.layers.background.mode = "solid";

  const sTop = createBlankSceneMarker("s-top", "Canal 0 (Arriba)", 0, 5, 0);
  sTop.layers.background.mode = "none";

  const stacked = evaluateActiveScenesAtTime([sBottom, sTop], 2.0);
  assert.ok(stacked);
  assert.equal(stacked.activeEntries.length, 2);
  // Bottom channel drawn first (index 0), top channel (trackIndex=0) drawn last/on top
  assert.equal(stacked.activeEntries[0].marker.id, "s-bottom");
  assert.equal(stacked.activeEntries[1].marker.id, "s-top");
  assert.equal(stacked.marker.id, "s-top");

  // Same-channel overlap triggers automatic fade-in/fade-out when transition is auto-fade or none
  const a = createBlankSceneMarker("a", "Escena A", 0, 4, 0);
  a.layers.background.mode = "solid";
  const b = createBlankSceneMarker("b", "Escena B", 3, 4, 0);
  b.transition = "none";
  b.layers.background.mode = "solid";

  const midOverlap = evaluateActiveScenesAtTime([a, b], 3.5);
  assert.ok(midOverlap);
  assert.equal(midOverlap.activeEntries.length, 2);
  const entryA = midOverlap.activeEntries.find((e) => e.marker.id === "a")!;
  const entryB = midOverlap.activeEntries.find((e) => e.marker.id === "b")!;
  assert.ok(Math.abs(entryA.overlapAlpha - 0.5) < 1e-6);
  assert.ok(Math.abs(entryB.overlapAlpha - 0.5) < 1e-6);
});

test("audio clip gain, multi-track envelope mixing, and per-scene audio reactivity work accurately", () => {
  const pcm = generateDemoBeatPCM(2, 22050);
  const bank = analyzePCMToEnvelopeBank(pcm.samples, pcm.sampleRate, pcm.duration);
  assert.equal(bank.spectrum instanceof Float32Array, true);
  assert.equal(bank.spectrum.length, bank.totalFrames * 24);
  const wav = encodeMonoWavBuffer(pcm.samples.subarray(0, 100), pcm.sampleRate);
  assert.equal(wav.byteLength, 44 + 200);

  const clipNoFade = {
    id: "a1",
    label: "Base",
    assetId: "demo-beat",
    startTime: 1.0,
    duration: 4.0,
    trackIndex: 0,
    volume: 0.8,
    fadeIn: 0,
    fadeOut: 0,
  };
  assert.equal(computeAudioClipGain(clipNoFade, 0.5), 0);
  assert.equal(computeAudioClipGain(clipNoFade, 1.001), 0.8);
  assert.equal(computeAudioClipGain({ ...clipNoFade, muted: true }, 2.0), 0);

  const clipWithFade = {
    ...clipNoFade,
    id: "a2",
    startTime: 0,
    duration: 4.0,
    volume: 1.0,
    fadeIn: 1.0,
    fadeOut: 1.0,
  };
  assert.ok(Math.abs(computeAudioClipGain(clipWithFade, 0.5) - 0.5) < 1e-6);
  assert.ok(Math.abs(computeAudioClipGain(clipWithFade, 2.0) - 1.0) < 1e-6);
  assert.ok(Math.abs(computeAudioClipGain(clipWithFade, 3.5) - 0.5) < 1e-6);

  const banks = new Map([[ "demo-beat", bank ]]);
  const mixed = mixAudioEnvelopesAtTime([clipNoFade, clipWithFade], banks, 1.5);
  assert.equal(mixed.active, true);
  assert.equal(mixed.bins.length, 24);

  const sceneDisabled = createBlankSceneMarker("s1", "Muted React", 0, 4, 0);
  sceneDisabled.audioReaction.enabled = false;
  const mutedSample = applySceneAudioReaction(mixed, sceneDisabled, 1.0);
  assert.equal(mutedSample.reactivity, 0);
  assert.equal(mutedSample.bass, 0);

  const sceneBassBoost = createBlankSceneMarker("s2", "Bass React", 0, 4, 0);
  sceneBassBoost.audioReaction.enabled = true;
  sceneBassBoost.audioReaction.sensitivity = 2.0;
  sceneBassBoost.audioReaction.band = "bass";
  const boosted = applySceneAudioReaction(mixed, sceneBassBoost, 1.0);
  assert.equal(boosted.reactivity, 2.0);
  assert.ok(boosted.bass >= mixed.bass);
});

test("legacy v1 project JSON migrates cleanly into v2 layered scenes and audioTracks", () => {
  const legacyJson = {
    title: "Legacy Promo",
    aspectRatio: "9:16",
    duration: 6,
    fps: 30,
    audioAssetId: "audio-studio-beat-128bpm",
    audioReactivity: 1.4,
    markers: [
      {
        id: "m1",
        label: "Hook",
        type: "product-showcase",
        startTime: 0,
        duration: 3,
        transition: "slam-cut",
        camera: "float-orbit",
        content: {
          headline: "HOLA|MUNDO",
          subline: "SUBLINE",
          bgWorld: "cyber-matrix",
          bgColor: "#111827",
          accentColor: "#22C55E",
          secondaryColor: "#38BDF8",
          bgMediaId: "backgrounds-luz",
          bgMediaOpacity: 0.7,
          mediaId: "procedural-core",
          sceneEffect: "scanlines",
          particleStyle: "bokeh",
          bgRotation: 47,
          headlineRotation: 183,
          headlineOffsetY: -120,
          mediaScale: 1.3,
        },
      },
    ],
  };

  const normalized = validateAndNormalizeProjectScript(legacyJson);
  assert.equal(normalized.version, 2);
  assert.equal(normalized.audioTracks.length, 1);
  assert.equal(normalized.audioTracks[0].assetId, "audio-studio-beat-128bpm");
  assert.equal(normalized.audioTracks[0].fadeIn, 0);

  const m0 = normalized.markers[0];
  assert.equal(m0.layers.background.mode, "media");
  assert.equal(m0.layers.background.world, "cyber-matrix");
  assert.equal(m0.layers.background.mediaId, "backgrounds-luz");
  assert.equal(m0.layers.background.opacity, 0.7);
  assert.equal(m0.layers.background.rotation, 47);
  assert.equal(m0.layers.procedural.preset, "aero-core");
  assert.equal(m0.layers.text.headline, "HOLA|MUNDO");
  assert.equal(m0.layers.text.y, -120);
  assert.equal(m0.layers.text.rotation, 183);
  assert.equal(m0.sceneEffect, "scanlines");
  assert.equal(m0.particleStyle, "bokeh");
  assert.equal(m0.audioReaction.sensitivity, 1.4);

  assert.equal(resolveBgWorld({ bgWorld: "solar-flare" }, "kinetic-hook"), "solar-flare");
});

test("particle evaluator reuses pooled slots and respects 16:9 stage bounds", () => {
  const script = createDemoProjectScript();
  const bank = createParticleSeedBank(script.markers, 20, 10, 1920, 1080);

  assert.equal(bank.ambient.length, 20);
  assert.equal(typeof bank.bursts[0].accentColorInt, "number");
  assert.equal(typeof bank.bursts[0].particles[0].cosA, "number");

  const frameA = evaluateParticlesAtTime(bank, 0.2, undefined, 1920, 1080);
  const firstAmbientRef = frameA.ambient[0];
  const firstBurstRef = frameA.bursts[0];
  assert.ok(frameA.ambient.every((p) => p.x >= -20 && p.x <= 1940));
  assert.ok(frameA.ambient.every((p) => p.y >= -20 && p.y <= 1100));

  const frameB = evaluateParticlesAtTime(bank, 0.4, frameA, 1920, 1080);
  assert.equal(frameB.ambient[0], firstAmbientRef);
  assert.equal(frameB.bursts[0], firstBurstRef);

  const zeroShake = evaluateCameraShakeAtTime(1.0, 0);
  assert.equal(zeroShake.dx, 0);
  assert.equal(zeroShake.dy, 0);
});

test("aspect ratio, asset catalog, and portable JSON helpers sanitize paths without blob URLs", () => {
  assert.equal(normalizeAspectRatio(undefined), "9:16");
  assert.equal(normalizeAspectRatio("16:9"), "16:9");

  const wide = getStageDimensions("16:9");
  assert.equal(wide.width, 1920);
  assert.equal(wide.height, 1080);
  assert.equal(wide.fileTag, "16x9");

  assert.equal(inferAssetKindFromExtension("hero.jpg"), "image");
  assert.equal(inferAssetKindFromExtension("loop.mp4"), "video");
  assert.equal(inferAssetKindFromExtension("track.wav"), "audio");
  assert.equal(normalizeAssetCategory("backgrounds", "image"), "backgrounds");
  assert.equal(
    formatAssetDisplayName("estudio-luces_16x9.jpg"),
    "Estudio Luces 16x9"
  );
  assert.equal(
    buildBundledAssetId("backgrounds", "estudio-luces-16x9.jpg"),
    "backgrounds-estudio-luces-16x9"
  );
  assert.equal(matchesAssetCategoryFilter("backgrounds", "all"), true);
  assert.equal(matchesAssetCategoryFilter("images", "backgrounds"), false);
  assert.equal(
    sanitizeUploadFileName("C:\\tmp\\Mi Foto Final (2).PNG"),
    "mi-foto-final-2.png"
  );

  const base = createBlankProjectScript();
  base.markers[0].layers.image.mediaId = "images-camiseta-roja";
  base.markers[0].layers.background.mediaId = "backgrounds-estudio-luces";
  base.markers[0].layers.video.mediaId = "videos-clip-loop";
  base.audioTracks = [
    {
      id: "audio-1",
      label: "Pista 1",
      assetId: "audio-studio-beat-128bpm",
      assetPath: "blob:http://localhost:3000/temp-audio",
      startTime: 0,
      duration: 4,
      trackIndex: 0,
      volume: 1,
      fadeIn: 0,
      fadeOut: 0,
    },
  ];
  base.assetPaths = {
    "temp-img": "blob:http://localhost:3000/temp-img",
  };

  const refs = collectReferencedAssetIds(base);
  assert.ok(refs.includes("audio-studio-beat-128bpm"));
  assert.ok(refs.includes("images-camiseta-roja"));
  assert.ok(refs.includes("backgrounds-estudio-luces"));
  assert.ok(refs.includes("videos-clip-loop"));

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
  assert.equal(
    portable.audioTracks[0].assetPath,
    "/assets/audio/studio-beat-128bpm.wav"
  );
  assert.equal(
    portable.assetPaths?.["images-camiseta-roja"],
    "/assets/images/camiseta-roja.jpg"
  );
  assert.equal(portable.assetPaths?.["temp-img"], undefined);
  assert.equal(JSON.stringify(portable).includes("blob:"), false);
});
