import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import {
  buildBundledAssetId,
  formatAssetDisplayName,
  inferAssetKindFromExtension,
  KNOWN_ASSET_DIRECTORIES,
  normalizeAssetCategory,
  sanitizeUploadFileName,
} from "@studio/core/assets-catalog";
import type { BundledAssetEntry, BundledAssetsManifest } from "@studio/types";

export const MAX_MEDIA_UPLOAD_BYTES = 256 * 1024 * 1024;

const MIME_BY_EXT: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".avif": "image/avif",
  ".svg": "image/svg+xml",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mov": "video/quicktime",
  ".m4v": "video/mp4",
  ".ogv": "video/ogg",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".m4a": "audio/mp4",
  ".ogg": "audio/ogg",
  ".aac": "audio/aac",
  ".flac": "audio/flac",
};

export function getMediaStorageRoot(customRoot?: string): string {
  return path.resolve(customRoot || path.join(process.cwd(), "storage", "media"));
}

export function getMimeTypeForMediaFile(fileName: string): string {
  const ext = path.extname(fileName).toLowerCase();
  return MIME_BY_EXT[ext] || "application/octet-stream";
}

export function buildMediaPublicUrl(relFromRoot: string): string {
  const segments = relFromRoot
    .split("/")
    .filter(Boolean)
    .map((seg: string) => encodeURIComponent(seg));
  return `/api/media/${segments.join("/")}`;
}

interface MediaPathResolutionContext {
  rootDir: string;
  candidate: string;
}

function resolveCandidateMediaPath(
  rawRelPath: string,
  customRoot?: string
): MediaPathResolutionContext | null {
  if (!rawRelPath || rawRelPath.includes("\0")) return null;

  const segments = rawRelPath.split("/").filter((s: string) => s.length > 0);
  if (segments.length === 0) return null;

  const decodedSegments: string[] = [];
  for (const seg of segments) {
    let decoded: string;
    try {
      decoded = decodeURIComponent(seg);
    } catch {
      return null;
    }
    if (
      !decoded ||
      decoded === "." ||
      decoded === ".." ||
      decoded.startsWith(".") ||
      decoded.includes("\0") ||
      decoded.includes("/") ||
      decoded.includes("\\")
    ) {
      return null;
    }
    decodedSegments.push(decoded);
  }

  const rootDir = getMediaStorageRoot(customRoot);
  const candidate = path.resolve(rootDir, ...decodedSegments);
  const rootPrefix = rootDir.endsWith(path.sep) ? rootDir : `${rootDir}${path.sep}`;
  if (!candidate.startsWith(rootPrefix)) {
    return null;
  }

  return { rootDir, candidate };
}

function isConfinedPath(realRoot: string, realTarget: string): boolean {
  const realPrefix = realRoot.endsWith(path.sep)
    ? realRoot
    : `${realRoot}${path.sep}`;
  return realTarget.startsWith(realPrefix);
}

export function resolveSafeMediaFilePath(
  rawRelPath: string,
  customRoot?: string
): string | null {
  const ctx = resolveCandidateMediaPath(rawRelPath, customRoot);
  if (!ctx) return null;

  try {
    const realRoot = fs.realpathSync(ctx.rootDir);
    const realTarget = fs.realpathSync(ctx.candidate);
    if (!isConfinedPath(realRoot, realTarget)) {
      return null;
    }
    const stat = fs.statSync(realTarget);
    return stat.isFile() ? realTarget : null;
  } catch {
    return null;
  }
}

export async function resolveSafeMediaFilePathAsync(
  rawRelPath: string,
  customRoot?: string
): Promise<string | null> {
  const ctx = resolveCandidateMediaPath(rawRelPath, customRoot);
  if (!ctx) return null;

  try {
    const [realRoot, realTarget] = await Promise.all([
      fsp.realpath(ctx.rootDir),
      fsp.realpath(ctx.candidate),
    ]);
    if (!isConfinedPath(realRoot, realTarget)) {
      return null;
    }
    const stat = await fsp.stat(realTarget);
    return stat.isFile() ? realTarget : null;
  } catch {
    return null;
  }
}

