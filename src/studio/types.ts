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
  | "neon-equalizer";

export type SceneType =
  | "kinetic-hook"
  | "product-showcase"
  | "portal-climax"
  | "cta-closer";

export type TransitionType =
  | "slam-cut"
  | "impact-zoom"
  | "portal-x1000"
  | "whip-slide"
  | "flash-cut"
  | "spin-zoom"
  | "iris-reveal";

export type CameraRigType =
  | "shake-impact"
  | "float-orbit"
  | "rush-zoom"
  | "punch-hold"
  | "dutch-swing"
  | "pulse-bounce"
  | "slow-drift";

export type SceneEffectOverlay =
  | "none"
  | "vignette-heavy"
  | "scanlines"
  | "chromatic-pulse"
  | "letterbox"
  | "film-grain"
  | "glow-bloom";

export type SplitMode = "words" | "chars";
export type KineticStyle =
  | "slam"
  | "mask-reveal"
  | "elastic-pop"
  | "glitch-snap"
  | "drop-bounce";
export type ExportMode = "mp4" | "webm";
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
export type PresetId = "apparel" | "demo";
export type SidebarTab = "markers" | "media";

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
  source: "container";
}

export interface BundledAssetsManifest {
  root: string;
  categories: Array<Exclude<AssetCategory, "all" | "uploaded" | "procedural">>;
  items: BundledAssetEntry[];
}

export interface SceneContent {
  headline: string;
  highlightWords: string[];
  subline: string;
  splitMode: SplitMode;
  kineticStyle: KineticStyle | string;
  bgColor: string;
  accentColor: string;
  secondaryColor: string;
  textColor: string;
  bgWorld: BackgroundWorld;
  gridMode: string;
  mediaId: string;
  galleryMediaIds: string[];
  bgMediaId?: string;
  bgMediaOpacity?: number;
  sceneEffect?: SceneEffectOverlay | string;
  bgRotation?: number;
  headlineRotation?: number;
  sublineRotation?: number;
  mediaRotation?: number;
}

export interface SceneMarker {
  id: string;
  label: string;
  startTime: number;
  duration: number;
  type: SceneType | string;
  transition: TransitionType | string;
  camera: CameraRigType | string;
  markerColor: string;
  content: SceneContent;
}

export interface ProjectPalette {
  primary: string;
  secondary: string;
  darkBg: string;
  lightBg: string;
  [key: string]: string;
}

export interface ProjectScript {
  title: string;
  aspectRatio: VideoAspectRatio;
  duration: number;
  fps: 30 | 60;
  audioReactivity: number;
  audioAssetId?: string;
  audioPath?: string;
  assetPaths?: Record<string, string>;
  palette: ProjectPalette;
  markers: SceneMarker[];
}

export interface MediaManifestItem {
  id: string;
  name: string;
  file: string;
  category: "tee" | "short" | string;
}

