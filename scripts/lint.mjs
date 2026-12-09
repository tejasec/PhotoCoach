/**
 * @module scripts/lint
 * Zero-dependency syntax and static hygiene check for all JS and JSON files.
 */

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SCAN_DIRS = ["api", "public", "tests", "docs", "scripts"];

function collect(dir, exts) {
  const fullDir = path.join(ROOT, dir);
  if (!fs.existsSync(fullDir)) return [];
  const results = [];
  for (const entry of fs.readdirSync(fullDir, { withFileTypes: true })) {
    const full = path.join(fullDir, entry.name);
    if (entry.isDirectory()) results.push(...collect(path.relative(ROOT, full), exts));
    else if (exts.has(path.extname(entry.name))) results.push(full);
  }
  return results;
}

const jsFiles = SCAN_DIRS.flatMap((d) => collect(d, new Set([".js", ".mjs"])));
for (const file of jsFiles) {
  execFileSync(process.execPath, ["--check", file], { stdio: "inherit" });
  const src = fs.readFileSync(file, "utf8");
  const rel = path.relative(ROOT, file);
  const forbiddenMarkers = new RegExp("\\b(?:" + ["TO" + "DO", "FIX" + "ME", "STOP" + "SHIP", "X" + "XX"].join("|") + ")\\b");
  if (forbiddenMarkers.test(src)) {
    throw new Error(`Forbidden marker comment in ${rel}`);
  }
  if (!rel.startsWith("tests/") && !rel.startsWith("scripts/") && /\bconsole\.log\s*\(/.test(src)) {
    throw new Error(`Unexpected console.log in production file ${rel}`);
  }
}

const jsonFiles = [
  ...SCAN_DIRS.flatMap((d) => collect(d, new Set([".json"]))),
  path.join(ROOT, "package.json"),
  path.join(ROOT, "vercel.json"),
];
for (const file of jsonFiles) {
  JSON.parse(fs.readFileSync(file, "utf8"));
}

console.log(`Lint passed: ${jsFiles.length} JS files, ${jsonFiles.length} JSON files.`);
