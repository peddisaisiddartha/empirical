// src/ui/timeline.js
// Passenger timeline rail: 4 nodes with times + status dots.

import { getTimelineComputed } from "../state/store.js";

export function renderTimeline(state, els) {
  const computed = getTimelineComputed();
  const times = computed.times;
  const status = computed.status;
  const stateLabel = computed.state || "nominal";

  // state label in panel head
  els.timelineState.textContent = stateLabel;
  els.timelineState.className = "panel-sub" +
    (stateLabel === "nominal" ? "" :
     stateLabel === "delayed" || stateLabel === "congested" ? " warn" : " err");

  // nodes
  const nodes = els.timelineRail.querySelectorAll(".tl-node");
  const order = ["bag", "sec", "food", "gate"];
  nodes.forEach((node) => {
    const key = node.dataset.node;
    if (!key || !order.includes(key)) return;

    const dot = node.querySelector(".tl-dot");
    const timeEl = node.querySelector(`[data-time="${key}"]`);

    if (timeEl) timeEl.textContent = times[key] || "--";

    // status class on the node
    node.classList.remove("ok", "warn", "err", "active");
    const st = status[key] || "ok";
    node.classList.add(st);

    // mark the next actionable node as "active" (gate is always active when rerouted)
    if (key === "gate" && status.gate !== "ok") node.classList.add("active");
    if (key === "sec" && status.sec === "err") node.classList.add("active");
  });
}