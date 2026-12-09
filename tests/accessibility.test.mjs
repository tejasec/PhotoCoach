import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const html = fs.readFileSync(path.join(ROOT, "public/index.html"), "utf8");
const css = fs.readFileSync(path.join(ROOT, "public/styles.css"), "utf8");

function parseCssVars(source) {
  const vars = {};
  for (const m of source.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) {
    vars[m[1]] = m[2];
  }
  return vars;
}

function luminance(hex) {
  const channels = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

test("palette text and UI tokens meet WCAG 2.2 AA contrast ratios", () => {
  const vars = parseCssVars(css);
  const textPairs = [
    ["text-ivory", "bg-obsidian"],
    ["text-ivory", "bg-gunmetal"],
    ["text-ivory", "bg-elevated"],
    ["text-muted", "bg-obsidian"],
    ["text-muted", "bg-gunmetal"],
    ["text-muted", "bg-elevated"],
    ["text-dim", "bg-gunmetal"],
    ["text-dim", "bg-elevated"],
    ["accent-amber", "bg-gunmetal"],
    ["accent-emerald", "bg-gunmetal"],
    ["accent-vermilion", "bg-gunmetal"],
    ["accent-cyan", "bg-gunmetal"],
  ];

  for (const [fg, bg] of textPairs) {
    const ratio = contrast(vars[fg], vars[bg]);
    assert.ok(ratio >= 4.5, `${fg} on ${bg} contrast ${ratio.toFixed(2)} < 4.5`);
  }

  assert.ok(contrast("#111317", vars["accent-amber"]) >= 4.5, "Primary button contrast < 4.5");
});

test("HTML has landmarks, skip link, single h1, non-skipping headings, and live regions", () => {
  assert.match(html, /<html lang="en">/);
  assert.match(html, /class="skip-link" href="#main"/);
  assert.match(html, /<main class="viewfinder-stage" id="main" tabindex="-1">/);
  assert.match(html, /<header class="hud-topbar">/);

  const h1Count = [...html.matchAll(/<h1\b/g)].length;
  assert.equal(h1Count, 1);

  const levels = [...html.matchAll(/<h([1-6])\b/g)].map((m) => Number(m[1]));
  for (let i = 1; i < levels.length; i++) {
    assert.ok(levels[i] <= levels[i - 1] + 1, `Heading skipped from h${levels[i - 1]} to h${levels[i]}`);
  }

  assert.match(html, /aria-live="polite"/);
  assert.match(html, /aria-live="assertive"/);
});

test("CSS enforces visible focus, reduced motion, forced colors, and 44px touch targets", () => {
  assert.match(css, /:focus-visible\s*\{/);
  assert.match(css, /@media \(prefers-reduced-motion:\s*reduce\)/);
  assert.match(css, /@media \(forced-colors:\s*active\)/);
  assert.match(css, /min-height:\s*44px/);
  const brandBlock = css.match(/\.brand-name\s*\{[^}]*\}/)?.[0] || "";
  assert.doesNotMatch(brandBlock, /scaleX\(/);
  assert.match(brandBlock, /font-stretch:\s*normal/);
});
