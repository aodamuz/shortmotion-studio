---
name: shortmotion-studio
description: Complete specification and authoring guide for generating deterministic, audio-reactive video project scripts (ProjectScript JSON) for ShortMotion Studio (Astro + PixiJS + GSAP + WebCodecs MP4/WebM). Use whenever asked to create, edit, convert, or optimize a ShortMotion video, reel, promo, TikTok, YouTube Short, or 16:9 ad JSON.
---

# ShortMotion Studio — AI Authoring Skill

ShortMotion Studio is a deterministic, frame-by-frame motion-graphics video studio built with **Astro + PixiJS v8 + GSAP + WebGL fragment shaders + WebCodecs MP4/WebM export**.

It renders any video entirely from a single portable **`ProjectScript` JSON** object, combined with optional media/audio files placed in `public/assets/`.

---

## 1. Core Workflow for AI Agents

When a user asks you to build a video for ShortMotion:

1. **Discover available assets** (if working inside the repo):
   - Check `public/assets/images/`, `public/assets/backgrounds/`, `public/assets/videos/`, `public/assets/audio/` (or query `GET /api/assets.json`).
   - Asset IDs follow the pattern: `<category>-<slug-without-extension>` (e.g. `public/assets/images/shoe-red.jpg` → `"images-shoe-red"`).
   - Special built-in procedural 3D-style hardware core: `"procedural-core"`.
2. **Choose aspect ratio & pacing**:
   - `"9:16"` → `1080 × 1920` (Reels / TikTok / Shorts — default).
   - `"16:9"` → `1920 × 1080` (YouTube / Landscape).
   - Recommended scene durations: Hook `2.0–3.5s`, Product/Feature `2.5–5.5s`, Climax `2.5–4.5s`, CTA `2.5–5.0s`.
3. **Output a valid `ProjectScript` JSON**:
   - Never use `blob:` or `data:` URLs.
   - Reference assets by `id` (`mediaId`, `galleryMediaIds`, `bgMediaId`, `audioAssetId`) and optional root-relative paths (`/assets/...`).
   - Keep `markers` sorted ascending by `startTime` with contiguous timing (`marker[i].startTime = marker[i-1].startTime + marker[i-1].duration`).
   - Set `duration` equal to (or greater than) the end of the last marker.
4. **How the user imports it**:
   - Click **JSON** in ShortMotion Studio → paste the JSON → **Apply**.
   - Or export/import a portable `.zip` bundle via **Export → Bundle ZIP**.

---

## 2. Full `ProjectScript` JSON Schema

```ts
interface ProjectScript {
  title: string;                       // Human-readable title
  aspectRatio: "9:16" | "16:9";        // Default: "9:16" (1080x1920)
  duration: number;                    // Total seconds (>= max marker end, min 1)
  fps: 30 | 60;                        // Export frame rate (default: 30)
  audioReactivity: number;             // Master reactivity [0.0 .. 2.0], default 1.0
  audioAssetId?: string;               // Optional ID from public/assets/audio/
  audioPath?: string;                  // Optional "/assets/audio/..." (no blob:/data:)
  assetPaths?: Record<string, string>; // Optional map { assetId: "/assets/..." }
  palette: {
    primary: string;                   // Hex color (e.g. "#FF4D2E")
    secondary: string;                 // Hex color (e.g. "#38BDF8")
    darkBg: string;                    // Hex color (e.g. "#070910")
    lightBg: string;                   // Hex color (e.g. "#EEF4FF")
    [key: string]: string;
  };
  markers: SceneMarker[];              // Required, at least 1 scene
}
```

### `SceneMarker` Schema

```ts
interface SceneMarker {
  id: string;            // Unique slug (e.g. "scene-01-hook")
  label: string;         // Short name shown in timeline/inspector
  startTime: number;     // Seconds (>= 0)
  duration: number;      // Seconds (>= 0.4)
  type: SceneType;       // Controls layout geometry (see Section 3)
  transition: TransitionType; // Transition INTO this scene (ignored on index 0)
  camera: CameraRigType; // Camera motion across this scene
  markerColor: string;   // Hex color for timeline chip (usually matches accentColor)
  content: SceneContent;
}
```

