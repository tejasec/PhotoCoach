# PhotoCoach: AI Personal Photography Coach

**Live Demo:** [https://photocoached.vercel.app](https://photocoached.vercel.app)

**PROMPTWARS × HACKAEGIS Competition Entry**

PhotoCoach is a viewfinder-first, mobile-first Progressive Web App (PWA) powered by **Gemini 2.5 Flash** (Structured JSON Output). It analyzes live camera frames, uploaded photos, or built-in sample scenes to deliver real-time coaching on **composition & framing**, **lighting**, **camera angle**, and **natural posing**, with zero server-side image storage.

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
- **Zero Attractiveness Scoring**: The Gemini system prompt strictly prohibits scoring, rating, or judging physical attractiveness, body shape, skin tone, or facial features, focusing solely on photographic craft.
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
   npx vercel dev
   ```
3. Open `http://localhost:3000` in your browser, accept the consent prompt (or click **Try a Sample Photo**), and tap **ANALYZE**.

---

## Project Structure

```text
photocoach/
├── .github/workflows/ci.yml    # Automated lint, tests, and coverage gate
├── .env.example                # GEMINI_API_KEY template
├── vercel.json                 # Static outputDirectory + strict CSP/security headers
├── package.json                # Zero-dependency lint, test, and check scripts
├── api/
│   ├── _lib/validation.js      # Pure request validation, security headers, rate limiter
│   └── coach.js                # Stateless Gemini 2.5 Flash JSON serverless handler
├── docs/
│   ├── ACCESSIBILITY.md        # WCAG 2.2 AA checklist
│   ├── ARCHITECTURE.md         # Module design and complexity bounds
│   ├── SECURITY.md             # Threat matrix and header/validation controls
│   └── api/coach.schema.json   # Request JSON Schema
├── scripts/
│   └── lint.mjs                # Syntax and static hygiene verifier
├── tests/
│   ├── accessibility.test.mjs  # Contrast math, landmarks, reduced motion, target size
│   ├── coach-api.test.mjs      # 200/204/400/405/408/413/415/422/429/500/502 + schema sync
│   ├── domain-and-perf.test.mjs # State sanitization, vision math, timed benchmark
│   ├── security.test.mjs       # CSP, headers, secret scan, zero-PII logging
│   └── static-ui.test.mjs      # XSS sink ban, CSP HTML safety, em-dash ban, SW checks
└── public/
    ├── index.html              # Welcome setup, optical HUD, drawers, comparison UI
    ├── app.js                  # Camera lifecycle, modal focus management, orchestration
    ├── js/                     # Modular pure ES modules (state, vision, overlays, compare, render)
    ├── styles.css              # Darkroom HUD theme with WCAG AA contrast & reduced motion
    ├── manifest.json           # PWA manifest & shortcuts
    ├── sw.js                   # Offline shell service worker (bypasses /api/*)
    ├── poses.json              # 10 normalized COCO-17 2D skeleton templates
    ├── icons/                  # PWA & SVG icons
    └── samples/                # Built-in practice JPEG scenes
```

---

## Evaluation Criteria: Where to Look

| Criterion | Evidence in This Repository |
|---|---|
| **Code Quality** | Pure validation in [`api/_lib/validation.js`](api/_lib/validation.js) and modular ES modules in [`public/js/`](public/js/); syntax/hygiene check in [`scripts/lint.mjs`](scripts/lint.mjs) |
| **Security** | Strict CSP & security headers in [`vercel.json`](vercel.json); 413/415/422/429 validation in [`api/coach.js`](api/coach.js); threat matrix in [`docs/SECURITY.md`](docs/SECURITY.md); verified by [`tests/security.test.mjs`](tests/security.test.mjs) |
| **Efficiency** | `720px` JPEG downscale & `48×36` pixel-diff scene gating in [`public/js/vision.js`](public/js/vision.js); background-tab pause in [`public/app.js`](public/app.js); complexity & benchmark in [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) & [`tests/domain-and-perf.test.mjs`](tests/domain-and-perf.test.mjs) |
| **Testing** | Zero-dependency `node:test` suites in [`tests/`](tests/) covering API contracts, security, accessibility, domain invariants, static UI hygiene, and performance (`npm run check`) |
| **Accessibility** | Semantic landmarks, skip link, `Escape` + focus restoration, `44px` targets, `prefers-reduced-motion`, `forced-colors`, and WCAG contrast verified in [`tests/accessibility.test.mjs`](tests/accessibility.test.mjs) & [`docs/ACCESSIBILITY.md`](docs/ACCESSIBILITY.md) |
| **Problem Alignment** | Zero-setup camera HUD, built-in sample scenes, 10 pose guides, Before/After slider & PNG export, and non-judgmental craft feedback |

---

## Running Tests & Checks

Requires Node.js 20+:

```bash
npm run check
```

---

## Deployment on Vercel

1. Add `GEMINI_API_KEY` in **Vercel Project Settings → Environment Variables** (`Production` and `Preview`).
2. Deploy with:
   ```bash
   npx vercel --prod --yes
   ```
