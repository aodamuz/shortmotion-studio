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

async function fileToBase64(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export class MediaManager {
  private readonly assets = new Map<string, MediaAsset>();
  private bundledAudioEntries: BundledAssetEntry[] = [];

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
      asset.texture = PIXI.Texture.from(canvas);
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
      const dataBase64 = await fileToBase64(file);
      const res = await fetch("/api/upload-asset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fileName: safeName,
          category,
          dataBase64,
        }),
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
    revokeOnError: boolean
  ): Promise<void> {
    if (source === "container" && !file && this.assets.has(id)) {
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        this.assets.set(id, {
          id,
          name,
          fileName,
          kind: "image",
          category,
          source,
          url,
          relativePath,
          file,
          element: img,
          texture: PIXI.Texture.from(img),
        });
        resolve();
      };
      img.onerror = () => {
        if (revokeOnError) URL.revokeObjectURL(url);
        resolve();
      };
      img.src = url;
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
    revokeOnError: boolean
  ): Promise<void> {
    if (source === "container" && !file && this.assets.has(id)) {
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      const vid = document.createElement("video");
      vid.muted = true;
      vid.loop = true;
      vid.playsInline = true;
      vid.preload = "auto";
      vid.src = url;
      vid.onloadeddata = () => {
        const vc = document.createElement("canvas");
        vc.width = vid.videoWidth || 720;
        vc.height = vid.videoHeight || 1280;
        const vctx = vc.getContext("2d");
        vctx?.drawImage(vid, 0, 0, vc.width, vc.height);
        this.assets.set(id, {
          id,
          name,
          fileName,
          kind: "video",
          category,
          source,
          url,
          relativePath,
          file,
          element: vid,
          canvas: vc,
          ctx: vctx,
          texture: PIXI.Texture.from(vc),
          duration: vid.duration || 5,
        });
        resolve();
      };
      vid.onerror = () => {
        if (revokeOnError) URL.revokeObjectURL(url);
        resolve();
      };
    });
  }

  public async loadContainerAssets(): Promise<BundledAssetsManifest | null> {
    if (window.location.protocol === "file:") {
      await this.preloadApparelAssets();
      return null;
    }

    try {
      const res = await fetch("/api/assets.json", { cache: "no-store" });
      if (!res.ok) {
        await this.preloadApparelAssets();
        return null;
      }
      const manifest = (await res.json()) as BundledAssetsManifest;
      const items = Array.isArray(manifest.items) ? manifest.items : [];
      const audioEntries: BundledAssetEntry[] = [];
      const tasks: Array<Promise<void>> = [];

      for (const item of items) {
        const relPath = item.relativePath || `assets/${item.category}/${item.fileName}`;
        if (item.kind === "audio") {
          audioEntries.push(item);
          this.assets.set(item.id, {
            id: item.id,
            name: item.name,
            fileName: item.fileName,
            kind: "audio",
            category: "audio",
            source: "container",
            url: item.url,
            relativePath: relPath,
            element: null,
            texture: null,
          });
        } else if (item.kind === "video") {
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
              false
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
              false
            )
          );
        }
      }

      this.bundledAudioEntries = audioEntries;
      await Promise.all(tasks);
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
    const url = saved?.url || `/assets/audio/${encodeURIComponent(safeName)}`;
    const asset: MediaAsset = {
      id,
      name: saved?.name || formatAssetDisplayName(safeName),
      fileName: saved?.fileName || safeName,
      kind: "audio",
      category: "audio",
      source: saved ? "container" : "uploaded",
      url,
      relativePath: relPath,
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
      source: "container",
    };
    const existingIdx = this.bundledAudioEntries.findIndex((e) => e.id === id);
    if (existingIdx >= 0) {
      this.bundledAudioEntries[existingIdx] = entry;
    } else {
      this.bundledAudioEntries.push(entry);
    }
    return asset;
  }

  public async ingestFiles(
    fileList: FileList | File[],
    preferredCategory?: AssetCategory
  ): Promise<string[]> {
    const addedIds: string[] = [];
    const tasks = Array.from(fileList).map(async (file) => {
      const inferred = inferAssetKindFromExtension(file.name);
      const kind = file.type.startsWith("video/")
        ? "video"
        : file.type.startsWith("audio/")
          ? "audio"
          : file.type.startsWith("image/")
            ? "image"
            : inferred;

      if (!kind) return;

      if (kind === "audio") {
        const audioAsset = await this.registerAudioFile(file);
        addedIds.push(audioAsset.id);
        return;
      }

      const category = normalizeAssetCategory(
        preferredCategory &&
          preferredCategory !== "all" &&
          preferredCategory !== "uploaded" &&
          preferredCategory !== "procedural"
          ? preferredCategory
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

      if (kind === "image") {
        await this.loadImageAsset(
          id,
          name,
          saved?.fileName || safeName,
          displayUrl,
          category,
          source,
          relPath,
          file,
          !saved
        );
      } else {
        await this.loadVideoAsset(
          id,
          name,
          saved?.fileName || safeName,
          displayUrl,
          category,
          source,
          relPath,
          file,
          !saved
        );
      }
      addedIds.push(id);
    });
    await Promise.all(tasks);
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
          null,
          false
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
    asset.ctx.clearRect(0, 0, asset.canvas.width, asset.canvas.height);
    asset.ctx.drawImage(
      asset.element,
      0,
      0,
      asset.canvas.width,
      asset.canvas.height
    );
    asset.texture.source.update();
  }

  public dispose(): void {
    for (const asset of this.assets.values()) {
      if (asset.url.startsWith("blob:")) {
        URL.revokeObjectURL(asset.url);
      }
    }
    this.assets.clear();
  }
}