### `SceneContent` Schema

```ts
interface SceneContent {
  // --- Typography ---
  headline: string;              // Use "|" for line breaks: "NEW|DROP|2026"
  highlightWords: string[];      // Case-insensitive exact word matches to highlight
  highlightStyle?: HighlightStyle; // Default: "pill"
  subline: string;               // Comma-separated callout chips: "FAST,FREE SHIPPING"
  splitMode: "words" | "chars";  // Kinetic unit granularity
  kineticStyle: KineticStyle;    // Entrance animation style

  // --- Colors ---
  bgColor: string;               // Hex base background
  accentColor: string;           // Hex primary glow/highlight/border
  secondaryColor: string;        // Hex secondary glow/grid/particles
  textColor: string;             // Hex headline & subline text ("#0B1221" on light bgs)

  // --- Background Shader & Media ---
  bgWorld: BackgroundWorld;      // Procedural WebGL + vector background
  bgSpeed?: number;              // [0.2 .. 3.0], default 1.0
  gridMode: string;              // Legacy hint: "beams" | "halo" | "perspective-grid"
  bgMediaId?: string;            // Optional looping image/video ID behind graphics
  bgMediaOpacity?: number;       // [0.0 .. 1.0], default 0.75

  // --- Foreground Card / Product Media ---
  mediaId: string;               // Primary card media ID, "procedural-core", or ""
  galleryMediaIds: string[];     // Carousel IDs; evenly splits marker duration

  // --- Effects, Particles & Audio ---
  sceneEffect?: SceneEffectOverlay;  // Full-frame overlay (default: "none")
  sceneEffectIntensity?: number;     // [0.0 .. 2.0], default 1.0
  particleStyle?: ParticleStyle;     // Particle look (default: "default")
  particleDensity?: number;          // [0.0 .. 2.0], default 1.0
  audioReactivity?: number;          // Optional per-scene override [0.0 .. 2.0]

  // --- Transform & Layout Flexibility ---
  bgRotation?: number;           // [0 .. 360], snapped to 5° steps (auto cover-scaled)
  headlineRotation?: number;     // [0 .. 360], snapped to 5° steps
  sublineRotation?: number;      // [0 .. 360], snapped to 5° steps
  mediaRotation?: number;        // [0 .. 360], snapped to 5° steps
  headlineScale?: number;        // [0.5 .. 1.8], default 1.0
  mediaScale?: number;           // [0.5 .. 1.8], default 1.0
  headlineOffsetY?: number;      // [-400 .. 400] px, default 0
  sublineOffsetY?: number;       // [-400 .. 400] px, default 0
  mediaOffsetY?: number;         // [-400 .. 400] px, default 0
}
```

---

## 3. Complete Enum Catalog

### `type` (SceneType — 4 layout modes)
| Value | Best For | Layout (9:16) | Layout (16:9) |
| :--- | :--- | :--- | :--- |
| `"kinetic-hook"` | Openings, punchy statements, no media | Centered headline (`y=840`), subline (`y=1320`) | Centered headline, subline below |
| `"product-showcase"` | Product photos, carousels, videos | Top headline (`y=290`), center card (`y=955`), bottom subline (`y=1480`) | Left text (`x=31%`), right card (`x=71%`) |
| `"portal-climax"` | High-energy mid-video peak (supports light `bgColor`) | Centered headline (`y=840`), subline (`y=1320`) | Centered headline, subline below |
| `"cta-closer"` | Final call-to-action (first subline chip renders as solid button) | Top headline, subline, lower card (`y=1310`) | Left text + CTA button, right card (`x=72%`) |

