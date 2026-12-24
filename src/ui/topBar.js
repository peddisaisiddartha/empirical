// src/ui/topBar.js
// Top bar ticker + clock, and bottom-bar source / last-good / errors.

function pad(n) { return String(n).padStart(2, "0"); }

function clockString() {
  const d = new Date();
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function shortTime(iso) {
  if (!iso) return "--";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "--";
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export function renderTopBar(state, els) {
  // ticker
  const h = state.hero || {};
  const cs = h.callsign || "--";
  const alt = h.altitude_ft != null ? `${h.altitude_ft} ft` : "--";
  const spd = h.velocity_kts != null ? `${h.velocity_kts} kts` : "--";
  const hdg = h.heading_deg != null ? `${h.heading_deg}°` : "--";
  const stn = state.query?.station || "--";
  const src = state.source || "fixture";

  els.tickerTrack.textContent =
    `HERO ${cs} · ${alt} · ${spd} · ${hdg} · ${stn} · source ${src} · ` +
    `frame ${state.frameIndex + 1}/${state.fixtures.length || 0} · ` +
    `timeline ${state.timelineComputed?.state || "nominal"}`;

  // clock
  els.clock.textContent = clockString();

  // bottom bar
  els.bbSource.textContent = src;
  els.bbLastGood.textContent = shortTime(state.updatedAt);
  els.bbErrors.textContent = String(state.errors || 0);
  els.bbStation.textContent = stn;
}

// Clock ticks independent of store changes.
export function startClock(els) {
  renderClockOnly(els);
  setInterval(() => renderClockOnly(els), 1000);
}

function renderClockOnly(els) {
  if (els.clock) els.clock.textContent = clockString();
}