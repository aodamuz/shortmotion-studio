import { test } from "vitest";
import assert from "node:assert/strict";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {
  buildMediaPublicUrl,
  createMediaStreamResponse,
  getMediaStorageRoot,
  getMimeTypeForMediaFile,
  listStoredMediaAssets,
  MAX_MEDIA_UPLOAD_BYTES,
  MediaUploadValidationError,
  parseByteRangeHeader,
  resolveSafeMediaFilePath,
  resolveSafeMediaFilePathAsync,
  saveUploadedMediaBytes,
} from "./media-storage";

test("media-storage path, mime, and url helpers cover defaults and edge cases", () => {
  assert.equal(
    getMediaStorageRoot(),
    path.resolve(path.join(process.cwd(), "storage", "media"))
  );
  assert.equal(getMediaStorageRoot("/tmp/custom-root"), path.resolve("/tmp/custom-root"));

  assert.equal(getMimeTypeForMediaFile("clip.MP4"), "video/mp4");
  assert.equal(getMimeTypeForMediaFile("song.flac"), "audio/flac");
  assert.equal(getMimeTypeForMediaFile("photo.webp"), "image/webp");
  assert.equal(getMimeTypeForMediaFile("unknown.bin"), "application/octet-stream");

  assert.equal(
    buildMediaPublicUrl("backgrounds/hero banner (1).png"),
    "/api/media/backgrounds/hero%20banner%20(1).png"
  );
});

