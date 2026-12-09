// PhotoCoach — AI Personal Photography Coach Frontend
// Pure Vanilla JS, zero bundler bloat, strict DOM safety (no innerHTML interpolation).

const STORAGE_KEY = "photocoach_session_v1";
const ASPECT_MODES = ["full", "4:3", "16:9", "1:1"];
const COCO_EDGES = [
  [5, 6],
  [5, 7],
  [7, 9],
  [6, 8],
  [8, 10],
  [5, 11],
  [6, 12],
  [11, 12],
  [11, 13],
  [13, 15],
  [12, 14],
  [14, 16]
];

// DOM References
const video = document.getElementById("video");
const previewImage = document.getElementById("previewImage");
const canvas = document.getElementById("canvas");
const diffCanvas = document.getElementById("diffCanvas");
const exportCanvas = document.getElementById("exportCanvas");
const viewfinderMedia = document.getElementById("viewfinderMedia");
const standbyOverlay = document.getElementById("standbyOverlay");

const aspectMask = document.getElementById("aspectMask");
const maskFrame = document.getElementById("maskFrame");
const ratioReadout = document.getElementById("ratioReadout");
const thirdsOverlay = document.getElementById("thirdsOverlay");
const crosshairOverlay = document.getElementById("crosshairOverlay");
const poseOverlay = document.getElementById("poseOverlay");
const poseSvg = document.getElementById("poseSvg");
const poseLabel = document.getElementById("poseLabel");
const prevPoseBtn = document.getElementById("prevPoseBtn");
const nextPoseBtn = document.getElementById("nextPoseBtn");

const horizonOverlay = document.getElementById("horizonOverlay");
const horizonBar = document.getElementById("horizonBar");
const horizonDeg = document.getElementById("horizonDeg");
const luminanceHud = document.getElementById("luminanceHud");
const lumaFill = document.getElementById("lumaFill");
const lumaStatus = document.getElementById("lumaStatus");

const countdownOverlay = document.getElementById("countdownOverlay");
const countdownNumber = document.getElementById("countdownNumber");
const shutterFlash = document.getElementById("shutterFlash");

const liveCuePill = document.getElementById("liveCuePill");
const readinessText = document.getElementById("readinessText");
const skillTagPill = document.getElementById("skillTagPill");
const gateStatus = document.getElementById("gateStatus");
const liveCue = document.getElementById("liveCue");

const aspectBtn = document.getElementById("aspectBtn");
const aspectBtnVal = document.getElementById("aspectBtnVal");
const thirdsBtn = document.getElementById("thirdsBtn");
const crosshairBtn = document.getElementById("crosshairBtn");
const horizonBtn = document.getElementById("horizonBtn");
const poseBtn = document.getElementById("poseBtn");
const timerBtn = document.getElementById("timerBtn");
const voiceBtn = document.getElementById("voiceBtn");
const flipCamBtn = document.getElementById("flipCamBtn");
const stopCamBtn = document.getElementById("stopCamBtn");
const quickSampleBtn = document.getElementById("quickSampleBtn");
const photoUploadInput = document.getElementById("photoUploadInput");

const saveBeforeBtn = document.getElementById("saveBeforeBtn");
const saveBeforeText = document.getElementById("saveBeforeText");
const beforeThumb = document.getElementById("beforeThumb");
const analyzeBtn = document.getElementById("analyzeBtn");
const analyzeBtnLabel = document.getElementById("analyzeBtnLabel");
const liveToggleBtn = document.getElementById("liveToggleBtn");
const liveToggleLabel = document.getElementById("liveToggleLabel");

const coachingDrawer = document.getElementById("coachingDrawer");
const drawerToggleBtn = document.getElementById("drawerToggleBtn");
const drawerPeekHint = document.getElementById("drawerPeekHint");
const checklistBox = document.getElementById("checklistBox");
const priorityChecklist = document.getElementById("priorityChecklist");
const whyBox = document.getElementById("whyBox");
const whyItWorksText = document.getElementById("whyItWorksText");
const improvementBox = document.getElementById("improvementBox");
const improvementNoteText = document.getElementById("improvementNoteText");
const detailsList = document.getElementById("detailsList");

const consentModal = document.getElementById("consentModal");
const startCamBtn = document.getElementById("startCamBtn");
const standbyEnableCamBtn = document.getElementById("standbyEnableCamBtn");
const consentSampleBtn = document.getElementById("consentSampleBtn");
const consentDismissBtn = document.getElementById("consentDismissBtn");

const goalSelect = document.getElementById("goal");
const levelSelect = document.getElementById("level");
const styleSelect = document.getElementById("style");
const profileGoalSelect = document.getElementById("profileGoal");
const profileLevelSelect = document.getElementById("profileLevel");
const profileStyleSelect = document.getElementById("profileStyle");
const activeGoalTag = document.getElementById("activeGoalTag");

const compareModal = document.getElementById("compareModal");
const openCompareBtn = document.getElementById("openCompareBtn");
const compareBadgeDot = document.getElementById("compareBadgeDot");
const compareEmptyState = document.getElementById("compareEmptyState");
const compareStageWrap = document.getElementById("compareStageWrap");
const compareBeforeImg = document.getElementById("compareBeforeImg");
const compareAfterImg = document.getElementById("compareAfterImg");
const compareBeforeClip = document.getElementById("compareBeforeClip");
const compareDivider = document.getElementById("compareDivider");
const compareRange = document.getElementById("compareRange");
const compareImprovementNote = document.getElementById("compareImprovementNote");
const captureAfterBtn = document.getElementById("captureAfterBtn");
const downloadCardBtn = document.getElementById("downloadCardBtn");

