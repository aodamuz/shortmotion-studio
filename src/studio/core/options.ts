import type {
  AudioFrequencyBand,
  BackgroundMode,
  BackgroundWorld,
  CameraRigType,
  HighlightStyle,
  KineticStyle,
  LayerAnimationPreset,
  MediaFitMode,
  MediaFrameStyle,
  ParticleStyle,
  ProceduralPreset,
  SceneEffectOverlay,
  SceneLayerType,
  SplitMode,
  TransitionType,
} from "@studio/types";

export interface StudioOption<T extends string = string> {
  value: T;
  label: string;
}

export const LAYER_LABELS: Record<SceneLayerType, string> = {
  background: "Fondo",
  video: "Video",
  image: "Imagen",
  text: "Texto",
  procedural: "Gráficos 3D",
};

export const BACKGROUND_MODE_OPTIONS: StudioOption<BackgroundMode>[] = [
  { value: "none", label: "En blanco (Transparente)" },
  { value: "solid", label: "Color sólido" },
  { value: "gradient", label: "Degradado" },
  { value: "animated", label: "Fondo animado (Shader)" },
  { value: "media", label: "Imagen o Video de galería" },
];

export const GRADIENT_TYPE_OPTIONS: StudioOption<"linear" | "radial">[] = [
  { value: "linear", label: "Lineal (Ángulo)" },
  { value: "radial", label: "Radial (Centro)" },
];

export const TRANSITION_OPTIONS: StudioOption<TransitionType>[] = [
  { value: "auto-fade", label: "Auto Fade (cruce)" },
  { value: "none", label: "Corte directo (Sin transición)" },
  { value: "cross-dissolve", label: "Cross Dissolve" },
  { value: "slam-cut", label: "Slam Cut" },
  { value: "impact-zoom", label: "Impact Zoom" },
  { value: "portal-x1000", label: "Portal Zoom x1000" },
  { value: "whip-slide", label: "Whip Horizontal" },
  { value: "whip-vertical", label: "Whip Vertical" },
  { value: "flash-cut", label: "Flash Cut" },
  { value: "spin-zoom", label: "Spin Zoom" },
  { value: "iris-reveal", label: "Iris Reveal" },
  { value: "zoom-blur-out", label: "Zoom Blur Out" },
  { value: "diamond-wipe", label: "Diamond Wipe" },
  { value: "glitch-cut", label: "Glitch Cut" },
];

export const CAMERA_RIG_OPTIONS: StudioOption<CameraRigType>[] = [
  { value: "none", label: "Fija (Sin cámara)" },
  { value: "shake-impact", label: "Impact Shake" },
  { value: "float-orbit", label: "2.5D Float Orbit" },
  { value: "rush-zoom", label: "Rush Zoom" },
  { value: "punch-hold", label: "Punch & Hold" },
  { value: "dutch-swing", label: "Dutch Swing" },
  { value: "pulse-bounce", label: "Pulse Bounce" },
  { value: "slow-drift", label: "Slow Drift" },
  { value: "pendulum", label: "Pendulum Swing" },
  { value: "zoom-out-reveal", label: "Zoom Out Reveal" },
  { value: "handheld", label: "Handheld Drift" },
  { value: "snap-tilt", label: "Snap Tilt" },
  { value: "breathing", label: "Breathing Gentle" },
  { value: "snap-zoom", label: "Snap Zoom" },
];

export const KINETIC_STYLE_OPTIONS: StudioOption<KineticStyle>[] = [
  { value: "none", label: "Estático (Sin entrada)" },
  { value: "slam", label: "Impact Slam" },
  { value: "mask-reveal", label: "Mask Reveal" },
  { value: "elastic-pop", label: "Elastic Pop" },
  { value: "glitch-snap", label: "Glitch Snap" },
  { value: "drop-bounce", label: "Drop Bounce" },
  { value: "fade-up", label: "Fade Up" },
  { value: "scale-fade", label: "Scale Fade" },
  { value: "blur-in", label: "Focus Pull In" },
  { value: "wave-rise", label: "Wave Rise" },
  { value: "type-slide", label: "Type Slide" },
];

export const LAYER_ANIMATION_OPTIONS: StudioOption<LayerAnimationPreset>[] = [
  { value: "none", label: "Sin animación" },
  { value: "fade-in", label: "Fade In" },
  { value: "pop", label: "Pop Elástico" },
  { value: "slide-up", label: "Slide Arriba" },
  { value: "slide-down", label: "Slide Abajo" },
  { value: "slide-left", label: "Slide Izquierda" },
  { value: "slide-right", label: "Slide Derecha" },
  { value: "zoom-in", label: "Zoom Progresivo" },
  { value: "float", label: "Flotación Suave" },
  { value: "pulse", label: "Pulso Continuo" },
  { value: "spin", label: "Rotación Continua" },
  { value: "swing", label: "Balanceo" },
  { value: "bounce", label: "Rebote" },
  { value: "glitch", label: "Glitch Vibrante" },
];

