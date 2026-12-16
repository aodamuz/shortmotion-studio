import type {
  AudioClip,
  AudioReactivityConfig,
  BackgroundWorld,
  MediaManifestItem,
  ProjectPalette,
  ProjectScript,
  SceneLayerType,
  SceneLayers,
  SceneMarker,
} from "@studio/types";
import {
  clampFinite,
  isColorBright,
  normalizeAngleDeg,
  normalizeAspectRatio,
} from "./math";
import { VALID_BG_WORLD_SET } from "./options";

export const DEFAULT_LAYER_ORDER: SceneLayerType[] = [
  "text",
  "procedural",
  "image",
  "video",
  "background",
];

export const APPAREL_MEDIA_MANIFEST: MediaManifestItem[] = [
  {
    id: "images-camiseta-roja-studio",
    name: "Camiseta Roja Studio",
    file: "images/camiseta-roja-studio.jpg",
    category: "tee",
  },
  {
    id: "images-hoodie-arena-studio",
    name: "Hoodie Arena Studio",
    file: "images/hoodie-arena-studio.jpg",
    category: "tee",
  },
  {
    id: "images-sneaker-terracota-studio",
    name: "Sneaker Terracota Studio",
    file: "images/sneaker-terracota-studio.jpg",
    category: "short",
  },
];

export interface MediaManifestItem {
  id: string;
  name: string;
  file: string;
  category: "tee" | "short" | string;
}

export function resolveBgWorld(
  content: Record<string, unknown> | undefined,
  markerType = ""
): BackgroundWorld {
  const rawWorld = content?.world ?? content?.bgWorld;
  if (
    typeof rawWorld === "string" &&
    VALID_BG_WORLD_SET.has(rawWorld as BackgroundWorld)
  ) {
    return rawWorld as BackgroundWorld;
  }
  const gm = typeof content?.gridMode === "string" ? content.gridMode : "";
  if (gm === "perspective-grid") return "hyper-tunnel";
  if (gm === "halo") return "acoustic-chamber";
  if (markerType === "portal-climax") return "hyper-tunnel";
  if (markerType === "product-showcase") return "acoustic-chamber";
  if (markerType === "cta-closer") return "aurora-stage";
  return "sonic-shockwave";
}

export function createDefaultAudioReactivity(): AudioReactivityConfig {
  return {
    enabled: true,
    sensitivity: 1.0,
    band: "all",
    targets: {
      scalePulse: true,
      shake: true,
      rotateSwing: false,
      bounceY: false,
      glowFlash: true,
      bgAndParticles: true,
    },
  };
}

export function createBlankSceneLayers(): SceneLayers {
  return {
    background: {
      visible: true,
      mode: "none",
      color: "#090B12",
      secondaryColor: "#38BDF8",
      accentColor: "#FF4D2E",
      gradientType: "linear",
      gradientAngle: 135,
      world: "sonic-shockwave",
      speed: 1.0,
      mediaId: "",
      fitMode: "cover",
      opacity: 1,
      rotation: 0,
      animation: "none",
      animSpeed: 1.0,
      animIntensity: 1.0,
    },
    video: {
      visible: true,
      mediaId: "",
      fitMode: "contain",
      frameStyle: "none",
      frameColor: "#FF4D2E",
      x: 0,
      y: 0,
      scale: 1,
      rotation: 0,
      opacity: 1,
      animation: "none",
      animSpeed: 1.0,
      animIntensity: 1.0,
    },
    image: {
      visible: true,
      mediaId: "",
      fitMode: "contain",
      frameStyle: "none",
      frameColor: "#FF4D2E",
      x: 0,
      y: 0,
      scale: 1,
      rotation: 0,
      opacity: 1,
      animation: "none",
      animSpeed: 1.0,
      animIntensity: 1.0,
    },
    text: {
      visible: true,
      headline: "",
      subline: "",
      highlightWords: [],
      highlightStyle: "pill",
      splitMode: "words",
      kineticStyle: "slam",
      textColor: "#FFFFFF",
      accentColor: "#FF4D2E",
      x: 0,
      y: 0,
      scale: 1,
      rotation: 0,
      opacity: 1,
      sublineX: 0,
      sublineY: 220,
      sublineScale: 1,
      sublineRotation: 0,
      animation: "none",
      animSpeed: 1.0,
      animIntensity: 1.0,
    },
    procedural: {
      visible: true,
      preset: "none",
      primaryColor: "#38BDF8",
      secondaryColor: "#FF4D2E",
      x: 0,
      y: 0,
      scale: 1,
      rotation: 0,
      opacity: 1,
      animation: "float",
      animSpeed: 1.0,
      animIntensity: 1.0,
    },
  };
}

export function createBlankSceneMarker(
  id = "scene-1",
  label = "Escena 1",
  startTime = 0,
  duration = 4.0,
  trackIndex = 0
): SceneMarker {
  return {
    id,
    label,
    startTime,
    duration,
    trackIndex,
    transition: "auto-fade",
    camera: "none",
    markerColor: "#FF4D2E",
    layerOrder: [...DEFAULT_LAYER_ORDER],
    layers: createBlankSceneLayers(),
    sceneEffect: "none",
    sceneEffectIntensity: 1.0,
    particleStyle: "none",
    particleDensity: 1.0,
    audioReaction: createDefaultAudioReactivity(),
  };
}

export function createBlankProjectScript(): ProjectScript {
  return {
    version: 2,
    title: "Nuevo Proyecto",
    aspectRatio: "9:16",
    duration: 6.0,
    fps: 30,
    audioReactivity: 1.0,
    palette: {
      primary: "#FF4D2E",
      secondary: "#38BDF8",
      darkBg: "#070910",
      lightBg: "#EEF4FF",
    },
    markers: [createBlankSceneMarker("scene-1", "Escena 1", 0, 4.0, 0)],
    audioTracks: [],
  };
}

