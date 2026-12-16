import type {
  AssetCategory,
  MediaAsset,
  ProjectScript,
} from "@studio/types";

export const KNOWN_ASSET_DIRECTORIES: ReadonlyArray<
  Exclude<AssetCategory, "all" | "uploaded" | "procedural">
> = ["images", "backgrounds", "videos", "audio"];

const IMAGE_EXTENSIONS = new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".gif",
  ".avif",
  ".svg",
]);

const VIDEO_EXTENSIONS = new Set([".mp4", ".webm", ".mov", ".m4v", ".ogv"]);

const AUDIO_EXTENSIONS = new Set([
  ".mp3",
  ".wav",
  ".m4a",
  ".ogg",
  ".aac",
  ".flac",
]);

export function getFileExtension(fileName: string): string {
  const dot = fileName.lastIndexOf(".");
  return dot >= 0 ? fileName.slice(dot).toLowerCase() : "";
}

export function inferAssetKindFromExtension(
  fileName: string
): "image" | "video" | "audio" | null {
  const ext = getFileExtension(fileName);
  if (IMAGE_EXTENSIONS.has(ext)) return "image";
  if (VIDEO_EXTENSIONS.has(ext)) return "video";
  if (AUDIO_EXTENSIONS.has(ext)) return "audio";
  return null;
}

export function normalizeAssetCategory(
  folderName: string,
  kind: "image" | "video" | "audio"
): Exclude<AssetCategory, "all" | "uploaded" | "procedural"> {
  const clean = folderName.trim().toLowerCase();
  if (clean === "backgrounds" || clean === "background" || clean === "bg") {
    return "backgrounds";
  }
  if (clean === "videos" || clean === "video") {
    return "videos";
  }
  if (
    clean === "audio" ||
    clean === "audios" ||
    clean === "music" ||
    clean === "sfx"
  ) {
    return "audio";
  }
  if (clean === "images" || clean === "image" || clean === "img") {
    return "images";
  }
  if (kind === "video") return "videos";
  if (kind === "audio") return "audio";
  return "images";
}

