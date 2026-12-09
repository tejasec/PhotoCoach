import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PUBLIC_DIR = path.join(ROOT, "public");

function listFiles(dir, exts) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listFiles(full, exts));
    else if (exts.has(path.extname(entry.name))) out.push(full);
  }
  return out;
}

test("no HTML injection sinks or unsafe globals exist in frontend or API JS", () => {
  const jsFiles = [
    ...listFiles(PUBLIC_DIR, new Set([".js"])),
    ...listFiles(path.join(ROOT, "api"), new Set([".js"])),
  ];
  const banned = ["innerHTML", "outerHTML", "insertAdjacentHTML", "document.write", "eval(", "new Function"];

  for (const file of jsFiles) {
    const src = fs.readFileSync(file, "utf8");
    const rel = path.relative(ROOT, file);
    for (const sink of banned) {
      assert.equal(src.includes(sink), false, `${rel} must not use ${sink}`);
    }
    assert.equal(/\bvar\s/.test(src), false, `${rel} must not use var`);
    assert.equal(/\bwindow\.\w+\s*=/.test(src), false, `${rel} must not assign globals on window`);
    assert.match(src, /@module\b/, `${rel} must include @module JSDoc header`);
  }
});

test("index.html is CSP-safe (no inline script, inline style, or inline event handlers)", () => {
  const html = fs.readFileSync(path.join(PUBLIC_DIR, "index.html"), "utf8");
  assert.equal(/<script(?![^>]*\bsrc=)/.test(html), false);
  assert.equal(/\sstyle\s*=/.test(html), false);
  assert.equal(/\son[a-z]+\s*=/.test(html), false);
  assert.equal(html.includes("<style"), false);
  assert.match(html, /<script type="module" src="\/app\.js"><\/script>/);
});

test("zero em dashes exist anywhere in shipped code, HTML, manifest, poses, or README", () => {
  const targets = [
    ...listFiles(PUBLIC_DIR, new Set([".html", ".css", ".js", ".json"])),
    ...listFiles(path.join(ROOT, "api"), new Set([".js"])),
    path.join(ROOT, "README.md"),
    path.join(ROOT, "package.json"),
  ];
  for (const file of targets) {
    const content = fs.readFileSync(file, "utf8");
    const rel = path.relative(ROOT, file);
    assert.equal(content.includes("\u2014"), false, `${rel} contains literal em dash`);
    assert.equal(content.includes("&mdash;"), false, `${rel} contains &mdash;`);
    assert.equal(content.includes("\\u2014"), false, `${rel} contains escaped \\u2014`);
  }
});

test("JS modules stay modular (<= 300 lines) and service worker caches every JS module", () => {
  const jsFiles = listFiles(PUBLIC_DIR, new Set([".js"])).filter((f) => !f.endsWith("sw.js"));
  const swSrc = fs.readFileSync(path.join(PUBLIC_DIR, "sw.js"), "utf8");
  assert.match(swSrc, /url\.pathname\.startsWith\("\/api\/"\)/);

  for (const file of jsFiles) {
    const lines = fs.readFileSync(file, "utf8").split("\n").length;
    const webPath = "/" + path.relative(PUBLIC_DIR, file).replace(/\\/g, "/");
    assert.ok(lines <= 300, `${webPath} has ${lines} lines (limit 300)`);
    assert.ok(swSrc.includes(`"${webPath}"`), `sw.js must cache ${webPath}`);
  }
});

test("poses.json has valid normalized COCO-17 keypoints", () => {
  const poses = JSON.parse(fs.readFileSync(path.join(PUBLIC_DIR, "poses.json"), "utf8"));
  assert.equal(poses.length, 10);
  for (const pose of poses) {
    assert.ok(pose.id && pose.name && pose.cue);
    assert.equal(pose.keypoints.length, 17);
    for (const [x, y] of pose.keypoints) {
      assert.ok(x >= 0 && x <= 1 && y >= 0 && y <= 1, `Keypoint out of range in ${pose.id}`);
    }
  }
});