export interface MediaAsset {
  id: string;
  name: string;
  fileName?: string;
  kind: "procedural" | "image" | "video" | "audio";
  category: Exclude<AssetCategory, "all">;
  source: AssetSource;
  url: string;
  relativePath?: string;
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

export interface GuideAudioState {
  fileName: string;
  url: string;
  buffer: AudioBuffer | null;
  element: HTMLAudioElement | null;
  peaks: Float32Array | null;
  bassPeaks: Float32Array | null;
  bank: AudioEnvelopeBank | null;
  muted: boolean;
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

export interface ActiveSceneState {
  index: number;
  marker: SceneMarker;
  prevMarker: SceneMarker | null;
  dt: number;
  progress: number;
}

export interface PortalMetrics {
  u: number;
  outgoingScale: number;
  incomingScale: number;
  maskRadius: number;
  flashAlpha: number;
}

export interface CameraState {
  x: number;
  y: number;
  scale: number;
  rotation: number;
  shakeAmp: number;
  portalBlur: number;
  flashAlpha: number;
}

export interface KineticUnit {
  node: PIXI.Container;
  isHighlighted: boolean;
}

export interface KineticHeadlineObj {
  container: PIXI.Container;
  units: KineticUnit[];
}

export interface SublineGroupObj {
  container: PIXI.Container;
  nodes: PIXI.Container[];
}

export interface CardSpec {
  width: number;
  height: number;
  pad: number;
  galleryIds: string[];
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

export interface SceneRenderInstance {
  marker: SceneMarker;
  theme: SceneThemeCache;
  container: PIXI.Container;
  portalMask: PIXI.Graphics;
  mediaContainer: PIXI.Container;
  mediaSprite: PIXI.Sprite | null;
  mediaCard: PIXI.Container | null;
  mediaBadgeText: PIXI.Text | null;
  cardSpec: CardSpec | null;
  loadedGalleryIds: string[];
  activeGalleryId: string;
  lastBadgeText: string;
  mediaBaseScale: number;
  mediaHalo: PIXI.Graphics | null;
  headlineObj: KineticHeadlineObj;
  sublineObj: SublineGroupObj;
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
}

export interface StudioDomRefs {
  stageViewport: HTMLElement | null;
  tabMarkers: HTMLButtonElement | null;
  tabMedia: HTMLButtonElement | null;
  panelMarkers: HTMLElement | null;
  panelMedia: HTMLElement | null;
  markerList: HTMLElement | null;
  markerCountLabel: HTMLElement | null;
  activeSceneIndicator: HTMLElement | null;
  stageResolutionLabel: HTMLElement | null;
  stageViewportContainer: HTMLElement | null;
  btnAspect9x16: HTMLButtonElement | null;
  btnAspect16x9: HTMLButtonElement | null;
  projectDurationBadge: HTMLElement | null;
  timelineDurationInfo: HTMLElement | null;
  timecodeDisplay: HTMLElement | null;
  btnPlayPause: HTMLButtonElement | null;
  iconPlay: Element | null;
  iconPause: Element | null;
  playPauseLabel: HTMLElement | null;
  btnJumpStart: HTMLButtonElement | null;
  btnToggleLoop: HTMLButtonElement | null;
  btnAddMarker: HTMLButtonElement | null;
  btnDeleteMarker: HTMLButtonElement | null;
  btnLoadApparelCampaign: HTMLButtonElement | null;
  btnResetDemo: HTMLButtonElement | null;
  btnJumpPortal: HTMLButtonElement | null;
  fpsSelector: HTMLSelectElement | null;
  exportModeIndicator: HTMLElement | null;
  btnExportMenu: HTMLButtonElement | null;
  exportMenu: HTMLElement | null;
  btnExportVideo: HTMLButtonElement | null;
  btnExportBundleZip: HTMLButtonElement | null;
  btnExportJsonOnly: HTMLButtonElement | null;
  editLabel: HTMLInputElement | null;
  editStart: HTMLInputElement | null;
  editDuration: HTMLInputElement | null;
  editType: HTMLSelectElement | null;
  editTransition: HTMLSelectElement | null;
  editCamera: HTMLSelectElement | null;
  editSplit: HTMLSelectElement | null;
  editHeadline: HTMLInputElement | null;
  editSubline: HTMLInputElement | null;
  editBgWorld: HTMLSelectElement | null;
  editKineticStyle: HTMLSelectElement | null;
  editSceneEffect: HTMLSelectElement | null;
  editAudioReactivity: HTMLSelectElement | null;
  editMediaId: HTMLSelectElement | null;
  editBgMediaId: HTMLSelectElement | null;
  editBgMediaOpacity: HTMLInputElement | null;
  editBgMediaOpacityLabel: HTMLElement | null;
  editBgRotation: HTMLInputElement | null;
  editBgRotationLabel: HTMLElement | null;
  editHeadlineRotation: HTMLInputElement | null;
  editHeadlineRotationLabel: HTMLElement | null;
  editSublineRotation: HTMLInputElement | null;
  editSublineRotationLabel: HTMLElement | null;
  editMediaRotation: HTMLInputElement | null;
  editMediaRotationLabel: HTMLElement | null;
  editBgColor: HTMLInputElement | null;
  editAccentColor: HTMLInputElement | null;
  editSecondaryColor: HTMLInputElement | null;
  timelineTracksArea: HTMLElement | null;
  timelineRuler: HTMLElement | null;
  timelineMarkersTrack: HTMLElement | null;
  timelinePlayhead: HTMLElement | null;
  waveformCanvas: HTMLCanvasElement | null;
  waveformEmptyLabel: HTMLElement | null;
  btnQuickLoadAudio: HTMLButtonElement | null;
  btnLoadDemoAudio: HTMLButtonElement | null;
  btnPanelDemoAudio: HTMLButtonElement | null;
  btnToggleMute: HTMLButtonElement | null;
  meterBass: HTMLElement | null;
  meterMid: HTMLElement | null;
  meterHigh: HTMLElement | null;
  mediaDropzone: HTMLElement | null;
  mediaFileInput: HTMLInputElement | null;
  btnUploadMedia: HTMLButtonElement | null;
  btnRefreshAssets: HTMLButtonElement | null;
  assetFilterBar: HTMLElement | null;
  mediaLibraryList: HTMLElement | null;
  mediaCountLabel: HTMLElement | null;
  audioFileInput: HTMLInputElement | null;
  btnUploadAudio: HTMLButtonElement | null;
  audioStatusText: HTMLElement | null;
  btnClearAudio: HTMLButtonElement | null;
  modalScriptJson: HTMLElement | null;
  btnOpenScriptModal: HTMLButtonElement | null;
  btnOpenJsonInline: HTMLButtonElement | null;
  btnCloseJsonModal: HTMLButtonElement | null;
  btnCancelJson: HTMLButtonElement | null;
  btnCopyJson: HTMLButtonElement | null;
  btnApplyJson: HTMLButtonElement | null;
  jsonEditorTextarea: HTMLTextAreaElement | null;
  jsonErrorMessage: HTMLElement | null;
  modalExport: HTMLElement | null;
  exportSubtitle: HTMLElement | null;
  exportFrameCounter: HTMLElement | null;
  exportPercent: HTMLElement | null;
  exportProgressBar: HTMLElement | null;
  exportStatusDetail: HTMLElement | null;
  btnCancelExport: HTMLButtonElement | null;
}

declare global {
  interface Window {
    PIXI?: typeof import("pixi.js");
    gsap?: typeof import("gsap").default;
    Mp4Muxer?: typeof import("mp4-muxer");
    WebMWriter?: new (options: { quality: number; frameRate: number }) => {
      addFrame: (canvas: HTMLCanvasElement) => void;
      complete: () => Promise<Blob>;
    };
    ShortMotionCore?: Record<string, unknown>;
  }
}
