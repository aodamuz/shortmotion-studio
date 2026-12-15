import { test } from "vitest";
import assert from "node:assert/strict";
import {
  createDefaultProjectScript,
  validateAndNormalizeProjectScript,
} from "@studio/core/presets";
import {
  computeSceneElementPositions,
  requiresEngineRebuild,
} from "./scene-builder";

test("requiresEngineRebuild allows live updates without rebuild and detects structural changes", () => {
  const prev = validateAndNormalizeProjectScript(createDefaultProjectScript());
  assert.equal(requiresEngineRebuild(null, prev), true);
  assert.equal(requiresEngineRebuild(prev, prev), false);

  // Live shader, particle, transform, offset, audio, and bgMedia opacity updates stay instant
  const liveScript = structuredClone(prev);
  liveScript.audioReactivity = 1.65;
  liveScript.markers[0].label = "Renamed Scene";
  liveScript.markers[0].content.bgWorld = "neon-equalizer";
  liveScript.markers[0].content.bgSpeed = 2.4;
  liveScript.markers[0].content.bgColor = "#121826";
  liveScript.markers[0].content.secondaryColor = "#F43F5E"; // scene 0 has no media
  liveScript.markers[0].content.sceneEffect = "hud-brackets";
  liveScript.markers[0].content.sceneEffectIntensity = 1.8;
  liveScript.markers[0].content.particleStyle = "sparks";
  liveScript.markers[0].content.particleDensity = 1.5;
  liveScript.markers[0].content.headlineScale = 1.3;
  liveScript.markers[0].content.mediaScale = 1.25;
  liveScript.markers[0].content.headlineOffsetY = -60;
  liveScript.markers[0].content.sublineOffsetY = 40;
  liveScript.markers[0].content.mediaOffsetY = 20;
  liveScript.markers[0].content.bgRotation = 90;
  liveScript.markers[0].content.bgMediaOpacity = 0.4;
  liveScript.markers[0].content.audioReactivity = 0.8;
  assert.equal(requiresEngineRebuild(prev, liveScript), false);

  // Secondary color changes on media-bearing scenes rebuild halo ring
  const mediaSecondaryChanged = structuredClone(prev);
  mediaSecondaryChanged.markers[1].content.secondaryColor = "#10B981";
  assert.equal(requiresEngineRebuild(prev, mediaSecondaryChanged), true);

  // Structural edits require rebuild
  const headlineChanged = structuredClone(prev);
  headlineChanged.markers[0].content.headline = "NEW|TEXT";
  assert.equal(requiresEngineRebuild(prev, headlineChanged), true);

  const ratioChanged = structuredClone(prev);
  ratioChanged.aspectRatio = "16:9";
  assert.equal(requiresEngineRebuild(prev, ratioChanged), true);
});

test("computeSceneElementPositions computes distinct 9:16 vs 16:9 coordinates and applies Y offsets", () => {
  const script = validateAndNormalizeProjectScript(createDefaultProjectScript());
  const showcase = script.markers[1];
  showcase.content.headlineOffsetY = 50;
  showcase.content.sublineOffsetY = -20;
  showcase.content.mediaOffsetY = 30;

  const vertical = computeSceneElementPositions(showcase, 1080, 1920, true);
  assert.equal(vertical.headlineX, 540);
  assert.equal(vertical.headlineY, 340);
  assert.equal(vertical.mediaX, 540);
  assert.equal(vertical.mediaY, 985);
  assert.equal(vertical.sublineY, 1460);

  const wide = computeSceneElementPositions(showcase, 1920, 1080, true);
  assert.ok(wide.headlineX < 960);
  assert.ok(wide.mediaX > 960);
  assert.equal(wide.mediaY, 570);
  assert.equal(wide.headlineY, 470);
});
