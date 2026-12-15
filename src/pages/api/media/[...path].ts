import type { APIRoute } from "astro";
import { createMediaStreamResponse } from "@studio/server/media-storage";

export const GET: APIRoute = async ({ params, request }) => {
  return createMediaStreamResponse(request, params.path || "");
};

export const HEAD: APIRoute = async ({ params, request }) => {
  return createMediaStreamResponse(request, params.path || "");
};
