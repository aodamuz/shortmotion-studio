import * as PIXI from "pixi.js";
import {
  buildBundledAssetId,
  formatAssetDisplayName,
  inferAssetKindFromExtension,
  normalizeAssetCategory,
  sanitizeUploadFileName,
} from "../core/assets-catalog";
import { APPAREL_MEDIA_MANIFEST } from "../core/presets";
import { drawProceduralProductFrame } from "../renderer/procedural-product";
import type {
  AssetCategory,
  AssetSource,
  BundledAssetEntry,
  BundledAssetsManifest,
  MediaAsset,
} from "../types";

export function resolveBundledAssetUrl(fileName: string): string {
  const prefix =
    window.location.protocol === "file:"
      ? "public/assets/aistudio/"
      : "/assets/aistudio/";
  return `${prefix}${fileName}`;
}

function appendCacheBust(url: string, version?: number): string {
  if (!url || url.startsWith("blob:") || url.startsWith("data:")) {
    return url;
  }
  const v = version ?? Date.now();
  const sep = url.includes("?") ? "&" : "?";
  return `${url}${sep}v=${v}`;
}

function disposeMediaAssetResources(asset: MediaAsset | undefined): void {
  if (!asset) return;
  if (asset.element instanceof HTMLVideoElement) {
    asset.element.pause();
    asset.element.removeAttribute("src");
    asset.element.load();
  }
  if (asset.objectUrl && asset.objectUrl.startsWith("blob:")) {
    URL.revokeObjectURL(asset.objectUrl);
  }
  if (asset.url && asset.url.startsWith("blob:") && asset.url !== asset.objectUrl) {
    URL.revokeObjectURL(asset.url);
  }
  if (asset.texture && asset.kind !== "procedural") {
    asset.texture.destroy(true);
  }
}

export class MediaManager {
  private readonly assets = new Map<string, MediaAsset>();
  private readonly uploadedIds = new Set<string>();
  private bundledAudioEntries: BundledAssetEntry[] = [];
  private lastManifestSignature = "";
  public lastIngestErrors: string[] = [];

  constructor() {
    this.assets.set("procedural-core", {
      id: "procedural-core",
      name: "AERO-X1 Hardware Core",
      kind: "procedural",
      category: "procedural",
      source: "procedural",
      url: "",
      element: null,
      canvas: null,
      ctx: null,
      texture: null,
      duration: 0,
    });
  }

  public get(id: string): MediaAsset | undefined {
    return this.assets.get(id);
  }

  public getMap(): ReadonlyMap<string, MediaAsset> {
    return this.assets;
  }

  public values(): MediaAsset[] {
    return Array.from(this.assets.values());
  }

  public getBundledAudio(): BundledAssetEntry[] {
    return this.bundledAudioEntries;
  }

  public get size(): number {
    return this.assets.size;
  }

  public pauseAllVideos(exceptIds?: Set<string>): void {
    for (const asset of this.assets.values()) {
      if (asset.kind !== "video" || !(asset.element instanceof HTMLVideoElement)) {
        continue;
      }
      if (exceptIds?.has(asset.id)) continue;
      if (!asset.element.paused) {
        asset.element.pause();
      }
    }
  }

  public ensureProceduralProductTexture(): PIXI.Texture {
    const asset = this.assets.get("procedural-core")!;
    if (!asset.canvas || !asset.texture) {
      const canvas = document.createElement("canvas");
      canvas.width = 760;
      canvas.height = 760;
      const ctx = canvas.getContext("2d")!;
      drawProceduralProductFrame(ctx, 760, 760, 0, "#38BDF8");
      asset.canvas = canvas;
      asset.ctx = ctx;
      asset.texture = new PIXI.Texture({
        source: new PIXI.CanvasSource({ resource: canvas, scaleMode: "linear" }),
      });
    }
    return asset.texture;
  }

  private async persistAssetToContainer(
    file: File,
    category: Exclude<AssetCategory, "all" | "uploaded" | "procedural">
  ): Promise<BundledAssetEntry | null> {
    if (window.location.protocol === "file:") return null;
    try {
      const safeName = sanitizeUploadFileName(file.name);
      const res = await fetch("/api/upload-asset", {
        method: "POST",
        headers: {
          "Content-Type": "application/octet-stream",
          "X-File-Name": encodeURIComponent(safeName),
          "X-Asset-Category": category,
        },
        body: file,
      });
      if (!res.ok) return null;
      const saved = (await res.json()) as BundledAssetEntry;
      return saved && saved.id && saved.url ? saved : null;
    } catch {
      return null;
    }
  }

