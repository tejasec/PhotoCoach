/**
 * @module public/app
 * PhotoCoach frontend entry point: camera lifecycle, coaching requests, and event wiring.
 */

import { getElements } from "./js/dom.js";
import { enableCoachingControls, hasActiveSource, loadPreviewImage, startCameraStream, stopCameraTracks } from "./js/camera.js";
import { loadSessionState, saveSessionState } from "./js/state.js";
import { classifyLuminance, sampleSceneMetrics } from "./js/vision.js";
import { createOverlayController } from "./js/overlays.js";
import { downloadComparisonCard, setCompareSplit, updateCompareUI } from "./js/compare.js";
import { renderProfileStats } from "./js/render.js";
import { createModalController, resetSessionHistory, syncPreferenceControls } from "./js/modals.js";
import { executeAnalysisRequest, speakCoachingCue } from "./js/coachClient.js";

const els = getElements();
let currentFacingMode = "environment";
let hasCameraConsent = false;
let isRequesting = false;
let autoInterval = null;
let lumaInterval = null;
let countdownTimer = null;
let lastSpokenCue = "";
let lastAnalyzedGray = null;
let timerEnabled = false;
let voiceEnabled = false;
let sessionState = loadSessionState();

const modalCtrl = createModalController(
  [els.compareModal, els.profileModal, els.ethicsModal, els.sampleModal],
  els.consentModal
);

function setCueState(status, badgeLabel, message, gateText = "") {
  els.liveCuePill.dataset.status = status;
  els.readinessText.textContent = badgeLabel;
  els.liveCue.textContent = message;
  els.gateStatus.textContent = gateText;
}

const overlays = createOverlayController(els, setCueState);

function updatePreference(field, value) {
  sessionState[field] = value;
  syncPreferenceControls(els, sessionState);
  saveSessionState(sessionState);
}

function stopAutoCoach() {
  if (autoInterval) {
    clearInterval(autoInterval);
    autoInterval = null;
  }
  els.liveToggleBtn.setAttribute("aria-pressed", "false");
  els.liveToggleLabel.textContent = "Auto 5s";
}

function updateLuminanceMeter() {
  const metrics = sampleSceneMetrics({
    video: els.video,
    previewImage: els.previewImage,
    diffCanvas: els.diffCanvas,
    hasActiveSource: () => hasActiveSource(els),
  });
  if (!metrics) {
    els.luminanceHud.classList.add("hidden");
    return null;
  }
  els.luminanceHud.classList.remove("hidden");
  const { label, color, pct } = classifyLuminance(metrics);
  els.lumaFill.style.height = `${pct}%`;
  els.lumaFill.style.backgroundColor = color;
  els.lumaStatus.textContent = label;
  return metrics.gray;
}

async function startCamera(facingMode = currentFacingMode) {
  currentFacingMode = facingMode;
  await startCameraStream(els, facingMode, {
    setCueState,
    onStreamReady: () => {
      hasCameraConsent = true;
      modalCtrl.close(els.consentModal);
      els.standbyOverlay.classList.add("hidden");
      enableCoachingControls(els, true);
      els.flipCamBtn.disabled = false;
      els.stopCamBtn.classList.remove("hidden");
      lastAnalyzedGray = null;
      if (lumaInterval) clearInterval(lumaInterval);
      updateLuminanceMeter();
      lumaInterval = setInterval(() => !document.hidden && updateLuminanceMeter(), 450);
      setCueState("idle", "Camera Live", 'Tap "Analyze" or start Auto 5s for live photography coaching.');
    },
  });
}

function loadStaticImage(src, suggestedGoal = null) {
  stopAutoCoach();
  lastAnalyzedGray = null;
  if (suggestedGoal) updatePreference("goal", suggestedGoal);
  loadPreviewImage(
    els,
    src,
    () => {
      els.previewImage.classList.remove("hidden");
      els.standbyOverlay.classList.add("hidden");
      modalCtrl.close(els.consentModal);
      modalCtrl.close(els.sampleModal);
      enableCoachingControls(els, true);
      updateLuminanceMeter();
      setCueState("idle", "Scene Loaded", 'Tap "Save Before" or "ANALYZE" to coach this frame.');
    },
    () => setCueState("error", "Load Error", "Could not load selected image.")
  );
}

