# Accessibility

Target: **WCAG 2.2 AA**. Verified automatically by `tests/accessibility.test.mjs` and `tests/static-ui.test.mjs`.

| WCAG | Check | How It Is Met |
|---|---|---|
| 1.4.3 | Text contrast ≥ 4.5:1 | Checked programmatically across foreground/background palette tokens in `public/styles.css`. |
| 1.4.11 | Non-text contrast ≥ 3:1 | Visible `2px` `:focus-visible` amber ring, clear borders, and distinct active states. |
| 1.3.1, 2.4.1 | Landmarks and skip links | `<header>`, `<main id="main" tabindex="-1">`, `.skip-link` targeting `#main`. |
| 1.3.1, 2.4.6 | Heading hierarchy | Single `<h1>` and sequential heading levels (`h1` → `h2` → `h3`). |
| 2.1.2, 2.4.3 | Modal focus & Escape | Modals move focus inside on open, close on `Escape` or backdrop click, and restore focus to the trigger. |
| 2.5.8 | Target size | Interactive controls meet `44 × 44 px` minimum touch sizing (`min-height: 44px`). |
| 2.3.3 | Reduced motion | `@media (prefers-reduced-motion: reduce)` disables animations and transitions. |
| 1.4.11 | Forced colors | `@media (forced-colors: active)` preserves active control borders, luminance bar, and horizon line. |
| 4.1.3 | Live status updates | `aria-live="polite"` on coaching cue pill and `aria-live="assertive"` on countdown overlay. |
| 3.1.1 | Language & viewport | `<html lang="en">` set; responsive layout verified at `390px` mobile and `1280px` desktop without horizontal overflow. |