  private loadImageAsset(
    id: string,
    name: string,
    fileName: string,
    url: string,
    category: Exclude<AssetCategory, "all">,
    source: AssetSource,
    relativePath: string | undefined,
    file: File | null,
    meta?: { sizeBytes?: number; mtimeMs?: number; uploaded?: boolean }
  ): Promise<boolean> {
    return new Promise((resolve) => {
      const localObjectUrl = file ? URL.createObjectURL(file) : undefined;
      const loadSrc =
        localObjectUrl ?? appendCacheBust(url, meta?.mtimeMs);

      const img = new Image();
      img.onload = () => {
        const prev = this.assets.get(id);
        const isUploaded = Boolean(
          meta?.uploaded || this.uploadedIds.has(id) || source === "uploaded"
        );
        if (isUploaded) this.uploadedIds.add(id);

        const texture = new PIXI.Texture({
          source: new PIXI.ImageSource({ resource: img, scaleMode: "linear" }),
        });

        this.assets.set(id, {
          id,
          name,
          fileName,
          kind: "image",
          category,
          source,
          url,
          objectUrl: localObjectUrl,
          relativePath,
          sizeBytes: meta?.sizeBytes ?? file?.size,
          mtimeMs: meta?.mtimeMs,
          uploaded: isUploaded,
          file,
          element: img,
          texture,
        });
        disposeMediaAssetResources(prev);
        resolve(true);
      };
      img.onerror = () => {
        if (localObjectUrl) URL.revokeObjectURL(localObjectUrl);
        if (url.startsWith("blob:")) URL.revokeObjectURL(url);
        resolve(false);
      };
      img.src = loadSrc;
    });
  }