const profileModal = document.getElementById("profileModal");
const openProfileBtn = document.getElementById("openProfileBtn");
const statAnalyzed = document.getElementById("statAnalyzed");
const statGreat = document.getElementById("statGreat");
const statTopSkill = document.getElementById("statTopSkill");
const historyList = document.getElementById("historyList");
const clearHistoryBtn = document.getElementById("clearHistoryBtn");

const ethicsModal = document.getElementById("ethicsModal");
const openEthicsBtn = document.getElementById("openEthicsBtn");
const statelessBadge = document.getElementById("statelessBadge");
const ethicsClearBtn = document.getElementById("ethicsClearBtn");

const sampleModal = document.getElementById("sampleModal");

// Runtime State
let currentFacingMode = "environment";
let hasCameraConsent = false;
let isRequesting = false;
let autoInterval = null;
let lumaInterval = null;
let countdownTimer = null;
let lastSpokenCue = "";
let lastAnalyzedGray = null;

let aspectIndex = 0;
let timerEnabled = false;
let voiceEnabled = false;
let horizonEnabled = false;
let horizonHasEvent = false;
let poseEnabled = false;
let poseTemplates = [];
let activePoseIdx = 0;

let sessionState = loadSessionState();

function defaultSessionState() {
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
      completedPillars: []
    },
    insights: []
  };
}

function loadSessionState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultSessionState();
    const parsed = JSON.parse(raw);
    const base = defaultSessionState();
    return {
      ...base,
      ...parsed,
      stats: {
        ...base.stats,
        ...(parsed.stats || {}),
        skillCounts: {
          ...base.stats.skillCounts,
          ...(parsed.stats?.skillCounts || {})
        }
      },
      insights: Array.isArray(parsed.insights) ? parsed.insights : []
    };
  } catch {
    return defaultSessionState();
  }
}

function saveSessionState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sessionState));
  } catch {
    // If localStorage quota is tight because of base64 frames, persist lightweight metadata without images
    try {
      const lean = { ...sessionState, beforeImageBase64: null, afterImageBase64: null };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(lean));
    } catch {
      // Ignore private-browsing storage failure
    }
  }
}

function syncPreferenceControls() {
  goalSelect.value = sessionState.goal;
  levelSelect.value = sessionState.level;
  styleSelect.value = sessionState.style;
  profileGoalSelect.value = sessionState.goal;
  profileLevelSelect.value = sessionState.level;
  profileStyleSelect.value = sessionState.style;
  activeGoalTag.textContent = sessionState.goal;
}

function updatePreference(field, value) {
  sessionState[field] = value;
  syncPreferenceControls();
  saveSessionState();
}

// Modal Helpers
function openModal(modal) {
  modal.classList.remove("hidden");
}

function closeModal(modal) {
  modal.classList.add("hidden");
}

document.querySelectorAll("[data-close]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const target = document.getElementById(btn.dataset.close);
    if (target) closeModal(target);
  });
});

[compareModal, profileModal, ethicsModal, sampleModal].forEach((backdrop) => {
  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) closeModal(backdrop);
  });
});

// Status & HUD Helpers
function setCueState(status, badgeLabel, message, gateText = "") {
  liveCuePill.dataset.status = status;
  readinessText.textContent = badgeLabel;
  liveCue.textContent = message;
  gateStatus.textContent = gateText;
}

function hasActiveSource() {
  const hasStream = Boolean(video.srcObject && video.readyState >= 2);
  const hasStatic = Boolean(!previewImage.classList.contains("hidden") && previewImage.complete && previewImage.naturalWidth > 0);
  return hasStream || hasStatic;
}

function enableCoachingControls(enabled) {
  analyzeBtn.disabled = !enabled;
  saveBeforeBtn.disabled = !enabled;
  liveToggleBtn.disabled = !enabled;
}

// Camera Lifecycle
function stopCameraTracks() {
  const stream = video.srcObject;
  if (stream) {
    stream.getTracks().forEach((track) => track.stop());
    video.srcObject = null;
  }
  flipCamBtn.disabled = true;
  stopCamBtn.classList.add("hidden");
}

function stopCameraSession() {
  stopAutoCoach();
  stopLuminanceLoop();
  stopCameraTracks();
  video.classList.remove("mirrored");
  if (previewImage.classList.contains("hidden")) {
    standbyOverlay.classList.remove("hidden");
    enableCoachingControls(false);
    setCueState("idle", "Stopped", "Camera stopped. Re-enable camera, upload a photo, or load a sample.");
  }
}

async function startCamera(facingMode = currentFacingMode) {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    setCueState("error", "Unsupported", "Camera API unavailable in this browser. Try Upload Photo or a Sample Scene.");
    return;
  }

  stopCameraTracks();
  clearStaticPreview();
  currentFacingMode = facingMode;

  try {
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: facingMode }, width: { ideal: 1280 } },
        audio: false
      });
    } catch {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 } },
        audio: false
      });
    }

    video.srcObject = stream;
    const trackSettings = stream.getVideoTracks()[0]?.getSettings?.() || {};
    const resolvedFacing = trackSettings.facingMode || facingMode;
    video.classList.toggle("mirrored", resolvedFacing === "user");

    await new Promise((resolve) => {
      if (video.readyState >= 2) return resolve();
      video.onloadedmetadata = () => resolve();
    });
    await video.play().catch(() => {});

    hasCameraConsent = true;
    closeModal(consentModal);
    standbyOverlay.classList.add("hidden");
    enableCoachingControls(true);
    flipCamBtn.disabled = false;
    stopCamBtn.classList.remove("hidden");
    lastAnalyzedGray = null;

    startLuminanceLoop();
    setCueState("idle", "Camera Live", 'Tap "Analyze" or start Auto 5s for live photography coaching.');
  } catch {
    setCueState(
      "error",
      "Camera Blocked",
      "Camera permission denied or unavailable. You can still upload a photo or try a sample scene."
    );
  }
}

