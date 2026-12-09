import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { createCoachHandler } from "../api/coach.js";
import { SECURITY_HEADERS } from "../api/_lib/validation.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("vercel.json configures strict CSP, security headers, and cache rules", () => {
  const vercel = JSON.parse(fs.readFileSync(path.join(ROOT, "vercel.json"), "utf8"));
  const globalRule = vercel.headers.find((h) => h.source === "/(.*)");
  assert.ok(globalRule, "Missing global /(.*) security header rule");

  const headerMap = Object.fromEntries(globalRule.headers.map((h) => [h.key, h.value]));
  for (const [key, expected] of Object.entries(SECURITY_HEADERS)) {
    assert.equal(headerMap[key], expected, `Header mismatch for ${key}`);
  }

  const csp = headerMap["Content-Security-Policy"];
  assert.equal(csp.includes("unsafe-inline"), false);
  assert.equal(csp.includes("unsafe-eval"), false);
  assert.equal(csp.includes("*"), false);
  assert.match(csp, /frame-ancestors 'none'/);
  assert.match(csp, /object-src 'none'/);
  assert.match(headerMap["Permissions-Policy"], /camera=\(self\)/);

  const apiRule = vercel.headers.find((h) => h.source === "/api/(.*)");
  assert.ok(apiRule);
  assert.equal(apiRule.headers[0].value, "no-store, max-age=0");
});

test("no secrets exist in tracked source files and .gitignore excludes local env files", () => {
  const gitignore = fs.readFileSync(path.join(ROOT, ".gitignore"), "utf8").split(/\r?\n/);
  for (const required of [".env", ".env.local", ".vercel", "node_modules"]) {
    assert.ok(gitignore.includes(required), `.gitignore missing ${required}`);
  }

  const secretPatterns = [
    /AIza[0-9A-Za-z_-]{35}/,
    /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
    /ghp_[A-Za-z0-9]{36}/,
  ];
  const dirsToScan = ["api", "public", "docs", "tests", "scripts"];
  for (const dir of dirsToScan) {
    const fullDir = path.join(ROOT, dir);
    if (!fs.existsSync(fullDir)) continue;
    for (const entry of fs.readdirSync(fullDir, { recursive: true, withFileTypes: true })) {
      if (!entry.isFile()) continue;
      if (!/\.(js|mjs|json|html|css|md|yml)$/.test(entry.name)) continue;
      const content = fs.readFileSync(path.join(entry.parentPath || entry.path, entry.name), "utf8");
      for (const re of secretPatterns) {
        assert.equal(re.test(content), false, `Potential secret in ${entry.name}`);
      }
    }
  }
});

test("failed /api/coach calls never log raw image data or user strings", async () => {
  const logged = [];
  const origErr = console.error;
  console.error = (...args) => logged.push(args.join(" "));
  try {
    const handler = createCoachHandler({
      getApiKey: () => "test-key",
      fetchFn: async () => {
        throw new Error("SECRET_IMAGE_MARKER_999");
      },
    });
    const res = {
      headers: {},
      setHeader() {},
      status() { return this; },
      json() { return this; },
      end() { return this; },
    };
    await handler(
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: { imageBase64: "data:image/jpeg;base64,/9j/PRIVATE_FRAME_BYTES" },
        socket: { remoteAddress: "127.0.0.1" },
      },
      res
    );
  } finally {
    console.error = origErr;
  }

  const combined = logged.join("\n");
  assert.equal(combined.includes("PRIVATE_FRAME_BYTES"), false);
  assert.equal(combined.includes("SECRET_IMAGE_MARKER_999"), false);
});
