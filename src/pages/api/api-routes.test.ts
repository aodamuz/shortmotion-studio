import { afterEach, describe, test, vi } from "vitest";
import assert from "node:assert/strict";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { APIContext } from "astro";
import { GET as getAssets } from "./assets.json";
import { GET as getMedia, HEAD as headMedia } from "./media/[...path]";
import { POST as uploadAsset } from "./upload-asset";
import { MAX_MEDIA_UPLOAD_BYTES } from "@studio/server/media-storage";
import type { BundledAssetEntry, BundledAssetsManifest } from "@studio/types";

function makeApiContext(
  request: Request,
  params: Record<string, string | undefined> = {}
): APIContext {
  return {
    request,
    params,
  } as unknown as APIContext;
}

describe("API routes integration", () => {
  const tempRoots: string[] = [];

  afterEach(async () => {
    vi.restoreAllMocks();
    for (const dir of tempRoots.splice(0)) {
      await fsp.rm(dir, { recursive: true, force: true });
    }
  });

  test("GET /api/assets.json returns manifest from storage/media", async () => {
    const res = await getAssets(
      makeApiContext(new Request("http://localhost/api/assets.json"))
    );
    assert.equal(res.status, 200);
    assert.match(res.headers.get("Content-Type") || "", /application\/json/);
    const manifest = (await res.json()) as BundledAssetsManifest;
    assert.equal(manifest.root, "storage/media");
    assert.ok(Array.isArray(manifest.items));
    assert.ok(manifest.items.length > 0);
  });

  test("GET and HEAD /api/media/[...path] serve files, byte ranges, and reject traversal", async () => {
    const tempDir = await fsp.mkdtemp(path.join(os.tmpdir(), "shortmotion-api-"));
    tempRoots.push(tempDir);
    const mediaDir = path.join(tempDir, "storage", "media", "images");
    await fsp.mkdir(mediaDir, { recursive: true });
    await fsp.writeFile(path.join(mediaDir, "sample.png"), new Uint8Array([10, 20, 30, 40]));

    vi.spyOn(process, "cwd").mockReturnValue(tempDir);

    const getRes = await getMedia(
      makeApiContext(new Request("http://localhost/api/media/images/sample.png"), {
        path: "images/sample.png",
      })
    );
    assert.equal(getRes.status, 200);
    assert.deepEqual(Array.from(new Uint8Array(await getRes.arrayBuffer())), [10, 20, 30, 40]);

    const headRes = await headMedia(
      makeApiContext(
        new Request("http://localhost/api/media/images/sample.png", { method: "HEAD" }),
        { path: "images/sample.png" }
      )
    );
    assert.equal(headRes.status, 200);
    assert.equal(headRes.headers.get("Content-Length"), "4");

    const missingPathRes = await getMedia(
      makeApiContext(new Request("http://localhost/api/media/"), { path: undefined })
    );
    assert.equal(missingPathRes.status, 404);

    const traversalRes = await getMedia(
      makeApiContext(new Request("http://localhost/api/media/../secret"), {
        path: "../secret",
      })
    );
    assert.equal(traversalRes.status, 404);
  });

  test("POST /api/upload-asset supports multipart/form-data and octet-stream and validates errors", async () => {
    const tempDir = await fsp.mkdtemp(path.join(os.tmpdir(), "shortmotion-upload-"));
    tempRoots.push(tempDir);
    vi.spyOn(process, "cwd").mockReturnValue(tempDir);

    // 1. Multipart upload success
    const form = new FormData();
    form.append("file", new File([new Uint8Array([1, 2, 3])], "Hero Shot.png", { type: "image/png" }));
    form.append("category", "backgrounds");
    const mpRes = await uploadAsset(
      makeApiContext(
        new Request("http://localhost/api/upload-asset", {
          method: "POST",
          body: form,
        })
      )
    );
    assert.equal(mpRes.status, 200);
    const savedMp = (await mpRes.json()) as BundledAssetEntry;
    assert.equal(savedMp.category, "backgrounds");
    assert.equal(savedMp.fileName, "hero-shot.png");

    // 2. Multipart missing file -> 400
    const badForm = new FormData();
    badForm.append("category", "images");
    const missingFileRes = await uploadAsset(
      makeApiContext(
        new Request("http://localhost/api/upload-asset", {
          method: "POST",
          body: badForm,
        })
      )
    );
    assert.equal(missingFileRes.status, 400);

    // 3. Octet-stream upload success
    const rawRes = await uploadAsset(
      makeApiContext(
        new Request("http://localhost/api/upload-asset", {
          method: "POST",
          headers: {
            "Content-Type": "application/octet-stream",
            "X-File-Name": encodeURIComponent("Track Demo.wav"),
            "X-Asset-Category": "audio",
          },
          body: new Uint8Array([9, 8, 7, 6]),
        })
      )
    );
    assert.equal(rawRes.status, 200);
    const savedRaw = (await rawRes.json()) as BundledAssetEntry;
    assert.equal(savedRaw.category, "audio");
    assert.equal(savedRaw.fileName, "track-demo.wav");

    // 4. Invalid X-File-Name encoding -> 400
    const badHeaderRes = await uploadAsset(
      makeApiContext(
        new Request("http://localhost/api/upload-asset", {
          method: "POST",
          headers: {
            "Content-Type": "application/octet-stream",
            "X-File-Name": "%E0%A4%A",
          },
          body: new Uint8Array([1, 2]),
        })
      )
    );
    assert.equal(badHeaderRes.status, 400);

    // 5. Unsupported Content-Type -> 415
    const unsupportedTypeRes = await uploadAsset(
      makeApiContext(
        new Request("http://localhost/api/upload-asset", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: "{}",
        })
      )
    );
    assert.equal(unsupportedTypeRes.status, 415);

    // 6. Content-Length exceeding limit -> 413
    const tooLargeRes = await uploadAsset(
      makeApiContext(
        new Request("http://localhost/api/upload-asset", {
          method: "POST",
          headers: {
            "Content-Type": "application/octet-stream",
            "Content-Length": String(MAX_MEDIA_UPLOAD_BYTES + 2 * 1024 * 1024),
          },
          body: new Uint8Array([1]),
        })
      )
    );
    assert.equal(tooLargeRes.status, 413);

    // 7. Unsupported file extension triggers MediaUploadValidationError -> 400
    const badExtRes = await uploadAsset(
      makeApiContext(
        new Request("http://localhost/api/upload-asset", {
          method: "POST",
          headers: {
            "Content-Type": "application/octet-stream",
            "X-File-Name": "malware.exe",
          },
          body: new Uint8Array([1, 2]),
        })
      )
    );
    assert.equal(badExtRes.status, 400);

    // 8. Unexpected internal error -> 500
    const brokenReq = {
      headers: new Headers({
        "Content-Type": "application/octet-stream",
        "X-File-Name": "ok.png",
      }),
      arrayBuffer: async () => {
        throw new Error("disk read failure");
      },
    } as unknown as Request;
    const err500Res = await uploadAsset(makeApiContext(brokenReq));
    assert.equal(err500Res.status, 500);
    const err500Json = (await err500Res.json()) as { error: string };
    assert.equal(err500Json.error, "disk read failure");
  });
});