async function scanMediaDirectoryRecursive(
  baseMediaDir: string,
  currentDir: string,
  topFolder: string,
  out: BundledAssetEntry[]
): Promise<void> {
  let entries: fs.Dirent[];
  try {
    entries = await fsp.readdir(currentDir, { withFileTypes: true });
  } catch {
    return;
  }

  for (const entry of entries) {
    if (entry.name.startsWith(".") || entry.isSymbolicLink()) continue;
    const fullPath = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      await scanMediaDirectoryRecursive(
        baseMediaDir,
        fullPath,
        topFolder || entry.name,
        out
      );
      continue;
    }
    if (!entry.isFile()) continue;

    const kind = inferAssetKindFromExtension(entry.name);
    if (!kind) continue;

    const category = normalizeAssetCategory(topFolder, kind);
    const relFromRoot = path
      .relative(baseMediaDir, fullPath)
      .split(path.sep)
      .join("/");
    const stat = await fsp.stat(fullPath);

    out.push({
      id: buildBundledAssetId(category, relFromRoot),
      name: formatAssetDisplayName(entry.name),
      fileName: entry.name,
      category,
      kind,
      url: buildMediaPublicUrl(relFromRoot),
      relativePath: `media/${relFromRoot}`,
      sizeBytes: stat.size,
      mtimeMs: Math.round(stat.mtimeMs),
      source: "container",
    });
  }
}

export async function listStoredMediaAssets(
  customRoot?: string
): Promise<BundledAssetsManifest> {
  const mediaRoot = getMediaStorageRoot(customRoot);
  const items: BundledAssetEntry[] = [];

  try {
    await fsp.access(mediaRoot);
    await scanMediaDirectoryRecursive(mediaRoot, mediaRoot, "", items);
  } catch {
    // storage root does not exist yet
  }

  items.sort((a: BundledAssetEntry, b: BundledAssetEntry) =>
    a.category !== b.category
      ? a.category.localeCompare(b.category)
      : a.name.localeCompare(b.name)
  );

  return {
    root: "storage/media",
    categories: [...KNOWN_ASSET_DIRECTORIES],
    items,
  };
}

export type ParsedByteRange =
  | { kind: "none" }
  | { kind: "invalid" }
  | { kind: "range"; start: number; end: number };

export function parseByteRangeHeader(
  rangeHeader: string | null,
  totalSize: number
): ParsedByteRange {
  if (!rangeHeader || totalSize <= 0) {
    return { kind: "none" };
  }
  const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim());
  if (!match) {
    return { kind: "invalid" };
  }
  const [, rawStart, rawEnd] = match;
  if (!rawStart && !rawEnd) {
    return { kind: "invalid" };
  }

  let start: number;
  let end: number;

  if (!rawStart && rawEnd) {
    const suffixLen = Number.parseInt(rawEnd, 10);
    if (!Number.isFinite(suffixLen) || suffixLen <= 0) {
      return { kind: "invalid" };
    }
    start = Math.max(0, totalSize - suffixLen);
    end = totalSize - 1;
  } else {
    start = Number.parseInt(rawStart, 10);
    end = rawEnd ? Math.min(totalSize - 1, Number.parseInt(rawEnd, 10)) : totalSize - 1;
  }

  if (
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    start < 0 ||
    start > end ||
    start >= totalSize
  ) {
    return { kind: "invalid" };
  }

  return { kind: "range", start, end };
}

