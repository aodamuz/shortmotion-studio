import type { APIContext, APIRoute } from "astro";
import {
  MAX_MEDIA_UPLOAD_BYTES,
  MediaUploadValidationError,
  saveUploadedMediaBytes,
} from "@studio/server/media-storage";

function jsonResponse(status: number, payload: unknown): Response {
  return new Response(JSON.stringify(payload, null, 2), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

export const POST: APIRoute = async ({ request }: APIContext) => {
  try {
    const contentLengthHeader = request.headers.get("content-length");
    if (contentLengthHeader) {
      const declaredLen = Number.parseInt(contentLengthHeader, 10);
      if (Number.isFinite(declaredLen) && declaredLen > MAX_MEDIA_UPLOAD_BYTES + 1024 * 1024) {
        return jsonResponse(413, {
          error: "File exceeds maximum allowed upload size.",
        });
      }
    }

    const contentType = (request.headers.get("content-type") || "").toLowerCase();
    let rawName = "";
    let rawCategory = "";
    let bytes: Uint8Array;

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const uploaded = formData.get("file");
      if (!(uploaded instanceof File)) {
        return jsonResponse(400, { error: "Missing 'file' field in multipart payload." });
      }
      rawName = uploaded.name || "";
      const formCat = formData.get("category");
      rawCategory = typeof formCat === "string" ? formCat.trim() : "";
      bytes = new Uint8Array(await uploaded.arrayBuffer());
    } else if (contentType.includes("application/octet-stream")) {
      const headerName = request.headers.get("x-file-name") || "";
      try {
        rawName = decodeURIComponent(headerName).trim();
      } catch {
        return jsonResponse(400, { error: "Invalid X-File-Name encoding." });
      }
      rawCategory = (request.headers.get("x-asset-category") || "").trim();
      bytes = new Uint8Array(await request.arrayBuffer());
    } else {
      return jsonResponse(415, {
        error: "Unsupported Content-Type. Expected multipart/form-data or application/octet-stream.",
      });
    }

    const saved = await saveUploadedMediaBytes(rawName, rawCategory, bytes);
    return jsonResponse(200, saved);
  } catch (err) {
    if (err instanceof MediaUploadValidationError) {
      return jsonResponse(err.status, { error: err.message });
    }
    return jsonResponse(500, {
      error: err instanceof Error ? err.message : "Unable to persist uploaded asset.",
    });
  }
};
