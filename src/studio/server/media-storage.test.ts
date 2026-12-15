import test from "node:test";
import assert from "node:assert/strict";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {
  createMediaStreamResponse,
  listStoredMediaAssets,
  MediaUploadValidationError,
  parseByteRangeHeader,
  resolveSafeMediaFilePath,
  resolveSafeMediaFilePathAsync,
  saveUploadedMediaBytes,
} from "./media-storage";

test("parseByteRangeHeader parses standard, open-ended, suffix, and invalid ranges", () => {
  assert.deepEqual(parseByteRangeHeader(null, 100), { kind: "none" });
  assert.deepEqual(parseByteRangeHeader("bytes=0-9", 100), {
    kind: "range",
    start: 0,
    end: 9,
  });
  assert.deepEqual(parseByteRangeHeader("bytes=50-", 100), {
    kind: "range",
    start: 50,
    end: 99,
  });
  assert.deepEqual(parseByteRangeHeader("bytes=-15", 100), {
    kind: "range",
    start: 85,
    end: 99,
  });
  assert.deepEqual(parseByteRangeHeader("bytes=200-300", 100), {
    kind: "invalid",
  });
  assert.deepEqual(parseByteRangeHeader("bytes=50-10", 100), {
    kind: "invalid",
  });
  assert.deepEqual(parseByteRangeHeader("items=0-5", 100), {
    kind: "invalid",
  });
});

test("media-storage confines paths, saves uploads safely, lists manifests, and streams byte ranges", async () => {
  const tempRoot = await fsp.mkdtemp(path.join(os.tmpdir(), "shortmotion-media-"));
  const outsideFile = path.join(path.dirname(tempRoot), "secret-outside.txt");
  await fsp.writeFile(outsideFile, "TOP_SECRET", "utf8");

  try {
    const payload = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4, 5, 6]);
    const saved = await saveUploadedMediaBytes(
      "../../Hero Banner (1).PNG",
      "backgrounds",
      payload,
      tempRoot
    );

    assert.equal(saved.category, "backgrounds");
    assert.equal(saved.kind, "image");
    assert.equal(saved.fileName, "hero-banner-1.png");
    assert.equal(saved.url, "/api/media/backgrounds/hero-banner-1.png");
    assert.equal(saved.relativePath, "media/backgrounds/hero-banner-1.png");
    assert.equal(saved.sizeBytes, payload.byteLength);

    const manifest = await listStoredMediaAssets(tempRoot);
    assert.equal(manifest.root, "storage/media");
    assert.equal(manifest.items.length, 1);
    assert.equal(manifest.items[0].id, saved.id);

    // Path traversal & dotfile rejection
    assert.equal(
      resolveSafeMediaFilePath("../secret-outside.txt", tempRoot),
      null
    );
    assert.equal(
      resolveSafeMediaFilePath("backgrounds/%2e%2e/secret-outside.txt", tempRoot),
      null
    );
    assert.equal(
      resolveSafeMediaFilePath("backgrounds/.hidden.png", tempRoot),
      null
    );
    assert.ok(
      resolveSafeMediaFilePath("backgrounds/hero-banner-1.png", tempRoot)
    );
    assert.ok(
      await resolveSafeMediaFilePathAsync(
        "backgrounds/hero-banner-1.png",
        tempRoot
      )
    );
    assert.equal(
      await resolveSafeMediaFilePathAsync("../secret-outside.txt", tempRoot),
      null
    );
    assert.equal(
      await resolveSafeMediaFilePathAsync(
        "backgrounds/does-not-exist.png",
        tempRoot
      ),
      null
    );

    // Full GET response
    const fullRes = await createMediaStreamResponse(
      new Request("http://localhost/api/media/backgrounds/hero-banner-1.png"),
      "backgrounds/hero-banner-1.png",
      tempRoot
    );
    assert.equal(fullRes.status, 200);
    assert.equal(fullRes.headers.get("Content-Type"), "image/png");
    assert.equal(fullRes.headers.get("Accept-Ranges"), "bytes");
    assert.equal(
      new Uint8Array(await fullRes.arrayBuffer()).byteLength,
      payload.byteLength
    );

    // 206 Partial Content response
    const rangeRes = await createMediaStreamResponse(
      new Request("http://localhost/api/media/backgrounds/hero-banner-1.png", {
        headers: { Range: "bytes=2-5" },
      }),
      "backgrounds/hero-banner-1.png",
      tempRoot
    );
    assert.equal(rangeRes.status, 206);
    assert.equal(rangeRes.headers.get("Content-Range"), "bytes 2-5/10");
    assert.deepEqual(
      Array.from(new Uint8Array(await rangeRes.arrayBuffer())),
      [0x4e, 0x47, 1, 2]
    );

    // 416 Invalid Range
    const badRangeRes = await createMediaStreamResponse(
      new Request("http://localhost/api/media/backgrounds/hero-banner-1.png", {
        headers: { Range: "bytes=999-1000" },
      }),
      "backgrounds/hero-banner-1.png",
      tempRoot
    );
    assert.equal(badRangeRes.status, 416);

    // Reject unsupported extension and empty upload
    await assert.rejects(
      () =>
        saveUploadedMediaBytes(
          "script.exe",
          "images",
          new Uint8Array([1, 2]),
          tempRoot
        ),
      MediaUploadValidationError
    );
    await assert.rejects(
      () =>
        saveUploadedMediaBytes(
          "empty.png",
          "images",
          new Uint8Array(0),
          tempRoot
        ),
      MediaUploadValidationError
    );
  } finally {
    await fsp.rm(tempRoot, { recursive: true, force: true });
    await fsp.rm(outsideFile, { force: true });
  }
});