export async function createMediaStreamResponse(
  request: Request,
  rawRelPath: string,
  customRoot?: string
): Promise<Response> {
  const safePath = await resolveSafeMediaFilePathAsync(rawRelPath, customRoot);
  if (!safePath) {
    return new Response("Not Found", {
      status: 404,
      headers: { "Cache-Control": "no-store" },
    });
  }

  const stat = await fsp.stat(safePath);
  const totalSize = stat.size;
  const mimeType = getMimeTypeForMediaFile(safePath);
  const isHead = request.method.toUpperCase() === "HEAD";
  const parsedRange = parseByteRangeHeader(
    request.headers.get("range"),
    totalSize
  );

  if (parsedRange.kind === "invalid") {
    return new Response(null, {
      status: 416,
      headers: {
        "Content-Range": `bytes */${totalSize}`,
        "Accept-Ranges": "bytes",
        "Cache-Control": "no-cache",
      },
    });
  }

  if (parsedRange.kind === "range") {
    const { start, end } = parsedRange;
    const chunkSize = end - start + 1;
    const headers: Record<string, string> = {
      "Content-Type": mimeType,
      "Accept-Ranges": "bytes",
      "Content-Range": `bytes ${start}-${end}/${totalSize}`,
      "Content-Length": String(chunkSize),
      "Cache-Control": "no-cache",
    };

    if (isHead) {
      return new Response(null, { status: 206, headers });
    }

    const webStream = Readable.toWeb(
      fs.createReadStream(safePath, { start, end })
    ) as unknown as ReadableStream;
    return new Response(webStream, { status: 206, headers });
  }

  const headers: Record<string, string> = {
    "Content-Type": mimeType,
    "Accept-Ranges": "bytes",
    "Content-Length": String(totalSize),
    "Cache-Control": "no-cache",
  };

  if (isHead) {
    return new Response(null, { status: 200, headers });
  }

  const webStream = Readable.toWeb(
    fs.createReadStream(safePath)
  ) as unknown as ReadableStream;
  return new Response(webStream, { status: 200, headers });
}

export class MediaUploadValidationError extends Error {
  public readonly status: number;

  constructor(message: string, status: number = 400) {
    super(message);
    this.status = status;
  }
}

export async function saveUploadedMediaBytes(
  rawFileName: string,
  rawCategory: string,
  data: Uint8Array,
  customRoot?: string
): Promise<BundledAssetEntry> {
  if (!rawFileName || rawFileName.includes("\0")) {
    throw new MediaUploadValidationError("Missing or invalid file name.", 400);
  }
  if (!data || data.byteLength === 0) {
    throw new MediaUploadValidationError("Uploaded file is empty.", 400);
  }
  if (data.byteLength > MAX_MEDIA_UPLOAD_BYTES) {
    throw new MediaUploadValidationError(
      "File exceeds maximum allowed upload size.",
      413
    );
  }

  const safeName = sanitizeUploadFileName(rawFileName);
  const kind = inferAssetKindFromExtension(safeName);
  if (!kind) {
    throw new MediaUploadValidationError(
      `Unsupported file extension: ${safeName}`,
      400
    );
  }

  const category = normalizeAssetCategory(rawCategory, kind);
  const mediaRoot = getMediaStorageRoot(customRoot);
  const targetDir = path.join(mediaRoot, category);
  await fsp.mkdir(targetDir, { recursive: true });

  const resolvedTarget = path.resolve(targetDir, safeName);
  const [realRoot, realTargetDir] = await Promise.all([
    fsp.realpath(mediaRoot),
    fsp.realpath(targetDir),
  ]);
  const realTarget = path.join(realTargetDir, safeName);
  if (
    !isConfinedPath(
      mediaRoot.endsWith(path.sep) ? mediaRoot : `${mediaRoot}${path.sep}`,
      resolvedTarget
    ) ||
    !isConfinedPath(realRoot, realTarget)
  ) {
    throw new MediaUploadValidationError("Invalid target path.", 400);
  }

  await fsp.writeFile(realTarget, data);
  const stat = await fsp.stat(realTarget);
  const relFromRoot = `${category}/${safeName}`;

  return {
    id: buildBundledAssetId(category, relFromRoot),
    name: formatAssetDisplayName(safeName),
    fileName: safeName,
    category,
    kind,
    url: buildMediaPublicUrl(relFromRoot),
    relativePath: `media/${relFromRoot}`,
    sizeBytes: data.byteLength,
    mtimeMs: Math.round(stat.mtimeMs),
    source: "container",
  };
}