### `bgWorld` (13 WebGL + Vector Worlds)
1. `"sonic-shockwave"` — FBM nebula + pulsing radial audio rings + concentric shockwaves
2. `"acoustic-chamber"` — Radial spectrum needles + cone spotlight + perspective floor grid
3. `"hyper-tunnel"` — High-speed 3D octagonal warp tunnel (adapts to light `bgColor`)
4. `"aurora-stage"` — Flowing aurora ribbons + horizontal mirrored spectrum bar
5. `"liquid-prism"` — Iridescent caustic fluid waves + rotating geometric prism outlines
6. `"cyber-matrix"` — Neon perspective floor grid + falling digital rain streaks
7. `"solar-flare"` — Rotating radiant rays + glowing solar corona ring
8. `"starfield-warp"` — Hyperspace radial star streaks + soft space nebula
9. `"neon-equalizer"` — Dual glowing sine waves + top/bottom mirrored bar equalizers
10. `"vortex-spiral"` — Logarithmic swirling energy spiral + expanding depth rings
11. `"plasma-waves"` — Smooth undulating multi-wave plasma interference + ribbon strokes
12. `"retro-sunset"` — Synthwave striped glowing sun + scrolling horizon grid
13. `"glitch-grid"` — Beat-triggered digital fractured blocks + data scan bars

### `transition` (12 Scene Transitions)
- `"slam-cut"` — Instant hard cut on the beat
- `"impact-zoom"` — Outgoing zooms in to 2.2x, incoming snaps down from 1.45x
- `"portal-x1000"` — Exponential zoom x1000 portal mask reveal with flash & blur
- `"whip-slide"` — Fast horizontal whip pan left
- `"whip-vertical"` — Fast vertical slam whip upward
- `"flash-cut"` — Hard cut accented with crisp white exposure flash
- `"spin-zoom"` — Rotating zoom-out/zoom-in transition
- `"iris-reveal"` — Circular expanding mask reveal
- `"cross-dissolve"` — Smooth alpha crossfade
- `"zoom-blur-out"` — Outgoing shrinks with blur, incoming snaps in
- `"diamond-wipe"` — Expanding rotating diamond mask reveal
- `"glitch-cut"` — Stepped horizontal offset glitch snap + flash

### `camera` (11 Camera Rigs)
- `"shake-impact"` — Strong initial shake impact + secondary beat shake
- `"float-orbit"` — Smooth floating zoom & subtle tilt
- `"rush-zoom"` — Continuous forward push zoom with subtle entry shake
- `"punch-hold"` — Elastic punch-in that settles cleanly at 1.0x
- `"dutch-swing"` — Wide cinematic tilt swing across the scene
- `"pulse-bounce"` — Playful vertical bounce settle
- `"slow-drift"` — Calm linear push-in drift
- `"pendulum"` — Rhythmic side-to-side swing with gentle tilt
- `"zoom-out-reveal"` — Dramatic pull-back from 1.28x to 1.0x
- `"handheld"` — Organic subtle documentary drift
- `"snap-tilt"` — Snappy angled kick that springs back to level

### `kineticStyle` (10 Headline Animations)
- `"slam"` — High-energy scale down from 2.6x with overshoot
- `"mask-reveal"` — Clean vertical wipe out of invisible line mask
- `"elastic-pop"` — Bouncy tilted pop from scale 0
- `"glitch-snap"` — Alternating stepped horizontal snap
- `"drop-bounce"` — Drops from above with bounce landing
- `"fade-up"` — Clean editorial rise & fade
- `"scale-fade"` — Luxury zoom-in fade from 0.58x
- `"blur-in"` — Focus-pull shrink from 1.4x with fade
- `"wave-rise"` — Alternating tilted elastic wave entrance
- `"type-slide"` — Crisp horizontal slide in from left

### `highlightStyle` (4 Highlight Word Decorations)
- `"pill"` — Translucent dark capsule with accent border (default)
- `"solid"` — Solid accent badge with crisp white text
- `"underline"` — Bold rounded accent bar underneath the word
- `"plain"` — Accent-colored text only (no box)

