import type * as PIXI from "pixi.js";

export type BackgroundWorld =
  | "sonic-shockwave"
  | "acoustic-chamber"
  | "hyper-tunnel"
  | "aurora-stage"
  | "liquid-prism"
  | "cyber-matrix"
  | "solar-flare"
  | "starfield-warp"
  | "neon-equalizer"
  | "vortex-spiral"
  | "plasma-waves"
  | "retro-sunset"
  | "glitch-grid"
  | "cyber-prism"
  | "audio-nebula"
  | "minimal-grid";

export type TransitionType =
  | "auto-fade"
  | "none"
  | "slam-cut"
  | "impact-zoom"
  | "portal-x1000"
  | "whip-slide"
  | "whip-vertical"
  | "flash-cut"
  | "spin-zoom"
  | "iris-reveal"
  | "cross-dissolve"
  | "zoom-blur-out"
  | "diamond-wipe"
  | "glitch-cut";

export type CameraRigType =
  | "none"
  | "shake-impact"
  | "float-orbit"
  | "rush-zoom"
  | "punch-hold"
  | "dutch-swing"
  | "pulse-bounce"
  | "slow-drift"
  | "pendulum"
  | "zoom-out-reveal"
  | "handheld"
  | "snap-tilt"
  | "breathing"
  | "snap-zoom";

export type SceneEffectOverlay =
  | "none"
  | "vignette-heavy"
  | "scanlines"
  | "chromatic-pulse"
  | "letterbox"
  | "film-grain"
  | "glow-bloom"
  | "hud-brackets"
  | "speed-lines"
  | "spotlight"
  | "prism-border"
  | "halftone-dots"
  | "glitch-bars"
  | "vhs-retro"
  | "radial-blur"
  | "neon-frame";

export type ParticleStyle =
  | "none"
  | "default"
  | "sparks"
  | "bokeh"
  | "snow"
  | "confetti"
  | "embers"
  | "matrix-rain";

export type HighlightStyle = "pill" | "underline" | "solid" | "plain";

export type SplitMode = "words" | "chars";

export type KineticStyle =
  | "none"
  | "slam"
  | "mask-reveal"
  | "elastic-pop"
  | "glitch-snap"
  | "drop-bounce"
  | "fade-up"
  | "scale-fade"
  | "blur-in"
  | "wave-rise"
  | "type-slide";

export type SceneLayerType =
  | "background"
  | "video"
  | "image"
  | "text"
  | "procedural";

export type BackgroundMode =
  | "none"
  | "solid"
  | "gradient"
  | "animated"
  | "media";

export type GradientType = "linear" | "radial";

export type LayerAnimationPreset =
  | "none"
  | "fade-in"
  | "pop"
  | "slide-up"
  | "slide-down"
  | "slide-left"
  | "slide-right"
  | "zoom-in"
  | "float"
  | "pulse"
  | "spin"
  | "swing"
  | "bounce"
  | "glitch";

export type ProceduralPreset =
  | "none"
  | "aero-core"
  | "neon-orb"
  | "cyber-rings"
  | "equalizer-totem"
  | "prism-crystal";

export type MediaFitMode = "contain" | "cover";
export type MediaFrameStyle = "none" | "border" | "card";
export type AudioFrequencyBand = "all" | "bass" | "mid" | "high" | "transient";

export type VideoAspectRatio = "9:16" | "16:9";
export type AssetCategory =
  | "all"
  | "images"
  | "backgrounds"
  | "videos"
  | "audio"
  | "uploaded"
  | "procedural";
export type AssetSource = "container" | "uploaded" | "procedural";
export type SidebarTab = "scenes" | "media";
export type InspectorFocus =
  | "scene"
  | "background"
  | "video"
  | "image"
  | "text"
  | "procedural"
  | "effects"
  | "audio-clip";

export interface StageDimensions {
  aspectRatio: VideoAspectRatio;
  width: number;
  height: number;
  cx: number;
  cy: number;
  label: string;
  fileTag: string;
}

export interface BundledAssetEntry {
  id: string;
  name: string;
  fileName: string;
  category: Exclude<AssetCategory, "all" | "uploaded" | "procedural">;
  kind: "image" | "video" | "audio";
  url: string;
  relativePath?: string;
  sizeBytes: number;
  mtimeMs?: number;
  source: "container";
}

export interface BundledAssetsManifest {
  root: string;
  categories: Array<Exclude<AssetCategory, "all" | "uploaded" | "procedural">>;
  items: BundledAssetEntry[];
}

export interface BackgroundLayerConfig {
  visible: boolean;
  mode: BackgroundMode;
  color: string;
  secondaryColor: string;
  accentColor: string;
  gradientType: GradientType;
  gradientAngle: number;
  world: BackgroundWorld;
  speed: number;
  mediaId: string;
  fitMode: MediaFitMode;
  opacity: number;
  rotation: number;
  animation: LayerAnimationPreset;
  animSpeed: number;
  animIntensity: number;
}

