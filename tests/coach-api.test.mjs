import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { createCoachHandler, SYSTEM_PROMPT, RESPONSE_SCHEMA } from "../api/coach.js";
import { ALLOWED_GOALS, ALLOWED_LEVELS, ALLOWED_STYLES, MAX_PAYLOAD_BYTES, SECURITY_HEADERS } from "../api/_lib/validation.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const VALID_JPEG = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRof";

function mockRes() {
  const headers = {};
  const res = {
    statusCode: 200,
    headers,
    body: null,
    ended: false,
    setHeader(k, v) {
      headers[k.toLowerCase()] = v;
    },
    status(code) {
      res.statusCode = code;
      return res;
    },
    json(payload) {
      res.body = payload;
      res.ended = true;
      return res;
    },
    end() {
      res.ended = true;
      return res;
    },
  };
  return res;
}

function makeReq({ method = "POST", headers = { "content-type": "application/json" }, body = {} } = {}) {
  return { method, headers, body, socket: { remoteAddress: "203.0.113.5" } };
}

test("coach handler responds 204 to OPTIONS and 405 to GET with security headers", async () => {
  const handler = createCoachHandler({ getApiKey: () => "test-key" });
  const optRes = mockRes();
  await handler(makeReq({ method: "OPTIONS" }), optRes);
  assert.equal(optRes.statusCode, 204);
  assert.equal(optRes.headers["x-photocoach-stateless"], "true");
  assert.equal(optRes.headers["cache-control"], "no-store, max-age=0");
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) {
    assert.equal(optRes.headers[k.toLowerCase()], v);
  }

  const getRes = mockRes();
  await handler(makeReq({ method: "GET" }), getRes);
  assert.equal(getRes.statusCode, 405);
});

test("coach handler rejects non-JSON Content-Type with 415 and missing API key with 500", async () => {
  const handler = createCoachHandler({ getApiKey: () => "test-key" });
  const res415 = mockRes();
  await handler(makeReq({ headers: { "content-type": "text/plain" }, body: "{}" }), res415);
  assert.equal(res415.statusCode, 415);

  const noKeyHandler = createCoachHandler({ getApiKey: () => "your_gemini_api_key_here" });
  const res500 = mockRes();
  await noKeyHandler(makeReq({ body: { imageBase64: VALID_JPEG } }), res500);
  assert.equal(res500.statusCode, 500);
});

test("coach handler rejects oversized payloads (413), malformed JSON (400), and unknown fields (400)", async () => {
  const handler = createCoachHandler({ getApiKey: () => "test-key" });

  const hugeHeaderRes = mockRes();
  await handler(
    makeReq({
      headers: { "content-type": "application/json", "content-length": String(MAX_PAYLOAD_BYTES + 1) },
      body: { imageBase64: VALID_JPEG },
    }),
    hugeHeaderRes
  );
  assert.equal(hugeHeaderRes.statusCode, 413);

  const badJsonRes = mockRes();
  await handler(makeReq({ body: "{not-json" }), badJsonRes);
  assert.equal(badJsonRes.statusCode, 400);

  const unknownKeyRes = mockRes();
  await handler(makeReq({ body: { imageBase64: VALID_JPEG, extra: 1 } }), unknownKeyRes);
  assert.equal(unknownKeyRes.statusCode, 400);
  assert.equal(unknownKeyRes.body.field, "extra");
});

test("coach handler validates image format and enums (422)", async () => {
  const handler = createCoachHandler({ getApiKey: () => "test-key" });

  const badImg = mockRes();
  await handler(makeReq({ body: { imageBase64: "data:image/png;base64,AAAA" } }), badImg);
  assert.equal(badImg.statusCode, 422);
  assert.equal(badImg.body.field, "imageBase64");

  const badGoal = mockRes();
  await handler(makeReq({ body: { imageBase64: VALID_JPEG, goal: "Invalid Goal" } }), badGoal);
  assert.equal(badGoal.statusCode, 422);
  assert.equal(badGoal.body.field, "goal");
});

test("coach handler enforces local rate limit (429), handles upstream 429, 502, and 408 timeout", async () => {
  const blocked = createCoachHandler({ getApiKey: () => "test-key", allowRequest: () => false });
  const r429 = mockRes();
  await blocked(makeReq({ body: { imageBase64: VALID_JPEG } }), r429);
  assert.equal(r429.statusCode, 429);
  assert.ok(!r429.body.error.includes("\u2014"));

  const upstream429 = createCoachHandler({
    getApiKey: () => "test-key",
    fetchFn: async () => ({ ok: false, status: 429, text: async () => "quota" }),
  });
  const rUp429 = mockRes();
  await upstream429(makeReq({ body: { imageBase64: VALID_JPEG } }), rUp429);
  assert.equal(rUp429.statusCode, 429);

  const upstreamErr = createCoachHandler({
    getApiKey: () => "test-key",
    fetchFn: async () => ({ ok: false, status: 500, text: async () => "internal upstream secret trace" }),
  });
  const r502 = mockRes();
  await upstreamErr(makeReq({ body: { imageBase64: VALID_JPEG } }), r502);
  assert.equal(r502.statusCode, 502);
  assert.equal(r502.body.details, undefined);

  const timeoutHandler = createCoachHandler({
    getApiKey: () => "test-key",
    fetchFn: async () => {
      const e = new Error("aborted");
      e.name = "AbortError";
      throw e;
    },
  });
  const r408 = mockRes();
  await timeoutHandler(makeReq({ body: { imageBase64: VALID_JPEG } }), r408);
  assert.equal(r408.statusCode, 408);
});

test("coach handler returns structured coaching on 200 and keeps JSON schema in sync", async () => {
  const modelJson = {
    live_cue: "Lower camera slightly and step toward window light.",
    readiness_status: "almost_ready",
    composition: { observation: "Subject centered", action: "Place eyes on upper third" },
    lighting: { condition: "Soft side light", suggestion: "Angle chin toward window" },
    camera_angle: { current_angle: "Slightly high", recommended_adjustment: "Drop to eye level" },
    pose_guidance: "Relax shoulders",
    improvement_note: "Cleaner headroom than before shot.",
    why_it_works: "Eye-level framing creates natural connection.",
    priority_checklist: ["Lower camera 5cm", "Turn slightly left"],
    skill_tag: "Angle",
  };

  let capturedBody = null;
  const handler = createCoachHandler({
    getApiKey: () => "test-key",
    fetchFn: async (_url, opts) => {
      capturedBody = JSON.parse(opts.body);
      return {
        ok: true,
        status: 200,
        json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(modelJson) }] } }] }),
      };
    },
  });

  const res = mockRes();
  await handler(
    makeReq({
      body: {
        imageBase64: VALID_JPEG,
        beforeImageBase64: VALID_JPEG,
        goal: "Solo Portrait",
        level: "Regular",
        style: "Editorial Portrait",
      },
    }),
    res
  );

  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, modelJson);
  assert.equal(capturedBody.contents[0].parts.length, 4);
  assert.match(SYSTEM_PROMPT, /Never use em dashes/i);
  assert.ok(RESPONSE_SCHEMA.required.includes("live_cue"));

  const schema = JSON.parse(fs.readFileSync(path.join(ROOT, "docs/api/coach.schema.json"), "utf8"));
  assert.deepEqual(new Set(schema.properties.goal.enum), ALLOWED_GOALS);
  assert.deepEqual(new Set(schema.properties.level.enum), ALLOWED_LEVELS);
  assert.deepEqual(new Set(schema.properties.style.enum), ALLOWED_STYLES);
});
