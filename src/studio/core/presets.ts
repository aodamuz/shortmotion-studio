import type {
  BackgroundWorld,
  MediaManifestItem,
  ProjectPalette,
  ProjectScript,
  SceneMarker,
} from "@studio/types";
import { clamp, normalizeAngleDeg, normalizeAspectRatio } from "./math";

const VALID_BG_WORLDS: Record<BackgroundWorld, true> = {
  "sonic-shockwave": true,
  "acoustic-chamber": true,
  "hyper-tunnel": true,
  "aurora-stage": true,
  "liquid-prism": true,
  "cyber-matrix": true,
  "solar-flare": true,
  "starfield-warp": true,
  "neon-equalizer": true,
  "vortex-spiral": true,
  "plasma-waves": true,
  "retro-sunset": true,
  "glitch-grid": true,
};

export function resolveBgWorld(
  content: Record<string, unknown> | undefined,
  markerType: string
): BackgroundWorld {
  const rawWorld = content?.bgWorld;
  if (typeof rawWorld === "string" && rawWorld in VALID_BG_WORLDS) {
    return rawWorld as BackgroundWorld;
  }
  const gm = typeof content?.gridMode === "string" ? content.gridMode : "";
  if (gm === "perspective-grid") return "hyper-tunnel";
  if (gm === "halo") return "acoustic-chamber";
  if (markerType === "cta-closer") return "aurora-stage";
  if (markerType === "portal-climax") return "hyper-tunnel";
  if (markerType === "product-showcase") return "acoustic-chamber";
  return "sonic-shockwave";
}

export const APPAREL_MEDIA_MANIFEST: MediaManifestItem[] = [
  { id: "camiseta-boss-roja", name: "Camiseta BOSS Roja", file: "Camisetas__24__a10edd25.jpeg", category: "tee" },
  { id: "camiseta-nike-mostaza", name: "Camiseta Nike Mostaza", file: "Camisetas__66__81ebfaa0.jpeg", category: "tee" },
  { id: "camiseta-fox-arena", name: "Camiseta FOX Arena", file: "Camisetas__69__ff528128.jpeg", category: "tee" },
  { id: "camiseta-puma-terracota", name: "Camiseta Puma Terracota", file: "Camisetas__81__205482fa.jpeg", category: "tee" },
  { id: "camiseta-amiri-azul", name: "Camiseta Amiri Azul", file: "Camisetas__106__223505a4.jpeg", category: "tee" },
  { id: "camiseta-nike-air-negra", name: "Camiseta Air Nike Negra", file: "Camisetas__134__3d78e244.jpeg", category: "tee" },
  { id: "camiseta-dior-blanca", name: "Camiseta Dior Blanca", file: "Camisetas__144__6eb665c6.jpeg", category: "tee" },
  { id: "short-nike-verde", name: "Short Nike Verde Oliva", file: "Shorts__1__85b30c3e.jpg", category: "short" },
  { id: "short-nike-turquesa", name: "Short Nike Turquesa", file: "Shorts__2__f67e732b.jpg", category: "short" },
  { id: "short-k-azul", name: "Short K Azul Rey", file: "Shorts__3__18938f26.jpg", category: "short" },
  { id: "short-k-negro", name: "Short K Negro", file: "Shorts__4__8ec9ea53.jpg", category: "short" },
];

