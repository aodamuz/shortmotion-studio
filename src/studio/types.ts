import type * as PIXI from "pixi.js";

export type BackgroundWorld =
  | "sonic-shockwave"
  | "acoustic-chamber"
  | "hyper-tunnel"
  | "aurora-stage"
  | "liquid-prism";

export type SceneType =
  | "kinetic-hook"
  | "product-showcase"
  | "portal-climax"
  | "cta-closer";

export type TransitionType =
  | "slam-cut"
  | "impact-zoom"
  | "portal-x1000"
  | "whip-slide";

export type CameraRigType =
  | "shake-impact"
  | "float-orbit"
  | "rush-zoom"
  | "punch-hold";

export type SplitMode = "words" | "chars";
export type KineticStyle = "slam" | "mask-reveal" | "elastic-pop";
export type ExportMode = "mp4" | "webm";
export type PresetId = "apparel" | "demo";
export type SidebarTab = "markers" | "media";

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
  duration: number;
  fps: 30 | 60;
  audioReactivity: number;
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
  kind: "procedural" | "image" | "video";
  url: string;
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
  spectrum: Float32Array[];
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
  speed: number;
  size: number;
  gravity: number;
  streak: number;
  isAccent: boolean;
}

export interface BurstSeed {
  startTime: number;
  accentColor: string;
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
  size: number;
  length: number;
  alpha: number;
  accentColor: string;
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

export interface BgState {
  bgColor: number;
  accentColor: number;
  secondaryColor: number;
  bgWorld: BackgroundWorld;
  gridMode: string;
  pulse: number;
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

export interface SceneRenderInstance {
  marker: SceneMarker;
  container: PIXI.Container;
  portalMask: PIXI.Graphics;
  mediaContainer: PIXI.Container;
  mediaSprite: PIXI.Sprite | null;
  mediaCard: PIXI.Container | null;
  mediaBadgeText: PIXI.Text | null;
  cardSpec: CardSpec | null;
  activeGalleryId: string;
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
  btnExportVideo: HTMLButtonElement | null;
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
  editAudioReactivity: HTMLSelectElement | null;
  editMediaId: HTMLSelectElement | null;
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
  mediaLibraryList: HTMLElement | null;
  mediaCountLabel: HTMLElement | null;
  audioFileInput: HTMLInputElement | null;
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