### `sceneEffect` (13 Full-Frame Overlays)
- `"none"` — Clean output
- `"vignette-heavy"` — Deep cinematic edge darkening
- `"scanlines"` — Moving retro CRT horizontal scanlines
- `"chromatic-pulse"` — Beat-reactive colored side edges + transient flash
- `"letterbox"` — Cinema top/bottom black bars with thin accent trim
- `"film-grain"` — Subtle animated flicker and deterministic grain specks
- `"glow-bloom"` — Top/bottom soft radial accent glow + glowing frame
- `"hud-brackets"` — Tactical viewfinder corner brackets + pulsing REC dot
- `"speed-lines"` — Dynamic radial comic/action speed lines
- `"spotlight"` — Swaying theatrical top stage light cone
- `"prism-border"` — Double rounded neon frame pulsing with bass
- `"halftone-dots"` — Retro pop-art dot pattern framing the edges
- `"glitch-bars"` — Beat-reactive horizontal digital tear bars

### `particleStyle` (5 Particle Modes)
- `"default"` — Twinkling ambient dust + radial marker transition bursts + beat sparks
- `"sparks"` — Fast vertical falling sparks + elongated burst streaks
- `"bokeh"` — Large, soft glowing out-of-focus bokeh orbs
- `"snow"` — Gentle drifting snowfall
- `"none"` — Disable particles for clean minimalist scenes

---

## 4. Authoring Rules & Best Practices

1. **Line breaks in `headline`**: Use `|` (`"FEEL THE|FUTURE|NOW"`). Keep lines short (2–3 words max, 2–3 lines max) so text never clips on `9:16`.
2. **Highlighting words**: Put uppercase words matching tokens in `headline` inside `highlightWords` (e.g. `["FUTURE", "$19"]`). Avoid punctuation mismatches.
3. **Subline chips**: Comma-separated short phrases (`"LIMITED EDITION,FREE SHIPPING"`). For `"cta-closer"`, the **first item** automatically renders as a solid accent CTA button.
4. **Carousels**: Set `galleryMediaIds` to 2–6 asset IDs on a `"product-showcase"` or `"cta-closer"` scene. The engine automatically cycles through them evenly over the scene's `duration`.
5. **Contrast rule**:
   - Dark `bgColor` (e.g. `"#09060E"`) → `textColor: "#FFFFFF"`.
   - Light `bgColor` (only works cleanly on `"portal-climax"`, e.g. `"#EEF4FF"`) → `textColor: "#0B1221"`.
6. **Background Rotation (`bgRotation`)**: Any angle `0–360°` (step `5°`) automatically scales the shader + background media to cover the full frame with zero blank corners.
7. **Per-Scene Audio Reactivity**: Use `content.audioReactivity: 0` on calm reading/CTA scenes and `1.5–2.0` on high-energy drops.
8. **Deterministic Output**: Every shader, particle, camera shake, and transition is a pure function of time `t`, so frame-by-frame offline export matches live preview identically.

---

## 5. Minimal Ready-to-Use Recipe (9:16, 10s Promo)

