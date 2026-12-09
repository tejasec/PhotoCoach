# Security

PhotoCoach is stateless: no database, no accounts, no cookies, and zero server-side image storage. Each captured JPEG frame is analyzed in memory and discarded immediately.

## Threat Matrix

| Threat | Mitigation | Verified By |
|---|---|---|
| Oversized request body (memory exhaustion) | 5 MiB payload limit checked via `Content-Length` and serialized body byte length (`413`). | `tests/coach-api.test.mjs` |
| Wrong content type or MIME sniffing | `/api/coach` accepts `application/json` only (`415`); `X-Content-Type-Options: nosniff`. | `tests/coach-api.test.mjs`, `tests/security.test.mjs` |
| Malformed or unexpected JSON fields | Strict key allowlist (`ALLOWED_BODY_KEYS`) and enum/JPEG validation (`400` / `422`). | `tests/coach-api.test.mjs`, `docs/api/coach.schema.json` |
| Request flooding | Per-client sliding-window rate limiter (`30 req/min`, `429`) plus upstream Gemini `429` handling. | `tests/coach-api.test.mjs`, `tests/domain-and-perf.test.mjs` |
| Spoofed `X-Forwarded-For` | Ignored unless `TRUST_PROXY=true`, and only the final trusted hop is read. | `tests/domain-and-perf.test.mjs` |
| Cross-site scripting (XSS) | UI writes text strictly with `textContent` / `createElement`. `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, `eval(`, and `new Function` are banned. | `tests/static-ui.test.mjs` |
| Inline script / clickjacking / MIME attacks | Strict CSP (`script-src 'self'`, `frame-ancestors 'none'`, `object-src 'none'`, no `unsafe-*`), `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Permissions-Policy: camera=(self)`. | `tests/security.test.mjs`, `vercel.json` |
| Corrupted `localStorage` state | `sanitizeSessionState()` validates enums, JPEG prefixes, integer counters, and string lengths before hydrating state. | `tests/domain-and-perf.test.mjs` |
| Image data or secrets in logs / errors | Upstream error bodies are never echoed (`502`); unexpected errors log only the error class name. | `tests/coach-api.test.mjs`, `tests/security.test.mjs` |