function makeLayeredScene(
  id: string,
  label: string,
  startTime: number,
  duration: number,
  trackIndex: number,
  opts: {
    transition?: SceneMarker["transition"];
    camera?: SceneMarker["camera"];
    markerColor?: string;
    layerOrder?: SceneLayerType[];
    bgMode?: SceneLayers["background"]["mode"];
    bgColor?: string;
    secondaryColor?: string;
    accentColor?: string;
    bgWorld?: BackgroundWorld;
    bgSpeed?: number;
    bgGradientType?: SceneLayers["background"]["gradientType"];
    bgGradientAngle?: number;
    bgMediaId?: string;
    bgOpacity?: number;
    bgRotation?: number;
    bgAnimation?: SceneLayers["background"]["animation"];
    bgAnimSpeed?: number;
    bgAnimIntensity?: number;
    headline?: string;
    highlightWords?: string[];
    highlightStyle?: SceneLayers["text"]["highlightStyle"];
    splitMode?: SceneLayers["text"]["splitMode"];
    subline?: string;
    textColor?: string;
    kineticStyle?: SceneLayers["text"]["kineticStyle"];
    textX?: number;
    textY?: number;
    textRotation?: number;
    textAnimation?: SceneLayers["text"]["animation"];
    textAnimSpeed?: number;
    textAnimIntensity?: number;
    sublineX?: number;
    sublineY?: number;
    sublineRotation?: number;
    imageId?: string;
    imageX?: number;
    imageY?: number;
    imageScale?: number;
    imageRotation?: number;
    imageOpacity?: number;
    imageFrame?: SceneLayers["image"]["frameStyle"];
    imageAnimation?: SceneLayers["image"]["animation"];
    imageAnimSpeed?: number;
    imageAnimIntensity?: number;
    proceduralPreset?: SceneLayers["procedural"]["preset"];
    proceduralX?: number;
    proceduralY?: number;
    proceduralScale?: number;
    proceduralAnimation?: SceneLayers["procedural"]["animation"];
    proceduralAnimSpeed?: number;
    proceduralAnimIntensity?: number;
    sceneEffect?: SceneMarker["sceneEffect"];
    sceneEffectIntensity?: number;
    particleStyle?: SceneMarker["particleStyle"];
    particleDensity?: number;
    audioReaction?: Partial<AudioReactivityConfig> & {
      targets?: Partial<AudioReactivityConfig["targets"]>;
    };
  }
): SceneMarker {
  const base = createBlankSceneMarker(id, label, startTime, duration, trackIndex);
  const accent = opts.accentColor || opts.markerColor || "#FF4D2E";
  const secondary = opts.secondaryColor || "#38BDF8";
  base.transition = opts.transition || "auto-fade";
  base.camera = opts.camera || "float-orbit";
  base.markerColor = accent;
  if (opts.layerOrder) {
    base.layerOrder = [...opts.layerOrder];
  }
  base.sceneEffect = opts.sceneEffect || "none";
  base.sceneEffectIntensity = opts.sceneEffectIntensity ?? 1.2;
  base.particleStyle = opts.particleStyle || "default";
  base.particleDensity = opts.particleDensity ?? 1.2;

  base.layers.background.mode = opts.bgMode || "animated";
  base.layers.background.color = opts.bgColor || "#09060E";
  base.layers.background.secondaryColor = secondary;
  base.layers.background.accentColor = accent;
  base.layers.background.world = opts.bgWorld || "sonic-shockwave";
  base.layers.background.speed = opts.bgSpeed ?? 1.4;
  base.layers.background.gradientType = opts.bgGradientType || "linear";
  base.layers.background.gradientAngle = opts.bgGradientAngle ?? 135;
  base.layers.background.mediaId = opts.bgMediaId || "";
  base.layers.background.opacity = opts.bgOpacity ?? 1.0;
  base.layers.background.rotation = opts.bgRotation ?? 0;
  base.layers.background.animation = opts.bgAnimation || "none";
  base.layers.background.animSpeed = opts.bgAnimSpeed ?? 1.0;
  base.layers.background.animIntensity = opts.bgAnimIntensity ?? 1.0;

  base.layers.text.headline = opts.headline || "";
  base.layers.text.highlightWords = opts.highlightWords || [];
  base.layers.text.highlightStyle = opts.highlightStyle || "pill";
  base.layers.text.splitMode = opts.splitMode || "words";
  base.layers.text.subline = opts.subline || "";
  base.layers.text.textColor = opts.textColor || "#FFFFFF";
  base.layers.text.accentColor = accent;
  base.layers.text.kineticStyle = opts.kineticStyle || "slam";
  base.layers.text.x = opts.textX ?? 0;
  base.layers.text.y = opts.textY ?? 0;
  base.layers.text.rotation = opts.textRotation ?? 0;
  base.layers.text.animation = opts.textAnimation || "none";
  base.layers.text.animSpeed = opts.textAnimSpeed ?? 1.0;
  base.layers.text.animIntensity = opts.textAnimIntensity ?? 1.0;
  base.layers.text.sublineX = opts.sublineX ?? 0;
  base.layers.text.sublineY = opts.sublineY ?? 260;
  base.layers.text.sublineRotation = opts.sublineRotation ?? 0;

  if (opts.imageId) {
    base.layers.image.mediaId = opts.imageId;
    base.layers.image.x = opts.imageX ?? 0;
    base.layers.image.y = opts.imageY ?? 40;
    base.layers.image.scale = opts.imageScale ?? 1.0;
    base.layers.image.rotation = opts.imageRotation ?? 0;
    base.layers.image.opacity = opts.imageOpacity ?? 1.0;
    base.layers.image.frameStyle = opts.imageFrame || "card";
    base.layers.image.frameColor = accent;
    base.layers.image.animation = opts.imageAnimation || "float";
    base.layers.image.animSpeed = opts.imageAnimSpeed ?? 1.0;
    base.layers.image.animIntensity = opts.imageAnimIntensity ?? 1.0;
  }

  if (opts.proceduralPreset && opts.proceduralPreset !== "none") {
    base.layers.procedural.preset = opts.proceduralPreset;
    base.layers.procedural.x = opts.proceduralX ?? 0;
    base.layers.procedural.y = opts.proceduralY ?? 20;
    base.layers.procedural.scale = opts.proceduralScale ?? 1.0;
    base.layers.procedural.primaryColor = secondary;
    base.layers.procedural.secondaryColor = accent;
    base.layers.procedural.animation = opts.proceduralAnimation || "float";
    base.layers.procedural.animSpeed = opts.proceduralAnimSpeed ?? 1.0;
    base.layers.procedural.animIntensity = opts.proceduralAnimIntensity ?? 1.0;
  }

  if (opts.audioReaction) {
    base.audioReaction = {
      ...base.audioReaction,
      ...opts.audioReaction,
      targets: {
        ...base.audioReaction.targets,
        ...(opts.audioReaction.targets ?? {}),
      },
    };
  }

  return base;
}

