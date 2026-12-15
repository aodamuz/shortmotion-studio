import type { APIRoute } from "astro";
import { listStoredMediaAssets } from "@studio/server/media-storage";

export const GET: APIRoute = async () => {
  const payload = await listStoredMediaAssets();
  return new Response(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
};
