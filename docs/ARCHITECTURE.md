# Architecture

## Modules

- **`api/_lib/validation.js`**: Pure request validation, payload bounds, CSP/security header constants, and sliding-window rate limiter.
- **`api/coach.js`**: Thin Vercel/Netlify serverless handler calling Gemini 2.5 Flash with 10-second `AbortController` timeout and sanitized error mapping.
- **`public/js/state.js`**: Session defaults, strict `localStorage` sanitization (`sanitizeSessionState`), and quota-safe persistence.
- **`public/js/vision.js`**: Client-side `720px` JPEG downscaling (`captureFrame`), `48×36` grayscale luminance analysis (`analyzeLumaBuffer`), and pixel-difference scene gating (`computeSceneDelta`).
- **`public/js/overlays.js`**: Aspect mask geometry (`computeAspectBox`), COCO-17 SVG pose skeleton rendering, and horizon tilt clamping.
- **`public/js/compare.js`**: Before/After split slider and `1440×920` PNG card export.
- **`public/js/render.js`**: Safe DOM rendering (`createElement` + `textContent` only) for cues, priority checklists, and session history.
- **`public/app.js`**: Camera lifecycle, modal focus management, background-tab pause (`document.hidden`), and event wiring.

## Complexity & Bounds

Let `P = 48 × 36 = 1,728` sampled pixels per meter/gating pass and `M = 3,500,000` max base64 characters per image:
- **Luminance & pixel-diff gating:** `O(P)` constant-time (`1,728` iterations) on a fixed typed `Float32Array`, skipping redundant `/api/coach` network calls when `delta < 0.022`.
- **Payload validation:** `O(1)` header/key checks plus bounded `O(M)` base64 regex check before upstream API invocation.
- **Background loops:** Luminance meter skips ticks and Auto-Coach stops automatically when `document.hidden` is true.
