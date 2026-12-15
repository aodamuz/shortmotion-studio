import JSZip from "jszip";
import {
  collectReferencedAssetIds,
  sanitizeScriptForPortableJson,
} from "@studio/core/assets-catalog";
import { getStageDimensions } from "@studio/core/math";
import type { MediaManager } from "@studio/media/media-manager";
import type { ProjectScript } from "@studio/types";

export interface BundleExportResult {
  fileName: string;
  bundledCount: number;
  missingIds: string[];
}

function triggerDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function buildPortableProjectJson(
  script: ProjectScript,
  mediaManager: MediaManager
): ProjectScript {
  return sanitizeScriptForPortableJson(script, mediaManager.getMap());
}

export function downloadProjectJsonOnly(
  script: ProjectScript,
  mediaManager: MediaManager
): string {
  const dims = getStageDimensions(script.aspectRatio);
  const portable = buildPortableProjectJson(script, mediaManager);
  const jsonText = JSON.stringify(portable, null, 2);
  const fileName = `shortmotion-${dims.fileTag}-project.json`;
  const blob = new Blob([jsonText], { type: "application/json;charset=utf-8" });
  triggerDownload(blob, fileName);
  return fileName;
}

export async function exportProjectBundleZip(
  script: ProjectScript,
  mediaManager: MediaManager
): Promise<BundleExportResult> {
  const dims = getStageDimensions(script.aspectRatio);
  const portable = buildPortableProjectJson(script, mediaManager);
  const referencedIds = collectReferencedAssetIds(portable);

  const zip = new JSZip();
  let bundledCount = 0;
  const missingIds: string[] = [];
  const includedPaths: string[] = [];

  for (const id of referencedIds) {
    if (id === "procedural-core") continue;
    const asset = mediaManager.get(id);
    if (!asset || asset.kind === "procedural") {
      missingIds.push(id);
      continue;
    }

    const blob = await mediaManager.getAssetBlob(asset);
    if (!blob) {
      missingIds.push(id);
      continue;
    }

    const internalPath =
      asset.relativePath ||
      portable.assetPaths?.[id] ||
      `media/${asset.category}/${asset.fileName || asset.name}`;
    const zipEntryPath = internalPath.replace(/^\/+/, "");
    zip.file(zipEntryPath, blob);
    includedPaths.push(zipEntryPath);
    bundledCount += 1;
  }

  zip.file("project.json", JSON.stringify(portable, null, 2));

  const readmeLines = [
    "ShortMotion — Paquete de Proyecto Portable",
    "==========================================",
    "",
    `Título: ${portable.title}`,
    `Formato: ${portable.aspectRatio} (${dims.width}x${dims.height})`,
    `FPS: ${portable.fps}`,
    `Duración: ${portable.duration}s`,
    "",
    "Contenido incluido:",
    "- project.json (rutas limpias de servidor /api/media/... sin URLs temporales)",
    ...includedPaths.map((p: string) => `- ${p}`),
    ...(missingIds.length > 0
      ? [
          "",
          "Referencias no encontradas al exportar:",
          ...missingIds.map((id: string) => `- ${id}`),
        ]
      : []),
    "",
    "Cómo restaurar en tu proyecto Astro (modo server):",
    "1. Copia el contenido de la carpeta media/ dentro de storage/media/.",
    "2. Abre ShortMotion, pulsa JSON y pega el contenido de project.json.",
    "3. Pulsa Refresh en la pestaña Media si acabas de copiar nuevos archivos.",
    "",
  ];
  zip.file("README.txt", readmeLines.join("\n"));

  const zipBlob = await zip.generateAsync({ type: "blob" });
  const fileName = `shortmotion-${dims.fileTag}-bundle.zip`;
  triggerDownload(zipBlob, fileName);

  return { fileName, bundledCount, missingIds };
}