export function createApparelPromoProjectScript(): ProjectScript {
  return {
    title: "Estilo Diario — Franelas & Shorts Promo",
    aspectRatio: "9:16",
    duration: 64.41,
    fps: 30,
    audioReactivity: 1.15,
    palette: {
      primary: "#FF4D2E",
      secondary: "#38BDF8",
      darkBg: "#070910",
      lightBg: "#EEF4FF",
    },
    markers: [
      {
        id: "scene-01-hook",
        label: "Hook Estilo",
        startTime: 0.0,
        duration: 4.5,
        type: "kinetic-hook",
        transition: "slam-cut",
        camera: "shake-impact",
        markerColor: "#FF4D2E",
        content: {
          headline: "ACTUALIZA|TU ESTILO|DIARIO",
          highlightWords: ["ESTILO", "DIARIO"],
          subline: "MÁXIMA COMODIDAD,NUEVA COLECCIÓN",
          splitMode: "words",
          kineticStyle: "slam",
          bgColor: "#09060E",
          accentColor: "#FF4D2E",
          secondaryColor: "#F59E0B",
          textColor: "#FFFFFF",
          bgWorld: "sonic-shockwave",
          gridMode: "beams",
          mediaId: "",
          galleryMediaIds: [],
        },
      },
      {
        id: "scene-02-precio-5",
        label: "Franela $5",
        startTime: 4.5,
        duration: 4.5,
        type: "product-showcase",
        transition: "impact-zoom",
        camera: "float-orbit",
        markerColor: "#EF4444",
        content: {
          headline: "FRANELA|DESDE $5",
          highlightWords: ["$5", "FRANELA"],
          subline: "CABALLERO TALLA ÚNICA,CALIDAD PREMIUM",
          splitMode: "words",
          kineticStyle: "mask-reveal",
          bgColor: "#0A0D18",
          accentColor: "#EF4444",
          secondaryColor: "#F59E0B",
          textColor: "#FFFFFF",
          bgWorld: "acoustic-chamber",
          gridMode: "halo",
          mediaId: "images-camiseta-roja-studio",
          galleryMediaIds: ["images-camiseta-roja-studio", "images-hoodie-arena-studio", "images-sneaker-terracota-studio"],
        },
      },
      {
        id: "scene-03-promo-3x10",
        label: "Promo 3x$10",
        startTime: 9.0,
        duration: 5.2,
        type: "product-showcase",
        transition: "slam-cut",
        camera: "shake-impact",
        markerColor: "#F59E0B",
        content: {
          headline: "LLEVA 3|POR SOLO|$10",
          highlightWords: ["3", "$10"],
          subline: "PROMOCIÓN ACTIVA HOY,COMBINA TUS FAVORITAS",
          splitMode: "words",
          kineticStyle: "elastic-pop",
          bgColor: "#0D0716",
          accentColor: "#F59E0B",
          secondaryColor: "#FF4D2E",
          textColor: "#FFFFFF",
          bgWorld: "liquid-prism",
          gridMode: "beams",
          mediaId: "images-hoodie-arena-studio",
          galleryMediaIds: [
            "images-hoodie-arena-studio",
            "images-camiseta-roja-studio",
            "images-sneaker-terracota-studio",
          ],
        },
      },
      {
        id: "scene-04-variedad",
        label: "Colores & Diseños",
        startTime: 14.2,
        duration: 5.3,
        type: "product-showcase",
        transition: "whip-slide",
        camera: "float-orbit",
        markerColor: "#38BDF8",
        content: {
          headline: "VARIEDAD DE|COLORES Y|DISEÑOS",
          highlightWords: ["COLORES", "DISEÑOS"],
          subline: "ESTILOS MODERNOS,LISTOS PARA SALIR",
          splitMode: "words",
          kineticStyle: "mask-reveal",
          bgColor: "#060E1A",
          accentColor: "#38BDF8",
          secondaryColor: "#6366F1",
          textColor: "#FFFFFF",
          bgWorld: "sonic-shockwave",
          gridMode: "beams",
          mediaId: "images-sneaker-terracota-studio",
          galleryMediaIds: [
            "images-sneaker-terracota-studio",
            "images-camiseta-roja-studio",
            "images-hoodie-arena-studio",
          ],
        },
      },
      {
        id: "scene-05-tela-shorts",
        label: "Tela Fresca & Shorts",
        startTime: 19.5,
        duration: 6.0,
        type: "product-showcase",
        transition: "impact-zoom",
        camera: "float-orbit",
        markerColor: "#10B981",
        content: {
          headline: "TELA FRESCA|GARANTIZADA",
          highlightWords: ["FRESCA"],
          subline: "SHORTS BIKER & FITNESS,PARA CUALQUIER OCASIÓN",
          splitMode: "words",
          kineticStyle: "mask-reveal",
          bgColor: "#061314",
          accentColor: "#10B981",
          secondaryColor: "#06B6D4",
          textColor: "#FFFFFF",
          bgWorld: "acoustic-chamber",
          gridMode: "halo",
          mediaId: "images-hoodie-arena-studio",
          galleryMediaIds: [
            "images-hoodie-arena-studio",
            "images-sneaker-terracota-studio",
            "images-camiseta-roja-studio",
          ],
        },
      },
      {
        id: "scene-06-cashea-portal",
        label: "Cashea Portal x1000",
        startTime: 25.5,
        duration: 5.5,
        type: "portal-climax",
        transition: "portal-x1000",
        camera: "rush-zoom",
        markerColor: "#2563EB",
        content: {
          headline: "LLÉVALO HOY|CON CASHEA",
          highlightWords: ["CASHEA"],
          subline: "FACILITAMOS TU COMPRA,LLÉVALAS AL INSTANTE",
          splitMode: "words",
          kineticStyle: "elastic-pop",
          bgColor: "#EEF4FF",
          accentColor: "#2563EB",
          secondaryColor: "#06B6D4",
          textColor: "#0B1221",
          bgWorld: "hyper-tunnel",
          gridMode: "perspective-grid",
          mediaId: "",
          galleryMediaIds: [],
        },
      },
      {
        id: "scene-07-cuotas-pagos",
        label: "3 Cuotas & Pagos",
        startTime: 31.0,
        duration: 10.0,
        type: "product-showcase",
        transition: "slam-cut",
        camera: "punch-hold",
        markerColor: "#A855F7",
        content: {
          headline: "3 CUOTAS|SIN INTERÉS",
          highlightWords: ["3", "INTERÉS"],
          subline: "PAGO MÓVIL • PUNTO,EFECTIVO Y CASHEA",
          splitMode: "words",
          kineticStyle: "slam",
          bgColor: "#0B0914",
          accentColor: "#A855F7",
          secondaryColor: "#38BDF8",
          textColor: "#FFFFFF",
          bgWorld: "liquid-prism",
          gridMode: "beams",
          mediaId: "images-sneaker-terracota-studio",
          galleryMediaIds: [
            "images-sneaker-terracota-studio",
            "images-hoodie-arena-studio",
            "images-camiseta-roja-studio",
          ],
        },
      },
      {
        id: "scene-08-maiquetia",
        label: "Maiquetía El Cacique",
        startTime: 41.0,
        duration: 10.0,
        type: "product-showcase",
        transition: "whip-slide",
        camera: "float-orbit",
        markerColor: "#F59E0B",
        content: {
          headline: "VISÍTANOS EN|MAIQUETÍA",
          highlightWords: ["MAIQUETÍA"],
          subline: "MERCADO EL CACIQUE P6-523,FRENTE A FARMATODO",
          splitMode: "words",
          kineticStyle: "mask-reveal",
          bgColor: "#071018",
          accentColor: "#F59E0B",
          secondaryColor: "#FF4D2E",
          textColor: "#FFFFFF",
          bgWorld: "aurora-stage",
          gridMode: "beams",
          mediaId: "images-camiseta-roja-studio",
          galleryMediaIds: [
            "images-camiseta-roja-studio",
            "images-hoodie-arena-studio",
            "images-sneaker-terracota-studio",
          ],
        },
      },
      {
        id: "scene-09-horario",
        label: "Horario & Punto",
        startTime: 51.0,
        duration: 5.0,
        type: "kinetic-hook",
        transition: "impact-zoom",
        camera: "punch-hold",
        markerColor: "#38BDF8",
        content: {
          headline: "LUNES A|SÁBADO|8AM - 6PM",
          highlightWords: ["8AM", "6PM"],
          subline: "ANTIGUA PARADA DE LA COSTA,LA GUAIRA TE ESPERA",
          splitMode: "words",
          kineticStyle: "slam",
          bgColor: "#0B0712",
          accentColor: "#38BDF8",
          secondaryColor: "#F59E0B",
          textColor: "#FFFFFF",
          bgWorld: "sonic-shockwave",
          gridMode: "beams",
          mediaId: "",
          galleryMediaIds: [],
        },
      },
      {
        id: "scene-10-envios-cta",
        label: "Envíos & CTA Final",
        startTime: 56.0,
        duration: 8.41,
        type: "cta-closer",
        transition: "whip-slide",
        camera: "punch-hold",
        markerColor: "#FF4D2E",
        content: {
          headline: "ENVÍOS|NACIONALES",
          highlightWords: ["NACIONALES"],
          subline: "¡VEN POR LAS TUYAS!,ENVÍOS SEGUROS A TODO EL PAÍS",
          splitMode: "words",
          kineticStyle: "slam",
          bgColor: "#090714",
          accentColor: "#FF4D2E",
          secondaryColor: "#F59E0B",
          textColor: "#FFFFFF",
          bgWorld: "aurora-stage",
          gridMode: "beams",
          mediaId: "images-hoodie-arena-studio",
          galleryMediaIds: [
            "images-hoodie-arena-studio",
            "images-camiseta-roja-studio",
            "images-sneaker-terracota-studio",
          ],
        },
      },
    ],
  };
}