test("parseByteRangeHeader parses standard, open-ended, suffix, and invalid ranges", () => {
  assert.deepEqual(parseByteRangeHeader(null, 100), { kind: "none" });
  assert.deepEqual(parseByteRangeHeader("bytes=0-0", 0), { kind: "none" });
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
  assert.deepEqual(parseByteRangeHeader("bytes=-", 100), { kind: "invalid" });
  assert.deepEqual(parseByteRangeHeader("bytes=-0", 100), { kind: "invalid" });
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

test("media-storage confines paths, handles symlinks/dotfiles/missing roots, and streams HEAD/GET byte ranges", async () => {
  const tempRoot = await fsp.mkdtemp(path.join(os.tmpdir(), "shortmotion-media-"));
  const outsideFile = path.join(path.dirname(tempRoot), "secret-outside.txt");
  await fsp.writeFile(outsideFile, "TOP_SECRET", "utf8");

  try {
    // Non-existent root returns empty manifest safely
    const emptyManifest = await listStoredMediaAssets(path.join(tempRoot, "missing"));
    assert.equal(emptyManifest.items.length, 0);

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

    // Extra ignored files (dotfile, unsupported ext, nested audio, symlink)
    await fsp.writeFile(path.join(tempRoot, "backgrounds", ".hidden.png"), payload);
    await fsp.writeFile(path.join(tempRoot, "backgrounds", "notes.txt"), "ignore");
    await fsp.mkdir(path.join(tempRoot, "audio"), { recursive: true });
    await fsp.writeFile(path.join(tempRoot, "audio", "beat.wav"), payload);
    try {
      await fsp.symlink(outsideFile, path.join(tempRoot, "backgrounds", "escape.png"));
    } catch {
      // ignore if symlinks unavailable
    }

    const manifest = await listStoredMediaAssets(tempRoot);
    assert.equal(manifest.root, "storage/media");
    assert.equal(manifest.items.length, 2);
    assert.equal(manifest.items[0].category, "audio");
    assert.equal(manifest.items[1].id, saved.id);

    // Path traversal, bad URI encoding, null byte, directory path, backslash, symlink rejection
    assert.equal(resolveSafeMediaFilePath("", tempRoot), null);
    assert.equal(resolveSafeMediaFilePath("a\0b", tempRoot), null);
    assert.equal(resolveSafeMediaFilePath("backgrounds/%ZZ", tempRoot), null);
    assert.equal(resolveSafeMediaFilePath("backgrounds\\hero-banner-1.png", tempRoot), null);
    assert.equal(resolveSafeMediaFilePath("backgrounds", tempRoot), null);
    assert.equal(resolveSafeMediaFilePath("../secret-outside.txt", tempRoot), null);
    assert.equal(
      resolveSafeMediaFilePath("backgrounds/%2e%2e/secret-outside.txt", tempRoot),
      null
    );
    assert.equal(resolveSafeMediaFilePath("backgrounds/.hidden.png", tempRoot), null);
    assert.equal(resolveSafeMediaFilePath("backgrounds/escape.png", tempRoot), null);
    assert.equal(await resolveSafeMediaFilePathAsync("backgrounds/escape.png", tempRoot), null);
    assert.equal(await resolveSafeMediaFilePathAsync("backgrounds", tempRoot), null);
    assert.ok(resolveSafeMediaFilePath("backgrounds/hero-banner-1.png", tempRoot));
    assert.ok(await resolveSafeMediaFilePathAsync("backgrounds/hero-banner-1.png", tempRoot));
    assert.equal(await resolveSafeMediaFilePathAsync("../secret-outside.txt", tempRoot), null);
    assert.equal(await resolveSafeMediaFilePathAsync("backgrounds/does-not-exist.png", tempRoot), null);

    // 404 Not Found
    const notFoundRes = await createMediaStreamResponse(
      new Request("http://localhost/api/media/backgrounds/missing.png"),
      "backgrounds/missing.png",
      tempRoot
    );
    assert.equal(notFoundRes.status, 404);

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

    // Full HEAD response
    const headFullRes = await createMediaStreamResponse(
      new Request("http://localhost/api/media/backgrounds/hero-banner-1.png", {
        method: "HEAD",
      }),
      "backgrounds/hero-banner-1.png",
      tempRoot
    );
    assert.equal(headFullRes.status, 200);
    assert.equal(headFullRes.headers.get("Content-Length"), String(payload.byteLength));
    assert.equal((await headFullRes.arrayBuffer()).byteLength, 0);

    // 206 Partial Content GET & HEAD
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

    const headRangeRes = await createMediaStreamResponse(
      new Request("http://localhost/api/media/backgrounds/hero-banner-1.png", {
        method: "HEAD",
        headers: { Range: "bytes=2-5" },
      }),
      "backgrounds/hero-banner-1.png",
      tempRoot
    );
    assert.equal(headRangeRes.status, 206);
    assert.equal(headRangeRes.headers.get("Content-Length"), "4");
    assert.equal((await headRangeRes.arrayBuffer()).byteLength, 0);

    // 416 Invalid Range
    const badRangeRes = await createMediaStreamResponse(
      new Request("http://localhost/api/media/backgrounds/hero-banner-1.png", {
        headers: { Range: "bytes=999-1000" },
      }),
      "backgrounds/hero-banner-1.png",
      tempRoot
    );
    assert.equal(badRangeRes.status, 416);

    // Reject missing/null-byte filename, unsupported extension, empty upload, oversized length
    await assert.rejects(
      () => saveUploadedMediaBytes("", "images", new Uint8Array([1]), tempRoot),
      MediaUploadValidationError
    );
    await assert.rejects(
      () => saveUploadedMediaBytes("bad\0.png", "images", new Uint8Array([1]), tempRoot),
      MediaUploadValidationError
    );
    await assert.rejects(
      () => saveUploadedMediaBytes("script.exe", "images", new Uint8Array([1, 2]), tempRoot),
      MediaUploadValidationError
    );
    await assert.rejects(
      () => saveUploadedMediaBytes("empty.png", "images", new Uint8Array(0), tempRoot),
      MediaUploadValidationError
    );

    const fakeOversized = { byteLength: MAX_MEDIA_UPLOAD_BYTES + 1 } as Uint8Array;
    await assert.rejects(
      () => saveUploadedMediaBytes("huge.png", "images", fakeOversized, tempRoot),
      (err: unknown) => err instanceof MediaUploadValidationError && err.status === 413
    );
  } finally {
    await fsp.rm(tempRoot, { recursive: true, force: true });
    await fsp.rm(outsideFile, { force: true });
  }
});
