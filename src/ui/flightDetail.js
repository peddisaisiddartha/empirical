// src/ui/flightDetail.js
// Detail drawer for deep flights. Shows aircraft, gate/taxi/turnaround
// history, on-time performance, and NOTAM text.

function renderHistoryRow(label, values, unit) {
  if (!Array.isArray(values) || values.length === 0) return "";
  return `
    <div class="fd-history-row">
      <span class="fd-history-label">${label}</span>
      <span class="fd-history-values mono">${values.join(" / ")} ${unit}</span>
    </div>
  `;
}

function renderNotamCard(n, texts) {
  const meta = texts?.[n.id] || {};
  const title = meta.title || n.label || n.id;
  const text = meta.text || "";
  const sev = meta.severity || "warn";
  return `
    <div class="fd-notam ${sev}">
      <div class="fd-notam-head">
        <span class="chip active mono">${n.id}</span>
        <span class="fd-notam-title">${title}</span>
      </div>
      ${text ? `<div class="fd-notam-text">${text}</div>` : ""}
    </div>
  `;
}

export function renderFlightDetail(state, els) {
  const f = state.selectedFlight;
  const drawer = els.flightDetailDrawer;

  if (!f || !f.deep || !state.drawerOpen) {
    drawer.classList.remove("show");
    return;
  }

  drawer.classList.add("show");

  // header
  els.fdTitle.textContent = `${f.flight} · ${f.airline}`;
  els.fdRoute.textContent = `${f.from} → ${f.to} · scheduled ${f.scheduled}`;

  // aircraft
  els.fdAircraft.innerHTML = `
    <span class="fd-k">Aircraft</span>
    <span class="fd-v mono">${f.aircraft?.type || "--"}</span>
    <span class="fd-k">Reg</span>
    <span class="fd-v mono">${f.aircraft?.reg || "--"}</span>
    <span class="fd-k">Seats</span>
    <span class="fd-v mono">${f.aircraft?.seats ?? "--"}</span>
  `;

  // histories
  els.fdHistory.innerHTML = [
    renderHistoryRow("Gate history", f.gate_history, ""),
    renderHistoryRow("Taxi time", f.taxi_history_min, "min"),
    renderHistoryRow("Turnaround", f.turnaround_history_min, "min"),
  ].join("");

  // performance
  const perf = [
    ["On-time dep", f.on_time_departure_pct != null ? `${f.on_time_departure_pct}%` : "--"],
    ["On-time arr", f.on_time_arrival_pct != null ? `${f.on_time_arrival_pct}%` : "--"],
    ["Avg delay", f.avg_delay_min != null ? `${f.avg_delay_min} min` : "--"],
  ];
  els.fdPerf.innerHTML = perf.map(([k, v]) => `
    <div class="fd-perf-cell">
      <span class="fd-k">${k}</span>
      <span class="fd-v mono">${v}</span>
    </div>
  `).join("");

  // NOTAMs with text
  const texts = state.notamTexts || {};
  if (Array.isArray(f.notams) && f.notams.length) {
    els.fdNotams.innerHTML = f.notams
      .map((id) => renderNotamCard({ id }, texts))
      .join("");
  } else {
    els.fdNotams.innerHTML = `<span class="faint mono">no NOTAMs</span>`;
  }
}