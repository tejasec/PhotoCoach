// /api/coach.js
// Vercel serverless function (also works on Netlify Functions)
// Handles Gemini API requests with structured JSON output, 429 pause handling,
// AbortController cancellation, and request timeouts. Zero image storage.

import process from "process";

const SYSTEM_PROMPT = `
You are PhotoCoach, an AI personal photography coach. Turn an ordinary camera experience into an interactive, encouraging learning session.

Analyze the frame and provide practical guidance across:
1. Composition & Framing (subject placement, rule of thirds, headroom, background, angle)
2. Lighting Analysis (light direction, harshness, shadows, simple physical adjustments)
3. Pose Recommendations (natural posture, hand/head adjustments if a person is present; otherwise "N/A")
4. Camera Positioning (concrete movement cues)

STRICT GUARDRAILS:
- NEVER score, rate, or judge physical attractiveness, body shape, skin tone, or facial features.
- Keep all feedback technical, constructive, and respectful.
- Adapt vocabulary to the user's experience level (plain cues for Beginners; technical terms for Regular users).
- Keep "live_cue" under 15 words so it can be read at a glance while holding a camera.
- Populate "why_it_works" with one concise photography principle explaining why your top adjustment improves the shot.
- Populate "priority_checklist" with 1 to 3 ordered, concrete steps so the user fixes the biggest issue first.
- Set "skill_tag" to the primary skill area targeted: "Lighting", "Composition", "Angle", or "Pose".
- If a reference "Before" shot is provided, populate "improvement_note" comparing the current frame to it; otherwise return "".

Return a valid JSON object matching the RESPONSE_SCHEMA.
`.trim();

const RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    live_cue: { type: "STRING" },
    readiness_status: { type: "STRING", enum: ["adjust_needed", "almost_ready", "great_shot"] },
    composition: {
      type: "OBJECT",
      properties: { observation: { type: "STRING" }, action: { type: "STRING" } },
      required: ["observation", "action"]
    },
    lighting: {
      type: "OBJECT",
      properties: { condition: { type: "STRING" }, suggestion: { type: "STRING" } },
      required: ["condition", "suggestion"]
    },
    camera_angle: {
      type: "OBJECT",
      properties: { current_angle: { type: "STRING" }, recommended_adjustment: { type: "STRING" } },
      required: ["current_angle", "recommended_adjustment"]
    },
    pose_guidance: { type: "STRING" },
    improvement_note: { type: "STRING" },
    why_it_works: {
      type: "STRING",
      description: "1-sentence photography principle explaining why the adjustment improves the shot"
    },
    priority_checklist: {
      type: "ARRAY",
      description: "Ordered array of 1-3 concrete steps so beginners fix the biggest issue first",
      items: { type: "STRING" }
    },
    skill_tag: {
      type: "STRING",
      enum: ["Lighting", "Composition", "Angle", "Pose"],
      description: "The primary skill area this adjustment targets"
    }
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
    "skill_tag"
  ]
};

const MAX_BASE64_LENGTH = 3_500_000;

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  res.setHeader("X-PhotoCoach-Stateless", "true");

  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "your_key_here" || apiKey === "your_gemini_api_key_here") {
    return res.status(500).json({ error: "Server configuration error: missing API key." });
  }

  let body = req.body;
  if (typeof body === "string") {
    try {
      body = JSON.parse(body);
    } catch {
      return res.status(400).json({ error: "Invalid JSON payload." });
    }
  }

  try {
    const {
      imageBase64,
      beforeImageBase64,
      goal = "Solo Portrait",
      level = "Beginner",
      style = "Natural & Candid"
    } = body || {};

    if (
      !imageBase64 ||
      typeof imageBase64 !== "string" ||
      !imageBase64.startsWith("data:image/jpeg;base64,") ||
      imageBase64.length > MAX_BASE64_LENGTH
    ) {
      return res.status(400).json({ error: "Valid JPEG base64 image is required." });
    }

    const cleanCurrent = imageBase64.replace(/^data:image\/jpeg;base64,/, "");

    const parts = [
      {
        text: `User Goal: ${String(goal).slice(0, 80)}\nExperience Level: ${String(level).slice(0, 20)}\nPreferred Style: ${String(style).slice(0, 40)}\nAnalyze the current frame and return actionable coaching.`
      },
      { inlineData: { mimeType: "image/jpeg", data: cleanCurrent } }
    ];

    if (
      beforeImageBase64 &&
      typeof beforeImageBase64 === "string" &&
      beforeImageBase64.startsWith("data:image/jpeg;base64,") &&
      beforeImageBase64.length <= MAX_BASE64_LENGTH
    ) {
      const cleanBefore = beforeImageBase64.replace(/^data:image\/jpeg;base64,/, "");
      parts.push({ text: "Reference 'Before' shot for comparison (populate improvement_note):" });
      parts.push({ inlineData: { mimeType: "image/jpeg", data: cleanBefore } });
    }

    const abortCtrl = new AbortController();
    const timeoutId = setTimeout(() => abortCtrl.abort(), 10000); // 10s timeout

    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
            contents: [{ role: "user", parts }],
            generationConfig: {
              responseMimeType: "application/json",
              responseSchema: RESPONSE_SCHEMA,
              temperature: 0.4
            }
          }),
          signal: abortCtrl.signal
        }
      );

      if (!response.ok) {
        if (response.status === 429) {
          return res.status(429).json({
            error: "Rate limit paused—please wait a moment before trying again."
          });
        }
        const errText = await response.text();
        return res.status(response.status).json({ error: "Gemini API error", details: errText });
      }

      const data = await response.json();
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) {
        return res.status(502).json({ error: "Empty coaching response from model." });
      }

      const parsed = JSON.parse(text);
      return res.status(200).json(parsed);
    } finally {
      clearTimeout(timeoutId);
    }
  } catch (err) {
    if (err?.name === "AbortError") {
      return res.status(408).json({ error: "Request timed out. Please try again." });
    }
    return res.status(500).json({ error: "Failed to analyze frame." });
  }
}
