import type { APIRoute } from "astro";
import fs from "node:fs";
import path from "node:path";
import {
  buildBundledAssetId,
  formatAssetDisplayName,
  inferAssetKindFromExtension,
  KNOWN_ASSET_DIRECTORIES,
  normalizeAssetCategory,
} from "../../studio/core/assets-catalog";
import type { BundledAssetEntry, BundledAssetsManifest } from "../../studio/types";

export const prerender = true;

function scanDirectoryRecursive(
  baseAssetsDir: string,
  currentDir: string,
  topFolder: string,
  out: BundledAssetEntry[]
): void {
  if (!fs.existsSync(currentDir)) return;
  const entries = fs.readdirSync(currentDir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name.startsWith(".")) continue;
    const fullPath = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      const nextTop = topFolder || entry.name;
      scanDirectoryRecursive(baseAssetsDir, fullPath, nextTop, out);
      continue;
    }
    const kind = inferAssetKindFromExtension(entry.name);
    if (!kind) continue;

    const category = normalizeAssetCategory(topFolder, kind);
    const relFromAssets = path
      .relative(baseAssetsDir, fullPath)
      .split(path.sep)
      .join("/");
    const url = `/assets/${relFromAssets.split("/").map(encodeURIComponent).join("/")}`;
    const stat = fs.statSync(fullPath);

    out.push({
      id: buildBundledAssetId(category, relFromAssets),
      name: formatAssetDisplayName(entry.name),
      fileName: entry.name,
      category,
      kind,
      url,
      relativePath: `assets/${relFromAssets}`,
      sizeBytes: stat.size,
      mtimeMs: Math.round(stat.mtimeMs),
      source: "container",
    });
  }
}

export const GET: APIRoute = async () => {
  const assetsRoot = path.resolve(process.cwd(), "public", "assets");
  const items: BundledAssetEntry[] = [];

  if (fs.existsSync(assetsRoot)) {
    scanDirectoryRecursive(assetsRoot, assetsRoot, "", items);
  }

  items.sort((a, b) => {
    if (a.category !== b.category) {
      return a.category.localeCompare(b.category);
    }
    return a.name.localeCompare(b.name);
  });

  const payload: BundledAssetsManifest = {
    root: "public/assets",
    categories: [...KNOWN_ASSET_DIRECTORIES],
    items,
  };

  return new Response(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
};
