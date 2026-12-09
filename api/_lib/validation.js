/**
 * @module api/_lib/validation
 * Pure request validation, security headers, and rate-limiting helpers for /api/coach.
 */

export const MAX_PAYLOAD_BYTES = 5 * 1024 * 1024;
export const MAX_BASE64_LENGTH = 3_500_000;
export const RATE_LIMIT_WINDOW_MS = 60_000;
export const RATE_LIMIT_MAX_REQUESTS = 30;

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

export const ALLOWED_BODY_KEYS = new Set([
  "imageBase64",
  "beforeImageBase64",
  "goal",
  "level",
  "style",
]);

export const CONTENT_SECURITY_POLICY =
  "default-src 'self'; script-src 'self'; style-src 'self' https://fonts.googleapis.com; " +
  "font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob:; " +
  "connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";

export const SECURITY_HEADERS = {
  "Content-Security-Policy": CONTENT_SECURITY_POLICY,
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer",
  "Permissions-Policy": "camera=(self), microphone=(), geolocation=(), payment=(), usb=()",
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Resource-Policy": "same-origin",
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
};

const BASE64_JPEG_RE = /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/;

/**
 * Checks whether the request Content-Type is application/json.
 * @param {string | undefined} contentType
 * @returns {boolean}
 */
export function isJsonContentType(contentType) {
  if (typeof contentType !== "string") return false;
  return contentType.split(";")[0].trim().toLowerCase() === "application/json";
}

/**
 * Checks whether a value is a valid bounded JPEG data URL.
 * @param {unknown} value
 * @returns {boolean}
 */
export function isValidJpegDataUrl(value) {
  if (typeof value !== "string") return false;
  if (value.length === 0 || value.length > MAX_BASE64_LENGTH) return false;
  return BASE64_JPEG_RE.test(value);
}

/**
 * Validates and normalizes the parsed JSON request body for /api/coach.
 * Returns either { ok: true, value } or { ok: false, status, error, field? }.
 * @param {unknown} rawBody
 * @returns {{ ok: true, value: { imageBase64: string, beforeImageBase64: string | null, goal: string, level: string, style: string } } | { ok: false, status: number, error: string, field?: string }}
 */
export function validateCoachPayload(rawBody) {
  if (!rawBody || typeof rawBody !== "object" || Array.isArray(rawBody)) {
    return { ok: false, status: 400, error: "Request body must be a JSON object." };
  }

  for (const key of Object.keys(rawBody)) {
    if (!ALLOWED_BODY_KEYS.has(key)) {
      return { ok: false, status: 400, error: "Unknown request field.", field: key };
    }
  }

  const {
    imageBase64,
    beforeImageBase64 = null,
    goal = "Solo Portrait",
    level = "Beginner",
    style = "Natural & Candid",
  } = rawBody;

  if (!isValidJpegDataUrl(imageBase64)) {
    return {
      ok: false,
      status: 422,
      error: "Valid JPEG base64 image is required.",
      field: "imageBase64",
    };
  }

  if (beforeImageBase64 !== null && beforeImageBase64 !== undefined) {
    if (!isValidJpegDataUrl(beforeImageBase64)) {
      return {
        ok: false,
        status: 422,
        error: "Invalid Before reference image format.",
        field: "beforeImageBase64",
      };
    }
  }

  if (typeof goal !== "string" || !ALLOWED_GOALS.has(goal)) {
    return { ok: false, status: 422, error: "Unsupported photography goal.", field: "goal" };
  }
  if (typeof level !== "string" || !ALLOWED_LEVELS.has(level)) {
    return { ok: false, status: 422, error: "Unsupported experience level.", field: "level" };
  }
  if (typeof style !== "string" || !ALLOWED_STYLES.has(style)) {
    return { ok: false, status: 422, error: "Unsupported preferred style.", field: "style" };
  }

  return {
    ok: true,
    value: {
      imageBase64,
      beforeImageBase64: beforeImageBase64 || null,
      goal,
      level,
      style,
    },
  };
}

/**
 * Creates a bounded in-memory sliding-window rate limiter per client IP.
 * @param {number} [maxRequests]
 * @param {number} [windowMs]
 * @returns {(clientKey: string, nowMs?: number) => boolean}
 */
export function createRateLimiter(
  maxRequests = RATE_LIMIT_MAX_REQUESTS,
  windowMs = RATE_LIMIT_WINDOW_MS
) {
  const buckets = new Map();
  const MAX_TRACKED_KEYS = 2000;

  return function allowRequest(clientKey, nowMs = Date.now()) {
    const key = String(clientKey || "unknown").slice(0, 64);
    const cutoff = nowMs - windowMs;
    const timestamps = (buckets.get(key) || []).filter((t) => t > cutoff);

    if (timestamps.length >= maxRequests) {
      buckets.set(key, timestamps);
      return false;
    }

    if (!buckets.has(key) && buckets.size >= MAX_TRACKED_KEYS) {
      const oldestKey = buckets.keys().next().value;
      if (oldestKey !== undefined) buckets.delete(oldestKey);
    }

    timestamps.push(nowMs);
    buckets.set(key, timestamps);
    return true;
  };
}

/**
 * Extracts a client identifier for rate limiting without trusting multi-hop spoofing.
 * @param {Record<string, string | string[] | undefined>} headers
 * @param {string | undefined} remoteAddress
 * @param {boolean} [trustProxy]
 * @returns {string}
 */
export function resolveClientKey(headers, remoteAddress, trustProxy = false) {
  if (trustProxy && headers) {
    const raw = headers["x-forwarded-for"] ?? headers["X-Forwarded-For"];
    const headerStr = Array.isArray(raw) ? raw[raw.length - 1] : raw;
    if (typeof headerStr === "string") {
      const lastHop = headerStr.split(",").pop()?.trim();
      if (lastHop) return lastHop;
    }
  }
  return remoteAddress || "unknown";
}