function clearStaticPreview() {
  previewImage.classList.add("hidden");
  previewImage.removeAttribute("src");
}

function loadStaticImage(src, suggestedGoal = null) {
  stopAutoCoach();
  stopCameraTracks();
  video.classList.remove("mirrored");
  lastAnalyzedGray = null;

  if (suggestedGoal) {
    updatePreference("goal", suggestedGoal);
  }

  previewImage.onload = () => {
    previewImage.classList.remove("hidden");
    standbyOverlay.classList.add("hidden");
    closeModal(consentModal);
    closeModal(sampleModal);
    enableCoachingControls(true);
    updateLuminanceMeter();
    setCueState("idle", "Scene Loaded", 'Tap "Save Before" or "ANALYZE" to coach this frame.');
  };
  previewImage.onerror = () => {
    setCueState("error", "Load Error", "Could not load selected image.");
  };
  previewImage.src = src;
}

// Frame Capture (maxWidth 720, JPEG 0.75)
function captureFrame() {
  const maxWidth = 720;
  const usingVideo = Boolean(video.srcObject && video.readyState >= 2);
  const srcEl = usingVideo ? video : previewImage;
  const rawW = usingVideo ? video.videoWidth || 640 : previewImage.naturalWidth || 640;
  const rawH = usingVideo ? video.videoHeight || 480 : previewImage.naturalHeight || 480;
  const scale = Math.min(1, maxWidth / rawW);

  canvas.width = Math.max(1, Math.round(rawW * scale));
  canvas.height = Math.max(1, Math.round(rawH * scale));
  const ctx = canvas.getContext("2d");

  ctx.save();
  if (usingVideo && video.classList.contains("mirrored")) {
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(srcEl, 0, 0, canvas.width, canvas.height);
  ctx.restore();

  return canvas.toDataURL("image/jpeg", 0.75);
}

// Downsampled Grayscale Buffer + Luminance / Backlight Meter
function sampleSceneMetrics() {
  if (!hasActiveSource()) return null;
  const w = 48;
  const h = 36;
  diffCanvas.width = w;
  diffCanvas.height = h;
  const ctx = diffCanvas.getContext("2d", { willReadFrequently: true });
  const usingVideo = Boolean(video.srcObject && video.readyState >= 2);
  const srcEl = usingVideo ? video : previewImage;

  ctx.drawImage(srcEl, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);
  const gray = new Float32Array(w * h);

  let sum = 0;
  let centerSum = 0;
  let centerCount = 0;
  let outerSum = 0;
  let outerCount = 0;
  let clipCount = 0;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const luma = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
      gray[y * w + x] = luma;
      sum += luma;
      if (luma > 240) clipCount++;

      const inCenter = x >= w * 0.3 && x <= w * 0.7 && y >= h * 0.25 && y <= h * 0.75;
      if (inCenter) {
        centerSum += luma;
        centerCount++;
      } else {
        outerSum += luma;
        outerCount++;
      }
    }
  }

  const total = w * h;
  return {
    gray,
    mean: sum / total,
    centerMean: centerSum / Math.max(1, centerCount),
    outerMean: outerSum / Math.max(1, outerCount),
    clipRatio: clipCount / total
  };
}

function updateLuminanceMeter() {
  const metrics = sampleSceneMetrics();
  if (!metrics) {
    luminanceHud.classList.add("hidden");
    return null;
  }

  luminanceHud.classList.remove("hidden");
  const pct = Math.max(6, Math.min(100, Math.round((metrics.mean / 255) * 100)));
  lumaFill.style.height = `${pct}%`;

  let label = "Balanced";
  let color = "var(--accent-emerald)";

  if (metrics.outerMean - metrics.centerMean > 42 && metrics.centerMean < 105) {
    label = "Backlit";
    color = "var(--accent-amber)";
  } else if (metrics.mean < 64) {
    label = "Low Light";
    color = "var(--accent-amber)";
  } else if (metrics.mean > 205 || metrics.clipRatio > 0.3) {
    label = "Harsh";
    color = "var(--accent-vermilion)";
  }

  lumaFill.style.backgroundColor = color;
  lumaStatus.textContent = label;
  return metrics.gray;
}

function startLuminanceLoop() {
  stopLuminanceLoop();
  updateLuminanceMeter();
  lumaInterval = setInterval(updateLuminanceMeter, 450);
}

function stopLuminanceLoop() {
  if (lumaInterval) {
    clearInterval(lumaInterval);
    lumaInterval = null;
  }
}

function computeSceneDelta(currGray, prevGray) {
  if (!currGray || !prevGray || currGray.length !== prevGray.length) return 1;
  let diff = 0;
  for (let i = 0; i < currGray.length; i++) {
    diff += Math.abs(currGray[i] - prevGray[i]);
  }
  return diff / currGray.length / 255;
}

// Voice Synthesis
function speakCue(text, forceSpeak = false) {
  if (!voiceEnabled || !("speechSynthesis" in window) || !text) return;
  if (!forceSpeak && text === lastSpokenCue) return;
  lastSpokenCue = text;

  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  utter.rate = 1.04;
  utter.pitch = 1.0;
  window.speechSynthesis.speak(utter);
}

