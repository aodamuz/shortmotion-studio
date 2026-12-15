import * as PIXI from "pixi.js";
import { APPAREL_MEDIA_MANIFEST } from "../core/presets";
import { drawProceduralProductFrame } from "../renderer/procedural-product";
import type { MediaAsset } from "../types";

export function resolveBundledAssetUrl(fileName: string): string {
  const prefix =
    window.location.protocol === "file:"
      ? "public/assets/aistudio/"
      : "/assets/aistudio/";
  return `${prefix}${fileName}`;
}

export class MediaManager {
  private readonly assets = new Map<string, MediaAsset>();

  constructor() {
    this.assets.set("procedural-core", {
      id: "procedural-core",
      name: "AERO-X1 Hardware Core (Procedural)",
      kind: "procedural",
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

  public values(): MediaAsset[] {
    return Array.from(this.assets.values());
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

  public async ingestFiles(fileList: FileList | File[]): Promise<void> {
    const files = Array.from(fileList);
    for (const file of files) {
      const url = URL.createObjectURL(file);
      const cleanId =
        `${file.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}-${Math.floor(Math.random() * 900 + 100)}`;

      if (file.type.startsWith("image/")) {
        await new Promise<void>((resolve) => {
          const img = new Image();
          img.onload = () => {
            this.assets.set(cleanId, {
              id: cleanId,
              name: file.name,
              kind: "image",
              url,
              element: img,
              texture: PIXI.Texture.from(img),
            });
            resolve();
          };
          img.onerror = () => resolve();
          img.src = url;
        });
      } else if (file.type.startsWith("video/")) {
        await new Promise<void>((resolve) => {
          const vid = document.createElement("video");
          vid.muted = true;
          vid.playsInline = true;
          vid.preload = "auto";
          vid.src = url;
          vid.onloadeddata = () => {
            const vc = document.createElement("canvas");
            vc.width = vid.videoWidth || 720;
            vc.height = vid.videoHeight || 1280;
            const vctx = vc.getContext("2d");
            vctx?.drawImage(vid, 0, 0, vc.width, vc.height);
            this.assets.set(cleanId, {
              id: cleanId,
              name: file.name,
              kind: "video",
              url,
              element: vid,
              canvas: vc,
              ctx: vctx,
              texture: PIXI.Texture.from(vc),
              duration: vid.duration || 5,
            });
            resolve();
          };
          vid.onerror = () => resolve();
        });
      }
    }
  }

  public preloadApparelAssets(): Promise<void> {
    if (APPAREL_MEDIA_MANIFEST.length === 0) return Promise.resolve();

    const tasks = APPAREL_MEDIA_MANIFEST.map(
      (item) =>
        new Promise<void>((resolve) => {
          const img = new Image();
          const url = resolveBundledAssetUrl(item.file);
          img.onload = () => {
            this.assets.set(item.id, {
              id: item.id,
              name: item.name,
              kind: "image",
              url,
              element: img,
              texture: PIXI.Texture.from(img),
            });
            resolve();
          };
          img.onerror = () => resolve();
          img.src = url;
        })
    );

    return Promise.all(tasks).then(() => undefined);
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
