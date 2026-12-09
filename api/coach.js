/**
 * @module api/coach
 * Stateless Vercel/Netlify serverless handler for Gemini 2.5 Flash coaching.
 * Enforces content-type, payload size, strict schema validation, rate limits, and security headers.
 */

import process from "process";
import {
  MAX_PAYLOAD_BYTES,
  SECURITY_HEADERS,
  createRateLimiter,
  isJsonContentType,
  resolveClientKey,
  validateCoachPayload,
} from "./_lib/validation.js";

export const SYSTEM_PROMPT = `
You are PhotoCoach, an AI personal photography coach. Turn an ordinary camera experience into an interactive, encouraging learning session.

Analyze the frame and provide practical guidance across:
1. Composition & Framing (subject placement, rule of thirds, headroom, background, angle)
2. Lighting Analysis (light direction, harshness, shadows, simple physical adjustments)
3. Pose Recommendations (natural posture, hand/head adjustments if a person is present; otherwise "N/A")
4. Camera Positioning (concrete movement cues)

STRICT GUARDRAILS:
- NEVER score, rate, or judge physical attractiveness, body shape, skin tone, or facial features.
- Keep all feedback technical, constructive, and respectful.
- Adapt vocabulary to the user's experience level (plain cues for Beginner; technical terms for Regular / Experienced users).
- Never use em dashes (U+2014) anywhere in your coaching tips or JSON string values; use periods, commas, or colons instead.
- Keep "live_cue" under 15 words so it can be read at a glance while holding a camera.
- Populate "why_it_works" with one concise photography principle explaining why your top adjustment improves the shot.
- Populate "priority_checklist" with 1 to 3 ordered, concrete steps so the user fixes the biggest issue first.
- Set "skill_tag" to the primary skill area targeted: "Lighting", "Composition", "Angle", or "Pose".
- If a reference "Before" shot is provided, populate "improvement_note" comparing the current frame to it; otherwise return "".

Return a valid JSON object matching the RESPONSE_SCHEMA.
`.trim();

export const RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    live_cue: { type: "STRING" },
    readiness_status: { type: "STRING", enum: ["adjust_needed", "almost_ready", "great_shot"] },
    composition: {
      type: "OBJECT",
      properties: { observation: { type: "STRING" }, action: { type: "STRING" } },
      required: ["observation", "action"],
    },
    lighting: {
      type: "OBJECT",
      properties: { condition: { type: "STRING" }, suggestion: { type: "STRING" } },
      required: ["condition", "suggestion"],
    },
    camera_angle: {
      type: "OBJECT",
      properties: { current_angle: { type: "STRING" }, recommended_adjustment: { type: "STRING" } },
      required: ["current_angle", "recommended_adjustment"],
    },
    pose_guidance: { type: "STRING" },
    improvement_note: { type: "STRING" },
    why_it_works: {
      type: "STRING",
      description: "1-sentence photography principle explaining why the adjustment improves the shot",
    },
    priority_checklist: {
      type: "ARRAY",
      description: "Ordered array of 1-3 concrete steps so beginners fix the biggest issue first",
      items: { type: "STRING" },
    },
    skill_tag: {
      type: "STRING",
      enum: ["Lighting", "Composition", "Angle", "Pose"],
      description: "The primary skill area this adjustment targets",
    },
  },
  required: [
    "live_cue",
    "readiness_status",
    "composition",
    "lighting",
    "camera_angle",
    "pose_guidance",
    "why_it_works",
    "priority_checklist",
    "skill_tag",
  ],
};

const defaultAllowRequest = createRateLimiter();

function applySecurityHeaders(res) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  res.setHeader("X-PhotoCoach-Stateless", "true");
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
    res.setHeader(name, value);
  }
}

function parseRawBody(req) {
  const rawLength = Number(req.headers?.["content-length"]);
  if (Number.isFinite(rawLength) && rawLength > MAX_PAYLOAD_BYTES) {
    return { ok: false, status: 413, error: "Request body exceeds the maximum allowed size." };
  }

  let body = req.body;
  if (typeof body === "string") {
    if (Buffer.byteLength(body, "utf8") > MAX_PAYLOAD_BYTES) {
      return { ok: false, status: 413, error: "Request body exceeds the maximum allowed size." };
    }
    try {
      body = JSON.parse(body);
    } catch {
      return { ok: false, status: 400, error: "Invalid JSON payload." };
    }
  } else if (body && typeof body === "object") {
    const approxBytes = Buffer.byteLength(JSON.stringify(body), "utf8");
    if (approxBytes > MAX_PAYLOAD_BYTES) {
      return { ok: false, status: 413, error: "Request body exceeds the maximum allowed size." };
    }
  }

  return { ok: true, body };
}

