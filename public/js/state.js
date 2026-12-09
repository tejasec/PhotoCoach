/**
 * @module public/js/state
 * Local session state defaults, strict schema sanitization, and safe localStorage persistence.
 */

export const STORAGE_KEY = "photocoach_session_v1";

export const ALLOWED_GOALS = new Set([
  "Solo Portrait",
  "Group Shot",
  "Product / Flat-lay",
  "Outdoor / Travel",
]);

export const ALLOWED_LEVELS = new Set(["Beginner", "Regular"]);

export const ALLOWED_STYLES = new Set([
  "Natural & Candid",
  "Editorial Portrait",
  "Minimal Flat-Lay",
  "Dramatic Golden Hour",
]);

export const ALLOWED_SKILLS = new Set(["Lighting", "Composition", "Angle", "Pose"]);
export const ALLOWED_STATUSES = new Set(["adjust_needed", "almost_ready", "great_shot"]);

const JPEG_PREFIX = "data:image/jpeg;base64,";
const MAX_IMAGE_CHARS = 3_500_000;

/**
 * Creates a fresh default session state object.
 * @returns {object}
 */
export function defaultSessionState() {
  return {
    goal: "Solo Portrait",
    level: "Beginner",
    style: "Natural & Candid",
    beforeImageBase64: null,
    afterImageBase64: null,
    lastImprovementNote: "",
    lastWhyItWorks: "",
    stats: {
      analyzedCount: 0,
      greatShotCount: 0,
      skillCounts: { Lighting: 0, Composition: 0, Angle: 0, Pose: 0 },
      completedPillars: [],
    },
    insights: [],
  };
}

function safeJpegOrNull(val) {
  if (typeof val !== "string") return null;
  if (!val.startsWith(JPEG_PREFIX) || val.length > MAX_IMAGE_CHARS) return null;
  return val;
}

function nonNegInt(val) {
  const n = Number(val);
  return Number.isInteger(n) && n >= 0 && n <= 100_000 ? n : 0;
}

function sanitizeInsight(item) {
  if (!item || typeof item !== "object") return null;
  const skill = ALLOWED_SKILLS.has(item.skill_tag) ? item.skill_tag : "Composition";
  const status = ALLOWED_STATUSES.has(item.readiness_status) ? item.readiness_status : "adjust_needed";
  const goal = ALLOWED_GOALS.has(item.goal) ? item.goal : "Solo Portrait";
  return {
    timestamp: typeof item.timestamp === "string" ? item.timestamp.slice(0, 16) : "",
    goal,
    skill_tag: skill,
    live_cue: typeof item.live_cue === "string" ? item.live_cue.slice(0, 200) : "",
    readiness_status: status,
  };
}

/**
 * Validates and normalizes untrusted parsed JSON from localStorage into a safe session object.
 * @param {unknown} parsed
 * @returns {object}
 */
export function sanitizeSessionState(parsed) {
  const base = defaultSessionState();
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return base;

  const rawStats = parsed.stats && typeof parsed.stats === "object" ? parsed.stats : {};
  const rawSkills = rawStats.skillCounts && typeof rawStats.skillCounts === "object" ? rawStats.skillCounts : {};
  const completed = Array.isArray(rawStats.completedPillars)
    ? rawStats.completedPillars.filter((p) => ALLOWED_SKILLS.has(p))
    : [];

  return {
    goal: ALLOWED_GOALS.has(parsed.goal) ? parsed.goal : base.goal,
    level: ALLOWED_LEVELS.has(parsed.level) ? parsed.level : base.level,
    style: ALLOWED_STYLES.has(parsed.style) ? parsed.style : base.style,
    beforeImageBase64: safeJpegOrNull(parsed.beforeImageBase64),
    afterImageBase64: safeJpegOrNull(parsed.afterImageBase64),
    lastImprovementNote: typeof parsed.lastImprovementNote === "string" ? parsed.lastImprovementNote.slice(0, 400) : "",
    lastWhyItWorks: typeof parsed.lastWhyItWorks === "string" ? parsed.lastWhyItWorks.slice(0, 400) : "",
    stats: {
      analyzedCount: nonNegInt(rawStats.analyzedCount),
      greatShotCount: nonNegInt(rawStats.greatShotCount),
      skillCounts: {
        Lighting: nonNegInt(rawSkills.Lighting),
        Composition: nonNegInt(rawSkills.Composition),
        Angle: nonNegInt(rawSkills.Angle),
        Pose: nonNegInt(rawSkills.Pose),
      },
      completedPillars: [...new Set(completed)],
    },
    insights: Array.isArray(parsed.insights)
      ? parsed.insights.slice(0, 15).map(sanitizeInsight).filter(Boolean)
      : [],
  };
}

/**
 * Reads and validates session state from localStorage.
 * @returns {object}
 */
export function loadSessionState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultSessionState();
    return sanitizeSessionState(JSON.parse(raw));
  } catch {
    return defaultSessionState();
  }
}

/**
 * Persists session state to localStorage with a lean fallback if image quota is exceeded.
 * @param {object} sessionState
 */
export function saveSessionState(sessionState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sessionState));
  } catch {
    try {
      const lean = { ...sessionState, beforeImageBase64: null, afterImageBase64: null };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(lean));
    } catch {
      // Ignore private-browsing storage failure
    }
  }
}
