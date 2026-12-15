import { beforeEach, test } from "vitest";
import assert from "node:assert/strict";
import { createDefaultProjectScript } from "@studio/core/presets";
import { playbackStore } from "./playback-store";
import { projectStore, selectSelectedMarker } from "./project-store";

beforeEach(() => {
  const def = createDefaultProjectScript();
  projectStore.setState({
    script: def,
    selectedMarkerId: def.markers[0].id,
    sidebarTab: "markers",
    activeAssetFilter: "all",
    jsonModalOpen: false,
    exportMenuOpen: false,
    mediaUploadStatus: null,
  });
});

test("projectStore setters update UI state and selectSelectedMarker resolves active or fallback marker", () => {
  const st = projectStore.getState();
  st.setInspectorOpen(true);
  st.setSidebarTab("media");
  st.setAssetFilter("backgrounds");
  st.setJsonModalOpen(true);
  st.setExportMenuOpen(true);
  st.setMediaUploadStatus({ message: "Saved", isError: false });

  const updated = projectStore.getState();
  assert.equal(updated.inspectorOpen, true);
  assert.equal(updated.sidebarTab, "media");
  assert.equal(updated.activeAssetFilter, "backgrounds");
  assert.equal(updated.jsonModalOpen, true);
  assert.equal(updated.exportMenuOpen, true);
  assert.deepEqual(updated.mediaUploadStatus, { message: "Saved", isError: false });

  projectStore.setState({ selectedMarkerId: updated.script.markers[2].id });
  assert.equal(
    selectSelectedMarker(projectStore.getState()).id,
    updated.script.markers[2].id
  );

  projectStore.setState({ selectedMarkerId: "missing-marker-id" });
  assert.equal(
    selectSelectedMarker(projectStore.getState()).id,
    updated.script.markers[0].id
  );
});

test("playbackStore exposes valid initial transport state", () => {
  const pb = playbackStore.getState();
  assert.equal(pb.currentTime, 0);
  assert.equal(pb.isPlaying, false);
  assert.equal(pb.loopEnabled, false);
  assert.equal(pb.isMuted, false);
  assert.equal(pb.activeSceneIndex, 0);
  assert.ok(pb.activeSceneLabel.startsWith("01. "));
});