export const PROCEDURAL_PRESET_OPTIONS: StudioOption<ProceduralPreset>[] = [
  { value: "none", label: "Ninguno (En blanco)" },
  { value: "aero-core", label: "Núcleo 3D Pulso" },
  { value: "neon-orb", label: "Orbe Neón Luminoso" },
  { value: "cyber-rings", label: "Anillos Orbitales 3D" },
  { value: "equalizer-totem", label: "Tótem Ecualizador" },
  { value: "prism-crystal", label: "Cristal Prisma" },
];

export const MEDIA_FIT_OPTIONS: StudioOption<MediaFitMode>[] = [
  { value: "contain", label: "Contain (Completo)" },
  { value: "cover", label: "Cover (Llenar)" },
];

export const MEDIA_FRAME_OPTIONS: StudioOption<MediaFrameStyle>[] = [
  { value: "none", label: "Limpio (Sin marco)" },
  { value: "border", label: "Borde luminoso" },
  { value: "card", label: "Tarjeta redondeada" },
];

export const SPLIT_MODE_OPTIONS: StudioOption<SplitMode>[] = [
  { value: "words", label: "Por Palabras" },
  { value: "chars", label: "Por Caracteres" },
];

export const HIGHLIGHT_STYLE_OPTIONS: StudioOption<HighlightStyle>[] = [
  { value: "pill", label: "Glow Pill" },
  { value: "solid", label: "Solid Badge" },
  { value: "underline", label: "Underline Bar" },
  { value: "plain", label: "Solo Color Acento" },
];

export const BG_WORLD_OPTIONS: StudioOption<BackgroundWorld>[] = [
  { value: "sonic-shockwave", label: "Sonic Shockwave" },
  { value: "acoustic-chamber", label: "Acoustic Chamber" },
  { value: "hyper-tunnel", label: "Hyper-Tunnel 3D" },
  { value: "aurora-stage", label: "Aurora Stage" },
  { value: "liquid-prism", label: "Liquid Prism" },
  { value: "cyber-matrix", label: "Cyber Matrix" },
  { value: "solar-flare", label: "Solar Flare" },
  { value: "starfield-warp", label: "Starfield Warp" },
  { value: "neon-equalizer", label: "Neon Equalizer" },
  { value: "vortex-spiral", label: "Vortex Spiral" },
  { value: "plasma-waves", label: "Plasma Waves" },
  { value: "retro-sunset", label: "Retro Sunset" },
  { value: "glitch-grid", label: "Glitch Grid" },
  { value: "cyber-prism", label: "Cyber Prism" },
  { value: "audio-nebula", label: "Audio Nebula" },
  { value: "minimal-grid", label: "Minimal Grid" },
];

export const VALID_BG_WORLD_SET = new Set<BackgroundWorld>(
  BG_WORLD_OPTIONS.map((o) => o.value)
);

export const SCENE_EFFECT_OPTIONS: StudioOption<SceneEffectOverlay>[] = [
  { value: "none", label: "Ninguno" },
  { value: "vignette-heavy", label: "Viñeta Cinemática" },
  { value: "scanlines", label: "Scanlines CRT" },
  { value: "chromatic-pulse", label: "Pulso Cromático" },
  { value: "letterbox", label: "Letterbox Cine" },
  { value: "film-grain", label: "Grano Fílmico" },
  { value: "glow-bloom", label: "Glow Bloom" },
  { value: "hud-brackets", label: "HUD Viewfinder" },
  { value: "speed-lines", label: "Líneas de Velocidad" },
  { value: "spotlight", label: "Spotlight Escenario" },
  { value: "prism-border", label: "Borde Neón Prisma" },
  { value: "halftone-dots", label: "Puntos Halftone" },
  { value: "glitch-bars", label: "Barras Glitch" },
  { value: "vhs-retro", label: "VHS Retro" },
  { value: "radial-blur", label: "Halo Radial" },
  { value: "neon-frame", label: "Marco Neón Pulsante" },
];

export const PARTICLE_STYLE_OPTIONS: StudioOption<ParticleStyle>[] = [
  { value: "none", label: "Ninguna" },
  { value: "default", label: "Ambiente + Explosiones" },
  { value: "sparks", label: "Chispas Rápidas" },
  { value: "bokeh", label: "Bokeh Suave" },
  { value: "snow", label: "Nieve Cayendo" },
  { value: "confetti", label: "Confeti Dinámico" },
  { value: "embers", label: "Brasas Ascendentes" },
  { value: "matrix-rain", label: "Lluvia Digital" },
];

export const AUDIO_BAND_OPTIONS: StudioOption<AudioFrequencyBand>[] = [
  { value: "all", label: "Espectro Completo" },
  { value: "bass", label: "Graves (Bass)" },
  { value: "mid", label: "Medios (Mid)" },
  { value: "high", label: "Agudos (High)" },
  { value: "transient", label: "Golpes / Transients" },
];
