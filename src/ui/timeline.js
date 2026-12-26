// src/ui/timeline.js
// Passenger timeline rail: 4 nodes + live "Leave for Gate" callout.

import { getTimelineComputed } from "../state/store.js";

function parseHHMM(s) {
  if (!s) return null;
  const m = String(s).match(/^(\d{1,2}):(\d{2})/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

export function renderTimeline(state, els) {
  const computed = getTimelineComputed();
  const times = computed.times;
  const status = computed.status;
  const stateLabel = computed.state || "nominal";

  els.timelineState.textContent = stateLabel;
  els.timelineState.className = "panel-sub" +
    (stateLabel === "nominal" ? "" :
      stateLabel === "delayed" || stateLabel === "congested" ? " warn" : " err");

  const nodes = els.timelineRail.querySelectorAll(".tl-node");
  const order = ["bag", "sec", "food", "gate"];
  nodes.forEach((node) => {
    const key = node.dataset.node;
    if (!key || !order.includes(key)) return;

    const timeEl = node.querySelector(`[data-time="${key}"]`);
    if (timeEl) timeEl.textContent = times[key] || "--";

    node.classList.remove("ok", "warn", "err", "active");
    const st = status[key] || "ok";
    node.classList.add(st);

    if (key === "gate" && status.gate !== "ok") node.classList.add("active");
    if (key === "sec" && status.sec === "err") node.classList.add("active");
  });

  // Live "Leave for Gate" callout
  const gateMin = parseHHMM(times.gate);
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  let diff = gateMin != null ? gateMin - nowMin : null;
  if (diff != null && diff < -12 * 60) diff += 24 * 60;

  const walk = state.navRoute?.minutes ?? 0;
  const leaveIn = diff != null ? diff - walk : null;

  let hint = "Choose a flight to calculate leave time";
  let hintClass = "faint";
  if (leaveIn != null) {
    if (leaveIn <= 0) {
      hint = `🚨 Leave for Gate now! (${walk} min walk)`;
      hintClass = "tl-callout err";
    } else if (leaveIn <= 15) {
      hint = `⚠ Head toward Gate in ${leaveIn} min (${walk} min walk)`;
      hintClass = "tl-callout warn";
    } else {
      hint = `Leave for Gate by ${times.gate} (${leaveIn} min from now · ${walk} min walk)`;
      hintClass = "tl-callout ok";
    }
  }

  if (els.timelineRail) {
    let callout = els.timelineRail.parentElement.querySelector(".tl-callout");
    if (!callout) {
      callout = document.createElement("div");
      els.timelineRail.parentElement.appendChild(callout);
    }
    callout.className = hintClass;
    callout.textContent = hint;
  }
}