export function createDefaultProjectScript(): ProjectScript {
  return {
    title: "AERO-X1 Spatial Audio Launch",
    aspectRatio: "9:16",
    duration: 12.0,
    fps: 30,
    audioReactivity: 1.0,
    palette: {
      primary: "#FF4D2E",
      secondary: "#38BDF8",
      darkBg: "#070910",
      lightBg: "#F3F6FC",
    },
    markers: [
      {
        id: "scene-hook",
        label: "Hook Impact",
        startTime: 0.0,
        duration: 2.8,
        type: "kinetic-hook",
        transition: "slam-cut",
        camera: "shake-impact",
        markerColor: "#FF4D2E",
        content: {
          headline: "STOP|SCROLLING.|FEEL THE|SOUND",
          highlightWords: ["SOUND", "STOP"],
          subline: "SPATIAL ACOUSTICS,ZERO COMPROMISE",
          splitMode: "words",
          kineticStyle: "slam",
          bgColor: "#09060E",
          accentColor: "#FF4D2E",
          secondaryColor: "#F59E0B",
          textColor: "#F8FAFC",
          bgWorld: "sonic-shockwave",
          gridMode: "beams",
          mediaId: "",
          galleryMediaIds: [],
        },
      },
      {
        id: "scene-showcase",
        label: "Product 2.5D",
        startTime: 2.8,
        duration: 3.2,
        type: "product-showcase",
        transition: "impact-zoom",
        camera: "float-orbit",
        markerColor: "#38BDF8",
        content: {
          headline: "AERO-X1|CORE",
          highlightWords: ["CORE"],
          subline: "ZERO LATENCY,STUDIO CLARITY,48H BATTERY",
          splitMode: "chars",
          kineticStyle: "mask-reveal",
          bgColor: "#060D1A",
          accentColor: "#38BDF8",
          secondaryColor: "#6366F1",
          textColor: "#F8FAFC",
          bgWorld: "acoustic-chamber",
          gridMode: "halo",
          mediaId: "procedural-core",
          galleryMediaIds: [],
        },
      },
      {
        id: "scene-portal",
        label: "Portal Zoom x1000",
        startTime: 6.0,
        duration: 3.0,
        type: "portal-climax",
        transition: "portal-x1000",
        camera: "rush-zoom",
        markerColor: "#2563EB",
        content: {
          headline: "PURE|ENERGY|UNLOCKED",
          highlightWords: ["ENERGY"],
          subline: "HYPER-DRIVER 14MM,ULTRA LIGHT TITANIUM",
          splitMode: "words",
          kineticStyle: "elastic-pop",
          bgColor: "#EEF4FF",
          accentColor: "#2563EB",
          secondaryColor: "#06B6D4",
          textColor: "#0B1221",
          bgWorld: "hyper-tunnel",
          gridMode: "perspective-grid",
          mediaId: "",
          galleryMediaIds: [],
        },
      },
      {
        id: "scene-cta",
        label: "Closing CTA",
        startTime: 9.0,
        duration: 3.0,
        type: "cta-closer",
        transition: "whip-slide",
        camera: "punch-hold",
        markerColor: "#F59E0B",
        content: {
          headline: "UPGRADE|YOUR AUDIO",
          highlightWords: ["AUDIO"],
          subline: "GET 30% OFF TODAY,LINK IN BIO",
          splitMode: "words",
          kineticStyle: "slam",
          bgColor: "#0B0814",
          accentColor: "#F59E0B",
          secondaryColor: "#FF4D2E",
          textColor: "#FFFFFF",
          bgWorld: "aurora-stage",
          gridMode: "beams",
          mediaId: "procedural-core",
          galleryMediaIds: [],
        },
      },
    ],
  };
}

