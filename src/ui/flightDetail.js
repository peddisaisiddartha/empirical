// src/ui/flightDetail.js
// Flagship deep-flight drawer: aircraft, visual history bars, gate flow,
// SVG reliability rings, and full NOTAM cards.

function clampPct(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  return Math.max(0, Math.min(100, Math.round(n)));
}

function ringColor(pct) {
  if (pct == null) return "var(--muted)";
  if (pct >= 85) return "var(--ok)";
  if (pct >= 65) return "var(--warn)";
  return "var(--err)";
}

function svgRing(pct, label) {
  const r = 22;
  const c = 2 * Math.PI * r;
  const val = pct == null ? 0 : pct;
  const offset = c - (val / 100) * c;
  const col = ringColor(pct);

  return `
    <div class="fd-perf-cell">
      <span class="fd-k">${label}</span>
      <div class="ring-wrap">
        <svg width="58" height="58" viewBox="0 0 58 58">
          <circle cx="29" cy="29" r="${r}" fill="none" stroke="rgba(120,165,255,0.14)" stroke-width="5"/>
          <circle cx="29" cy="29" r="${r}" fill="none" stroke="${col}" stroke-width="5"
                  stroke-linecap="round"
                  stroke-dasharray="${c.toFixed(1)}"
                  stroke-dashoffset="${offset.toFixed(1)}"
                  transform="rotate(-90 29 29)"/>
        </svg>
        <span class="ring-text mono" style="color:${col}">${pct != null ? `${pct}%` : "--"}</span>
      </div>
    </div>
  `;
}

function gateFlow(gates) {
  if (!Array.isArray(gates) || gates.length === 0) {
    return `<span class="faint mono">--</span>`;
  }
  const steps = gates.map((g, i) => {
    const last = i === gates.length - 1;
    return `
      <span class="gate-step${last ? " current" : ""}">${g}</span>
      ${last ? "" : `<span class="gate-arrow">→</span>`}
    `;
  }).join("");
  return `<div class="gate-flow">${steps}</div>`;
}

function historyBars(values, unit) {
  if (!Array.isArray(values) || values.length === 0) {
    return `<span class="faint mono">--</span>`;
  }
  const max = Math.max(...values, 1);
  const bars = values.map((v) => {
    const h = Math.max(4, Math.round((v / max) * 20));
    return `<span class="hist-bar" style="height:${h}px" title="${v} ${unit}"></span>`;
  }).join("");
  const avg = Math.round(values.reduce((a, b) => a + b, 0) / values.length);
  return `
    <div class="hist-row">
      <div class="hist-bars">${bars}</div>
      <span class="hist-val mono">${values.join(" / ")} ${unit} <span class="faint">· avg ${avg}</span></span>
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

  // Header
  els.fdTitle.textContent = `${f.flight} · ${f.airline}`;
  els.fdRoute.textContent =
    `${f.from} → ${f.to} · scheduled ${f.scheduled}` +
    (f.status ? ` · ${f.status}` : "");

  // Aircraft block
  els.fdAircraft.innerHTML = `
    <span class="fd-k">Aircraft</span>
    <span class="fd-v mono">${f.aircraft?.type || "--"}</span>
    <span class="fd-k">Reg</span>
    <span class="fd-v mono">${f.aircraft?.reg || "--"}</span>
    <span class="fd-k">Seats</span>
    <span class="fd-v mono">${f.aircraft?.seats ?? "--"}</span>
  `;

  // Operations history (visual)
  els.fdHistory.innerHTML = `
    <div class="fd-history-row fd-history-col">
      <span class="fd-history-label">Gate history</span>
      ${gateFlow(f.gate_history)}
    </div>
    <div class="fd-history-row fd-history-col">
      <span class="fd-history-label">Taxi time history</span>
      ${historyBars(f.taxi_history_min, "min")}
    </div>
    <div class="fd-history-row fd-history-col">
      <span class="fd-history-label">Turnaround history</span>
      ${historyBars(f.turnaround_history_min, "min")}
    </div>
  `;

  // Performance (SVG rings + avg delay)
  const depPct = clampPct(f.on_time_departure_pct);
  const arrPct = clampPct(f.on_time_arrival_pct);
  const delayVal = f.avg_delay_min;
  const delayTxt =
    delayVal == null
      ? "--"
      : delayVal < 0
        ? `${Math.abs(delayVal)}m early`
        : `+${delayVal}m`;
  const delayColor =
    delayVal == null
      ? "var(--muted)"
      : delayVal <= 10
        ? "var(--ok)"
        : delayVal <= 25
          ? "var(--warn)"
          : "var(--err)";

  els.fdPerf.innerHTML = `
    ${svgRing(depPct, "On-time dep")}
    ${svgRing(arrPct, "On-time arr")}
    <div class="fd-perf-cell">
      <span class="fd-k">Avg delay</span>
      <div class="ring-wrap">
        <span class="fd-avg-delay mono" style="color:${delayColor}">${delayTxt}</span>
      </div>
    </div>
  `;

  // NOTAMs
  const texts = state.notamTexts || {};
  if (Array.isArray(f.notams) && f.notams.length) {
    els.fdNotams.innerHTML = f.notams
      .map((id) => renderNotamCard({ id }, texts))
      .join("");
  } else {
    els.fdNotams.innerHTML = `<span class="faint mono">no NOTAMs</span>`;
  }
  // Sync tabs + active pane
  const tab = state.drawerTab || "overview";
  drawer.querySelectorAll(".fd-tab-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.tab === tab);
  });
  drawer.querySelectorAll(".fd-pane").forEach((pane) => {
    pane.classList.toggle("hidden", pane.dataset.pane !== tab);
  });
}