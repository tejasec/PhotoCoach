# PhotoCoach — AI Personal Photography Coach

**PROMPTWARS × HACKAEGIS Competition Entry**

PhotoCoach is a viewfinder-first, mobile-first Progressive Web App (PWA) powered by **Gemini 2.5 Flash** (Structured JSON Output). It analyzes live camera frames, uploaded photos, or built-in sample scenes to deliver real-time coaching on **composition & framing**, **lighting**, **camera angle**, and **natural posing**—with zero server-side image storage.

---

## Key Capabilities

- **Viewfinder-First Camera HUD**: Full-bleed live camera (`facingMode: "environment"` rear & `"user"` mirrored front switching) with `track.stop()` teardown, 3-second countdown shutter, and hands-free `window.speechSynthesis` spoken cues.
- **Real-Time Optical Overlays**:
  - Toggleable **Aspect Ratio Framing Masks** (`Full`, `4:3`, `16:9`, `1:1`)
  - **Rule-of-Thirds Grid** & **Center Crosshair**
  - **Mobile Horizon Level** via `DeviceOrientationEvent`
  - **Canvas Luminance & Backlight Meter**
  - **10 Normalized SVG Pose Guides** (`public/poses.json`)
  - **Pixel-Difference Gating** in 5-second Auto-Coach mode to skip redundant API calls when the scene is unchanged
- **Before & After Studio**: Save a `"Before"` shot, adjust your framing or lighting using PhotoCoach's `priority_checklist` and `why_it_works` insights, drag the interactive Before/After slider, and download a formatted PNG comparison card.
- **Zero-Camera Sample Bench**: Test immediately via **Upload Photo** or built-in sample scenes (`Poorly-Lit Portrait`, `Tilted Flat-Lay`, `Cluttered Outdoor`).

---

## Privacy & Ethics Architecture

- **0 Images Stored · Stateless Backend**: Frames are resized client-side (max 720px JPEG), posted ephemerally to `/api/coach`, forwarded to Gemini in memory, and immediately discarded.
- **Zero Attractiveness Scoring**: The Gemini system prompt strictly prohibits scoring, rating, or judging physical attractiveness, body shape, skin tone, or facial features—focusing solely on photographic craft.
- **Explicit Pre-Camera Consent**: Camera hardware activates only after explicit user consent.
- **Local-Only Memory**: Preferences (`goal`, `level`, `style`), session progress, and past text insights stay in `localStorage` on your device and can be wiped anytime via **Clear Local History**.

---

## Local Development

1. Copy `.env.example` to `.env` and add your Gemini API key:
   ```bash
   cp .env.example .env
   ```
   ```env
   GEMINI_API_KEY=your_gemini_api_key_here
   ```
2. Start the Vercel local development server (serves static PWA files from `public/` and the `/api/coach` serverless function over `localhost` so `getUserMedia()` works cleanly):
   ```bash
   npx vercel dev --local
   ```
3. Open `http://localhost:3000` in your browser, accept the consent prompt (or click **Try Sample Scene**), and tap **ANALYZE**.

---

## Project Structure

```text
photocoach/
├── .env.example          # GEMINI_API_KEY template
├── vercel.json           # Static outputDirectory + serverless headers
├── package.json          # Project metadata
├── api/
│   └── coach.js          # Stateless Gemini 2.5 Flash JSON serverless handler
└── public/
    ├── index.html        # Consent modal, optical HUD, drawers, comparison UI
    ├── app.js            # Camera, overlays, pixel-diff gating, safe DOM rendering
    ├── styles.css        # Optical Instrument Darkroom HUD theme
    ├── manifest.json     # PWA manifest & shortcuts
    ├── sw.js             # Offline shell service worker (bypasses /api/*)
    ├── poses.json        # 10 normalized COCO-17 2D skeleton templates
    ├── icons/            # PWA & SVG icons
    └── samples/          # Built-in practice JPEG scenes
```

---

## Deployment on Vercel

1. Add `GEMINI_API_KEY` in **Vercel Project Settings → Environment Variables** (`Production` and `Preview`).
2. Deploy with:
   ```bash
   npx vercel --prod --yes
   ```
