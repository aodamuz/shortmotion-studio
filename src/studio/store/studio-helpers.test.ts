import { test } from "vitest";
import assert from "node:assert/strict";
import {
  createDefaultProjectScript,
  validateAndNormalizeProjectScript,
} from "@studio/core/presets";
import type { BundledAssetEntry, MediaAsset, SceneMarker } from "@studio/types";
import {
  addMarkerToScript,
  bundledEntriesToSummaries,
  createNewSceneMarker,
  formatActiveSceneLabel,
  formatTimecodeRange,
  parseRoundedTime,
  removeMarkerFromScript,
  resolveGridModeForWorld,
  resolveTextColorForScene,
  toMediaAssetSummaries,
  updateMarkerInScript,
} from "./studio-helpers";

test("updateMarkerInScript immutably updates marker fields, colors, clearAudioReactivity, and gridMode", () => {
  const initial = validateAndNormalizeProjectScript(createDefaultProjectScript());
  const firstId = initial.markers[0].id;

  const updated = updateMarkerInScript(
    initial,
    firstId,
    {
      label: "Hero Intro",
      type: "portal-climax",
      startTime: 0.1234,
      duration: 3.4567,
      transition: "flash-cut",
      camera: "rush-zoom",
      content: {
        bgColor: "#FFFFFF",
        accentColor: "#22C55E",
        bgWorld: "hyper-tunnel",
        bgRotation: 47,
        mediaId: "img-hero",
        audioReactivity: 1.8,
      },
    },
    1.5
  );

  assert.notEqual(updated, initial);
  assert.equal(initial.markers[0].label, "Hook Impact");

  const nextMarker = updated.markers.find((m: SceneMarker) => m.id === firstId)!;
  assert.equal(nextMarker.label, "Hero Intro");
  assert.equal(nextMarker.startTime, 0.123);
  assert.equal(nextMarker.duration, 3.457);
  assert.equal(nextMarker.transition, "flash-cut");
  assert.equal(nextMarker.camera, "rush-zoom");
  assert.equal(nextMarker.markerColor, "#22C55E");
  assert.equal(nextMarker.content.textColor, "#0B1221");
  assert.equal(nextMarker.content.gridMode, "perspective-grid");
  assert.equal(nextMarker.content.bgRotation, 45);
  assert.deepEqual(nextMarker.content.galleryMediaIds, ["img-hero"]);
  assert.equal(nextMarker.content.audioReactivity, 1.8);
  assert.equal(updated.audioReactivity, 1.5);

  const cleared = updateMarkerInScript(updated, firstId, {
    content: {
      mediaId: "",
      clearAudioReactivity: true,
    },
  });
  const clearedMarker = cleared.markers.find((m: SceneMarker) => m.id === firstId)!;
  assert.deepEqual(clearedMarker.content.galleryMediaIds, []);
  assert.equal(clearedMarker.content.audioReactivity, undefined);
});

test("addMarkerToScript, createNewSceneMarker, and removeMarkerFromScript handle edge cases", () => {
  const initial = validateAndNormalizeProjectScript(createDefaultProjectScript());
  const { script: added, newMarker } = addMarkerToScript(initial, "9999");

  assert.equal(added.markers.length, initial.markers.length + 1);
  assert.equal(newMarker.id, "scene-9999");
  assert.ok(added.duration >= newMarker.startTime + newMarker.duration);

  const removed = removeMarkerFromScript(added, newMarker.id);
  assert.ok(removed);
  assert.equal(removed.script.markers.length, initial.markers.length);

  assert.equal(removeMarkerFromScript(added, "nonexistent-id"), null);

  const single = validateAndNormalizeProjectScript({
    ...initial,
    markers: [initial.markers[0]],
  });
  assert.equal(removeMarkerFromScript(single, single.markers[0].id), null);

  const emptyMarkersScript = { ...initial, markers: [] };
  const fromEmpty = createNewSceneMarker(emptyMarkersScript, "0001");
  assert.equal(fromEmpty.startTime, 0);
  assert.equal(fromEmpty.id, "scene-0001");
});

test("formatting, time parsing, grid/text resolution, and asset summary converters work cleanly", () => {
  const initial = validateAndNormalizeProjectScript(createDefaultProjectScript());
  assert.equal(formatActiveSceneLabel(0, initial.markers[0]), "01. Hook Impact");
  assert.equal(formatActiveSceneLabel(0, undefined), "");
  assert.equal(formatTimecodeRange(1.25, 12), "00:01.250 / 00:12.000");

  assert.equal(parseRoundedTime("2.3456", 1, 0), 2.346);
  assert.equal(parseRoundedTime(undefined, 1.5, 0.4), 1.5);
  assert.equal(parseRoundedTime(-5, 1, 0.4), 0.4);
  assert.equal(parseRoundedTime("not-a-number", 2.0, 0), 2.0);

  assert.equal(resolveGridModeForWorld("hyper-tunnel"), "perspective-grid");
  assert.equal(resolveGridModeForWorld("acoustic-chamber"), "halo");
  assert.equal(resolveGridModeForWorld("sonic-shockwave"), "beams");

  assert.equal(resolveTextColorForScene("portal-climax", "#FFFFFF"), "#0B1221");
  assert.equal(resolveTextColorForScene("portal-climax", "#05070D"), "#FFFFFF");
  assert.equal(resolveTextColorForScene("kinetic-hook", "#FFFFFF"), "#FFFFFF");

  const bundled: BundledAssetEntry[] = [
    {
      id: "images-a",
      name: "A",
      fileName: "a.png",
      category: "images",
      kind: "image",
      url: "/api/media/images/a.png",
      relativePath: "media/images/a.png",
      sizeBytes: 100,
      mtimeMs: 123,
      source: "container",
    },
  ];
  const summaries = bundledEntriesToSummaries(bundled);
  assert.equal(summaries.length, 1);
  assert.equal(summaries[0].uploaded, false);
  assert.equal(summaries[0].id, "images-a");

  const mediaAssets: MediaAsset[] = [
    {
      id: "up-1",
      name: "Uploaded",
      fileName: "up.png",
      kind: "image",
      category: "images",
      source: "uploaded",
      url: "blob:1",
      objectUrl: "blob:1",
      element: null,
      texture: null,
    },
  ];
  const mapped = toMediaAssetSummaries(mediaAssets);
  assert.equal(mapped[0].uploaded, true);
  assert.equal(mapped[0].objectUrl, "blob:1");
});