function speakCue(text, forceSpeak = false) {
  lastSpokenCue = speakCoachingCue(text, voiceEnabled, lastSpokenCue, forceSpeak);
}

async function runAnalysis({ force = false } = {}) {
  if (isRequesting || !hasActiveSource(els) || (document.hidden && !force)) return;
  isRequesting = true;
  try {
    const outcome = await executeAnalysisRequest({
      els,
      sessionState,
      force,
      hasAutoInterval: Boolean(autoInterval),
      lastAnalyzedGray,
      updateLuminanceMeter,
      setCueState,
      stopAutoCoach,
      speakCue,
      hasSource: () => hasActiveSource(els),
    });
    if (outcome?.nextGray !== undefined) lastAnalyzedGray = outcome.nextGray;
  } finally {
    isRequesting = false;
  }
}

function cancelCountdown() {
  if (countdownTimer) {
    clearInterval(countdownTimer);
    countdownTimer = null;
  }
  els.countdownOverlay.classList.add("hidden");
}

function triggerCaptureWithOptionalTimer() {
  if (!hasActiveSource(els) || isRequesting) return;
  const run = () => {
    els.shutterFlash.classList.remove("flash");
    void els.shutterFlash.offsetWidth;
    els.shutterFlash.classList.add("flash");
    runAnalysis({ force: true });
  };
  if (!timerEnabled) return run();
  if (countdownTimer) return cancelCountdown();

  let remaining = 3;
  els.countdownNumber.textContent = String(remaining);
  els.countdownOverlay.classList.remove("hidden");
  countdownTimer = setInterval(() => {
    remaining -= 1;
    if (remaining > 0) els.countdownNumber.textContent = String(remaining);
    else { cancelCountdown(); run(); }
  }, 1000);
}