// Safe DOM Rendering for Coaching Output
function renderCoachingOutput(data, manualTrigger = false) {
  const status = data.readiness_status || "adjust_needed";
  const badgeMap = {
    adjust_needed: "Adjust Needed",
    almost_ready: "Almost Ready",
    great_shot: "Great Shot"
  };

  setCueState(status, badgeMap[status] || status.replace("_", " "), data.live_cue || "Ready.", "");

  if (data.skill_tag) {
    skillTagPill.textContent = data.skill_tag;
    skillTagPill.classList.remove("hidden");
  } else {
    skillTagPill.classList.add("hidden");
  }

  // Update 4-pillar strip
  document.querySelectorAll(".pillar-chip").forEach((chip) => {
    const pillar = chip.dataset.pillar;
    chip.classList.remove("is-target", "is-done");
    if (status === "great_shot") {
      chip.classList.add("is-done");
    } else if (data.skill_tag === pillar) {
      chip.classList.add("is-target");
    } else if (sessionState.stats.completedPillars.includes(pillar)) {
      chip.classList.add("is-done");
    }
  });

  // Priority Checklist (safe DOM)
  priorityChecklist.textContent = "";
  if (Array.isArray(data.priority_checklist) && data.priority_checklist.length > 0) {
    for (const step of data.priority_checklist.slice(0, 3)) {
      const li = document.createElement("li");
      li.textContent = String(step);
      priorityChecklist.appendChild(li);
    }
    checklistBox.classList.remove("hidden");
    drawerPeekHint.textContent = `Top fix: ${data.priority_checklist[0]}`;
  } else {
    checklistBox.classList.add("hidden");
    drawerPeekHint.textContent = data.skill_tag ? `Focus: ${data.skill_tag}` : "Tap to inspect full breakdown";
  }

  // Why It Works
  if (data.why_it_works) {
    whyItWorksText.textContent = data.why_it_works;
    whyBox.classList.remove("hidden");
    sessionState.lastWhyItWorks = data.why_it_works;
  } else {
    whyBox.classList.add("hidden");
  }

  // Improvement Note
  if (data.improvement_note) {
    improvementNoteText.textContent = data.improvement_note;
    improvementBox.classList.remove("hidden");
    sessionState.lastImprovementNote = data.improvement_note;
  } else {
    improvementBox.classList.add("hidden");
  }

  // Technical Breakdown (strictly createElement + textContent)
  detailsList.textContent = "";
  const items = [
    ["Composition", data.composition?.observation, data.composition?.action],
    ["Lighting", data.lighting?.condition, data.lighting?.suggestion],
    ["Camera Angle", data.camera_angle?.current_angle, data.camera_angle?.recommended_adjustment],
    ["Pose", data.pose_guidance, ""]
  ];

  for (const [label, observation, action] of items) {
    if (observation || action) {
      const li = document.createElement("li");
      const strong = document.createElement("strong");
      strong.textContent = `${label}: `;
      const span = document.createElement("span");
      span.textContent = action ? `${observation} — ${action}` : String(observation);
      li.appendChild(strong);
      li.appendChild(span);
      detailsList.appendChild(li);
    }
  }

  // Persist stats & text insights in localStorage
  sessionState.stats.analyzedCount += 1;
  if (status === "great_shot") {
    sessionState.stats.greatShotCount += 1;
  }
  if (data.skill_tag && Object.prototype.hasOwnProperty.call(sessionState.stats.skillCounts, data.skill_tag)) {
    sessionState.stats.skillCounts[data.skill_tag] += 1;
    if (status === "great_shot" && !sessionState.stats.completedPillars.includes(data.skill_tag)) {
      sessionState.stats.completedPillars.push(data.skill_tag);
    }
  }

  sessionState.insights.unshift({
    timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    goal: sessionState.goal,
    skill_tag: data.skill_tag || "Composition",
    live_cue: data.live_cue || "",
    readiness_status: status
  });
  sessionState.insights = sessionState.insights.slice(0, 15);
  saveSessionState();
  renderProfileStats();

  speakCue(data.live_cue, manualTrigger);
}

// Main Analysis Request (AbortController + 10s timeout + 429 pause + pixel-diff gating)
async function runAnalysis({ force = false } = {}) {
  if (isRequesting || !hasActiveSource()) return;

  const currGray = updateLuminanceMeter();
  if (!force && autoInterval && lastAnalyzedGray && currGray) {
    const delta = computeSceneDelta(currGray, lastAnalyzedGray);
    if (delta < 0.022) {
      gateStatus.textContent = "Scene unchanged · Quota saved";
      return;
    }
  }

  isRequesting = true;
  analyzeBtn.disabled = true;
  analyzeBtnLabel.textContent = "...";
  setCueState("analyzing", "Analyzing", "Evaluating framing, lighting, angle, and pose...", "");

  const abortCtrl = new AbortController();
  const timeoutId = setTimeout(() => abortCtrl.abort(), 10000);

  try {
    const imageBase64 = captureFrame();
    const res = await fetch("/api/coach", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        imageBase64,
        beforeImageBase64: sessionState.beforeImageBase64,
        goal: sessionState.goal,
        level: sessionState.level,
        style: sessionState.style
      }),
      signal: abortCtrl.signal
    });

    if (!res.ok) {
      if (res.status === 429) {
        stopAutoCoach();
        setCueState(
          "error",
          "429 Paused",
          "Rate limit paused—please wait a moment before trying again.",
          "Auto-Coach paused"
        );
        return;
      }
      let errMsg = `Analysis failed (${res.status})`;
      try {
        const errJson = await res.json();
        if (errJson?.error) errMsg = errJson.error;
      } catch {
        // Fallback to HTTP status message
      }
      throw new Error(errMsg);
    }

    const data = await res.json();
    lastAnalyzedGray = currGray;

    if (sessionState.beforeImageBase64) {
      sessionState.afterImageBase64 = imageBase64;
      updateCompareUI();
    }

    renderCoachingOutput(data, force);
  } catch (err) {
    const msg =
      err?.name === "AbortError"
        ? "Request timed out after 10s. Please try again."
        : err?.message || "Failed to analyze frame.";
    setCueState("error", "Error", msg);
  } finally {
    clearTimeout(timeoutId);
    isRequesting = false;
    analyzeBtnLabel.textContent = "ANALYZE";
    analyzeBtn.disabled = !hasActiveSource();
  }
}

