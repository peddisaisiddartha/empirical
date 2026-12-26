// src/ui/waitsPanel.js
// Live VOHS T4 Security & Baggage Wait Estimator panel.

function levelFor(minutes, thresholds) {
  if (minutes >= thresholds[1]) return "err";
  if (minutes >= thresholds[0]) return "warn";
  return "ok";
}

function barWidth(minutes, max) {
  return Math.min(100, Math.round((minutes / max) * 100));
}

export function renderWaitsPanel(state, els) {
  if (!els.waitsPanel) return;

  const w = state.securityWaits || {
    general: 12,
    fastTrack: 5,
    digiYatra: 3,
    bagDrop: 8,
  };

  const lanes = [
    {
      id: "general",
      label: "Security General",
      sub: "Main lane",
      val: w.general,
      max: 55,
      thresholds: [15, 30],
      color: "sky",
    },
    {
      id: "fastTrack",
      label: "Fast Track",
      sub: "Premium / Intl",
      val: w.fastTrack,
      max: 25,
      thresholds: [8, 14],
      color: "violet",
    },
    {
      id: "digiYatra",
      label: "DigiYatra",
      sub: "Biometric e-gate",
      val: w.digiYatra,
      max: 15,
      thresholds: [5, 9],
      color: "emerald",
    },
    {
      id: "bagDrop",
      label: "Bag Drop",
      sub: "Check-in counters",
      val: w.bagDrop,
      max: 35,
      thresholds: [12, 22],
      color: "amber",
    },
  ];

  // Summary header
  const worst = Math.max(w.general, w.fastTrack, w.digiYatra, w.bagDrop);
  const overallState = worst >= 30 ? "congested" : worst >= 15 ? "busy" : "clear";
  if (els.waitsSummary) {
    els.waitsSummary.textContent =
      overallState === "congested"
        ? `CONGESTED · worst lane ${worst}m`
        : overallState === "busy"
        ? `BUSY · worst lane ${worst}m`
        : `CLEAR · worst lane ${worst}m`;
    els.waitsSummary.className = "panel-sub " +
      (overallState === "congested" ? "err" : overallState === "busy" ? "warn" : "ok");
  }

  // Render lane cards
  els.waitsPanel.innerHTML = lanes
    .map((lane) => {
      const lvl = levelFor(lane.val, lane.thresholds);
      const pct = barWidth(lane.val, lane.max);
      return `
        <div class="wait-card ${lvl}">
          <div class="wait-top">
            <div>
              <div class="wait-label">${lane.label}</div>
              <div class="wait-sub mono">${lane.sub}</div>
            </div>
            <div class="wait-val mono ${lvl}">${lane.val} min</div>
          </div>
          <div class="wait-bar-track">
            <div class="wait-bar-fill ${lvl}" style="width:${pct}%"></div>
          </div>
        </div>
      `;
    })
    .join("");
}