export function validateAndNormalizeProjectScript(raw: unknown): ProjectScript {
  if (!raw || typeof raw !== "object") {
    throw new Error("Project script must be a JSON object.");
  }
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.markers) || obj.markers.length === 0) {
    throw new Error("Project script must contain at least one scene marker.");
  }

  const normalizedMarkers: SceneMarker[] = obj.markers.map((item, idx) => {
    const m = (item && typeof item === "object" ? item : {}) as Record<
      string,
      unknown
    >;
    const startTime = Math.max(0, Number(m.startTime) || 0);
    const duration = Math.max(0.4, Number(m.duration) || 2.5);
    const content = (
      m.content && typeof m.content === "object" ? m.content : {}
    ) as Record<string, unknown>;
    const mType = String(m.type || "kinetic-hook");
    const world = resolveBgWorld(content, mType);

    return {
      id: String(m.id || `scene-${idx + 1}`),
      label: String(m.label || `Scene ${idx + 1}`),
      startTime: Math.round(startTime * 1000) / 1000,
      duration: Math.round(duration * 1000) / 1000,
      type: mType,
      transition: String(m.transition || "slam-cut"),
      camera: String(m.camera || "shake-impact"),
      markerColor: String(m.markerColor || "#FF4D2E"),
      content: {
        headline: String(content.headline || "NEW|SCENE"),
        highlightWords: Array.isArray(content.highlightWords)
          ? content.highlightWords.map(String)
          : [],
        highlightStyle: String(content.highlightStyle || "pill"),
        subline: String(content.subline || ""),
        splitMode: content.splitMode === "chars" ? "chars" : "words",
        kineticStyle: String(content.kineticStyle || "slam"),
        bgColor: String(content.bgColor || "#070910"),
        accentColor: String(content.accentColor || "#FF4D2E"),
        secondaryColor: String(content.secondaryColor || "#38BDF8"),
        textColor: String(content.textColor || "#FFFFFF"),
        bgWorld: world,
        bgSpeed: Number.isFinite(Number(content.bgSpeed))
          ? clamp(Number(content.bgSpeed), 0.2, 3.0)
          : 1.0,
        gridMode: String(content.gridMode || "beams"),
        mediaId: String(content.mediaId || ""),
        galleryMediaIds: Array.isArray(content.galleryMediaIds)
          ? content.galleryMediaIds.map(String).filter(Boolean)
          : [],
        bgMediaId: String(content.bgMediaId || ""),
        bgMediaOpacity: Number.isFinite(Number(content.bgMediaOpacity))
          ? clamp(Number(content.bgMediaOpacity), 0, 1)
          : 0.75,
        sceneEffect: String(content.sceneEffect || "none"),
        sceneEffectIntensity: Number.isFinite(Number(content.sceneEffectIntensity))
          ? clamp(Number(content.sceneEffectIntensity), 0, 2.0)
          : 1.0,
        particleStyle: String(content.particleStyle || "default"),
        particleDensity: Number.isFinite(Number(content.particleDensity))
          ? clamp(Number(content.particleDensity), 0, 2.0)
          : 1.0,
        ...(content.audioReactivity !== undefined &&
        content.audioReactivity !== null &&
        content.audioReactivity !== "" &&
        Number.isFinite(Number(content.audioReactivity))
          ? { audioReactivity: clamp(Number(content.audioReactivity), 0, 2.0) }
          : {}),
        bgRotation: normalizeAngleDeg(content.bgRotation, 5),
        headlineRotation: normalizeAngleDeg(content.headlineRotation, 5),
        sublineRotation: normalizeAngleDeg(content.sublineRotation, 5),
        mediaRotation: normalizeAngleDeg(content.mediaRotation, 5),
        headlineScale: Number.isFinite(Number(content.headlineScale))
          ? clamp(Number(content.headlineScale), 0.5, 1.8)
          : 1.0,
        mediaScale: Number.isFinite(Number(content.mediaScale))
          ? clamp(Number(content.mediaScale), 0.5, 1.8)
          : 1.0,
        headlineOffsetY: Number.isFinite(Number(content.headlineOffsetY))
          ? clamp(Number(content.headlineOffsetY), -400, 400)
          : 0,
        sublineOffsetY: Number.isFinite(Number(content.sublineOffsetY))
          ? clamp(Number(content.sublineOffsetY), -400, 400)
          : 0,
        mediaOffsetY: Number.isFinite(Number(content.mediaOffsetY))
          ? clamp(Number(content.mediaOffsetY), -400, 400)
          : 0,
      },
    };
  });

  normalizedMarkers.sort((a, b) => a.startTime - b.startTime);

  let maxEnd = 0;
  for (const marker of normalizedMarkers) {
    const end = marker.startTime + marker.duration;
    if (end > maxEnd) maxEnd = end;
  }

  const explicitDuration = Number(obj.duration);
  const duration =
    Number.isFinite(explicitDuration) && explicitDuration >= maxEnd
      ? Math.round(explicitDuration * 1000) / 1000
      : Math.round(maxEnd * 1000) / 1000;

  const fps: 30 | 60 = Number(obj.fps) === 60 ? 60 : 30;
  const reactivity = Number.isFinite(Number(obj.audioReactivity))
    ? clamp(Number(obj.audioReactivity), 0, 2.0)
    : 1.0;

  const palette: ProjectPalette =
    obj.palette && typeof obj.palette === "object"
      ? (obj.palette as ProjectPalette)
      : {
          primary: "#FF4D2E",
          secondary: "#38BDF8",
          darkBg: "#070910",
          lightBg: "#F1F5FD",
        };

  const audioAssetId =
    typeof obj.audioAssetId === "string" && obj.audioAssetId.trim()
      ? obj.audioAssetId.trim()
      : undefined;

  const rawAudioPath =
    typeof obj.audioPath === "string" ? obj.audioPath.trim() : "";
  const audioPath =
    rawAudioPath &&
    !rawAudioPath.toLowerCase().startsWith("blob:") &&
    !rawAudioPath.toLowerCase().startsWith("data:")
      ? rawAudioPath
      : undefined;

  const assetPaths: Record<string, string> = {};
  if (obj.assetPaths && typeof obj.assetPaths === "object") {
    for (const [key, val] of Object.entries(
      obj.assetPaths as Record<string, unknown>
    )) {
      if (typeof val !== "string") continue;
      const trimmed = val.trim();
      if (
        !trimmed ||
        trimmed.toLowerCase().startsWith("blob:") ||
        trimmed.toLowerCase().startsWith("data:")
      ) {
        continue;
      }
      assetPaths[key] = trimmed;
    }
  }

  return {
    title: String(obj.title || "Untitled Short Ad"),
    aspectRatio: normalizeAspectRatio(obj.aspectRatio),
    duration: Math.max(1, duration),
    fps,
    audioReactivity: reactivity,
    ...(audioAssetId ? { audioAssetId } : {}),
    ...(audioPath ? { audioPath } : {}),
    ...(Object.keys(assetPaths).length > 0 ? { assetPaths } : {}),
    palette,
    markers: normalizedMarkers,
  };
}
