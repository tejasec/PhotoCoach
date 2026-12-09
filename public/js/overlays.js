/**
 * @module public/js/overlays
 * Aspect ratio framing mask, COCO-17 SVG pose skeleton renderer, and horizon tilt calculations.
 */

export const ASPECT_MODES = ["full", "4:3", "16:9", "1:1"];

export const COCO_EDGES = [
  [5, 6], [5, 7], [7, 9], [6, 8], [8, 10], [5, 11],
  [6, 12], [11, 12], [11, 13], [13, 15], [12, 14], [14, 16],
];

/**
 * Computes pixel dimensions for an aspect mask box within a viewfinder stage.
 * @param {number} stageWidth
 * @param {number} stageHeight
 * @param {string} ratio
 * @returns {{ width: string, height: string }}
 */
export function computeAspectBox(stageWidth, stageHeight, ratio) {
  if (ratio === "full" || !stageWidth || !stageHeight) {
    return { width: "100%", height: "100%" };
  }
  const [rw, rh] = ratio.split(":").map(Number);
  if (!rw || !rh) return { width: "100%", height: "100%" };
  const targetRatio = rw / rh;
  const stageRatio = stageWidth / stageHeight;

  if (stageRatio > targetRatio) {
    return {
      height: `${Math.floor(stageHeight)}px`,
      width: `${Math.floor(stageHeight * targetRatio)}px`,
    };
  }
  return {
    width: `${Math.floor(stageWidth)}px`,
    height: `${Math.floor(stageWidth / targetRatio)}px`,
  };
}

/**
 * Renders a normalized COCO-17 pose skeleton template into the SVG overlay.
 * @param {SVGSVGElement} poseSvg
 * @param {HTMLElement} poseLabel
 * @param {{ id?: string, name?: string, keypoints?: number[][] }} pose
 */
export function renderPoseSkeleton(poseSvg, poseLabel, pose) {
  if (!pose) return;
  poseLabel.textContent = pose.name || pose.id || "Pose";
  poseSvg.textContent = "";

  const ns = "http://www.w3.org/2000/svg";
  const kp = pose.keypoints || [];
  if (kp.length < 13) return;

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

  for (let i = 5; i < kp.length; i++) {
    const joint = document.createElementNS(ns, "circle");
    joint.setAttribute("cx", (kp[i][0] * 100).toFixed(1));
    joint.setAttribute("cy", (kp[i][1] * 100).toFixed(1));
    joint.setAttribute("r", "1.6");
    joint.setAttribute("fill", "#F5A623");
    poseSvg.appendChild(joint);
  }
}

/**
 * Clamps device orientation tilt angle to [-45, 45] degrees.
 * @param {{ beta?: number | null, gamma?: number | null }} event
 * @param {boolean} isLandscape
 * @returns {number | null}
 */
export function computeTiltAngle(event, isLandscape) {
  const rawAngle = isLandscape ? event?.beta : event?.gamma;
  if (typeof rawAngle !== "number" || Number.isNaN(rawAngle)) return null;
  return Math.max(-45, Math.min(45, rawAngle));
}

/**
 * Creates a controller managing aspect masks, pose navigation, and horizon tilt events.
 * @param {object} els
 * @param {(status: string, badge: string, msg: string) => void} setCueState
 */
export function createOverlayController(els, setCueState) {
  let aspectIndex = 0;
  let horizonEnabled = false;
  let horizonHasEvent = false;
  let poseEnabled = false;
  let poseTemplates = [];
  let activePoseIdx = 0;

  function updateAspect() {
    const ratio = ASPECT_MODES[aspectIndex];
    els.aspectMask.dataset.ratio = ratio;
    els.ratioReadout.textContent = ratio.toUpperCase();
    els.aspectBtnVal.textContent = ratio === "full" ? "Full" : ratio;
    const rect = els.viewfinderMedia.getBoundingClientRect();
    const box = computeAspectBox(rect.width, rect.height, ratio);
    els.maskFrame.style.width = box.width;
    els.maskFrame.style.height = box.height;
  }

  function onOrientation(event) {
    if (!horizonEnabled) return;
    const clamped = computeTiltAngle(event, window.innerWidth > window.innerHeight);
    if (clamped === null) return;
    horizonHasEvent = true;
    els.horizonBar.style.transform = `rotate(${(-clamped).toFixed(1)}deg)`;
    els.horizonDeg.textContent = `${clamped >= 0 ? "+" : ""}${clamped.toFixed(1)}°`;
    els.horizonOverlay.classList.toggle("is-level", Math.abs(clamped) <= 1.5);
  }

  async function toggleHorizon() {
    horizonEnabled = !horizonEnabled;
    els.horizonBtn.setAttribute("aria-pressed", String(horizonEnabled));
    if (!horizonEnabled) {
      els.horizonOverlay.classList.add("hidden");
      return window.removeEventListener("deviceorientation", onOrientation);
    }
    if (typeof DeviceOrientationEvent?.requestPermission === "function") {
      try {
        if ((await DeviceOrientationEvent.requestPermission()) !== "granted") {
          horizonEnabled = false;
          els.horizonBtn.setAttribute("aria-pressed", "false");
          return setCueState("error", "Sensor Denied", "Motion orientation permission was denied.");
        }
      } catch { /* Desktop fallback */ }
    }
    horizonHasEvent = false;
    els.horizonOverlay.classList.remove("hidden");
    els.horizonOverlay.classList.add("is-level");
    els.horizonBar.style.transform = "rotate(0deg)";
    els.horizonDeg.textContent = "0.0°";
    window.addEventListener("deviceorientation", onOrientation);
    setTimeout(() => horizonEnabled && !horizonHasEvent && (els.horizonDeg.textContent = "0.0° (No gyro)"), 900);
  }

  return {
    updateAspect,
    cycleAspect: () => { aspectIndex = (aspectIndex + 1) % ASPECT_MODES.length; updateAspect(); },
    toggleHorizon,
    togglePose: () => {
      poseEnabled = !poseEnabled;
      els.poseBtn.setAttribute("aria-pressed", String(poseEnabled));
      els.poseOverlay.classList.toggle("hidden", !poseEnabled);
      if (poseEnabled && poseTemplates.length) renderPoseSkeleton(els.poseSvg, els.poseLabel, poseTemplates[activePoseIdx]);
    },
    stepPose: (delta) => {
      if (!poseTemplates.length) return;
      activePoseIdx = (activePoseIdx + delta + poseTemplates.length) % poseTemplates.length;
      renderPoseSkeleton(els.poseSvg, els.poseLabel, poseTemplates[activePoseIdx]);
    },
    setPoses: (data) => {
      if (Array.isArray(data) && data.length) {
        poseTemplates = data;
        renderPoseSkeleton(els.poseSvg, els.poseLabel, poseTemplates[0]);
      }
    },
  };
}
