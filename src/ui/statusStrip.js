// src/ui/statusStrip.js
// Thin health bar under the top bar. Shows current timeline state
// with a pulsing dot + a compact counter strip.

const STATE_LABEL = {
  nominal:   "SYSTEM NOMINAL",
  delayed:   "INBOUND DELAY ACTIVE",
  congested: "SECURITY CONGESTED",
  rerouted:  "NOTAM REROUTE ACTIVE",
};

const STATE_CLASS = {
  nominal:   "ok",
  delayed:   "warn",
  congested: "warn",
  rerouted:  "err",
};

export function renderStatusStrip(state, els) {
  const s = state.timelineComputed?.state || "nominal";
  const cls = STATE_CLASS[s] || "ok";

  els.statusStrip.className = "status-strip " + cls;

  els.statusDot.className = "pulse-dot " + cls;
  els.statusLabel.textContent = STATE_LABEL[s] || "SYSTEM NOMINAL";

  // counters
  els.statusCounters.textContent =
    `errors ${state.errors || 0} · events ${state.eventLog?.length || 0}` +
    ` · frames ${state.fixtures?.length || 0}` +
    ` · watch ${state.watchlist?.length || 0}`;
}