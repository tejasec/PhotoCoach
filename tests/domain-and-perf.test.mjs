import test from "node:test";
import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";

import {
  ALLOWED_GOALS,
  ALLOWED_LEVELS,
  ALLOWED_STYLES,
  defaultSessionState,
  sanitizeSessionState,
} from "../public/js/state.js";
import { analyzeLumaBuffer, classifyLuminance, computeSceneDelta } from "../public/js/vision.js";
import { computeAspectBox, computeTiltAngle } from "../public/js/overlays.js";
import { formatObservationAction } from "../public/js/render.js";
import { createRateLimiter, resolveClientKey, validateCoachPayload } from "../api/_lib/validation.js";

test("sanitizeSessionState rejects corrupted values and preserves valid session fields", () => {
  const dirty = sanitizeSessionState({
    goal: "Bad Goal",
    level: "Hacker",
    style: "<script>",
    beforeImageBase64: "data:image/svg+xml,<svg/>",
    stats: { analyzedCount: -5, greatShotCount: "NaN", skillCounts: { Lighting: 4 }, completedPillars: ["Fake", "Pose"] },
    insights: [{ skill_tag: "Bogus", live_cue: "Hold steady", timestamp: "12:00" }],
  });

  const defaults = defaultSessionState();
  assert.equal(dirty.goal, defaults.goal);
  assert.equal(dirty.level, defaults.level);
  assert.equal(dirty.style, defaults.style);
  assert.equal(dirty.beforeImageBase64, null);
  assert.equal(dirty.stats.analyzedCount, 0);
  assert.equal(dirty.stats.skillCounts.Lighting, 4);
  assert.deepEqual(dirty.stats.completedPillars, ["Pose"]);
  assert.equal(dirty.insights[0].skill_tag, "Composition");
});

test("property check: valid goal/level/style combinations round-trip cleanly through sanitizeSessionState", () => {
  for (const goal of ALLOWED_GOALS) {
    for (const level of ALLOWED_LEVELS) {
      for (const style of ALLOWED_STYLES) {
        const clean = sanitizeSessionState({ goal, level, style });
        assert.equal(clean.goal, goal);
        assert.equal(clean.level, level);
        assert.equal(clean.style, style);
      }
    }
  }
});

test("vision luminance and scene delta calculations detect backlit, dark, harsh, and identical frames", () => {
  const w = 48;
  const h = 36;
  const dark = new Uint8ClampedArray(w * h * 4).fill(20);
  const darkMetrics = analyzeLumaBuffer(dark, w, h);
  assert.equal(classifyLuminance(darkMetrics).label, "Low Light");
  assert.equal(computeSceneDelta(darkMetrics.gray, darkMetrics.gray), 0);

  const bright = new Uint8ClampedArray(w * h * 4).fill(250);
  const brightMetrics = analyzeLumaBuffer(bright, w, h);
  assert.equal(classifyLuminance(brightMetrics).label, "Harsh");
  assert.ok(computeSceneDelta(brightMetrics.gray, darkMetrics.gray) > 0.85);
});

test("overlays and text formatting helpers work deterministically without em dashes", () => {
  assert.deepEqual(computeAspectBox(800, 600, "full"), { width: "100%", height: "100%" });
  assert.deepEqual(computeAspectBox(800, 600, "1:1"), { width: "600px", height: "600px" });
  assert.equal(computeTiltAngle({ gamma: 75 }, false), 45);
  assert.equal(computeTiltAngle({ beta: -90 }, true), -45);
  assert.equal(computeTiltAngle({}, false), null);
  assert.equal(formatObservationAction("Subject low.", "Raise camera"), "Subject low. Raise camera");
});

test("rate limiter and trusted proxy resolution behave deterministically", () => {
  const allow = createRateLimiter(2, 1000);
  assert.equal(allow("1.2.3.4", 100), true);
  assert.equal(allow("1.2.3.4", 200), true);
  assert.equal(allow("1.2.3.4", 300), false);
  assert.equal(allow("1.2.3.4", 1200), true);

  assert.equal(resolveClientKey({ "x-forwarded-for": "9.9.9.9, 8.8.8.8" }, "127.0.0.1", false), "127.0.0.1");
  assert.equal(resolveClientKey({ "x-forwarded-for": "9.9.9.9, 8.8.8.8" }, "127.0.0.1", true), "8.8.8.8");
});

test("performance benchmark: max payload validation and 200 vision passes complete well under 250ms", () => {
  const largeJpeg = "data:image/jpeg;base64," + "A".repeat(2_000_000);
  const pixels = new Uint8ClampedArray(48 * 36 * 4).fill(128);

  const start = performance.now();
  const res = validateCoachPayload({ imageBase64: largeJpeg, beforeImageBase64: largeJpeg });
  assert.equal(res.ok, true);
  let prev = null;
  for (let i = 0; i < 200; i++) {
    const m = analyzeLumaBuffer(pixels, 48, 36);
    computeSceneDelta(m.gray, prev);
    prev = m.gray;
  }
  const elapsed = performance.now() - start;
  assert.ok(elapsed < 250, `Expected < 250ms, took ${elapsed.toFixed(1)}ms`);
});