  private loadVideoAsset(
    id: string,
    name: string,
    fileName: string,
    url: string,
    category: Exclude<AssetCategory, "all">,
    source: AssetSource,
    relativePath: string | undefined,
    file: File | null,
    meta?: { sizeBytes?: number; mtimeMs?: number; uploaded?: boolean }
  ): Promise<boolean> {
    return new Promise((resolve) => {
      const localObjectUrl = file ? URL.createObjectURL(file) : undefined;
      const loadSrc =
        localObjectUrl ?? appendCacheBust(url, meta?.mtimeMs);

      const vid = document.createElement("video");
      vid.muted = true;
      vid.loop = true;
      vid.playsInline = true;
      vid.preload = "auto";
      vid.crossOrigin = "anonymous";

      let settled = false;
      let timeoutId = 0;

      const cleanupListeners = () => {
        window.clearTimeout(timeoutId);
        vid.removeEventListener("loadedmetadata", onMetadataOrData);
        vid.removeEventListener("loadeddata", onMetadataOrData);
        vid.removeEventListener("canplay", onMetadataOrData);
        vid.removeEventListener("resize", onMetadataOrData);
        vid.removeEventListener("error", onError);
      };

      const finalizeSuccess = () => {
        if (settled) return;
        const vw = vid.videoWidth;
        const vh = vid.videoHeight;
        if (vw <= 0 || vh <= 0 || vid.readyState < 2) return;

        settled = true;
        cleanupListeners();

        const vc = document.createElement("canvas");
        vc.width = vw;
        vc.height = vh;
        const vctx = vc.getContext("2d");
        vctx?.drawImage(vid, 0, 0, vw, vh);

        const prev = this.assets.get(id);
        const isUploaded = Boolean(
          meta?.uploaded || this.uploadedIds.has(id) || source === "uploaded"
        );
        if (isUploaded) this.uploadedIds.add(id);

        const texture = new PIXI.Texture({
          source: new PIXI.CanvasSource({ resource: vc, scaleMode: "linear" }),
        });

        this.assets.set(id, {
          id,
          name,
          fileName,
          kind: "video",
          category,
          source,
          url,
          objectUrl: localObjectUrl,
          relativePath,
          sizeBytes: meta?.sizeBytes ?? file?.size,
          mtimeMs: meta?.mtimeMs,
          uploaded: isUploaded,
          file,
          element: vid,
          canvas: vc,
          ctx: vctx,
          texture,
          duration: Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : 5,
        });
        disposeMediaAssetResources(prev);
        resolve(true);
      };

      const onMetadataOrData = () => {
        if (vid.videoWidth > 0 && vid.videoHeight > 0 && vid.readyState >= 2) {
          finalizeSuccess();
        }
      };

      const onError = () => {
        if (settled) return;
        settled = true;
        cleanupListeners();
        if (localObjectUrl) URL.revokeObjectURL(localObjectUrl);
        if (url.startsWith("blob:")) URL.revokeObjectURL(url);
        resolve(false);
      };

      timeoutId = window.setTimeout(() => {
        if (settled) return;
        if (vid.videoWidth > 0 && vid.videoHeight > 0 && vid.readyState >= 1) {
          // Force readyState fallback if metadata arrived without loadeddata
          settled = true;
          cleanupListeners();
          const vw = vid.videoWidth;
          const vh = vid.videoHeight;
          const vc = document.createElement("canvas");
          vc.width = vw;
          vc.height = vh;
          const vctx = vc.getContext("2d");
          if (vid.readyState >= 2) {
            vctx?.drawImage(vid, 0, 0, vw, vh);
          }
          const prev = this.assets.get(id);
          const isUploaded = Boolean(
            meta?.uploaded || this.uploadedIds.has(id) || source === "uploaded"
          );
          if (isUploaded) this.uploadedIds.add(id);
          const texture = new PIXI.Texture({
            source: new PIXI.CanvasSource({ resource: vc, scaleMode: "linear" }),
          });
          this.assets.set(id, {
            id,
            name,
            fileName,
            kind: "video",
            category,
            source,
            url,
            objectUrl: localObjectUrl,
            relativePath,
            sizeBytes: meta?.sizeBytes ?? file?.size,
            mtimeMs: meta?.mtimeMs,
            uploaded: isUploaded,
            file,
            element: vid,
            canvas: vc,
            ctx: vctx,
            texture,
            duration: Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : 5,
          });
          disposeMediaAssetResources(prev);
          resolve(true);
        } else {
          onError();
        }
      }, 10000);

      vid.addEventListener("loadedmetadata", onMetadataOrData);
      vid.addEventListener("loadeddata", onMetadataOrData);
      vid.addEventListener("canplay", onMetadataOrData);
      vid.addEventListener("resize", onMetadataOrData);
      vid.addEventListener("error", onError);
      vid.src = loadSrc;
      vid.load();
    });
  }

  private computeManifestSignature(items: BundledAssetEntry[]): string {
    return items
      .map((item) => `${item.id}:${item.sizeBytes}:${item.mtimeMs ?? 0}:${item.url}`)
      .join("|");
  }

  public async syncContainerAssetsIfChanged(): Promise<boolean> {
    if (window.location.protocol === "file:") return false;
    try {
      const res = await fetch(`/api/assets.json?ts=${Date.now()}`, {
        cache: "no-store",
      });
      if (!res.ok) return false;
      const manifest = (await res.json()) as BundledAssetsManifest;
      const items = Array.isArray(manifest.items) ? manifest.items : [];
      const nextSig = this.computeManifestSignature(items);
      if (nextSig === this.lastManifestSignature && this.lastManifestSignature !== "") {
        return false;
      }
      await this.applyManifest(items, false);
      this.lastManifestSignature = nextSig;
      return true;
    } catch {
      return false;
    }
  }