export function sanitizeUploadFileName(rawName: string): string {
  const onlyBase = rawName.split(/[\\/]/).pop() || "asset";
  const cleanedBase = onlyBase.replace(/[\0<>:"/\\|?*]+/g, "-");
  const ext = getFileExtension(cleanedBase);
  const stemRaw = ext ? cleanedBase.slice(0, -ext.length) : cleanedBase;
  const stem =
    stemRaw
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "") || "asset";
  return `${stem}${ext}`;
}

export function formatAssetDisplayName(fileName: string): string {
  const withoutExt = fileName.replace(/\.[^.]+$/, "");
  const cleaned = withoutExt
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return fileName;
  return cleaned
    .split(" ")
    .map((word) =>
      word.length > 0 ? word[0].toUpperCase() + word.slice(1) : word
    )
    .join(" ");
}

export function buildBundledAssetId(
  category: string,
  fileName: string
): string {
  const lowerCat = category.toLowerCase();
  const trimmed = fileName.replace(/^\/+/, "");
  const withoutCat = trimmed.toLowerCase().startsWith(`${lowerCat}/`)
    ? trimmed.slice(lowerCat.length + 1)
    : trimmed;
  const slug = `${category}-${withoutCat.replace(/\.[^.]+$/, "")}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return slug || `asset-${category}`;
}

export function matchesAssetCategoryFilter(
  category: AssetCategory,
  filter: AssetCategory,
  isUploaded = false
): boolean {
  if (filter === "all") return true;
  if (filter === "uploaded") {
    return Boolean(isUploaded) || category === "uploaded";
  }
  return category === filter;
}

export function isEphemeralUrl(url: string | undefined | null): boolean {
  if (!url) return false;
  const trimmed = url.trim().toLowerCase();
  return trimmed.startsWith("blob:") || trimmed.startsWith("data:");
}

export function toInternalAssetPath(
  asset: Pick<
    MediaAsset,
    "category" | "kind" | "fileName" | "name" | "url" | "relativePath"
  >
): string {
  if (asset.url && !isEphemeralUrl(asset.url)) {
    if (
      asset.url.startsWith("/api/media/") ||
      asset.url.startsWith("/assets/")
    ) {
      return asset.url;
    }
    if (asset.url.startsWith("public/assets/")) {
      return `/${asset.url.slice("public/".length)}`;
    }
  }
  if (asset.relativePath && !isEphemeralUrl(asset.relativePath)) {
    const normalized = asset.relativePath.replace(/^\/+/, "");
    if (normalized.startsWith("assets/")) return `/${normalized}`;
    if (normalized.startsWith("media/")) {
      return `/api/${normalized}`;
    }
    return `/api/media/${normalized}`;
  }
  if (asset.kind === "procedural") return "";
  const folder = normalizeAssetCategory(asset.category, asset.kind);
  const safeName = sanitizeUploadFileName(
    asset.fileName || asset.name || "asset"
  );
  return `/api/media/${folder}/${safeName}`;
}

export function collectReferencedAssetIds(script: ProjectScript): string[] {
  const ids = new Set<string>();
  for (const clip of script.audioTracks || []) {
    if (clip.assetId && clip.assetId.trim() && clip.assetId !== "demo-beat") {
      ids.add(clip.assetId.trim());
    }
  }
  for (const marker of script.markers) {
    const { background, video, image } = marker.layers;
    if (background.mediaId?.trim()) ids.add(background.mediaId.trim());
    if (video.mediaId?.trim()) ids.add(video.mediaId.trim());
    if (image.mediaId?.trim()) ids.add(image.mediaId.trim());
  }
  return Array.from(ids);
}

export function sanitizeScriptForPortableJson(
  script: ProjectScript,
  assetsById?: ReadonlyMap<
    string,
    Pick<
      MediaAsset,
      "id" | "category" | "kind" | "fileName" | "name" | "url" | "relativePath"
    >
  >
): ProjectScript {
  const referencedIds = collectReferencedAssetIds(script);
  const assetPaths: Record<string, string> = {};

  if (script.assetPaths && typeof script.assetPaths === "object") {
    for (const [id, rawPath] of Object.entries(script.assetPaths)) {
      if (
        typeof rawPath === "string" &&
        rawPath.trim() &&
        !isEphemeralUrl(rawPath)
      ) {
        assetPaths[id] = rawPath.startsWith("/") ? rawPath : `/${rawPath}`;
      }
    }
  }

  for (const id of referencedIds) {
    if (id === "procedural-core" || id === "demo-beat") continue;
    const asset = assetsById?.get(id);
    if (asset && asset.kind !== "procedural") {
      const internalPath = toInternalAssetPath(asset);
      if (internalPath && !isEphemeralUrl(internalPath)) {
        assetPaths[id] = internalPath;
      }
    }
  }

  const audioTracks = (script.audioTracks || []).map((clip) => {
    const resolvedPath =
      clip.assetId && assetPaths[clip.assetId]
        ? assetPaths[clip.assetId]
        : clip.assetPath && !isEphemeralUrl(clip.assetPath)
          ? clip.assetPath
          : undefined;
    return {
      ...clip,
      ...(resolvedPath ? { assetPath: resolvedPath } : { assetPath: undefined }),
    };
  });

  return {
    version: 2,
    title: script.title,
    aspectRatio: script.aspectRatio,
    duration: script.duration,
    fps: script.fps,
    audioReactivity: script.audioReactivity,
    ...(Object.keys(assetPaths).length > 0 ? { assetPaths } : {}),
    palette: { ...script.palette },
    markers: script.markers.map((m) => ({
      ...m,
      layerOrder: [...m.layerOrder],
      layers: {
        background: { ...m.layers.background },
        video: { ...m.layers.video },
        image: { ...m.layers.image },
        text: {
          ...m.layers.text,
          highlightWords: [...m.layers.text.highlightWords],
        },
        procedural: { ...m.layers.procedural },
      },
      audioReaction: {
        ...m.audioReaction,
        targets: { ...m.audioReaction.targets },
      },
    })),
    audioTracks,
  };
}