function buildGeminiParts(payload) {
  const cleanCurrent = payload.imageBase64.replace(/^data:image\/jpeg;base64,/, "");
  const parts = [
    {
      text: `User Goal: ${payload.goal}\nExperience Level: ${payload.level}\nPreferred Style: ${payload.style}\nAnalyze the current frame and return actionable coaching.`,
    },
    { inlineData: { mimeType: "image/jpeg", data: cleanCurrent } },
  ];

  if (payload.beforeImageBase64) {
    const cleanBefore = payload.beforeImageBase64.replace(/^data:image\/jpeg;base64,/, "");
    parts.push({ text: "Reference 'Before' shot for comparison (populate improvement_note):" });
    parts.push({ inlineData: { mimeType: "image/jpeg", data: cleanBefore } });
  }
  return parts;
}

async function requestGeminiCoaching(apiKey, payload, fetchFn = globalThis.fetch) {
  const abortCtrl = new AbortController();
  const timeoutId = setTimeout(() => abortCtrl.abort(), 10_000);

  try {
    const response = await fetchFn(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
          contents: [{ role: "user", parts: buildGeminiParts(payload) }],
          generationConfig: {
            responseMimeType: "application/json",
            responseSchema: RESPONSE_SCHEMA,
            temperature: 0.4,
          },
        }),
        signal: abortCtrl.signal,
      }
    );

    if (!response.ok) {
      if (response.status === 429) {
        return { ok: false, status: 429, error: "Rate limit paused. Please wait a moment before trying again." };
      }
      return { ok: false, status: 502, error: "Coaching service is temporarily unavailable." };
    }

    const data = await response.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) {
      return { ok: false, status: 502, error: "Empty coaching response from model." };
    }

    return { ok: true, data: JSON.parse(text) };
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Creates a configurable /api/coach handler (dependency-injected for deterministic tests).
 * @param {{ fetchFn?: typeof fetch, allowRequest?: (key: string) => boolean, getApiKey?: () => string | undefined, trustProxy?: boolean }} [deps]
 */
export function createCoachHandler({
  fetchFn = globalThis.fetch,
  allowRequest = defaultAllowRequest,
  getApiKey = () => process.env.GEMINI_API_KEY,
  trustProxy = process.env.TRUST_PROXY === "true",
} = {}) {
  return async function handler(req, res) {
    applySecurityHeaders(res);

    if (req.method === "OPTIONS") return res.status(204).end();
    if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed." });

    if (!isJsonContentType(req.headers?.["content-type"])) {
      return res.status(415).json({ error: "Content-Type must be application/json." });
    }

    const clientKey = resolveClientKey(req.headers, req.socket?.remoteAddress, trustProxy);
    if (!allowRequest(clientKey)) {
      return res.status(429).json({ error: "Rate limit paused. Please wait a moment before trying again." });
    }

    const apiKey = getApiKey();
    if (!apiKey || apiKey === "your_key_here" || apiKey === "your_gemini_api_key_here") {
      return res.status(500).json({ error: "Server configuration error: missing API key." });
    }

    const parsedBody = parseRawBody(req);
    if (!parsedBody.ok) {
      return res.status(parsedBody.status).json({ error: parsedBody.error });
    }

    const validation = validateCoachPayload(parsedBody.body);
    if (!validation.ok) {
      return res.status(validation.status).json({ error: validation.error, field: validation.field });
    }

    try {
      const result = await requestGeminiCoaching(apiKey, validation.value, fetchFn);
      if (!result.ok) {
        return res.status(result.status).json({ error: result.error });
      }
      return res.status(200).json(result.data);
    } catch (err) {
      if (err?.name === "AbortError") {
        return res.status(408).json({ error: "Request timed out. Please try again." });
      }
      console.error("Coach handler failed:", err?.name || "Error");
      return res.status(500).json({ error: "Failed to analyze frame." });
    }
  };
}

export default createCoachHandler();