// 3-Second Countdown Trigger
function cancelCountdown() {
  if (countdownTimer) {
    clearInterval(countdownTimer);
    countdownTimer = null;
  }
  countdownOverlay.classList.add("hidden");
}

function triggerCaptureWithOptionalTimer() {
  if (!hasActiveSource() || isRequesting) return;

  if (!timerEnabled) {
    shutterFlash.classList.remove("flash");
    void shutterFlash.offsetWidth;
    shutterFlash.classList.add("flash");
    runAnalysis({ force: true });
    return;
  }

  if (countdownTimer) {
    cancelCountdown();
    return;
  }

  let remaining = 3;
  countdownNumber.textContent = String(remaining);
  countdownOverlay.classList.remove("hidden");

  countdownTimer = setInterval(() => {
    remaining -= 1;
    if (remaining > 0) {
      countdownNumber.textContent = String(remaining);
    } else {
      cancelCountdown();
      shutterFlash.classList.remove("flash");
      void shutterFlash.offsetWidth;
      shutterFlash.classList.add("flash");
      runAnalysis({ force: true });
    }
  }, 1000);
}

// Auto-Coach (5s interval with pixel-difference gating)
function stopAutoCoach() {
  if (autoInterval) {
    clearInterval(autoInterval);
    autoInterval = null;
  }
  liveToggleBtn.setAttribute("aria-pressed", "false");
  liveToggleLabel.textContent = "Auto 5s";
}

function toggleAutoCoach() {
  if (autoInterval) {
    stopAutoCoach();
    gateStatus.textContent = "";
    return;
  }
  if (!hasActiveSource()) return;

  liveToggleBtn.setAttribute("aria-pressed", "true");
  liveToggleLabel.textContent = "Stop Auto";
  runAnalysis({ force: true });
  autoInterval = setInterval(() => runAnalysis({ force: false }), 5000);
}

// Aspect Ratio Framing Mask Sizing
function updateAspectMaskLayout() {
  const ratio = ASPECT_MODES[aspectIndex];
  aspectMask.dataset.ratio = ratio;
  ratioReadout.textContent = ratio.toUpperCase();
  aspectBtnVal.textContent = ratio === "full" ? "Full" : ratio;

  const rect = viewfinderMedia.getBoundingClientRect();
  if (!rect.width || !rect.height) return;

  if (ratio === "full") {
    maskFrame.style.width = "100%";
    maskFrame.style.height = "100%";
    return;
  }

  const [rw, rh] = ratio.split(":").map(Number);
  const targetRatio = rw / rh;
  const stageRatio = rect.width / rect.height;

  if (stageRatio > targetRatio) {
    maskFrame.style.height = `${Math.floor(rect.height)}px`;
    maskFrame.style.width = `${Math.floor(rect.height * targetRatio)}px`;
  } else {
    maskFrame.style.width = `${Math.floor(rect.width)}px`;
    maskFrame.style.height = `${Math.floor(rect.width / targetRatio)}px`;
  }
}

new ResizeObserver(updateAspectMaskLayout).observe(viewfinderMedia);

// Pose Templates Loader & SVG Skeleton Renderer
async function loadPoseTemplates() {
  try {
    const res = await fetch("/poses.json");
    if (!res.ok) return;
    const data = await res.json();
    if (Array.isArray(data) && data.length > 0) {
      poseTemplates = data;
      renderPoseOverlay();
    }
  } catch {
    // Offline or unavailable
  }
}

function renderPoseOverlay() {
  if (!poseTemplates.length) return;
  const pose = poseTemplates[activePoseIdx % poseTemplates.length];
  poseLabel.textContent = pose.name || pose.id;
  poseSvg.textContent = "";

  const ns = "http://www.w3.org/2000/svg";
  const kp = pose.keypoints || [];
  if (kp.length < 13) return;

  // Draw head halo from nose (0) and shoulder width (5-6)
  const nose = kp[0];
  const ls = kp[5];
  const rs = kp[6];
  const shoulderSpan = Math.hypot((rs[0] - ls[0]) * 100, (rs[1] - ls[1]) * 100);
  const headR = Math.max(5, Math.min(11, shoulderSpan * 0.33));

  const headCircle = document.createElementNS(ns, "circle");
  headCircle.setAttribute("cx", String(nose[0] * 100));
  headCircle.setAttribute("cy", String(nose[1] * 100));
  headCircle.setAttribute("r", headR.toFixed(1));
  headCircle.setAttribute("fill", "rgba(245, 166, 35, 0.08)");
  headCircle.setAttribute("stroke", "#F5A623");
  headCircle.setAttribute("stroke-width", "1.1");
  headCircle.setAttribute("stroke-dasharray", "2 1.5");
  poseSvg.appendChild(headCircle);

  // Draw skeleton edges
  for (const [a, b] of COCO_EDGES) {
    if (!kp[a] || !kp[b]) continue;
    const line = document.createElementNS(ns, "line");
    line.setAttribute("x1", (kp[a][0] * 100).toFixed(1));
    line.setAttribute("y1", (kp[a][1] * 100).toFixed(1));
    line.setAttribute("x2", (kp[b][0] * 100).toFixed(1));
    line.setAttribute("y2", (kp[b][1] * 100).toFixed(1));
    line.setAttribute("stroke", "rgba(244, 242, 237, 0.85)");
    line.setAttribute("stroke-width", "1.35");
    line.setAttribute("stroke-linecap", "round");
    line.setAttribute("stroke-dasharray", "2.4 1.6");
    poseSvg.appendChild(line);
  }

  // Draw major joints
  for (let i = 5; i < kp.length; i++) {
    const joint = document.createElementNS(ns, "circle");
    joint.setAttribute("cx", (kp[i][0] * 100).toFixed(1));
    joint.setAttribute("cy", (kp[i][1] * 100).toFixed(1));
    joint.setAttribute("r", "1.6");
    joint.setAttribute("fill", "#F5A623");
    poseSvg.appendChild(joint);
  }
}

