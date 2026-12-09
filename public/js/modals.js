/**
 * @module public/js/modals
 * Accessible modal open/close/Escape focus controller and local history reset helper.
 */

import { STORAGE_KEY, defaultSessionState, saveSessionState } from "./state.js";
import { updateCompareUI } from "./compare.js";
import { renderProfileStats } from "./render.js";

/**
 * Creates a modal focus-management controller with Escape and backdrop dismissal.
 * @param {HTMLElement[]} modals
 * @param {HTMLElement | null} [initialActive]
 * @returns {{ open: (modal: HTMLElement | null) => void, close: (modal: HTMLElement | null) => void }}
 */
export function createModalController(modals, initialActive = null) {
  let activeModal = initialActive;
  let lastFocusedEl = null;

  function open(modal) {
    if (!modal) return;
    lastFocusedEl = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    activeModal = modal;
    modal.classList.remove("hidden");
    const focusTarget = modal.querySelector("button, select, input, [tabindex]");
    if (focusTarget instanceof HTMLElement) focusTarget.focus();
  }

  function close(modal) {
    if (!modal || modal.classList.contains("hidden")) return;
    modal.classList.add("hidden");
    if (activeModal === modal) activeModal = null;
    if (lastFocusedEl && typeof lastFocusedEl.focus === "function") {
      lastFocusedEl.focus();
      lastFocusedEl = null;
    }
  }

  document.querySelectorAll("[data-close]").forEach((btn) => {
    btn.addEventListener("click", () => close(document.getElementById(btn.dataset.close)));
  });

  modals.forEach((backdrop) => {
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) close(backdrop);
    });
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && activeModal) close(activeModal);
  });

  return { open, close };
}

/**
 * Synchronizes preference select controls in both welcome and profile modals.
 * @param {object} els
 * @param {object} sessionState
 */
export function syncPreferenceControls(els, sessionState) {
  els.goalSelect.value = sessionState.goal;
  els.levelSelect.value = sessionState.level;
  els.styleSelect.value = sessionState.style;
  els.profileGoalSelect.value = sessionState.goal;
  els.profileLevelSelect.value = sessionState.level;
  els.profileStyleSelect.value = sessionState.style;
  els.activeGoalTag.textContent = sessionState.goal;
}

/**
 * Clears local session storage and resets HUD panels and stats to defaults.
 * @param {object} els
 * @param {(status: string, badge: string, msg: string) => void} setCueState
 * @returns {object}
 */
export function resetSessionHistory(els, setCueState) {
  localStorage.removeItem(STORAGE_KEY);
  const fresh = defaultSessionState();
  syncPreferenceControls(els, fresh);
  updateCompareUI(els, fresh);
  renderProfileStats(els, fresh);
  saveSessionState(fresh);

  els.detailsList.textContent = "";
  const li = document.createElement("li");
  li.className = "details-placeholder";
  li.textContent = "Local history cleared. Run an analysis to inspect framing, lighting, angle, and pose cues.";
  els.detailsList.appendChild(li);
  els.checklistBox.classList.add("hidden");
  els.whyBox.classList.add("hidden");
  els.improvementBox.classList.add("hidden");
  els.skillTagPill.classList.add("hidden");
  document.querySelectorAll(".pillar-chip").forEach((c) => c.classList.remove("is-target", "is-done"));
  els.drawerPeekHint.textContent = "Tap to expand checklist & principles";
  setCueState("idle", "Cleared", "Local session history cleared.");
  return fresh;
}
