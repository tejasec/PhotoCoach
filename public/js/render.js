/**
 * @module public/js/render
 * Safe DOM rendering (createElement + textContent only) for coaching cues and session history.
 */

const BADGE_MAP = {
  adjust_needed: "Adjust Needed",
  almost_ready: "Almost Ready",
  great_shot: "Great Shot",
};

/**
 * Formats an observation and action pair without em dashes.
 * @param {string | undefined} observation
 * @param {string | undefined} action
 * @returns {string}
 */
export function formatObservationAction(observation, action) {
  if (!observation && !action) return "";
  if (!action) return String(observation);
  if (!observation) return String(action);
  return `${String(observation).replace(/[.:]+$/, "")}. ${action}`;
}

function updatePillars(sessionState, status, skillTag) {
  document.querySelectorAll(".pillar-chip").forEach((chip) => {
    const pillar = chip.dataset.pillar;
    chip.classList.remove("is-target", "is-done");
    if (status === "great_shot") {
      chip.classList.add("is-done");
    } else if (skillTag === pillar) {
      chip.classList.add("is-target");
    } else if (sessionState.stats.completedPillars.includes(pillar)) {
      chip.classList.add("is-done");
    }
  });
}

function renderChecklist(els, data) {
  els.priorityChecklist.textContent = "";
  if (Array.isArray(data.priority_checklist) && data.priority_checklist.length > 0) {
    for (const step of data.priority_checklist.slice(0, 3)) {
      const li = document.createElement("li");
      li.textContent = String(step);
      els.priorityChecklist.appendChild(li);
    }
    els.checklistBox.classList.remove("hidden");
    els.drawerPeekHint.textContent = `Top fix: ${data.priority_checklist[0]}`;
  } else {
    els.checklistBox.classList.add("hidden");
    els.drawerPeekHint.textContent = data.skill_tag ? `Focus: ${data.skill_tag}` : "Tap to inspect full breakdown";
  }
}

function renderDetails(els, data) {
  els.detailsList.textContent = "";
  const items = [
    ["Composition", data.composition?.observation, data.composition?.action],
    ["Lighting", data.lighting?.condition, data.lighting?.suggestion],
    ["Camera Angle", data.camera_angle?.current_angle, data.camera_angle?.recommended_adjustment],
    ["Pose", data.pose_guidance, ""],
  ];

  for (const [label, observation, action] of items) {
    const text = formatObservationAction(observation, action);
    if (!text) continue;
    const li = document.createElement("li");
    const strong = document.createElement("strong");
    strong.textContent = `${label}: `;
    const span = document.createElement("span");
    span.textContent = text;
    li.appendChild(strong);
    li.appendChild(span);
    els.detailsList.appendChild(li);
  }
}

/**
 * Renders structured coaching output into the HUD and collapsible drawer using safe DOM APIs.
 * @param {object} els
 * @param {object} sessionState
 * @param {object} data
 * @param {{ setCueState: Function, saveState: Function, speakCue: Function, manualTrigger: boolean }} hooks
 */
export function renderCoachingOutput(els, sessionState, data, { setCueState, saveState, speakCue, manualTrigger }) {
  const status = data.readiness_status || "adjust_needed";
  setCueState(status, BADGE_MAP[status] || status.replace("_", " "), data.live_cue || "Ready.", "");

  if (data.skill_tag) {
    els.skillTagPill.textContent = data.skill_tag;
    els.skillTagPill.classList.remove("hidden");
  } else {
    els.skillTagPill.classList.add("hidden");
  }

  updatePillars(sessionState, status, data.skill_tag);
  renderChecklist(els, data);

  if (data.why_it_works) {
    els.whyItWorksText.textContent = data.why_it_works;
    els.whyBox.classList.remove("hidden");
    sessionState.lastWhyItWorks = data.why_it_works;
  } else {
    els.whyBox.classList.add("hidden");
  }

  if (data.improvement_note) {
    els.improvementNoteText.textContent = data.improvement_note;
    els.improvementBox.classList.remove("hidden");
    sessionState.lastImprovementNote = data.improvement_note;
  } else {
    els.improvementBox.classList.add("hidden");
  }

  renderDetails(els, data);

  sessionState.stats.analyzedCount += 1;
  if (status === "great_shot") sessionState.stats.greatShotCount += 1;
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
    readiness_status: status,
  });
  sessionState.insights = sessionState.insights.slice(0, 15);
  saveState(sessionState);
  renderProfileStats(els, sessionState);
  speakCue(data.live_cue, manualTrigger);
}

/**
 * Renders session counters and past insights inside the Preferences modal.
 * @param {object} els
 * @param {object} sessionState
 */
export function renderProfileStats(els, sessionState) {
  els.statAnalyzed.textContent = String(sessionState.stats.analyzedCount);
  els.statGreat.textContent = String(sessionState.stats.greatShotCount);

  let topSkill = "-";
  let topCount = 0;
  for (const [skill, count] of Object.entries(sessionState.stats.skillCounts)) {
    if (count > topCount) {
      topCount = count;
      topSkill = skill;
    }
  }
  els.statTopSkill.textContent = topSkill;

  els.historyList.textContent = "";
  if (!sessionState.insights.length) {
    const li = document.createElement("li");
    li.className = "details-placeholder";
    li.textContent = "No local insights recorded yet.";
    els.historyList.appendChild(li);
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
    els.historyList.appendChild(li);
  }
}
