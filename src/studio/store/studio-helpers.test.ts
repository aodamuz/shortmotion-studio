import test from "node:test";
import assert from "node:assert/strict";
import {
  createDefaultProjectScript,
  validateAndNormalizeProjectScript,
} from "@studio/core/presets";
import {
  addMarkerToScript,
  formatActiveSceneLabel,
  formatTimecodeRange,
  removeMarkerFromScript,
  updateMarkerInScript,
} from "./studio-helpers";

test("updateMarkerInScript immutably updates marker fields, colors, and gridMode", () => {
  const initial = validateAndNormalizeProjectScript(createDefaultProjectScript());
  const firstId = initial.markers[0].id;

  const updated = updateMarkerInScript(
    initial,
    firstId,
    {
      label: "Hero Intro",
      type: "portal-climax",
      content: {
        bgColor: "#FFFFFF",
        accentColor: "#22C55E",
        bgWorld: "hyper-tunnel",
        bgRotation: 47,
        mediaId: "img-hero",
      },
    },
    1.5
  );

  assert.notEqual(updated, initial);
  assert.equal(initial.markers[0].label, "Hook Impact");

  const nextMarker = updated.markers.find((m) => m.id === firstId)!;
  assert.equal(nextMarker.label, "Hero Intro");
  assert.equal(nextMarker.markerColor, "#22C55E");
  assert.equal(nextMarker.content.textColor, "#0B1221");
  assert.equal(nextMarker.content.gridMode, "perspective-grid");
  assert.equal(nextMarker.content.bgRotation, 45);
  assert.deepEqual(nextMarker.content.galleryMediaIds, ["img-hero"]);
  assert.equal(updated.audioReactivity, 1.5);
});

test("addMarkerToScript and removeMarkerFromScript manage scenes and guard last marker", () => {
  const initial = validateAndNormalizeProjectScript(createDefaultProjectScript());
  const { script: added, newMarker } = addMarkerToScript(initial, "9999");

  assert.equal(added.markers.length, initial.markers.length + 1);
  assert.equal(newMarker.id, "scene-9999");
  assert.ok(added.duration >= newMarker.startTime + newMarker.duration);

  const removed = removeMarkerFromScript(added, newMarker.id);
  assert.ok(removed);
  assert.equal(removed.script.markers.length, initial.markers.length);

  const single = validateAndNormalizeProjectScript({
    ...initial,
    markers: [initial.markers[0]],
  });
  assert.equal(removeMarkerFromScript(single, single.markers[0].id), null);
});

test("formatting helpers produce expected scene labels and timecodes", () => {
  const initial = validateAndNormalizeProjectScript(createDefaultProjectScript());
  assert.equal(formatActiveSceneLabel(0, initial.markers[0]), "01. Hook Impact");
  assert.equal(formatTimecodeRange(1.25, 12), "00:01.250 / 00:12.000");
});