  private async applyManifest(
    items: BundledAssetEntry[],
    forceRefresh: boolean
  ): Promise<void> {
    const manifestIds = new Set(items.map((item) => item.id));
    for (const [id, existing] of Array.from(this.assets.entries())) {
      if (id === "procedural-core") continue;
      if (existing.source === "container" && !manifestIds.has(id)) {
        disposeMediaAssetResources(existing);
        this.assets.delete(id);
        this.uploadedIds.delete(id);
      }
    }

    const audioEntries: BundledAssetEntry[] = [];
    const tasks: Array<Promise<boolean>> = [];

    for (const item of items) {
      const relPath = item.relativePath || `assets/${item.category}/${item.fileName}`;
      const existing = this.assets.get(item.id);
      const isUploaded = Boolean(existing?.uploaded || this.uploadedIds.has(item.id));
      const unchanged =
        !forceRefresh &&
        existing &&
        existing.source === "container" &&
        existing.sizeBytes === item.sizeBytes &&
        (existing.mtimeMs ?? 0) === (item.mtimeMs ?? 0) &&
        (item.kind === "audio" || Boolean(existing.texture));

      if (item.kind === "audio") {
        audioEntries.push(item);
        if (!unchanged) {
          this.assets.set(item.id, {
            id: item.id,
            name: item.name,
            fileName: item.fileName,
            kind: "audio",
            category: "audio",
            source: "container",
            url: item.url,
            relativePath: relPath,
            sizeBytes: item.sizeBytes,
            mtimeMs: item.mtimeMs,
            uploaded: isUploaded,
            file: existing?.file ?? null,
            element: null,
            texture: null,
          });
        }
      } else if (!unchanged) {
        const meta = {
          sizeBytes: item.sizeBytes,
          mtimeMs: item.mtimeMs,
          uploaded: isUploaded,
        };
        if (item.kind === "video") {
          tasks.push(
            this.loadVideoAsset(
              item.id,
              item.name,
              item.fileName,
              item.url,
              item.category,
              "container",
              relPath,
              null,
              meta
            )
          );
        } else {
          tasks.push(
            this.loadImageAsset(
              item.id,
              item.name,
              item.fileName,
              item.url,
              item.category,
              "container",
              relPath,
              null,
              meta
            )
          );
        }
      }
    }

    this.bundledAudioEntries = audioEntries;
    await Promise.all(tasks);
  }

  public async loadContainerAssets(
    forceRefresh = false
  ): Promise<BundledAssetsManifest | null> {
    if (window.location.protocol === "file:") {
      await this.preloadApparelAssets();
      return null;
    }

    try {
      const res = await fetch(`/api/assets.json?ts=${Date.now()}`, {
        cache: "no-store",
      });
      if (!res.ok) {
        await this.preloadApparelAssets();
        return null;
      }
      const manifest = (await res.json()) as BundledAssetsManifest;
      const items = Array.isArray(manifest.items) ? manifest.items : [];
      await this.applyManifest(items, forceRefresh);
      this.lastManifestSignature = this.computeManifestSignature(items);
      return manifest;
    } catch {
      await this.preloadApparelAssets();
      return null;
    }
  }

  public async registerAudioFile(file: File): Promise<MediaAsset> {
    const safeName = sanitizeUploadFileName(file.name);
    const saved = await this.persistAssetToContainer(file, "audio");
    const relPath = saved?.relativePath || `assets/audio/${safeName}`;
    const id = saved?.id || buildBundledAssetId("audio", `audio/${safeName}`);
    const objectUrl = URL.createObjectURL(file);
    const url = saved?.url || objectUrl;
    const prev = this.assets.get(id);
    if (prev && prev.objectUrl && prev.objectUrl.startsWith("blob:")) {
      URL.revokeObjectURL(prev.objectUrl);
    }

    this.uploadedIds.add(id);
    const asset: MediaAsset = {
      id,
      name: saved?.name || formatAssetDisplayName(safeName),
      fileName: saved?.fileName || safeName,
      kind: "audio",
      category: "audio",
      source: saved ? "container" : "uploaded",
      url,
      objectUrl,
      relativePath: relPath,
      sizeBytes: saved?.sizeBytes ?? file.size,
      mtimeMs: saved?.mtimeMs ?? Date.now(),
      uploaded: true,
      file,
      element: null,
      texture: null,
    };
    this.assets.set(id, asset);

    const entry: BundledAssetEntry = saved || {
      id,
      name: asset.name,
      fileName: asset.fileName || safeName,
      category: "audio",
      kind: "audio",
      url,
      relativePath: relPath,
      sizeBytes: file.size,
      mtimeMs: asset.mtimeMs,
      source: "container",
    };
    const existingIdx = this.bundledAudioEntries.findIndex((e) => e.id === id);
    if (existingIdx >= 0) {
      this.bundledAudioEntries[existingIdx] = entry;
    } else {
      this.bundledAudioEntries.push(entry);
    }
    this.lastManifestSignature = "";
    return asset;
  }