export interface MediaLayerConfig {
  visible: boolean;
  mediaId: string;
  naturalDuration?: number;
  fitMode: MediaFitMode;
  frameStyle: MediaFrameStyle;
  frameColor: string;
  x: number;
  y: number;
  scale: number;
  rotation: number;
  opacity: number;
  animation: LayerAnimationPreset;
  animSpeed: number;
  animIntensity: number;
}

export interface TextLayerConfig {
  visible: boolean;
  headline: string;
  subline: string;
  highlightWords: string[];
  highlightStyle: HighlightStyle;
  splitMode: SplitMode;
  kineticStyle: KineticStyle;
  textColor: string;
  accentColor: string;
  x: number;
  y: number;
  scale: number;
  rotation: number;
  opacity: number;
  sublineX: number;
  sublineY: number;
  sublineScale: number;
  sublineRotation: number;
  animation: LayerAnimationPreset;
  animSpeed: number;
  animIntensity: number;
}

export interface ProceduralLayerConfig {
  visible: boolean;
  preset: ProceduralPreset;
  primaryColor: string;
  secondaryColor: string;
  x: number;
  y: number;
  scale: number;
  rotation: number;
  opacity: number;
  animation: LayerAnimationPreset;
  animSpeed: number;
  animIntensity: number;
}

export interface SceneLayers {
  background: BackgroundLayerConfig;
  video: MediaLayerConfig;
  image: MediaLayerConfig;
  text: TextLayerConfig;
  procedural: ProceduralLayerConfig;
}

export interface AudioReactionTargets {
  scalePulse: boolean;
  shake: boolean;
  rotateSwing: boolean;
  bounceY: boolean;
  glowFlash: boolean;
  bgAndParticles: boolean;
}

export interface AudioReactivityConfig {
  enabled: boolean;
  sensitivity: number;
  band: AudioFrequencyBand;
  targets: AudioReactionTargets;
}

export interface SceneMarker {
  id: string;
  label: string;
  startTime: number;
  duration: number;
  trackIndex: number;
  transition: TransitionType | string;
  camera: CameraRigType | string;
  markerColor: string;
  layerOrder: SceneLayerType[];
  layers: SceneLayers;
  sceneEffect: SceneEffectOverlay | string;
  sceneEffectIntensity: number;
  particleStyle: ParticleStyle | string;
  particleDensity: number;
  audioReaction: AudioReactivityConfig;
}

export interface AudioClip {
  id: string;
  label: string;
  assetId: string;
  assetPath?: string;
  startTime: number;
  duration: number;
  naturalDuration?: number;
  trackIndex: number;
  volume: number;
  fadeIn: number;
  fadeOut: number;
  muted?: boolean;
  color?: string;
}

export interface ProjectPalette {
  primary: string;
  secondary: string;
  darkBg: string;
  lightBg: string;
  [key: string]: string;
}

export interface ProjectScript {
  version?: number;
  title: string;
  aspectRatio: VideoAspectRatio;
  duration: number;
  fps: 30 | 60;
  audioReactivity: number;
  assetPaths?: Record<string, string>;
  palette: ProjectPalette;
  markers: SceneMarker[];
  audioTracks: AudioClip[];
}

export interface MediaAsset {
  id: string;
  name: string;
  fileName?: string;
  kind: "procedural" | "image" | "video" | "audio";
  category: Exclude<AssetCategory, "all">;
  source: AssetSource;
  url: string;
  objectUrl?: string;
  relativePath?: string;
  sizeBytes?: number;
  mtimeMs?: number;
  uploaded?: boolean;
  file?: File | null;
  element: HTMLImageElement | HTMLVideoElement | null;
  canvas?: HTMLCanvasElement | null;
  ctx?: CanvasRenderingContext2D | null;
  texture: PIXI.Texture | null;
  duration?: number;
}

export interface BandEnergies {
  bass: number;
  mid: number;
  high: number;
  rms: number;
  bins: number[];
}

export interface AudioEnvelopeBank {
  fps: number;
  duration: number;
  totalFrames: number;
  bass: Float32Array;
  mid: Float32Array;
  high: Float32Array;
  rms: Float32Array;
  transient: Float32Array;
  spectrum: Float32Array;
  peaks: Float32Array;
  bassPeaks: Float32Array;
}

export interface AudioFrameSample {
  active: boolean;
  bass: number;
  mid: number;
  high: number;
  rms: number;
  transient: number;
  bins: number[];
}

export interface EffectiveAudioSample extends AudioFrameSample {
  reactivity: number;
}

export interface DemoBeatPCM {
  samples: Float32Array;
  sampleRate: number;
  duration: number;
}

export interface DecodedAudioAsset {
  assetId: string;
  fileName: string;
  url: string;
  buffer: AudioBuffer | null;
  peaks: Float32Array | null;
  bassPeaks: Float32Array | null;
  bank: AudioEnvelopeBank | null;
  duration: number;
  isDemo: boolean;
}

export interface AmbientParticleSeed {
  baseX: number;
  baseY: number;
  vx: number;
  vy: number;
  size: number;
  phase: number;
  alphaBase: number;
  isAccent: boolean;
}

