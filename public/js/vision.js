/**
 * @module public/js/vision
 * Frame capture, luminance/backlight analysis, and pixel-difference scene gating.
 */

/**
 * Captures the current video or preview image frame as a max-720px JPEG data URL.
 * @param {{ video: HTMLVideoElement, previewImage: HTMLImageElement, canvas: HTMLCanvasElement }} els
 * @returns {string}
 */
export function captureFrame({ video, previewImage, canvas }) {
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

/**
 * Computes grayscale luma buffer and center vs. outer exposure statistics from RGBA pixel bytes.
 * @param {Uint8ClampedArray | number[]} data
 * @param {number} width
 * @param {number} height
 * @returns {{ gray: Float32Array, mean: number, centerMean: number, outerMean: number, clipRatio: number }}
 */
export function analyzeLumaBuffer(data, width, height) {
  const gray = new Float32Array(width * height);
  let sum = 0;
  let centerSum = 0;
  let centerCount = 0;
  let outerSum = 0;
  let outerCount = 0;
  let clipCount = 0;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const luma = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
      gray[y * width + x] = luma;
      sum += luma;
      if (luma > 240) clipCount++;

      const inCenter = x >= width * 0.3 && x <= width * 0.7 && y >= height * 0.25 && y <= height * 0.75;
      if (inCenter) {
        centerSum += luma;
        centerCount++;
      } else {
        outerSum += luma;
        outerCount++;
      }
    }
  }

  const total = Math.max(1, width * height);
  return {
    gray,
    mean: sum / total,
    centerMean: centerSum / Math.max(1, centerCount),
    outerMean: outerSum / Math.max(1, outerCount),
    clipRatio: clipCount / total,
  };
}

/**
 * Classifies luminance metrics into a readable status label, accent color, and meter percentage.
 * @param {{ mean: number, centerMean: number, outerMean: number, clipRatio: number }} metrics
 * @returns {{ label: string, color: string, pct: number }}
 */
export function classifyLuminance(metrics) {
  const pct = Math.max(6, Math.min(100, Math.round((metrics.mean / 255) * 100)));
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

  return { label, color, pct };
}

/**
 * Samples the active camera or image preview onto a 48x36 offscreen buffer and analyzes luminance.
 * @param {{ video: HTMLVideoElement, previewImage: HTMLImageElement, diffCanvas: HTMLCanvasElement, hasActiveSource: () => boolean }} ctxEls
 */
export function sampleSceneMetrics({ video, previewImage, diffCanvas, hasActiveSource }) {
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
  return analyzeLumaBuffer(data, w, h);
}

/**
 * Computes normalized mean absolute difference [0..1] between two equal-length grayscale buffers.
 * @param {Float32Array | number[] | null} currGray
 * @param {Float32Array | number[] | null} prevGray
 * @returns {number}
 */
export function computeSceneDelta(currGray, prevGray) {
  if (!currGray || !prevGray || currGray.length !== prevGray.length || currGray.length === 0) return 1;
  let diff = 0;
  for (let i = 0; i < currGray.length; i++) {
    diff += Math.abs(currGray[i] - prevGray[i]);
  }
  return diff / currGray.length / 255;
}