```json
{
  "title": "Flash Drop Promo",
  "aspectRatio": "9:16",
  "duration": 10.0,
  "fps": 30,
  "audioReactivity": 1.15,
  "palette": {
    "primary": "#FF4D2E",
    "secondary": "#38BDF8",
    "darkBg": "#070910",
    "lightBg": "#EEF4FF"
  },
  "markers": [
    {
      "id": "scene-01-hook",
      "label": "Hook",
      "startTime": 0.0,
      "duration": 2.5,
      "type": "kinetic-hook",
      "transition": "slam-cut",
      "camera": "snap-tilt",
      "markerColor": "#FF4D2E",
      "content": {
        "headline": "NEW|DROP|LIVE",
        "highlightWords": ["DROP"],
        "highlightStyle": "solid",
        "subline": "LIMITED STOCK,24H ONLY",
        "splitMode": "words",
        "kineticStyle": "slam",
        "bgColor": "#09060E",
        "accentColor": "#FF4D2E",
        "secondaryColor": "#F59E0B",
        "textColor": "#FFFFFF",
        "bgWorld": "vortex-spiral",
        "bgSpeed": 1.3,
        "gridMode": "beams",
        "mediaId": "",
        "galleryMediaIds": [],
        "sceneEffect": "speed-lines",
        "sceneEffectIntensity": 0.8,
        "particleStyle": "sparks",
        "particleDensity": 1.2
      }
    },
    {
      "id": "scene-02-product",
      "label": "Product Showcase",
      "startTime": 2.5,
      "duration": 4.5,
      "type": "product-showcase",
      "transition": "diamond-wipe",
      "camera": "float-orbit",
      "markerColor": "#38BDF8",
      "content": {
        "headline": "ULTRA|CORE X",
        "highlightWords": ["CORE"],
        "highlightStyle": "underline",
        "subline": "PRO QUALITY,FREE SHIPPING",
        "splitMode": "words",
        "kineticStyle": "blur-in",
        "bgColor": "#060E1A",
        "accentColor": "#38BDF8",
        "secondaryColor": "#A855F7",
        "textColor": "#FFFFFF",
        "bgWorld": "plasma-waves",
        "bgSpeed": 1.0,
        "gridMode": "halo",
        "mediaId": "procedural-core",
        "galleryMediaIds": ["procedural-core"],
        "sceneEffect": "hud-brackets",
        "sceneEffectIntensity": 0.9,
        "particleStyle": "bokeh",
        "particleDensity": 0.8
      }
    },
    {
      "id": "scene-03-cta",
      "label": "CTA Closer",
      "startTime": 7.0,
      "duration": 3.0,
      "type": "cta-closer",
      "transition": "whip-vertical",
      "camera": "zoom-out-reveal",
      "markerColor": "#10B981",
      "content": {
        "headline": "GET YOURS|TODAY",
        "highlightWords": ["TODAY"],
        "highlightStyle": "pill",
        "subline": "SHOP NOW,LINK IN BIO",
        "splitMode": "words",
        "kineticStyle": "wave-rise",
        "bgColor": "#061314",
        "accentColor": "#10B981",
        "secondaryColor": "#38BDF8",
        "textColor": "#FFFFFF",
        "bgWorld": "retro-sunset",
        "bgSpeed": 1.1,
        "gridMode": "beams",
        "mediaId": "",
        "galleryMediaIds": [],
        "sceneEffect": "prism-border",
        "sceneEffectIntensity": 0.85,
        "particleStyle": "default",
        "particleDensity": 1.0,
        "audioReactivity": 0.7
      }
    }
  ]
}
```

---

## 6. Validation Rules (Applied Automatically by ShortMotion)

When imported, `validateAndNormalizeProjectScript()` guarantees:
- `duration >= max(marker.startTime + marker.duration)` and `>= 1`.
- `marker.duration >= 0.4`, `marker.startTime >= 0`.
- `markers` sorted ascending by `startTime`.
- `bgWorld` falls back cleanly based on `gridMode` / `type` if omitted or unrecognized.
- `bgSpeed` clamped to `[0.2, 3.0]` (default `1.0`).
- `sceneEffectIntensity` clamped to `[0, 2.0]` (default `1.0`).
- `particleDensity` clamped to `[0, 2.0]` (default `1.0`).
- `content.audioReactivity` clamped to `[0, 2.0]` (inherits project master if omitted).
- `headlineScale`, `mediaScale` clamped to `[0.5, 1.8]` (default `1.0`).
- `headlineOffsetY`, `sublineOffsetY`, `mediaOffsetY` clamped to `[-400, 400]` (default `0`).
- `bgRotation`, `headlineRotation`, `sublineRotation`, `mediaRotation` snapped to `5°` in `[0, 360]`.
- `blob:` and `data:` URLs in `audioPath` and `assetPaths` are stripped automatically.