export interface BurstParticleSeed {
  angle: number;
  cosA: number;
  sinA: number;
  speed: number;
  size: number;
  gravity: number;
  streak: number;
  isAccent: boolean;
}

export interface BurstSeed {
  startTime: number;
  accentColor: string;
  accentColorInt: number;
  particles: BurstParticleSeed[];
}

export interface ParticleSeedBank {
  ambient: AmbientParticleSeed[];
  bursts: BurstSeed[];
}

export interface AmbientParticleState {
  x: number;
  y: number;
  size: number;
  alpha: number;
  isAccent: boolean;
}

export interface BurstParticleState {
  x: number;
  y: number;
  angle: number;
  cosA: number;
  sinA: number;
  size: number;
  length: number;
  alpha: number;
  accentColor: string;
  accentColorInt: number;
  isAccent: boolean;
}

export interface ParticleFrame {
  ambient: AmbientParticleState[];
  bursts: BurstParticleState[];
}

export interface CameraShakeOffset {
  dx: number;
  dy: number;
  drot: number;
}

export interface ActiveSceneEntry {
  index: number;
  marker: SceneMarker;
  dt: number;
  progress: number;
  overlapAlpha: number;
}

export interface ActiveSceneState {
  index: number;
  marker: SceneMarker;
  prevMarker: SceneMarker | null;
  dt: number;
  progress: number;
  activeEntries: ActiveSceneEntry[];
}

export interface VideoPlaybackState {
  mediaTime: number;
  isLooping: boolean;
  loopCount: number;
}

export interface SnapResult {
  snappedTime: number;
  snapLineTime: number | null;
  didSnap: boolean;
}

export interface KineticUnit {
  node: PIXI.Container;
  pulseNode: PIXI.Container;
  isHighlighted: boolean;
  baseX: number;
  baseY: number;
}

export interface KineticHeadlineObj {
  container: PIXI.Container;
  units: KineticUnit[];
}

export interface SublineGroupObj {
  container: PIXI.Container;
  nodes: PIXI.Container[];
}

export interface SceneThemeCache {
  bgCol: number;
  accentCol: number;
  secCol: number;
  bgVec: [number, number, number];
  accentVec: [number, number, number];
  secVec: [number, number, number];
  bgHex: string;
  accentHex: string;
  secHex: string;
  isLight: boolean;
  worldIndex: number;
}

export interface DraggableLayerHandle {
  layer: SceneLayerType | "subline";
  container: PIXI.Container;
  halfW: number;
  halfH: number;
}

export interface SceneRenderInstance {
  marker: SceneMarker;
  theme: SceneThemeCache;
  container: PIXI.Container;
  transitionWrap: PIXI.Container;
  cameraWrap: PIXI.Container;
  portalMask: PIXI.Graphics;
  bgLayer: PIXI.Container;
  bgSolidGraphics: PIXI.Graphics;
  bgGradientSprite: PIXI.Sprite;
  bgShaderSprite: PIXI.Sprite;
  bgMediaSprite: PIXI.Sprite;
  bgMediaScrim: PIXI.Graphics;
  bgVectorGraphics: PIXI.Graphics;
  bgAdditiveGraphics: PIXI.Graphics;
  videoContainer: PIXI.Container;
  videoInner: PIXI.Container;
  videoSprite: PIXI.Sprite | null;
  videoMask: PIXI.Graphics | null;
  videoFrame: PIXI.Graphics | null;
  imageContainer: PIXI.Container;
  imageInner: PIXI.Container;
  imageSprite: PIXI.Sprite | null;
  imageMask: PIXI.Graphics | null;
  imageFrame: PIXI.Graphics | null;
  proceduralContainer: PIXI.Container;
  proceduralInner: PIXI.Container;
  proceduralCanvas: HTMLCanvasElement | null;
  proceduralCtx: CanvasRenderingContext2D | null;
  proceduralSprite: PIXI.Sprite | null;
  textContainer: PIXI.Container;
  headlineObj: KineticHeadlineObj;
  sublineObj: SublineGroupObj;
  particleGraphics: PIXI.Graphics;
  effectOverlayGraphics: PIXI.Graphics;
  flashOverlayGraphics: PIXI.Graphics;
  dragHandles: DraggableLayerHandle[];
}

export interface ShaderRenderParams {
  time: number;
  worldIndex: number;
  bgVec: [number, number, number];
  accentVec: [number, number, number];
  secVec: [number, number, number];
  bgHex: string;
  accentHex: string;
  secHex: string;
  bass: number;
  mid: number;
  high: number;
  transient: number;
  isLight: boolean;
}

export interface BackgroundShaderEngine {
  canvas: HTMLCanvasElement;
  texture: PIXI.Texture;
  render: (params: ShaderRenderParams) => void;
  resize: (width: number, height: number) => void;
  dispose: () => void;
}

declare global {
  interface Window {
    WebMWriter?: new (options: { quality: number; frameRate: number }) => {
      addFrame: (canvas: HTMLCanvasElement) => void;
      complete: () => Promise<Blob>;
    };
  }
}