export function createDemoProjectScript(): ProjectScript {
  return {
    version: 2,
    title: "Demo Extremo — Promo.wav + Capas 3D",
    aspectRatio: "9:16",
    duration: 29.0,
    fps: 30,
    audioReactivity: 1.25,
    assetPaths: {
      "audio-promo": "/api/media/audio/promo.wav",
      "audio-studio-beat-128bpm": "/api/media/audio/studio-beat-128bpm.wav",
      "backgrounds-obsidiana-liquida-16x9":
        "/api/media/backgrounds/obsidiana-liquida-16x9.jpg",
      "backgrounds-estudio-luces-16x9":
        "/api/media/backgrounds/estudio-luces-16x9.jpg",
      "images-camiseta-roja-studio":
        "/api/media/images/camiseta-roja-studio.jpg",
      "images-hoodie-arena-studio":
        "/api/media/images/hoodie-arena-studio.jpg",
      "images-sneaker-terracota-studio":
        "/api/media/images/sneaker-terracota-studio.jpg",
    },
    palette: {
      primary: "#FF4D2E",
      secondary: "#38BDF8",
      darkBg: "#070910",
      lightBg: "#F3F6FC",
    },
    markers: [
      makeLayeredScene("scene-extreme-open", "Portal Hyper-Tunnel", 0, 3.4, 0, {
        transition: "portal-x1000",
        camera: "shake-impact",
        accentColor: "#FF4D2E",
        secondaryColor: "#38BDF8",
        bgMode: "animated",
        bgColor: "#050711",
        bgWorld: "hyper-tunnel",
        bgSpeed: 2.5,
        proceduralPreset: "aero-core",
        proceduralY: 40,
        proceduralScale: 1.15,
        proceduralAnimation: "pulse",
        proceduralAnimSpeed: 1.8,
        proceduralAnimIntensity: 1.5,
        headline: "ROMPE|EL LÍMITE|EN VIVO",
        highlightWords: ["LÍMITE"],
        highlightStyle: "pill",
        kineticStyle: "slam",
        subline: "CAPAS EN TIEMPO REAL,REACTIVO A PROMO.WAV",
        textY: -520,
        sublineY: 520,
        textAnimation: "glitch",
        textAnimSpeed: 1.5,
        textAnimIntensity: 1.2,
        sceneEffect: "chromatic-pulse",
        sceneEffectIntensity: 1.7,
        particleStyle: "sparks",
        particleDensity: 1.9,
        audioReaction: {
          enabled: true,
          sensitivity: 2.3,
          band: "transient",
          targets: {
            scalePulse: true,
            shake: true,
            rotateSwing: true,
            bounceY: true,
            glowFlash: true,
            bgAndParticles: true,
          },
        },
      }),
      makeLayeredScene("scene-extreme-bass", "Vortex Bass 240%", 3.0, 3.6, 0, {
        transition: "auto-fade",
        camera: "dutch-swing",
        accentColor: "#EC4899",
        secondaryColor: "#22D3EE",
        bgMode: "animated",
        bgColor: "#0E0418",
        bgWorld: "vortex-spiral",
        bgSpeed: 2.8,
        proceduralPreset: "neon-orb",
        proceduralY: 30,
        proceduralScale: 1.22,
        proceduralAnimation: "bounce",
        proceduralAnimSpeed: 1.7,
        proceduralAnimIntensity: 1.4,
        headline: "GRAVES|AL 240%|DE PULSO",
        highlightWords: ["240%"],
        highlightStyle: "solid",
        splitMode: "chars",
        kineticStyle: "elastic-pop",
        subline: "AUTO-FADE EN CRUCE,ORBE 3D + BRASAS",
        textY: -540,
        sublineY: 540,
        textAnimation: "pulse",
        textAnimSpeed: 1.4,
        sceneEffect: "glitch-bars",
        sceneEffectIntensity: 1.6,
        particleStyle: "embers",
        particleDensity: 1.8,
        audioReaction: {
          enabled: true,
          sensitivity: 2.5,
          band: "bass",
          targets: {
            scalePulse: true,
            shake: true,
            rotateSwing: true,
            bounceY: true,
            glowFlash: true,
            bgAndParticles: true,
          },
        },
      }),
      makeLayeredScene("scene-extreme-base-bg", "Fondo Canal 2", 6.6, 4.6, 1, {
        transition: "cross-dissolve",
        camera: "slow-drift",
        accentColor: "#F97316",
        secondaryColor: "#38BDF8",
        bgMode: "media",
        bgMediaId: "backgrounds-obsidiana-liquida-16x9",
        bgOpacity: 1.0,
        bgAnimation: "zoom-in",
        bgAnimSpeed: 1.2,
        bgAnimIntensity: 1.3,
        headline: "",
        subline: "",
        sceneEffect: "vignette-heavy",
        sceneEffectIntensity: 1.5,
        particleStyle: "bokeh",
        particleDensity: 1.6,
        audioReaction: {
          enabled: true,
          sensitivity: 1.6,
          band: "bass",
        },
      }),
      makeLayeredScene("scene-extreme-overlay", "Capa Transparente C1", 7.0, 3.6, 0, {
        transition: "iris-reveal",
        camera: "float-orbit",
        accentColor: "#F97316",
        secondaryColor: "#38BDF8",
        layerOrder: ["text", "image", "procedural", "video", "background"],
        bgMode: "none",
        proceduralPreset: "cyber-rings",
        proceduralY: 20,
        proceduralScale: 1.32,
        proceduralAnimation: "spin",
        proceduralAnimSpeed: 1.6,
        proceduralAnimIntensity: 1.4,
        imageId: "images-sneaker-terracota-studio",
        imageY: 20,
        imageScale: 0.86,
        imageFrame: "card",
        imageAnimation: "float",
        imageAnimSpeed: 1.5,
        imageAnimIntensity: 1.3,
        headline: "CANAL 1|SOBRE CANAL 2",
        highlightWords: ["CANAL 1"],
        highlightStyle: "underline",
        kineticStyle: "wave-rise",
        subline: "FONDO TRANSPARENTE,PRIORIDAD ARRIBA",
        textY: -580,
        sublineY: 560,
        sceneEffect: "glow-bloom",
        sceneEffectIntensity: 1.5,
        particleStyle: "none",
        audioReaction: {
          enabled: true,
          sensitivity: 2.0,
          band: "all",
          targets: {
            scalePulse: true,
            shake: false,
            rotateSwing: true,
            bounceY: true,
            glowFlash: true,
            bgAndParticles: true,
          },
        },
      }),
      makeLayeredScene("scene-extreme-gradient", "Degradado Opaco C1", 10.6, 3.8, 0, {
        transition: "whip-slide",
        camera: "snap-tilt",
        accentColor: "#F43F5E",
        secondaryColor: "#8B5CF6",
        bgMode: "gradient",
        bgColor: "#1E1B4B",
        bgGradientType: "radial",
        bgOpacity: 1.0,
        bgAnimation: "pulse",
        bgAnimSpeed: 1.4,
        imageId: "images-camiseta-roja-studio",
        imageX: -175,
        imageY: 40,
        imageScale: 0.8,
        imageRotation: -8,
        imageFrame: "card",
        imageAnimation: "swing",
        imageAnimSpeed: 1.4,
        imageAnimIntensity: 1.3,
        proceduralPreset: "prism-crystal",
        proceduralX: 240,
        proceduralY: -90,
        proceduralScale: 0.78,
        proceduralAnimation: "float",
        proceduralAnimSpeed: 1.8,
        headline: "CAPA OPACA|TAPA LA|INFERIOR",
        highlightWords: ["OPACA"],
        highlightStyle: "pill",
        kineticStyle: "glitch-snap",
        subline: "DEGRADADO RADIAL,IMAGEN + CRISTAL 3D",
        textY: -590,
        sublineY: 560,
        sceneEffect: "prism-border",
        sceneEffectIntensity: 1.7,
        particleStyle: "confetti",
        particleDensity: 1.8,
        audioReaction: {
          enabled: true,
          sensitivity: 2.2,
          band: "transient",
          targets: {
            scalePulse: true,
            shake: true,
            rotateSwing: true,
            bounceY: true,
            glowFlash: true,
            bgAndParticles: true,
          },
        },
      }),
      makeLayeredScene("scene-extreme-matrix", "Matrix + Tótem 3D", 14.4, 4.0, 0, {
        transition: "diamond-wipe",
        camera: "handheld",
        accentColor: "#10B981",
        secondaryColor: "#22D3EE",
        bgMode: "animated",
        bgColor: "#02130D",
        bgWorld: "cyber-matrix",
        bgSpeed: 2.6,
        proceduralPreset: "equalizer-totem",
        proceduralY: 260,
        proceduralScale: 1.25,
        proceduralAnimation: "pulse",
        proceduralAnimSpeed: 1.5,
        imageId: "images-hoodie-arena-studio",
        imageY: -120,
        imageScale: 0.72,
        imageFrame: "border",
        imageOpacity: 0.92,
        imageAnimation: "zoom-in",
        imageAnimSpeed: 1.3,
        headline: "TÓTEM 3D|MATRIX|EXTREMO",
        highlightWords: ["MATRIX"],
        highlightStyle: "solid",
        kineticStyle: "type-slide",
        subline: "24 BANDAS EN VIVO,VHS RETRO + LLUVIA",
        textY: -620,
        sublineY: 590,
        sceneEffect: "vhs-retro",
        sceneEffectIntensity: 1.6,
        particleStyle: "matrix-rain",
        particleDensity: 1.9,
        audioReaction: {
          enabled: true,
          sensitivity: 2.6,
          band: "mid",
          targets: {
            scalePulse: true,
            shake: true,
            rotateSwing: true,
            bounceY: true,
            glowFlash: true,
            bgAndParticles: true,
          },
        },
      }),
      makeLayeredScene("scene-extreme-lights-bg", "Luces Base C2", 18.4, 3.6, 1, {
        transition: "iris-reveal",
        camera: "pendulum",
        accentColor: "#38BDF8",
        secondaryColor: "#F59E0B",
        bgMode: "media",
        bgMediaId: "backgrounds-estudio-luces-16x9",
        bgOpacity: 0.95,
        bgRotation: 4,
        bgAnimation: "zoom-in",
        bgAnimSpeed: 1.2,
        headline: "",
        subline: "",
        sceneEffect: "neon-frame",
        sceneEffectIntensity: 1.6,
        particleStyle: "snow",
        particleDensity: 1.6,
        audioReaction: {
          enabled: true,
          sensitivity: 1.8,
          band: "high",
        },
      }),
      makeLayeredScene("scene-extreme-free-pos", "Texto Libre X/Y C1", 18.8, 2.8, 0, {
        transition: "spin-zoom",
        camera: "none",
        accentColor: "#38BDF8",
        secondaryColor: "#F59E0B",
        bgMode: "none",
        proceduralPreset: "neon-orb",
        proceduralX: 210,
        proceduralY: 60,
        proceduralScale: 0.68,
        proceduralAnimation: "bounce",
        proceduralAnimSpeed: 1.7,
        headline: "ARRASTRA|CUALQUIER|ELEMENTO",
        highlightWords: ["CUALQUIER"],
        highlightStyle: "pill",
        kineticStyle: "mask-reveal",
        textX: -95,
        textY: -420,
        textRotation: -6,
        textAnimation: "slide-left",
        subline: "POSICIÓN X/Y LIBRE,ROTACIÓN Y CENTRADO",
        sublineX: 95,
        sublineY: 440,
        sublineRotation: 4,
        sceneEffect: "radial-blur",
        sceneEffectIntensity: 1.3,
        particleStyle: "none",
        audioReaction: {
          enabled: true,
          sensitivity: 2.0,
          band: "high",
        },
      }),
      makeLayeredScene("scene-extreme-muted-react", "Reacción Audio OFF", 22.0, 3.0, 0, {
        transition: "zoom-blur-out",
        camera: "breathing",
        accentColor: "#818CF8",
        secondaryColor: "#F59E0B",
        bgMode: "animated",
        bgColor: "#050814",
        bgWorld: "glitch-grid",
        bgSpeed: 1.5,
        proceduralPreset: "prism-crystal",
        proceduralY: 40,
        proceduralScale: 1.28,
        proceduralAnimation: "spin",
        proceduralAnimSpeed: 1.2,
        headline: "AUDIO REACT|APAGADO|A PROPÓSITO",
        highlightWords: ["APAGADO"],
        highlightStyle: "solid",
        kineticStyle: "blur-in",
        subline: "REACTIVIDAD POR ESCENA,ACTÍVALA EN EFECTOS",
        textY: -560,
        sublineY: 540,
        sceneEffect: "hud-brackets",
        sceneEffectIntensity: 1.5,
        particleStyle: "none",
        audioReaction: {
          enabled: false,
          sensitivity: 1.0,
          band: "all",
        },
      }),
      makeLayeredScene("scene-extreme-finale", "Solar Flare Clímax", 24.6, 4.4, 0, {
        transition: "auto-fade",
        camera: "rush-zoom",
        accentColor: "#F59E0B",
        secondaryColor: "#FF4D2E",
        bgMode: "animated",
        bgColor: "#160508",
        bgWorld: "solar-flare",
        bgSpeed: 2.8,
        proceduralPreset: "aero-core",
        proceduralY: 390,
        proceduralScale: 0.92,
        proceduralAnimation: "pulse",
        proceduralAnimSpeed: 2.0,
        proceduralAnimIntensity: 1.5,
        imageId: "images-sneaker-terracota-studio",
        imageY: -70,
        imageScale: 0.86,
        imageFrame: "card",
        imageAnimation: "bounce",
        imageAnimSpeed: 1.6,
        imageAnimIntensity: 1.4,
        headline: "TODO EN|UN SOLO|JSON",
        highlightWords: ["JSON"],
        highlightStyle: "pill",
        kineticStyle: "drop-bounce",
        subline: "EXPORTA MP4 CON AUDIO,PROYECTO 100% PORTABLE",
        textY: -600,
        sublineY: 610,
        textAnimation: "pulse",
        sceneEffect: "speed-lines",
        sceneEffectIntensity: 1.8,
        particleStyle: "sparks",
        particleDensity: 2.0,
        audioReaction: {
          enabled: true,
          sensitivity: 2.8,
          band: "all",
          targets: {
            scalePulse: true,
            shake: true,
            rotateSwing: true,
            bounceY: true,
            glowFlash: true,
            bgAndParticles: true,
          },
        },
      }),
    ],
    audioTracks: [
      {
        id: "audio-promo-main",
        label: "Promo (promo.wav)",
        assetId: "audio-promo",
        assetPath: "/api/media/audio/promo.wav",
        startTime: 0,
        duration: 29.0,
        naturalDuration: 29.0,
        trackIndex: 0,
        volume: 1.0,
        fadeIn: 0,
        fadeOut: 0,
        color: "#38BDF8",
      },
      {
        id: "audio-layer-beat-1",
        label: "Refuerzo Beat 128 BPM",
        assetId: "audio-studio-beat-128bpm",
        assetPath: "/api/media/audio/studio-beat-128bpm.wav",
        startTime: 6.6,
        duration: 11.8,
        trackIndex: 1,
        volume: 0.42,
        fadeIn: 0.8,
        fadeOut: 1.0,
        color: "#A855F7",
      },
      {
        id: "audio-layer-beat-2",
        label: "Impacto Final Beat",
        assetId: "audio-studio-beat-128bpm",
        assetPath: "/api/media/audio/studio-beat-128bpm.wav",
        startTime: 24.6,
        duration: 4.4,
        trackIndex: 1,
        volume: 0.65,
        fadeIn: 0.25,
        fadeOut: 0.6,
        color: "#F59E0B",
      },
    ],
  };
}

