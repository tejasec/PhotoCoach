/**
 * @module public/js/compare
 * Before/After slider synchronization and PNG comparison card export.
 */

/**
 * Updates Before/After thumbnail badges and modal comparison visibility.
 * @param {object} els
 * @param {object} sessionState
 */
export function updateCompareUI(els, sessionState) {
  if (sessionState.beforeImageBase64) {
    els.beforeThumb.src = sessionState.beforeImageBase64;
    els.beforeThumb.classList.remove("hidden");
    els.saveBeforeBtn.classList.add("has-before");
    els.saveBeforeText.textContent = "Before ✓";
  } else {
    els.beforeThumb.classList.add("hidden");
    els.beforeThumb.removeAttribute("src");
    els.saveBeforeBtn.classList.remove("has-before");
    els.saveBeforeText.textContent = "Save Before";
  }

  const readyToCompare = Boolean(sessionState.beforeImageBase64 && sessionState.afterImageBase64);
  els.compareBadgeDot.classList.toggle("hidden", !readyToCompare);
  els.compareEmptyState.classList.toggle("hidden", readyToCompare);
  els.compareStageWrap.classList.toggle("hidden", !readyToCompare);

  if (readyToCompare) {
    els.compareBeforeImg.src = sessionState.beforeImageBase64;
    els.compareAfterImg.src = sessionState.afterImageBase64;
    if (sessionState.lastImprovementNote) {
      els.compareImprovementNote.textContent = sessionState.lastImprovementNote;
      els.compareImprovementNote.classList.remove("hidden");
    } else {
      els.compareImprovementNote.classList.add("hidden");
    }
  }
}

/**
 * Moves the interactive Before/After split divider to the given percentage [0..100].
 * @param {{ compareBeforeClip: HTMLElement, compareDivider: HTMLElement, compareRange: HTMLInputElement }} els
 * @param {number | string} percent
 */
export function setCompareSplit(els, percent) {
  const clamped = Math.max(0, Math.min(100, Number(percent) || 0));
  els.compareBeforeClip.style.clipPath = `inset(0 ${100 - clamped}% 0 0)`;
  els.compareDivider.style.left = `${clamped}%`;
  els.compareRange.value = String(clamped);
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

function drawSlot(ctx, img, x, y, w, h, borderColor, label) {
  ctx.fillStyle = "#14161A";
  ctx.fillRect(x, y, w, h);

  const scale = Math.min(w / img.width, h / img.height);
  const dw = img.width * scale;
  const dh = img.height * scale;
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);

  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 3;
  ctx.strokeRect(x, y, w, h);

  ctx.fillStyle = "rgba(11, 12, 14, 0.85)";
  ctx.fillRect(x + 16, y + 16, 120, 36);
  ctx.fillStyle = borderColor;
  ctx.font = '700 18px "JetBrains Mono", monospace';
  ctx.fillText(label, x + 32, y + 40);
}

/**
 * Generates and downloads a 1440x920 Before & After coaching comparison PNG card.
 * @param {HTMLCanvasElement} exportCanvas
 * @param {object} sessionState
 * @param {(msg: string) => void} onError
 */
export async function downloadComparisonCard(exportCanvas, sessionState, onError) {
  if (!sessionState.beforeImageBase64 || !sessionState.afterImageBase64) return;

  try {
    const [beforeImg, afterImg] = await Promise.all([
      loadImgElement(sessionState.beforeImageBase64),
      loadImgElement(sessionState.afterImageBase64),
    ]);

    const W = 1440;
    const H = 920;
    exportCanvas.width = W;
    exportCanvas.height = H;
    const ctx = exportCanvas.getContext("2d");

    ctx.fillStyle = "#0B0C0E";
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = "#F4F2ED";
    ctx.font = '700 34px "Inter", system-ui, -apple-system, sans-serif';
    ctx.fillText("PhotoCoach: Before & After Coaching Card", 56, 68);

    ctx.fillStyle = "#F5A623";
    ctx.font = '600 20px "JetBrains Mono", monospace';
    ctx.fillText(`${sessionState.goal.toUpperCase()}  ·  ${sessionState.style.toUpperCase()}  ·  0 IMAGES STORED`, 56, 104);

    drawSlot(ctx, beforeImg, 56, 140, 636, 540, "#F5A623", "BEFORE");
    drawSlot(ctx, afterImg, 748, 140, 636, 540, "#22C55E", "AFTER");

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
    ctx.font = '700 18px "JetBrains Mono", monospace';
    ctx.fillText("COACHING TAKEAWAY", 84, 750);

    ctx.fillStyle = "#F4F2ED";
    ctx.font = '500 24px "Inter", system-ui, -apple-system, sans-serif';
    drawWrappedCanvasText(ctx, summaryNote, 84, 792, W - 168, 34, 2);

    const link = document.createElement("a");
    link.download = `photocoach-before-after-${Date.now()}.png`;
    link.href = exportCanvas.toDataURL("image/png");
    link.click();
  } catch {
    onError("Unable to generate Before/After comparison card.");
  }
}