// Horizon Level (DeviceOrientationEvent)
function handleDeviceOrientation(event) {
  if (!horizonEnabled) return;
  const isLandscape = window.innerWidth > window.innerHeight;
  const rawAngle = isLandscape ? event.beta : event.gamma;
  if (typeof rawAngle !== "number" || Number.isNaN(rawAngle)) return;

  horizonHasEvent = true;
  const clamped = Math.max(-45, Math.min(45, rawAngle));
  horizonBar.style.transform = `rotate(${(-clamped).toFixed(1)}deg)`;
  horizonDeg.textContent = `${clamped >= 0 ? "+" : ""}${clamped.toFixed(1)}°`;
  horizonOverlay.classList.toggle("is-level", Math.abs(clamped) <= 1.5);
}

async function toggleHorizonLevel() {
  horizonEnabled = !horizonEnabled;
  horizonBtn.setAttribute("aria-pressed", String(horizonEnabled));

  if (!horizonEnabled) {
    horizonOverlay.classList.add("hidden");
    window.removeEventListener("deviceorientation", handleDeviceOrientation);
    return;
  }

  if (
    typeof DeviceOrientationEvent !== "undefined" &&
    typeof DeviceOrientationEvent.requestPermission === "function"
  ) {
    try {
      const permission = await DeviceOrientationEvent.requestPermission();
      if (permission !== "granted") {
        horizonEnabled = false;
        horizonBtn.setAttribute("aria-pressed", "false");
        setCueState("error", "Sensor Denied", "Motion orientation permission was denied.");
        return;
      }
    } catch {
      // Continue and let fallback handle desktop
    }
  }

  horizonHasEvent = false;
  horizonOverlay.classList.remove("hidden");
  horizonOverlay.classList.add("is-level");
  horizonBar.style.transform = "rotate(0deg)";
  horizonDeg.textContent = "0.0°";
  window.addEventListener("deviceorientation", handleDeviceOrientation);

  setTimeout(() => {
    if (horizonEnabled && !horizonHasEvent) {
      horizonDeg.textContent = "0.0° (No gyro)";
    }
  }, 900);
}

// Before / After Comparison & Export Card
function updateCompareUI() {
  if (sessionState.beforeImageBase64) {
    beforeThumb.src = sessionState.beforeImageBase64;
    beforeThumb.classList.remove("hidden");
    saveBeforeBtn.classList.add("has-before");
    saveBeforeText.textContent = "Before ✓";
  } else {
    beforeThumb.classList.add("hidden");
    beforeThumb.removeAttribute("src");
    saveBeforeBtn.classList.remove("has-before");
    saveBeforeText.textContent = "Save Before";
  }

  const readyToCompare = Boolean(sessionState.beforeImageBase64 && sessionState.afterImageBase64);
  compareBadgeDot.classList.toggle("hidden", !readyToCompare);
  compareEmptyState.classList.toggle("hidden", readyToCompare);
  compareStageWrap.classList.toggle("hidden", !readyToCompare);

  if (readyToCompare) {
    compareBeforeImg.src = sessionState.beforeImageBase64;
    compareAfterImg.src = sessionState.afterImageBase64;
    if (sessionState.lastImprovementNote) {
      compareImprovementNote.textContent = sessionState.lastImprovementNote;
      compareImprovementNote.classList.remove("hidden");
    } else {
      compareImprovementNote.classList.add("hidden");
    }
  }
}

function setCompareSplit(percent) {
  const clamped = Math.max(0, Math.min(100, Number(percent)));
  compareBeforeClip.style.clipPath = `inset(0 ${100 - clamped}% 0 0)`;
  compareDivider.style.left = `${clamped}%`;
  compareRange.value = String(clamped);
}

function drawWrappedCanvasText(ctx, text, x, y, maxWidth, lineHeight, maxLines) {
  const words = String(text || "").split(/\s+/);
  let line = "";
  let lineNum = 0;

  for (let i = 0; i < words.length; i++) {
    const testLine = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(testLine).width > maxWidth && line) {
      ctx.fillText(line, x, y + lineNum * lineHeight);
      line = words[i];
      lineNum += 1;
      if (lineNum >= maxLines - 1) {
        const rest = [line, ...words.slice(i + 1)].join(" ");
        ctx.fillText(rest.slice(0, 96) + (rest.length > 96 ? "…" : ""), x, y + lineNum * lineHeight);
        return;
      }
    } else {
      line = testLine;
    }
  }
  if (line) {
    ctx.fillText(line, x, y + lineNum * lineHeight);
  }
}