function wireEvents() {
  document.addEventListener("visibilitychange", () => document.hidden && stopAutoCoach());
  els.startCamBtn.addEventListener("click", () => startCamera(currentFacingMode));
  els.standbyEnableCamBtn.addEventListener("click", () => (hasCameraConsent ? startCamera(currentFacingMode) : modalCtrl.open(els.consentModal)));
  els.consentSampleBtn.addEventListener("click", () => { modalCtrl.close(els.consentModal); modalCtrl.open(els.sampleModal); });
  els.consentDismissBtn.addEventListener("click", () => modalCtrl.close(els.consentModal));
  els.quickSampleBtn.addEventListener("click", () => modalCtrl.open(els.sampleModal));
  document.querySelectorAll("[data-sample]").forEach((b) => b.addEventListener("click", () => loadStaticImage(b.dataset.sample, b.dataset.goal || null)));
  els.photoUploadInput.addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === "string" && loadStaticImage(reader.result);
    reader.readAsDataURL(file);
    e.target.value = "";
  });

  [els.goalSelect, els.profileGoalSelect].forEach((s) => s.addEventListener("change", () => updatePreference("goal", s.value)));
  [els.levelSelect, els.profileLevelSelect].forEach((s) => s.addEventListener("change", () => updatePreference("level", s.value)));
  [els.styleSelect, els.profileStyleSelect].forEach((s) => s.addEventListener("change", () => updatePreference("style", s.value)));

  els.aspectBtn.addEventListener("click", overlays.cycleAspect);
  els.thirdsBtn.addEventListener("click", () => els.thirdsBtn.setAttribute("aria-pressed", String(els.thirdsOverlay.classList.toggle("hidden") === false)));
  els.crosshairBtn.addEventListener("click", () => els.crosshairBtn.setAttribute("aria-pressed", String(els.crosshairOverlay.classList.toggle("hidden") === false)));
  els.horizonBtn.addEventListener("click", overlays.toggleHorizon);
  els.poseBtn.addEventListener("click", overlays.togglePose);
  els.prevPoseBtn.addEventListener("click", () => overlays.stepPose(-1));
  els.nextPoseBtn.addEventListener("click", () => overlays.stepPose(1));
  els.timerBtn.addEventListener("click", () => { timerEnabled = !timerEnabled; els.timerBtn.setAttribute("aria-pressed", String(timerEnabled)); if (!timerEnabled) cancelCountdown(); });
  els.voiceBtn.addEventListener("click", () => {
    voiceEnabled = !voiceEnabled;
    els.voiceBtn.setAttribute("aria-pressed", String(voiceEnabled));
    if (!voiceEnabled && "speechSynthesis" in window) window.speechSynthesis.cancel();
    else if (voiceEnabled && els.liveCue.textContent) speakCue(els.liveCue.textContent, true);
  });
  els.flipCamBtn.addEventListener("click", () => startCamera(currentFacingMode === "environment" ? "user" : "environment"));
  els.stopCamBtn.addEventListener("click", () => {
    stopAutoCoach();
    if (lumaInterval) { clearInterval(lumaInterval); lumaInterval = null; }
    stopCameraTracks(els);
    els.video.classList.remove("mirrored");
    if (els.previewImage.classList.contains("hidden")) {
      els.standbyOverlay.classList.remove("hidden");
      enableCoachingControls(els, false);
      setCueState("idle", "Stopped", "Camera stopped. Re-enable camera, upload a photo, or load a sample.");
    }
  });
  els.saveBeforeBtn.addEventListener("click", () => {
    if (!hasActiveSource(els)) return;
    sessionState.beforeImageBase64 = captureFrame(els);
    if (!sessionState.afterImageBase64) sessionState.afterImageBase64 = sessionState.beforeImageBase64;
    saveSessionState(sessionState);
    updateCompareUI(els, sessionState);
    setCueState("idle", "Before Saved", "Reference 'Before' shot saved. Adjust your shot, then tap ANALYZE.");
  });
  els.analyzeBtn.addEventListener("click", triggerCaptureWithOptionalTimer);
  els.liveToggleBtn.addEventListener("click", () => {
    if (autoInterval) { stopAutoCoach(); return (els.gateStatus.textContent = ""); }
    if (!hasActiveSource(els)) return;
    els.liveToggleBtn.setAttribute("aria-pressed", "true");
    els.liveToggleLabel.textContent = "Stop Auto";
    runAnalysis({ force: true });
    autoInterval = setInterval(() => runAnalysis({ force: false }), 5000);
  });
  els.drawerToggleBtn.addEventListener("click", () => {
    const next = els.coachingDrawer.dataset.expanded !== "true";
    els.coachingDrawer.dataset.expanded = String(next);
    els.drawerToggleBtn.setAttribute("aria-expanded", String(next));
  });
  els.openCompareBtn.addEventListener("click", () => { updateCompareUI(els, sessionState); modalCtrl.open(els.compareModal); });
  els.compareRange.addEventListener("input", (e) => setCompareSplit(els, e.target.value));
  els.captureAfterBtn.addEventListener("click", () => {
    if (!hasActiveSource(els)) return;
    sessionState.afterImageBase64 = captureFrame(els);
    saveSessionState(sessionState);
    updateCompareUI(els, sessionState);
  });
  els.downloadCardBtn.addEventListener("click", () => downloadComparisonCard(els.exportCanvas, sessionState, (m) => setCueState("error", "Export Failed", m)));
  els.openProfileBtn.addEventListener("click", () => { renderProfileStats(els, sessionState); modalCtrl.open(els.profileModal); });
  els.openEthicsBtn.addEventListener("click", () => modalCtrl.open(els.ethicsModal));
  els.statelessBadge.addEventListener("click", () => modalCtrl.open(els.ethicsModal));
  els.clearHistoryBtn.addEventListener("click", () => (sessionState = resetSessionHistory(els, setCueState)));
  els.ethicsClearBtn.addEventListener("click", () => { sessionState = resetSessionHistory(els, setCueState); modalCtrl.close(els.ethicsModal); });
  window.addEventListener("pagehide", () => stopCameraTracks(els));
}

(function init() {
  new ResizeObserver(overlays.updateAspect).observe(els.viewfinderMedia);
  wireEvents();
  const params = new URLSearchParams(window.location.search);
  const urlGoal = params.get("goal");
  if (urlGoal && [...els.goalSelect.options].some((o) => o.value === urlGoal)) sessionState.goal = urlGoal;
  syncPreferenceControls(els, sessionState);
  overlays.updateAspect();
  updateCompareUI(els, sessionState);
  renderProfileStats(els, sessionState);
  setCompareSplit(els, 50);
  fetch("/poses.json").then((r) => (r.ok ? r.json() : [])).then(overlays.setPoses).catch(() => {});
  if (params.get("view") === "compare") { modalCtrl.close(els.consentModal); modalCtrl.open(els.compareModal); }
  if ("serviceWorker" in navigator) window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));
})();
