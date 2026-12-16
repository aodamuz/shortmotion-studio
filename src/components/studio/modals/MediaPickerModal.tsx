import { useEffect, useMemo, useRef, useState } from "react";
import { matchesAssetCategoryFilter } from "@studio/core/assets-catalog";
import { useProjectStore } from "@studio/store/project-store";
import { studioRuntime } from "@studio/studio-runtime";
import type { AssetCategory } from "@studio/types";

export default function MediaPickerModal() {
  const target = useProjectStore((s) => s.mediaPickerTarget);
  const assets = useProjectStore((s) => s.assets);
  const uploadStatus = useProjectStore((s) => s.mediaUploadStatus);

  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<AssetCategory>("all");
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!target) return;
    setQuery("");
    if (target.mode === "video") setFilter("videos");
    else if (target.mode === "image") setFilter("images");
    else if (target.mode === "audio-clip") setFilter("audio");
    else setFilter("all");

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") studioRuntime.closeMediaPicker();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [target]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return assets.filter((a) => {
      if (a.kind === "procedural") return false;
      if (target?.mode === "audio-clip" && a.kind !== "audio") return false;
      if (target?.mode === "video" && a.kind !== "video") return false;
      if (target?.mode === "image" && a.kind !== "image") return false;
      if (
        target?.mode === "background" &&
        a.kind !== "image" &&
        a.kind !== "video"
      ) {
        return false;
      }
      if (
        filter !== "all" &&
        !matchesAssetCategoryFilter(a.category, filter, a.uploaded)
      ) {
        return false;
      }
      if (q && !a.name.toLowerCase().includes(q) && !(a.fileName || "").toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [assets, filter, query, target]);

  if (!target) return null;

  const titleByMode: Record<typeof target.mode, string> = {
    background: "Seleccionar Fondo de Galería",
    video: "Seleccionar Video de Galería",
    image: "Seleccionar Imagen de Galería",
    "audio-clip": "Seleccionar Audio de Galería",
  };

  const acceptAttr =
    target.mode === "audio-clip"
      ? "audio/*,.mp3,.wav,.m4a,.ogg,.aac,.flac"
      : target.mode === "video"
        ? "video/*,.mp4,.webm,.mov"
        : target.mode === "image"
          ? "image/*,.png,.jpg,.jpeg,.webp,.gif,.svg"
          : "image/*,video/*,.png,.jpg,.jpeg,.webp,.mp4,.webm,.mov";

  const uploadCategory =
    target.mode === "audio-clip"
      ? "audio"
      : target.mode === "video"
        ? "videos"
        : target.mode === "background"
          ? "backgrounds"
          : "images";

  const handleUploadAndSelect = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const ids = await studioRuntime.ingestMediaFiles(files, uploadCategory);
    if (ids.length > 0) {
      await studioRuntime.assignMediaPickerAsset(ids[0]);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="media-picker-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) studioRuntime.closeMediaPicker();
      }}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="w-full max-w-2xl bg-studio-panel border border-white/15 rounded-xl shadow-2xl flex flex-col max-h-modal overflow-hidden">
        <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between gap-3">
          <h2
            id="media-picker-title"
            className="font-display font-bold text-sm text-white"
          >
            {titleByMode[target.mode]}
          </h2>
          <div className="flex items-center gap-2">
            {target.mode !== "audio-clip" && (
              <button
                type="button"
                onClick={() => void studioRuntime.assignMediaPickerAsset("")}
                className="px-2.5 py-1 rounded bg-studio-surface hover:bg-studio-elevated border border-white/10 text-xs text-slate-300 cursor-pointer"
              >
                Dejar en blanco
              </button>
            )}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-3 py-1 rounded bg-studio-accent hover:bg-studio-accentHover text-xs font-semibold text-white cursor-pointer"
            >
              + Subir archivo
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept={acceptAttr}
              className="hidden"
              onChange={(e) => {
                void handleUploadAndSelect(e.target.files);
                e.target.value = "";
              }}
            />
            <button
              type="button"
              onClick={() => studioRuntime.closeMediaPicker()}
              className="text-xs text-slate-400 hover:text-white px-2 py-1 cursor-pointer"
            >
              Cerrar
            </button>
          </div>
        </div>

        <div className="px-4 py-2.5 border-b border-white/10 bg-studio-bar/60 flex items-center gap-2 flex-wrap">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar archivo por nombre..."
            className="flex-1 min-w-44 bg-studio-surface border border-white/10 rounded px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-studio-accent"
          />
          {target.mode === "background" && (
            <div className="flex items-center gap-1">
              {(["all", "backgrounds", "images", "videos"] as AssetCategory[]).map(
                (cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setFilter(cat)}
                    className={`px-2 py-1 rounded text-2xs font-medium cursor-pointer ${
                      filter === cat
                        ? "bg-studio-elevated text-white"
                        : "text-slate-400 hover:text-white"
                    }`}
                  >
                    {cat === "all"
                      ? "Todos"
                      : cat === "backgrounds"
                        ? "Fondos"
                        : cat === "images"
                          ? "Imágenes"
                          : "Videos"}
                  </button>
                )
              )}
            </div>
          )}
        </div>

        {uploadStatus && (
          <div
            className={`px-4 py-1.5 text-2xs border-b border-white/10 ${
              uploadStatus.isError
                ? "bg-rose-950/60 text-rose-200"
                : "bg-sky-950/40 text-sky-200"
            }`}
          >
            {uploadStatus.message}
          </div>
        )}

        <div className="p-4 flex-1 min-h-60 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          {target.mode === "audio-clip" && (
            <button
              type="button"
              onClick={() => void studioRuntime.assignMediaPickerAsset("demo-beat")}
              className="p-2.5 rounded-lg bg-studio-card border border-sky-500/30 hover:border-sky-400 text-left flex flex-col gap-1.5 cursor-pointer"
            >
              <div className="h-16 rounded bg-sky-950/50 flex items-center justify-center text-xs font-mono text-sky-300">
                BEAT 128
              </div>
              <div className="text-xs font-semibold text-white truncate">
                Demo Beat 128 BPM
              </div>
              <div className="text-2xs text-slate-400">Generado en vivo</div>
            </button>
          )}

          {filtered.map((asset) => {
            const thumb = asset.objectUrl || asset.url;
            return (
              <button
                key={asset.id}
                type="button"
                onClick={() => void studioRuntime.assignMediaPickerAsset(asset.id)}
                className="p-2 rounded-lg bg-studio-card border border-white/10 hover:border-studio-accent text-left flex flex-col gap-1.5 cursor-pointer transition-colors"
              >
                {asset.kind === "image" && thumb ? (
                  <img
                    src={thumb}
                    alt={asset.name}
                    loading="lazy"
                    className="w-full h-20 rounded object-cover bg-studio-surface"
                  />
                ) : (
                  <div className="w-full h-20 rounded bg-studio-surface flex items-center justify-center text-xs font-mono text-slate-300">
                    {asset.kind === "video"
                      ? `VIDEO${asset.duration ? ` · ${asset.duration.toFixed(1)}s` : ""}`
                      : "AUDIO"}
                  </div>
                )}
                <div className="text-xs font-medium text-slate-100 truncate w-full">
                  {asset.name}
                </div>
                <div className="text-2xs text-slate-400 truncate w-full">
                  {asset.category}
                </div>
              </button>
            );
          })}

          {filtered.length === 0 && target.mode !== "audio-clip" && (
            <div className="col-span-full py-10 text-center text-xs text-slate-400">
              No hay archivos en esta vista. Pulsa <strong className="text-white">+ Subir archivo</strong> para añadir uno directamente a la galería.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