function loadImgElement(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

async function downloadComparisonCard() {
  if (!sessionState.beforeImageBase64 || !sessionState.afterImageBase64) return;

  try {
    const [beforeImg, afterImg] = await Promise.all([
      loadImgElement(sessionState.beforeImageBase64),
      loadImgElement(sessionState.afterImageBase64)
    ]);

    const W = 1440;
    const H = 920;
    exportCanvas.width = W;
    exportCanvas.height = H;
    const ctx = exportCanvas.getContext("2d");

    // Background
    ctx.fillStyle = "#0B0C0E";
    ctx.fillRect(0, 0, W, H);

    // Header
    ctx.fillStyle = "#F4F2ED";
    ctx.font = "700 34px sans-serif";
    ctx.fillText("PhotoCoach — Before & After Coaching Card", 56, 68);

    ctx.fillStyle = "#F5A623";
    ctx.font = "600 20px monospace";
    ctx.fillText(`${sessionState.goal.toUpperCase()}  ·  ${sessionState.style.toUpperCase()}  ·  0 IMAGES STORED`, 56, 104);

    // Frame slots
    const slotW = 636;
    const slotH = 540;
    const topY = 140;
    const leftX = 56;
    const rightX = 748;

    const drawContain = (img, x, y, w, h, borderColor, label) => {
      ctx.fillStyle = "#14161A";
      ctx.fillRect(x, y, w, h);

      const scale = Math.min(w / img.width, h / img.height);
      const dw = img.width * scale;
      const dh = img.height * scale;
      const dx = x + (w - dw) / 2;
      const dy = y + (h - dh) / 2;
      ctx.drawImage(img, dx, dy, dw, dh);

      ctx.strokeStyle = borderColor;
      ctx.lineWidth = 3;
      ctx.strokeRect(x, y, w, h);

      ctx.fillStyle = "rgba(11, 12, 14, 0.85)";
      ctx.fillRect(x + 16, y + 16, 120, 36);
      ctx.fillStyle = borderColor;
      ctx.font = "700 18px monospace";
      ctx.fillText(label, x + 32, y + 40);
    };

    drawContain(beforeImg, leftX, topY, slotW, slotH, "#F5A623", "BEFORE");
    drawContain(afterImg, rightX, topY, slotW, slotH, "#22C55E", "AFTER");

    // Footer Notes
    ctx.fillStyle = "#14161A";
    ctx.fillRect(56, 712, W - 112, 156);
    ctx.strokeStyle = "rgba(244, 242, 237, 0.16)";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(56, 712, W - 112, 156);

    const summaryNote =
      sessionState.lastImprovementNote ||
      sessionState.lastWhyItWorks ||
      "Practiced composition, lighting, and angle adjustments with PhotoCoach.";

    ctx.fillStyle = "#22C55E";
    ctx.font = "700 18px monospace";
    ctx.fillText("COACHING TAKEAWAY", 84, 750);

    ctx.fillStyle = "#F4F2ED";
    ctx.font = "500 24px sans-serif";
    drawWrappedCanvasText(ctx, summaryNote, 84, 792, W - 168, 34, 2);

    const link = document.createElement("a");
    link.download = `photocoach-before-after-${Date.now()}.png`;
    link.href = exportCanvas.toDataURL("image/png");
    link.click();
  } catch {
    setCueState("error", "Export Failed", "Unable to generate Before/After comparison card.");
  }
}

// Profile Stats & Local History Renderer (Safe DOM)
function renderProfileStats() {
  statAnalyzed.textContent = String(sessionState.stats.analyzedCount);
  statGreat.textContent = String(sessionState.stats.greatShotCount);

  let topSkill = "—";
  let topCount = 0;
  for (const [skill, count] of Object.entries(sessionState.stats.skillCounts)) {
    if (count > topCount) {
      topCount = count;
      topSkill = skill;
    }
  }
  statTopSkill.textContent = topSkill;

  historyList.textContent = "";
  if (!sessionState.insights.length) {
    const li = document.createElement("li");
    li.className = "details-placeholder";
    li.textContent = "No local insights recorded yet.";
    historyList.appendChild(li);
    return;
  }

  for (const item of sessionState.insights) {
    const li = document.createElement("li");
    const meta = document.createElement("strong");
    meta.textContent = `[${item.timestamp} · ${item.skill_tag}] `;
    const cue = document.createElement("span");
    cue.textContent = item.live_cue;
    li.appendChild(meta);
    li.appendChild(cue);
    historyList.appendChild(li);
  }
}

function clearLocalHistory() {
  localStorage.removeItem(STORAGE_KEY);
  sessionState = defaultSessionState();
  syncPreferenceControls();
  updateCompareUI();
  renderProfileStats();

  detailsList.textContent = "";
  const li = document.createElement("li");
  li.className = "details-placeholder";
  li.textContent = "Local history cleared. Run an analysis to inspect framing, lighting, angle, and pose cues.";
  detailsList.appendChild(li);

  checklistBox.classList.add("hidden");
  whyBox.classList.add("hidden");
  improvementBox.classList.add("hidden");
  skillTagPill.classList.add("hidden");
  document.querySelectorAll(".pillar-chip").forEach((c) => c.classList.remove("is-target", "is-done"));
  drawerPeekHint.textContent = "Tap to expand checklist & principles";
  setCueState("idle", "Cleared", "Local session history cleared.");
}

// Event Wiring
startCamBtn.addEventListener("click", () => startCamera(currentFacingMode));
standbyEnableCamBtn.addEventListener("click", () => {
  if (hasCameraConsent) {
    startCamera(currentFacingMode);
  } else {
    openModal(consentModal);
  }
});

consentSampleBtn.addEventListener("click", () => {
  closeModal(consentModal);
  openModal(sampleModal);
});

consentDismissBtn.addEventListener("click", () => closeModal(consentModal));

quickSampleBtn.addEventListener("click", () => openModal(sampleModal));

document.querySelectorAll("[data-sample]").forEach((btn) => {
  btn.addEventListener("click", () => {
    loadStaticImage(btn.dataset.sample, btn.dataset.goal || null);
  });
});

photoUploadInput.addEventListener("change", (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    if (typeof reader.result === "string") {
      loadStaticImage(reader.result);
    }
  };
  reader.readAsDataURL(file);
  e.target.value = "";
});

