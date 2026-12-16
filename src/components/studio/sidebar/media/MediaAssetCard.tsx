import { memo, useEffect, useState } from "react";
import type { MediaAssetSummary } from "@studio/store/project-store";
import { studioRuntime } from "@studio/studio-runtime";

interface MediaAssetCardProps {
  asset: MediaAssetSummary;
}

export default memo(function MediaAssetCard({ asset }: MediaAssetCardProps) {
  const [imgError, setImgError] = useState(false);

  const cacheBustedUrl = asset.mtimeMs
    ? `${asset.url}${asset.url.includes("?") ? "&" : "?"}v=${asset.mtimeMs}`
    : asset.url;
  const thumbSrc = asset.objectUrl || cacheBustedUrl;

  useEffect(() => {
    setImgError(false);
  }, [thumbSrc]);

  return (
    <div className="p-2 rounded-lg bg-studio-card border border-white/10 flex items-center gap-2.5">
      {asset.kind === "image" && asset.url && !imgError ? (
        <img
          src={thumbSrc}
          alt={asset.name}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="w-11 h-11 rounded object-cover bg-studio-surface shrink-0"
        />
      ) : (
        <div className="w-11 h-11 rounded bg-studio-surface border border-white/10 flex items-center justify-center text-2xs font-mono text-slate-400 shrink-0">
          {asset.kind === "audio"
            ? "AUD"
            : asset.kind === "video"
              ? "VID"
              : "3D"}
        </div>
      )}

      <div className="min-w-0 flex-1 flex flex-col gap-1.5">
        <div className="min-w-0">
          <div className="text-xs font-medium text-slate-200 truncate">
            {asset.name}
          </div>
          <div className="text-2xs text-slate-400 truncate">
            {asset.category} · {asset.uploaded ? "subido" : asset.source}
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {asset.kind === "audio" ? (
            <button
              type="button"
              onClick={() => void studioRuntime.addAudioClipFromAsset(asset.id, 0)}
              className="px-2 py-0.5 text-2xs font-semibold bg-studio-elevated hover:bg-studio-hover text-sky-300 rounded border border-sky-500/30 shrink-0 cursor-pointer"
            >
              + Pista Audio
            </button>
          ) : asset.kind === "video" ? (
            <>
              <button
                type="button"
                onClick={() => {
                  studioRuntime.updateSelectedMarker({
                    layers: {
                      video: {
                        mediaId: asset.id,
                        naturalDuration: asset.duration,
                        visible: true,
                      },
                    },
                  });
                  studioRuntime.switchSidebarTab("scenes");
                }}
                className="px-2 py-0.5 text-2xs font-semibold bg-studio-elevated hover:bg-studio-hover text-slate-100 rounded border border-white/10 shrink-0 cursor-pointer"
              >
                Capa Video
              </button>
              <button
                type="button"
                onClick={() => {
                  studioRuntime.updateSelectedMarker({
                    layers: {
                      background: { mode: "media", mediaId: asset.id, visible: true },
                    },
                  });
                  studioRuntime.switchSidebarTab("scenes");
                }}
                className="px-2 py-0.5 text-2xs font-semibold bg-studio-surface hover:bg-studio-elevated text-sky-300 rounded border border-sky-500/30 shrink-0 cursor-pointer"
              >
                Capa Fondo
              </button>
            </>
          ) : asset.kind === "image" ? (
            <>
              <button
                type="button"
                onClick={() => {
                  studioRuntime.updateSelectedMarker({
                    layers: { image: { mediaId: asset.id, visible: true } },
                  });
                  studioRuntime.switchSidebarTab("scenes");
                }}
                className="px-2 py-0.5 text-2xs font-semibold bg-studio-elevated hover:bg-studio-hover text-slate-100 rounded border border-white/10 shrink-0 cursor-pointer"
              >
                Capa Imagen
              </button>
              <button
                type="button"
                onClick={() => {
                  studioRuntime.updateSelectedMarker({
                    layers: {
                      background: { mode: "media", mediaId: asset.id, visible: true },
                    },
                  });
                  studioRuntime.switchSidebarTab("scenes");
                }}
                className="px-2 py-0.5 text-2xs font-semibold bg-studio-surface hover:bg-studio-elevated text-sky-300 rounded border border-sky-500/30 shrink-0 cursor-pointer"
              >
                Capa Fondo
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => {
                studioRuntime.updateSelectedMarker({
                  layers: {
                    procedural: { preset: "aero-core", visible: true },
                  },
                });
                studioRuntime.switchSidebarTab("scenes");
              }}
              className="px-2 py-0.5 text-2xs font-semibold bg-studio-elevated hover:bg-studio-hover text-slate-100 rounded border border-white/10 shrink-0 cursor-pointer"
            >
              Capa 3D
            </button>
          )}
        </div>
      </div>
    </div>
  );
});
