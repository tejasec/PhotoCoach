/**
 * @module public/js/camera
 * Camera stream lifecycle, static image loading, and coaching control toggling.
 */

/**
 * Checks whether a live camera stream or loaded static image is active.
 * @param {object} els
 * @returns {boolean}
 */
export function hasActiveSource(els) {
  const hasStream = Boolean(els.video.srcObject && els.video.readyState >= 2);
  const hasStatic = Boolean(
    !els.previewImage.classList.contains("hidden") &&
      els.previewImage.complete &&
      els.previewImage.naturalWidth > 0
  );
  return hasStream || hasStatic;
}

/**
 * Enables or disables the primary shutter, Save Before, and Auto-Coach controls.
 * @param {object} els
 * @param {boolean} enabled
 */
export function enableCoachingControls(els, enabled) {
  els.analyzeBtn.disabled = !enabled;
  els.saveBeforeBtn.disabled = !enabled;
  els.liveToggleBtn.disabled = !enabled;
}

/**
 * Stops active media stream tracks and resets camera-specific buttons.
 * @param {object} els
 */
export function stopCameraTracks(els) {
  const stream = els.video.srcObject;
  if (stream) {
    stream.getTracks().forEach((track) => track.stop());
    els.video.srcObject = null;
  }
  els.flipCamBtn.disabled = true;
  els.stopCamBtn.classList.add("hidden");
}

/**
 * Starts the requested camera facing mode and attaches it to the viewfinder video element.
 * @param {object} els
 * @param {string} facingMode
 * @param {object} hooks
 * @returns {Promise<boolean>}
 */
export async function startCameraStream(els, facingMode, hooks) {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    hooks.setCueState("error", "Unsupported", "Camera API unavailable in this browser. Try Upload Photo or a Sample Scene.");
    return false;
  }

  stopCameraTracks(els);
  els.previewImage.classList.add("hidden");
  els.previewImage.removeAttribute("src");

  try {
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: facingMode }, width: { ideal: 1280 } },
        audio: false,
      });
    } catch {
      stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 } }, audio: false });
    }

    els.video.srcObject = stream;
    const resolvedFacing = stream.getVideoTracks()[0]?.getSettings?.()?.facingMode || facingMode;
    els.video.classList.toggle("mirrored", resolvedFacing === "user");

    await new Promise((resolve) => {
      if (els.video.readyState >= 2) return resolve();
      els.video.onloadedmetadata = () => resolve();
    });
    await els.video.play().catch(() => {});

    hooks.onStreamReady();
    return true;
  } catch {
    hooks.setCueState(
      "error",
      "Camera Blocked",
      "Camera permission denied or unavailable. You can still upload a photo or try a sample scene."
    );
    return false;
  }
}

/**
 * Loads a sample or uploaded image into the viewfinder preview.
 * @param {object} els
 * @param {string} src
 * @param {Function} onLoaded
 * @param {Function} onError
 */
export function loadPreviewImage(els, src, onLoaded, onError) {
  stopCameraTracks(els);
  els.video.classList.remove("mirrored");
  els.previewImage.onload = onLoaded;
  els.previewImage.onerror = onError;
  els.previewImage.src = src;
}