// Preference synchronization
goalSelect.addEventListener("change", () => updatePreference("goal", goalSelect.value));
levelSelect.addEventListener("change", () => updatePreference("level", levelSelect.value));
styleSelect.addEventListener("change", () => updatePreference("style", styleSelect.value));
profileGoalSelect.addEventListener("change", () => updatePreference("goal", profileGoalSelect.value));
profileLevelSelect.addEventListener("change", () => updatePreference("level", profileLevelSelect.value));
profileStyleSelect.addEventListener("change", () => updatePreference("style", profileStyleSelect.value));

// Viewfinder Overlay Controls
aspectBtn.addEventListener("click", () => {
  aspectIndex = (aspectIndex + 1) % ASPECT_MODES.length;
  updateAspectMaskLayout();
});

thirdsBtn.addEventListener("click", () => {
  const active = thirdsOverlay.classList.toggle("hidden") === false;
  thirdsBtn.setAttribute("aria-pressed", String(active));
});

crosshairBtn.addEventListener("click", () => {
  const active = crosshairOverlay.classList.toggle("hidden") === false;
  crosshairBtn.setAttribute("aria-pressed", String(active));
});

horizonBtn.addEventListener("click", toggleHorizonLevel);

poseBtn.addEventListener("click", () => {
  poseEnabled = !poseEnabled;
  poseBtn.setAttribute("aria-pressed", String(poseEnabled));
  poseOverlay.classList.toggle("hidden", !poseEnabled);
  if (poseEnabled) renderPoseOverlay();
});

prevPoseBtn.addEventListener("click", () => {
  if (!poseTemplates.length) return;
  activePoseIdx = (activePoseIdx - 1 + poseTemplates.length) % poseTemplates.length;
  renderPoseOverlay();
});

nextPoseBtn.addEventListener("click", () => {
  if (!poseTemplates.length) return;
  activePoseIdx = (activePoseIdx + 1) % poseTemplates.length;
  renderPoseOverlay();
});

timerBtn.addEventListener("click", () => {
  timerEnabled = !timerEnabled;
  timerBtn.setAttribute("aria-pressed", String(timerEnabled));
  if (!timerEnabled) cancelCountdown();
});

voiceBtn.addEventListener("click", () => {
  voiceEnabled = !voiceEnabled;
  voiceBtn.setAttribute("aria-pressed", String(voiceEnabled));
  if (!voiceEnabled && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  } else if (voiceEnabled && liveCue.textContent) {
    speakCue(liveCue.textContent, true);
  }
});

flipCamBtn.addEventListener("click", () => {
  const nextFacing = currentFacingMode === "environment" ? "user" : "environment";
  startCamera(nextFacing);
});

stopCamBtn.addEventListener("click", stopCameraSession);

// Primary Coaching Actions
saveBeforeBtn.addEventListener("click", () => {
  if (!hasActiveSource()) return;
  sessionState.beforeImageBase64 = captureFrame();
  if (!sessionState.afterImageBase64) {
    sessionState.afterImageBase64 = sessionState.beforeImageBase64;
  }
  saveSessionState();
  updateCompareUI();
  setCueState("idle", "Before Saved", "Reference 'Before' shot saved. Adjust your shot, then tap ANALYZE.");
});

analyzeBtn.addEventListener("click", triggerCaptureWithOptionalTimer);
liveToggleBtn.addEventListener("click", toggleAutoCoach);

// Collapsible Coaching Drawer
drawerToggleBtn.addEventListener("click", () => {
  const expanded = coachingDrawer.dataset.expanded === "true";
  const next = !expanded;
  coachingDrawer.dataset.expanded = String(next);
  drawerToggleBtn.setAttribute("aria-expanded", String(next));
});

// Modals & History
openCompareBtn.addEventListener("click", () => {
  updateCompareUI();
  openModal(compareModal);
});

compareRange.addEventListener("input", (e) => setCompareSplit(e.target.value));

captureAfterBtn.addEventListener("click", () => {
  if (!hasActiveSource()) return;
  sessionState.afterImageBase64 = captureFrame();
  saveSessionState();
  updateCompareUI();
});

downloadCardBtn.addEventListener("click", downloadComparisonCard);

openProfileBtn.addEventListener("click", () => {
  renderProfileStats();
  openModal(profileModal);
});

openEthicsBtn.addEventListener("click", () => openModal(ethicsModal));
statelessBadge.addEventListener("click", () => openModal(ethicsModal));

clearHistoryBtn.addEventListener("click", clearLocalHistory);
ethicsClearBtn.addEventListener("click", () => {
  clearLocalHistory();
  closeModal(ethicsModal);
});

// Hardware teardown on tab hide/close
window.addEventListener("pagehide", stopCameraTracks);

// Init
(function init() {
  const params = new URLSearchParams(window.location.search);
  const urlGoal = params.get("goal");
  if (urlGoal && [...goalSelect.options].some((o) => o.value === urlGoal)) {
    sessionState.goal = urlGoal;
  }

  syncPreferenceControls();
  updateAspectMaskLayout();
  updateCompareUI();
  renderProfileStats();
  setCompareSplit(50);
  loadPoseTemplates();

  if (params.get("view") === "compare") {
    closeModal(consentModal);
    openModal(compareModal);
  }

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    });
  }
})();