function normalizeLayerOrder(rawOrder: unknown): SceneLayerType[] {
  const valid = new Set<SceneLayerType>(DEFAULT_LAYER_ORDER);
  const out: SceneLayerType[] = [];
  if (Array.isArray(rawOrder)) {
    for (const item of rawOrder) {
      if (typeof item === "string" && valid.has(item as SceneLayerType)) {
        const lt = item as SceneLayerType;
        if (!out.includes(lt)) out.push(lt);
      }
    }
  }
  for (const def of DEFAULT_LAYER_ORDER) {
    if (!out.includes(def)) out.push(def);
  }
  return out;
}

function normalizeAudioReaction(
  rawReaction: unknown,
  legacyReactivity: unknown
): AudioReactivityConfig {
  const def = createDefaultAudioReactivity();
  if (rawReaction && typeof rawReaction === "object") {
    const r = rawReaction as Record<string, unknown>;
    const t =
      r.targets && typeof r.targets === "object"
        ? (r.targets as Record<string, unknown>)
        : {};
    const band = String(r.band || "all");
    return {
      enabled: r.enabled !== undefined ? Boolean(r.enabled) : true,
      sensitivity: clampFinite(r.sensitivity, 0, 3.0, 1.0),
      band:
        band === "bass" ||
        band === "mid" ||
        band === "high" ||
        band === "transient"
          ? band
          : "all",
      targets: {
        scalePulse: t.scalePulse !== undefined ? Boolean(t.scalePulse) : true,
        shake: t.shake !== undefined ? Boolean(t.shake) : true,
        rotateSwing:
          t.rotateSwing !== undefined ? Boolean(t.rotateSwing) : false,
        bounceY: t.bounceY !== undefined ? Boolean(t.bounceY) : false,
        glowFlash: t.glowFlash !== undefined ? Boolean(t.glowFlash) : true,
        bgAndParticles:
          t.bgAndParticles !== undefined ? Boolean(t.bgAndParticles) : true,
      },
    };
  }
  if (
    legacyReactivity !== undefined &&
    legacyReactivity !== null &&
    legacyReactivity !== ""
  ) {
    const sens = clampFinite(legacyReactivity, 0, 3.0, 1.0);
    return {
      ...def,
      enabled: sens > 0.001,
      sensitivity: sens,
    };
  }
  return def;
}

