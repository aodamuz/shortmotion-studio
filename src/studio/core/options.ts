import type {
  BackgroundWorld,
  CameraRigType,
  HighlightStyle,
  ParticleStyle,
  SceneEffectOverlay,
  SceneType,
  SplitMode,
  TransitionType,
} from "@studio/types";

export interface StudioOption<T extends string = string> {
  value: T;
  label: string;
}

export const SCENE_TYPE_OPTIONS: StudioOption<SceneType>[] = [
  { value: "kinetic-hook", label: "Kinetic Typography" },
  { value: "product-showcase", label: "Product / Media 2.5D" },
  { value: "portal-climax", label: "Portal Grid Climax" },
  { value: "cta-closer", label: "Dynamic CTA Closer" },
];

export const TRANSITION_OPTIONS: StudioOption<TransitionType>[] = [
  { value: "slam-cut", label: "Slam Cut" },
  { value: "impact-zoom", label: "Impact Zoom" },
  { value: "portal-x1000", label: "Portal Zoom x1000" },
  { value: "whip-slide", label: "Whip Horizontal" },
  { value: "whip-vertical", label: "Whip Vertical" },
  { value: "flash-cut", label: "Flash Cut" },
  { value: "spin-zoom", label: "Spin Zoom" },
  { value: "iris-reveal", label: "Iris Reveal" },
  { value: "cross-dissolve", label: "Cross Dissolve" },
  { value: "zoom-blur-out", label: "Zoom Blur Out" },
  { value: "diamond-wipe", label: "Diamond Wipe" },
  { value: "glitch-cut", label: "Glitch Cut" },
];

export const CAMERA_RIG_OPTIONS: StudioOption<CameraRigType>[] = [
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
];

export const KINETIC_STYLE_OPTIONS: StudioOption[] = [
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

export const SPLIT_MODE_OPTIONS: StudioOption<SplitMode>[] = [
  { value: "words", label: "By Words" },
  { value: "chars", label: "By Characters" },
];

export const HIGHLIGHT_STYLE_OPTIONS: StudioOption<HighlightStyle>[] = [
  { value: "pill", label: "Glow Pill" },
  { value: "solid", label: "Solid Badge" },
  { value: "underline", label: "Underline Bar" },
  { value: "plain", label: "Accent Text Only" },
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
];

export const VALID_BG_WORLD_SET = new Set<BackgroundWorld>(
  BG_WORLD_OPTIONS.map((o: StudioOption<BackgroundWorld>) => o.value)
);

export const SCENE_EFFECT_OPTIONS: StudioOption<SceneEffectOverlay>[] = [
  { value: "none", label: "None" },
  { value: "vignette-heavy", label: "Cinematic Vignette" },
  { value: "scanlines", label: "CRT Scanlines" },
  { value: "chromatic-pulse", label: "Beat Flash Pulse" },
  { value: "letterbox", label: "Cinema Letterbox" },
  { value: "film-grain", label: "Film Grain" },
  { value: "glow-bloom", label: "Soft Accent Bloom" },
  { value: "hud-brackets", label: "HUD Viewfinder" },
  { value: "speed-lines", label: "Action Speed Lines" },
  { value: "spotlight", label: "Stage Spotlight" },
  { value: "prism-border", label: "Prism Neon Border" },
  { value: "halftone-dots", label: "Pop Halftone Dots" },
  { value: "glitch-bars", label: "Glitch Tear Bars" },
];

export const PARTICLE_STYLE_OPTIONS: StudioOption<ParticleStyle>[] = [
  { value: "default", label: "Ambient + Bursts" },
  { value: "sparks", label: "Fast Sparks" },
  { value: "bokeh", label: "Soft Bokeh" },
  { value: "snow", label: "Falling Snow" },
  { value: "none", label: "None" },
];

export const SCENE_REACTIVITY_PRESETS: StudioOption[] = [
  { value: "", label: "Use Master" },
  { value: "0", label: "0% Calm" },
  { value: "0.5", label: "50% Subtle" },
  { value: "1", label: "100% Dynamic" },
  { value: "1.5", label: "150% Intense" },
  { value: "2", label: "200% Max" },
];
