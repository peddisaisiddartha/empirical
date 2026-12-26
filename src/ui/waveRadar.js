// src/ui/waveRadar.js
// 24-hour VOHS airport wave radar: circular clock showing departure/arrival
// wave stress, current selected flight position, and interactive hour scrubber.

import { setWaveHour } from "../state/store.js";

function hhmmToRad(hhmm) {
    const [h, m] = String(hhmm || "00:00").split(":").map(Number);
    const frac = ((h || 0) + (m || 0) / 60) / 24;
    return frac * Math.PI * 2 - Math.PI / 2;
}

function arcPath(cx, cy, r, startHhmm, endHhmm) {
    const a1 = hhmmToRad(startHhmm);
    const a2 = hhmmToRad(endHhmm);
    let delta = a2 - a1;
    if (delta <= 0) delta += Math.PI * 2;
    const x1 = cx + Math.cos(a1) * r;
    const y1 = cy + Math.sin(a1) * r;
    const x2 = cx + Math.cos(a2) * r;
    const y2 = cy + Math.sin(a2) * r;
    const large = delta > Math.PI ? 1 : 0;
    return `M ${x1.toFixed(1)} ${y1.toFixed(1)} A ${r} ${r} 0 ${large} 1 ${x2.toFixed(1)} ${y2.toFixed(1)}`;
}

function stressColor(s) {
    if (s >= 0.75) return "var(--err)";
    if (s >= 0.55) return "var(--warn)";
    return "var(--ok)";
}

export function renderWaveRadar(state, els) {
    if (!els.waveRadar) return;

    const waves = state.waves || [];
    const r = state.ripple || {};
    const activeWaveId = r.wave?.id || null;

    const cx = 130, cy = 130, R = 96;

    // Hour tick labels (00, 06, 12, 18)
    const ticks = [0, 6, 12, 18]
        .map((h) => {
            const a = hhmmToRad(`${String(h).padStart(2, "0")}:00`);
            const x = cx + Math.cos(a) * (R + 18);
            const y = cy + Math.sin(a) * (R + 18);
            return `<text x="${x.toFixed(1)}" y="${(y + 3).toFixed(1)}" text-anchor="middle"
                    font-size="9.5" font-family="var(--font-mono)" fill="var(--faint)">${String(h).padStart(2, "0")}</text>`;
        })
        .join("");

    // Wave arcs
    const arcs = waves
        .map((w) => {
            const isActive = w.id === activeWaveId;
            const col = stressColor(w.stress || 0.5);
            const [sh] = String(w.start).split(":").map(Number);
            const [eh] = String(w.end).split(":").map(Number);
            const start = `${w.start}`;
            const end = eh < sh ? w.end : w.end;
            const rArc = isActive ? R : R - 14;
            return `
        <path d="${arcPath(cx, cy, rArc, start, end)}" fill="none"
              stroke="${col}" stroke-width="${isActive ? 8 : 5}"
              stroke-linecap="round" opacity="${isActive ? 0.95 : 0.45}" />
      `;
        })
        .join("");

    // Active flight marker (scheduled or waveHour override)
    let markerHhmm = state.selectedFlight?.scheduled || "04:00";
    if (state.waveHour != null) {
        markerHhmm = `${String(state.waveHour).padStart(2, "0")}:00`;
    }
    const mAngle = hhmmToRad(markerHhmm);
    const mx = cx + Math.cos(mAngle) * (R - 20);
    const my = cy + Math.sin(mAngle) * (R - 20);

    // Scrubber value (0–23)
    const scrubVal = state.waveHour != null
        ? state.waveHour
        : Number((markerHhmm.split(":")[0] || 0));

    // Active wave detail
    const w = r.wave;
    const stressPct = Math.round((r.waveStress || 0) * 100);
    const waveInfo = w
        ? `${w.label} · ${w.start}–${w.end} · peak ${w.peak} · stress ${stressPct}% (${(w.flights || []).join(", ")})`
        : "No active wave";

    els.waveRadar.innerHTML = `
    <div class="wr-wrap">
      <svg viewBox="0 0 260 260" width="220" height="220" class="wr-svg" aria-label="VOHS 24h wave radar">
        <circle cx="${cx}" cy="${cy}" r="${R}" fill="rgba(5,9,20,0.65)" stroke="rgba(120,165,255,0.22)" stroke-width="1.2"/>
        <circle cx="${cx}" cy="${cy}" r="${R - 30}" fill="none" stroke="rgba(120,165,255,0.10)" stroke-width="1"/>
        ${ticks}
        ${arcs}
        <circle cx="${mx.toFixed(1)}" cy="${my.toFixed(1)}" r="5.5" fill="#ffffff" stroke="#38bdf8" stroke-width="2.4"/>
        <circle cx="${mx.toFixed(1)}" cy="${my.toFixed(1)}" r="12" fill="rgba(56,189,248,0.22)">
          <animate attributeName="r" values="8;15;8" dur="2s" repeatCount="indefinite"/>
        </circle>
        <text x="${cx}" y="${cy - 4}" text-anchor="middle" font-size="11" font-family="var(--font-mono)" fill="var(--muted)">VOHS 24H</text>
        <text x="${cx}" y="${cy + 13}" text-anchor="middle" font-size="12" font-weight="700" font-family="var(--font-mono)" fill="${w ? stressColor(r.waveStress || 0.5) : "var(--muted)"}">${stressPct}%</text>
      </svg>

      <div class="wr-side">
        <div class="panel-title">24h Wave Radar</div>
        <div class="wr-info mono">${waveInfo}</div>
        <div class="wr-scrub-wrap">
          <input id="waveHourRange" class="wr-range" type="range" min="0" max="23" value="${scrubVal}" />
          <span id="waveHourLabel" class="pill mono">${state.waveHour == null ? "LIVE" : `${String(state.waveHour).padStart(2, "0")}:00`}</span>
          <button id="waveLiveBtn" class="btn ghost wr-live-btn" type="button">Live</button>
        </div>
      </div>
    </div>
  `;

    const range = els.waveRadar.querySelector("#waveHourRange");
    if (range) {
        range.addEventListener("input", (e) => {
            setWaveHour(Number(e.target.value));
        });
    }
    const liveBtn = els.waveRadar.querySelector("#waveLiveBtn");
    if (liveBtn) {
        liveBtn.addEventListener("click", () => setWaveHour(null));
    }
}