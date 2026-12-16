import test from "node:test";
import assert from "node:assert/strict";
import {
  createBlankProjectScript,
  validateAndNormalizeProjectScript,
} from "@studio/core/presets";
import { formatActiveSceneLabel } from "./playback-store";
import {
  addAudioClipToScript,
  addMarkerToScript,
  createAudioClip,
  removeAudioClipFromScript,
  removeMarkerFromScript,
  reorderLayerInMarker,
  updateAudioClipInScript,
  updateMarkerInScript,
} from "./studio-helpers";

test("updateMarkerInScript immutably updates nested layers, audioReaction, and coordinates", () => {
  const initial = validateAndNormalizeProjectScript(createBlankProjectScript());
  const firstId = initial.markers[0].id;

  const updated = updateMarkerInScript(
    initial,
    firstId,
    {
      label: "Hero Intro",
      trackIndex: 2,
      layers: {
        background: {
          mode: "animated",
          color: "#111827",
          accentColor: "#22C55E",
          world: "hyper-tunnel",
          rotation: 45,
        },
        image: {
          mediaId: "img-hero",
          x: 120,
          y: -80,
          animation: "float",
        },
        text: {
          headline: "NUEVO|TÍTULO",
          x: -40,
          y: 220,
        },
      },
      audioReaction: {
        enabled: true,
        sensitivity: 1.8,
        band: "bass",
        targets: {
          bounceY: true,
        },
      },
    },
    1.5
  );

  assert.notEqual(updated, initial);
  assert.equal(initial.markers[0].label, "Escena 1");

  const nextMarker = updated.markers.find((m) => m.id === firstId)!;
  assert.equal(nextMarker.label, "Hero Intro");
  assert.equal(nextMarker.trackIndex, 2);
  assert.equal(nextMarker.markerColor, "#22C55E");
  assert.equal(nextMarker.layers.background.world, "hyper-tunnel");
  assert.equal(nextMarker.layers.background.rotation, 45);
  assert.equal(nextMarker.layers.image.mediaId, "img-hero");
  assert.equal(nextMarker.layers.image.x, 120);
  assert.equal(nextMarker.layers.text.headline, "NUEVO|TÍTULO");
  assert.equal(nextMarker.audioReaction.sensitivity, 1.8);
  assert.equal(nextMarker.audioReaction.band, "bass");
  assert.equal(nextMarker.audioReaction.targets.bounceY, true);
  assert.equal(updated.audioReactivity, 1.5);
});

test("reorderLayerInMarker swaps layer priority cleanly within bounds", () => {
  const initial = validateAndNormalizeProjectScript(createBlankProjectScript());
  const marker = initial.markers[0];

  const movedDown = reorderLayerInMarker(marker, "text", "down");
  assert.equal(movedDown[0], "procedural");
  assert.equal(movedDown[1], "text");

  const cannotMoveTopUp = reorderLayerInMarker(marker, "text", "up");
  assert.deepEqual(cannotMoveTopUp, marker.layerOrder);
});

test("addMarkerToScript and removeMarkerFromScript manage scenes across channels and guard last scene", () => {
  const initial = validateAndNormalizeProjectScript(createBlankProjectScript());
  const { script: added, newMarker } = addMarkerToScript(initial, "9999", 1);

  assert.equal(added.markers.length, 2);
  assert.equal(newMarker.id, "scene-9999");
  assert.equal(newMarker.trackIndex, 1);
  assert.ok(added.duration >= newMarker.startTime + newMarker.duration);

  const removed = removeMarkerFromScript(added, newMarker.id);
  assert.ok(removed);
  assert.equal(removed.script.markers.length, 1);
  assert.equal(removeMarkerFromScript(removed.script, removed.script.markers[0].id), null);
});

test("audio clip helpers create optional-fade clips, update them across channels, and delete cleanly", () => {
  const initial = validateAndNormalizeProjectScript(createBlankProjectScript());
  const clip = createAudioClip(initial, {
    id: "clip-test-1",
    label: "Beat Principal",
    assetId: "demo-beat",
    startTime: 1.5,
    duration: 8.0,
    naturalDuration: 8.0,
    trackIndex: 1,
  });

  // Fades default to 0 (strictly optional)
  assert.equal(clip.fadeIn, 0);
  assert.equal(clip.fadeOut, 0);
  assert.equal(clip.trackIndex, 1);

  const withAudio = addAudioClipToScript(initial, clip);
  assert.equal(withAudio.audioTracks.length, 1);
  assert.ok(withAudio.duration >= 9.5);

  const updated = updateAudioClipInScript(withAudio, "clip-test-1", {
    fadeIn: 0.75,
    volume: 1.2,
    muted: true,
    trackIndex: 2,
  });
  assert.equal(updated.audioTracks[0].fadeIn, 0.75);
  assert.equal(updated.audioTracks[0].volume, 1.2);
  assert.equal(updated.audioTracks[0].muted, true);
  assert.equal(updated.audioTracks[0].trackIndex, 2);

  const removed = removeAudioClipFromScript(updated, "clip-test-1");
  assert.equal(removed.audioTracks.length, 0);
});

test("formatActiveSceneLabel formats zero-padded scene index and label", () => {
  const initial = validateAndNormalizeProjectScript(createBlankProjectScript());
  assert.equal(formatActiveSceneLabel(0, initial.markers[0]), "01. Escena 1");
  assert.equal(formatActiveSceneLabel(0, undefined), "");
});
