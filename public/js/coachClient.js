/**
 * @module public/js/coachClient
 * Stateless /api/coach network client with 10s AbortController timeout and speech readout.
 */

import { captureFrame, computeSceneDelta } from "./vision.js";
import { updateCompareUI } from "./compare.js";
import { renderCoachingOutput } from "./render.js";
import { saveSessionState } from "./state.js";

/**
 * Speaks a coaching cue via browser SpeechSynthesis when voice mode is enabled.
 * @param {string} text
 * @param {boolean} voiceEnabled
 * @param {string} lastSpokenCue
 * @param {boolean} [forceSpeak]
 * @returns {string}
 */
export function speakCoachingCue(text, voiceEnabled, lastSpokenCue, forceSpeak = false) {
  if (!voiceEnabled || !("speechSynthesis" in window) || !text) return lastSpokenCue;
  if (!forceSpeak && text === lastSpokenCue) return lastSpokenCue;
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  utter.rate = 1.04;
  window.speechSynthesis.speak(utter);
  return text;
}

/**
 * Captures the current viewfinder frame and requests structured coaching from /api/coach.
 * @param {object} ctx
 */
export async function executeAnalysisRequest(ctx) {
  const { els, sessionState, force, hasAutoInterval, lastAnalyzedGray, updateLuminanceMeter, setCueState, stopAutoCoach, speakCue } = ctx;
  const currGray = updateLuminanceMeter();
  if (!force && hasAutoInterval && lastAnalyzedGray && currGray && computeSceneDelta(currGray, lastAnalyzedGray) < 0.022) {
    els.gateStatus.textContent = "Scene unchanged · Quota saved";
    return { skipped: true, nextGray: lastAnalyzedGray };
  }

  els.analyzeBtn.disabled = true;
  els.analyzeBtnLabel.textContent = "...";
  setCueState("analyzing", "Analyzing", "Evaluating framing, lighting, angle, and pose...", "");

  const abortCtrl = new AbortController();
  const timeoutId = setTimeout(() => abortCtrl.abort(), 10_000);
  try {
    const imageBase64 = captureFrame(els);
    const res = await fetch("/api/coach", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        imageBase64,
        beforeImageBase64: sessionState.beforeImageBase64,
        goal: sessionState.goal,
        level: sessionState.level,
        style: sessionState.style,
      }),
      signal: abortCtrl.signal,
    });

    if (!res.ok) {
      if (res.status === 429) {
        stopAutoCoach();
        setCueState("error", "429 Paused", "Rate limit paused. Please wait a moment before trying again.", "Auto-Coach paused");
        return { skipped: false, nextGray: lastAnalyzedGray };
      }
      const errJson = await res.json().catch(() => null);
      throw new Error(errJson?.error || `Analysis failed (${res.status})`);
    }

    const data = await res.json();
    if (sessionState.beforeImageBase64) {
      sessionState.afterImageBase64 = imageBase64;
      updateCompareUI(els, sessionState);
    }
    renderCoachingOutput(els, sessionState, data, { setCueState, saveState: saveSessionState, speakCue, manualTrigger: force });
    return { skipped: false, nextGray: currGray };
  } catch (err) {
    const msg = err?.name === "AbortError" ? "Request timed out after 10s. Please try again." : err?.message || "Failed to analyze frame.";
    setCueState("error", "Error", msg);
    return { skipped: false, nextGray: lastAnalyzedGray };
  } finally {
    clearTimeout(timeoutId);
    els.analyzeBtnLabel.textContent = "ANALYZE";
    els.analyzeBtn.disabled = !ctx.hasSource();
  }
}