export function validateAndNormalizeProjectScript(raw: unknown): ProjectScript {
  if (!raw || typeof raw !== "object") {
    throw new Error("Project script must be a JSON object.");
  }
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.markers) || obj.markers.length === 0) {
    throw new Error("Project script must contain at least one scene.");
  }

  const normalizedMarkers: SceneMarker[] = obj.markers.map((item, idx) => {
    const m = (item && typeof item === "object" ? item : {}) as Record<
      string,
      unknown
    >;
    const startTime = Math.max(0, Number(m.startTime) || 0);
    const duration = Math.max(0.25, Number(m.duration) || 3.0);
    const trackIndex = Math.max(0, Math.floor(Number(m.trackIndex) || 0));

    // Support both new `layers` format and legacy `content` format
    const rawLayers =
      m.layers && typeof m.layers === "object"
        ? (m.layers as Record<string, unknown>)
        : null;
    const legacyContent =
      m.content && typeof m.content === "object"
        ? (m.content as Record<string, unknown>)
        : null;
    const mType = String(m.type || "");
    const blankLayers = createBlankSceneLayers();

    if (rawLayers) {
      const bg = (rawLayers.background ?? {}) as Record<string, unknown>;
      const vid = (rawLayers.video ?? {}) as Record<string, unknown>;
      const img = (rawLayers.image ?? {}) as Record<string, unknown>;
      const txt = (rawLayers.text ?? {}) as Record<string, unknown>;
      const proc = (rawLayers.procedural ?? {}) as Record<string, unknown>;

      const bgModeStr = String(bg.mode || "none");
      const bgMode: SceneLayers["background"]["mode"] =
        bgModeStr === "solid" ||
        bgModeStr === "gradient" ||
        bgModeStr === "animated" ||
        bgModeStr === "media"
          ? bgModeStr
          : "none";

      const layers: SceneLayers = {
        background: {
          visible: bg.visible !== undefined ? Boolean(bg.visible) : true,
          mode: bgMode,
          color: String(bg.color || "#090B12"),
          secondaryColor: String(bg.secondaryColor || "#38BDF8"),
          accentColor: String(bg.accentColor || m.markerColor || "#FF4D2E"),
          gradientType: bg.gradientType === "radial" ? "radial" : "linear",
          gradientAngle: normalizeAngleDeg(bg.gradientAngle ?? 135, 1),
          world: resolveBgWorld(bg),
          speed: clampFinite(bg.speed, 0.2, 3.0, 1.0),
          mediaId: String(bg.mediaId || ""),
          fitMode: bg.fitMode === "contain" ? "contain" : "cover",
          opacity: clampFinite(bg.opacity, 0, 1, 1),
          rotation: normalizeAngleDeg(bg.rotation, 1),
          animation: String(bg.animation || "none") as SceneLayers["background"]["animation"],
          animSpeed: clampFinite(bg.animSpeed, 0.2, 3.0, 1.0),
          animIntensity: clampFinite(bg.animIntensity, 0, 2.0, 1.0),
        },
        video: {
          visible: vid.visible !== undefined ? Boolean(vid.visible) : true,
          mediaId: String(vid.mediaId || ""),
          ...(typeof vid.naturalDuration === "number" &&
          Number.isFinite(vid.naturalDuration) &&
          vid.naturalDuration > 0
            ? { naturalDuration: vid.naturalDuration }
            : {}),
          fitMode: vid.fitMode === "cover" ? "cover" : "contain",
          frameStyle:
            vid.frameStyle === "border" || vid.frameStyle === "card"
              ? vid.frameStyle
              : "none",
          frameColor: String(vid.frameColor || "#FF4D2E"),
          x: clampFinite(vid.x, -1200, 1200, 0),
          y: clampFinite(vid.y, -1200, 1200, 0),
          scale: clampFinite(vid.scale, 0.15, 3.0, 1.0),
          rotation: normalizeAngleDeg(vid.rotation, 1),
          opacity: clampFinite(vid.opacity, 0, 1, 1),
          animation: String(vid.animation || "none") as SceneLayers["video"]["animation"],
          animSpeed: clampFinite(vid.animSpeed, 0.2, 3.0, 1.0),
          animIntensity: clampFinite(vid.animIntensity, 0, 2.0, 1.0),
        },
        image: {
          visible: img.visible !== undefined ? Boolean(img.visible) : true,
          mediaId: String(img.mediaId || ""),
          fitMode: img.fitMode === "cover" ? "cover" : "contain",
          frameStyle:
            img.frameStyle === "border" || img.frameStyle === "card"
              ? img.frameStyle
              : "none",
          frameColor: String(img.frameColor || "#FF4D2E"),
          x: clampFinite(img.x, -1200, 1200, 0),
          y: clampFinite(img.y, -1200, 1200, 0),
          scale: clampFinite(img.scale, 0.15, 3.0, 1.0),
          rotation: normalizeAngleDeg(img.rotation, 1),
          opacity: clampFinite(img.opacity, 0, 1, 1),
          animation: String(img.animation || "none") as SceneLayers["image"]["animation"],
          animSpeed: clampFinite(img.animSpeed, 0.2, 3.0, 1.0),
          animIntensity: clampFinite(img.animIntensity, 0, 2.0, 1.0),
        },
        text: {
          visible: txt.visible !== undefined ? Boolean(txt.visible) : true,
          headline: String(txt.headline ?? ""),
          subline: String(txt.subline ?? ""),
          highlightWords: Array.isArray(txt.highlightWords)
            ? txt.highlightWords.map(String)
            : [],
          highlightStyle:
            txt.highlightStyle === "underline" ||
            txt.highlightStyle === "solid" ||
            txt.highlightStyle === "plain"
              ? txt.highlightStyle
              : "pill",
          splitMode: txt.splitMode === "chars" ? "chars" : "words",
          kineticStyle: String(txt.kineticStyle || "slam") as SceneLayers["text"]["kineticStyle"],
          textColor: String(txt.textColor || "#FFFFFF"),
          accentColor: String(txt.accentColor || "#FF4D2E"),
          x: clampFinite(txt.x, -1200, 1200, 0),
          y: clampFinite(txt.y, -1200, 1200, 0),
          scale: clampFinite(txt.scale, 0.2, 3.0, 1.0),
          rotation: normalizeAngleDeg(txt.rotation, 1),
          opacity: clampFinite(txt.opacity, 0, 1, 1),
          sublineX: clampFinite(txt.sublineX, -1200, 1200, 0),
          sublineY: clampFinite(txt.sublineY, -1200, 1200, 220),
          sublineScale: clampFinite(txt.sublineScale, 0.2, 3.0, 1.0),
          sublineRotation: normalizeAngleDeg(txt.sublineRotation, 1),
          animation: String(txt.animation || "none") as SceneLayers["text"]["animation"],
          animSpeed: clampFinite(txt.animSpeed, 0.2, 3.0, 1.0),
          animIntensity: clampFinite(txt.animIntensity, 0, 2.0, 1.0),
        },
        procedural: {
          visible: proc.visible !== undefined ? Boolean(proc.visible) : true,
          preset: String(proc.preset || "none") as SceneLayers["procedural"]["preset"],
          primaryColor: String(proc.primaryColor || "#38BDF8"),
          secondaryColor: String(proc.secondaryColor || "#FF4D2E"),
          x: clampFinite(proc.x, -1200, 1200, 0),
          y: clampFinite(proc.y, -1200, 1200, 0),
          scale: clampFinite(proc.scale, 0.15, 3.0, 1.0),
          rotation: normalizeAngleDeg(proc.rotation, 1),
          opacity: clampFinite(proc.opacity, 0, 1, 1),
          animation: String(proc.animation || "float") as SceneLayers["procedural"]["animation"],
          animSpeed: clampFinite(proc.animSpeed, 0.2, 3.0, 1.0),
          animIntensity: clampFinite(proc.animIntensity, 0, 2.0, 1.0),
        },
      };

      const accentColor =
        layers.background.accentColor ||
        layers.text.accentColor ||
        String(m.markerColor || "#FF4D2E");

      return {
        id: String(m.id || `scene-${idx + 1}`),
        label: String(m.label || `Escena ${idx + 1}`),
        startTime: Math.round(startTime * 1000) / 1000,
        duration: Math.round(duration * 1000) / 1000,
        trackIndex,
        transition: String(m.transition || "auto-fade"),
        camera: String(m.camera || "none"),
        markerColor: accentColor,
        layerOrder: normalizeLayerOrder(m.layerOrder),
        layers,
        sceneEffect: String(m.sceneEffect || "none"),
        sceneEffectIntensity: clampFinite(m.sceneEffectIntensity, 0, 2.0, 1.0),
        particleStyle: String(m.particleStyle || "none"),
        particleDensity: clampFinite(m.particleDensity, 0, 2.0, 1.0),
        audioReaction: normalizeAudioReaction(m.audioReaction, undefined),
      };
    }

    // Legacy `content` migration path
    const lc = legacyContent ?? {};
    const legacyMediaId = String(lc.mediaId || "");
    const legacyBgMediaId = String(lc.bgMediaId || "");
    const isProc = legacyMediaId === "procedural-core";
    const bgColor = String(lc.bgColor || "#090B12");
    const accent = String(lc.accentColor || m.markerColor || "#FF4D2E");
    const secondary = String(lc.secondaryColor || "#38BDF8");

    const migratedLayers: SceneLayers = {
      ...blankLayers,
      background: {
        ...blankLayers.background,
        mode: legacyBgMediaId ? "media" : "animated",
        color: bgColor,
        secondaryColor: secondary,
        accentColor: accent,
        world: resolveBgWorld(lc, mType),
        speed: clampFinite(lc.bgSpeed, 0.2, 3.0, 1.0),
        mediaId: legacyBgMediaId,
        opacity: clampFinite(lc.bgMediaOpacity, 0, 1, 0.85),
        rotation: normalizeAngleDeg(lc.bgRotation, 1),
      },
      image: {
        ...blankLayers.image,
        mediaId: !isProc ? legacyMediaId : "",
        frameStyle: !isProc && legacyMediaId ? "card" : "none",
        frameColor: accent,
        y: clampFinite(lc.mediaOffsetY, -800, 800, 0),
        scale: clampFinite(lc.mediaScale, 0.2, 3.0, 1.0),
        rotation: normalizeAngleDeg(lc.mediaRotation, 1),
      },
      procedural: {
        ...blankLayers.procedural,
        preset: isProc ? "aero-core" : "none",
        primaryColor: secondary,
        secondaryColor: accent,
        y: clampFinite(lc.mediaOffsetY, -800, 800, 0),
        scale: clampFinite(lc.mediaScale, 0.2, 3.0, 1.0),
        rotation: normalizeAngleDeg(lc.mediaRotation, 1),
      },
      text: {
        ...blankLayers.text,
        headline: String(lc.headline || ""),
        subline: String(lc.subline || ""),
        highlightWords: Array.isArray(lc.highlightWords)
          ? lc.highlightWords.map(String)
          : [],
        highlightStyle:
          lc.highlightStyle === "underline" ||
          lc.highlightStyle === "solid" ||
          lc.highlightStyle === "plain"
            ? lc.highlightStyle
            : "pill",
        splitMode: lc.splitMode === "chars" ? "chars" : "words",
        kineticStyle: String(lc.kineticStyle || "slam") as SceneLayers["text"]["kineticStyle"],
        textColor: String(
          lc.textColor || (isColorBright(bgColor) ? "#0B1221" : "#FFFFFF")
        ),
        accentColor: accent,
        y: clampFinite(lc.headlineOffsetY, -800, 800, isProc || legacyMediaId ? -480 : 0),
        scale: clampFinite(lc.headlineScale, 0.2, 3.0, 1.0),
        rotation: normalizeAngleDeg(lc.headlineRotation, 1),
        sublineY: clampFinite(lc.sublineOffsetY, -800, 800, isProc || legacyMediaId ? 520 : 280),
        sublineRotation: normalizeAngleDeg(lc.sublineRotation, 1),
      },
    };

    return {
      id: String(m.id || `scene-${idx + 1}`),
      label: String(m.label || `Escena ${idx + 1}`),
      startTime: Math.round(startTime * 1000) / 1000,
      duration: Math.round(duration * 1000) / 1000,
      trackIndex,
      transition: String(m.transition || "auto-fade"),
      camera: String(m.camera || "none"),
      markerColor: accent,
      layerOrder: [...DEFAULT_LAYER_ORDER],
      layers: migratedLayers,
      sceneEffect: String(lc.sceneEffect || "none"),
      sceneEffectIntensity: clampFinite(lc.sceneEffectIntensity, 0, 2.0, 1.0),
      particleStyle: String(lc.particleStyle || "default"),
      particleDensity: clampFinite(lc.particleDensity, 0, 2.0, 1.0),
      audioReaction: normalizeAudioReaction(
        undefined,
        lc.audioReactivity ?? obj.audioReactivity
      ),
    };
  });

  // Sort scenes primarily by startTime then trackIndex for deterministic serialization
  normalizedMarkers.sort((a, b) =>
    a.startTime !== b.startTime
      ? a.startTime - b.startTime
      : a.trackIndex - b.trackIndex
  );

  // Normalize audio tracks (plus legacy root audioAssetId/audioPath migration)
  const normalizedAudioTracks: AudioClip[] = [];
  if (Array.isArray(obj.audioTracks)) {
    obj.audioTracks.forEach((rawClip, idx) => {
      const c = (rawClip && typeof rawClip === "object"
        ? rawClip
        : {}) as Record<string, unknown>;
      const assetId = String(c.assetId || "");
      const startTime = Math.max(0, Number(c.startTime) || 0);
      const duration = Math.max(0.25, Number(c.duration) || 4.0);
      const rawPath = typeof c.assetPath === "string" ? c.assetPath.trim() : "";
      const cleanPath =
        rawPath &&
        !rawPath.toLowerCase().startsWith("blob:") &&
        !rawPath.toLowerCase().startsWith("data:")
          ? rawPath
          : undefined;
      normalizedAudioTracks.push({
        id: String(c.id || `audio-${idx + 1}`),
        label: String(c.label || `Audio ${idx + 1}`),
        assetId,
        ...(cleanPath ? { assetPath: cleanPath } : {}),
        startTime: Math.round(startTime * 1000) / 1000,
        duration: Math.round(duration * 1000) / 1000,
        ...(typeof c.naturalDuration === "number" &&
        Number.isFinite(c.naturalDuration) &&
        c.naturalDuration > 0
          ? { naturalDuration: c.naturalDuration }
          : {}),
        trackIndex: Math.max(0, Math.floor(Number(c.trackIndex) || 0)),
        volume: clampFinite(c.volume, 0, 1.5, 1.0),
        fadeIn: clampFinite(c.fadeIn, 0, 15, 0),
        fadeOut: clampFinite(c.fadeOut, 0, 15, 0),
        ...(c.muted ? { muted: true } : {}),
        color: typeof c.color === "string" ? c.color : "#38BDF8",
      });
    });
  } else if (typeof obj.audioAssetId === "string" && obj.audioAssetId.trim()) {
    const rawPath =
      typeof obj.audioPath === "string" ? obj.audioPath.trim() : "";
    const cleanPath =
      rawPath &&
      !rawPath.toLowerCase().startsWith("blob:") &&
      !rawPath.toLowerCase().startsWith("data:")
        ? rawPath
        : undefined;
    let maxSceneEnd = 4;
    for (const m of normalizedMarkers) {
      maxSceneEnd = Math.max(maxSceneEnd, m.startTime + m.duration);
    }
    normalizedAudioTracks.push({
      id: "audio-migrated-1",
      label: "Pista Principal",
      assetId: obj.audioAssetId.trim(),
      ...(cleanPath ? { assetPath: cleanPath } : {}),
      startTime: 0,
      duration: Math.round(maxSceneEnd * 1000) / 1000,
      trackIndex: 0,
      volume: 1.0,
      fadeIn: 0,
      fadeOut: 0,
      color: "#38BDF8",
    });
  }

  let maxEnd = 0;
  for (const marker of normalizedMarkers) {
    const end = marker.startTime + marker.duration;
    if (end > maxEnd) maxEnd = end;
  }
  for (const clip of normalizedAudioTracks) {
    const end = clip.startTime + clip.duration;
    if (end > maxEnd) maxEnd = end;
  }

  const explicitDuration = Number(obj.duration);
  const duration =
    Number.isFinite(explicitDuration) && explicitDuration >= maxEnd
      ? Math.round(explicitDuration * 1000) / 1000
      : Math.round(maxEnd * 1000) / 1000;

  const fps: 30 | 60 = Number(obj.fps) === 60 ? 60 : 30;
  const reactivity = clampFinite(obj.audioReactivity, 0, 3.0, 1.0);

  const palette: ProjectPalette =
    obj.palette && typeof obj.palette === "object"
      ? (obj.palette as ProjectPalette)
      : {
          primary: "#FF4D2E",
          secondary: "#38BDF8",
          darkBg: "#070910",
          lightBg: "#F1F5FD",
        };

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
    version: 2,
    title: String(obj.title || "Nuevo Proyecto"),
    aspectRatio: normalizeAspectRatio(obj.aspectRatio),
    duration: Math.max(1, duration),
    fps,
    audioReactivity: reactivity,
    ...(Object.keys(assetPaths).length > 0 ? { assetPaths } : {}),
    palette,
    markers: normalizedMarkers,
    audioTracks: normalizedAudioTracks,
  };
}
