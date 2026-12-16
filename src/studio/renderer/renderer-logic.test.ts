import test from "node:test";
import assert from "node:assert/strict";
import {
  createBlankProjectScript,
  createDemoProjectScript,
  validateAndNormalizeProjectScript,
} from "@studio/core/presets";
import { requiresEngineRebuild } from "./scene-builder";
import {
  evaluateLayerAnimationState,
  evaluateSceneTransitionState,
} from "./timeline-builder";

test("requiresEngineRebuild keeps transform, shader, animation, and audio edits live without rebuild", () => {
  const prev = validateAndNormalizeProjectScript(createDemoProjectScript());
  assert.equal(requiresEngineRebuild(null, prev), true);
  assert.equal(requiresEngineRebuild(prev, prev), false);

  const liveScript = structuredClone(prev);
  liveScript.audioReactivity = 1.65;
  liveScript.markers[0].label = "Renombrada";
  liveScript.markers[0].trackIndex = 1;
  liveScript.markers[0].layerOrder = ["background", "text", "image", "video", "procedural"];
  liveScript.markers[0].layers.background.mode = "gradient";
  liveScript.markers[0].layers.background.world = "neon-equalizer";
  liveScript.markers[0].layers.background.speed = 2.4;
  liveScript.markers[0].layers.background.color = "#121826";
  liveScript.markers[0].layers.background.rotation = 90;
  liveScript.markers[0].layers.text.x = 120;
  liveScript.markers[0].layers.text.y = -60;
  liveScript.markers[0].layers.text.scale = 1.3;
  liveScript.markers[0].layers.text.animation = "float";
  liveScript.markers[0].layers.image.x = -80;
  liveScript.markers[0].layers.image.y = 45;
  liveScript.markers[0].layers.image.animation = "pulse";
  liveScript.markers[0].layers.procedural.x = 50;
  liveScript.markers[0].layers.procedural.opacity = 0.7;
  liveScript.markers[0].sceneEffect = "hud-brackets";
  liveScript.markers[0].particleStyle = "sparks";
  liveScript.markers[0].audioReaction.enabled = false;
  liveScript.audioTracks[0].volume = 0.5;
  assert.equal(requiresEngineRebuild(prev, liveScript), false);

  // Structural edits (headline text, image asset, video asset, procedural none<->active, ratio) require rebuild
  const headlineChanged = structuredClone(prev);
  headlineChanged.markers[0].layers.text.headline = "NEW|TEXT";
  assert.equal(requiresEngineRebuild(prev, headlineChanged), true);

  const imgChanged = structuredClone(prev);
  imgChanged.markers[0].layers.image.mediaId = "images-hoodie-arena-studio";
  assert.equal(requiresEngineRebuild(prev, imgChanged), true);

  const procToggled = structuredClone(prev);
  procToggled.markers[0].layers.procedural.preset = "none";
  assert.equal(requiresEngineRebuild(prev, procToggled), true);

  const ratioChanged = structuredClone(prev);
  ratioChanged.aspectRatio = "16:9";
  assert.equal(requiresEngineRebuild(prev, ratioChanged), true);
});

test("evaluateLayerAnimationState computes deterministic motion per preset", () => {
  const noneAnim = evaluateLayerAnimationState("none", 0.5, 4.0);
  assert.equal(noneAnim.dx, 0);
  assert.equal(noneAnim.dy, 0);
  assert.equal(noneAnim.alpha, 1);

  const fadeStart = evaluateLayerAnimationState("fade-in", 0, 4.0);
  const fadeEnd = evaluateLayerAnimationState("fade-in", 1.0, 4.0);
  assert.equal(fadeStart.alpha, 0);
  assert.equal(fadeEnd.alpha, 1);

  const spin = evaluateLayerAnimationState("spin", 1.0, 4.0, 2.0, 1.0);
  assert.ok(spin.rotation > 1.0);

  const floatState = evaluateLayerAnimationState("float", 0.5, 4.0, 1.0, 1.0);
  assert.notEqual(floatState.dy, 0);
});

test("evaluateSceneTransitionState applies auto-fade overlap alpha cleanly", () => {
  const blank = createBlankProjectScript();
  const s = blank.markers[0];

  const halfFaded = evaluateSceneTransitionState(
    "auto-fade",
    1.0,
    s.duration,
    0.45,
    1080,
    1920,
    false
  );
  assert.equal(halfFaded.alpha, 0.45);
  assert.equal(halfFaded.dx, 0);

  const whipStart = evaluateSceneTransitionState(
    "whip-slide",
    0.05,
    s.duration,
    1,
    1080,
    1920,
    false
  );
  assert.ok(whipStart.dx > 0);
});