  public async ingestFiles(
    fileList: FileList | File[],
    preferredCategory?: AssetCategory
  ): Promise<string[]> {
    const addedIds: string[] = [];
    this.lastIngestErrors = [];

    const tasks = Array.from(fileList).map(async (file) => {
      const inferred = inferAssetKindFromExtension(file.name);
      const kind = file.type.startsWith("video/")
        ? "video"
        : file.type.startsWith("audio/")
          ? "audio"
          : file.type.startsWith("image/")
            ? "image"
            : inferred;

      if (!kind) {
        this.lastIngestErrors.push(`${file.name}: unsupported file format`);
        return;
      }

      if (kind === "audio") {
        const audioAsset = await this.registerAudioFile(file);
        addedIds.push(audioAsset.id);
        return;
      }

      const category = normalizeAssetCategory(
        preferredCategory === "backgrounds"
          ? "backgrounds"
          : kind === "video"
            ? "videos"
            : "images",
        kind
      );

      const safeName = sanitizeUploadFileName(file.name);
      const saved = await this.persistAssetToContainer(file, category);
      const relPath = saved?.relativePath || `assets/${category}/${safeName}`;
      const id = saved?.id || buildBundledAssetId(category, `${category}/${safeName}`);
      const name = saved?.name || formatAssetDisplayName(safeName);
      const displayUrl = saved ? saved.url : URL.createObjectURL(file);
      const source: AssetSource = saved ? "container" : "uploaded";
      const meta = {
        sizeBytes: saved?.sizeBytes ?? file.size,
        mtimeMs: saved?.mtimeMs ?? Date.now(),
        uploaded: true,
      };

      const ok =
        kind === "image"
          ? await this.loadImageAsset(
              id,
              name,
              saved?.fileName || safeName,
              displayUrl,
              category,
              source,
              relPath,
              file,
              meta
            )
          : await this.loadVideoAsset(
              id,
              name,
              saved?.fileName || safeName,
              displayUrl,
              category,
              source,
              relPath,
              file,
              meta
            );

      if (ok) {
        addedIds.push(id);
      } else {
        this.lastIngestErrors.push(`${file.name}: unable to decode ${kind}`);
      }
    });

    await Promise.all(tasks);
    if (addedIds.length > 0) {
      this.lastManifestSignature = "";
    }
    return addedIds;
  }

  public async getAssetBlob(asset: MediaAsset): Promise<Blob | null> {
    if (asset.file) {
      return asset.file;
    }
    if (!asset.url) return null;
    try {
      const res = await fetch(asset.url);
      if (!res.ok) return null;
      return await res.blob();
    } catch {
      return null;
    }
  }

  public preloadApparelAssets(): Promise<void> {
    if (APPAREL_MEDIA_MANIFEST.length === 0) return Promise.resolve();
    return Promise.all(
      APPAREL_MEDIA_MANIFEST.map((item) =>
        this.loadImageAsset(
          item.id,
          item.name,
          item.file,
          resolveBundledAssetUrl(item.file),
          "images",
          "container",
          `assets/aistudio/${item.file}`,
          null
        )
      )
    ).then(() => undefined);
  }

  public drawVideoFrame(asset: MediaAsset): void {
    if (
      asset.kind !== "video" ||
      !(asset.element instanceof HTMLVideoElement) ||
      !asset.canvas ||
      !asset.ctx ||
      !asset.texture
    ) {
      return;
    }
    const vid = asset.element;
    if (vid.readyState < 2 || vid.videoWidth <= 0 || vid.videoHeight <= 0) {
      return;
    }
    if (
      asset.canvas.width !== vid.videoWidth ||
      asset.canvas.height !== vid.videoHeight
    ) {
      asset.canvas.width = vid.videoWidth;
      asset.canvas.height = vid.videoHeight;
      asset.texture.source.resize(vid.videoWidth, vid.videoHeight);
    }
    asset.ctx.clearRect(0, 0, asset.canvas.width, asset.canvas.height);
    asset.ctx.drawImage(
      vid,
      0,
      0,
      asset.canvas.width,
      asset.canvas.height
    );
    asset.texture.source.update();
  }

  public dispose(): void {
    for (const asset of this.assets.values()) {
      disposeMediaAssetResources(asset);
    }
    this.assets.clear();
    this.uploadedIds.clear();
  }
}
