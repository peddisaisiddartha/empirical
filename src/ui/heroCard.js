// src/ui/heroCard.js
// Wide hero strip: callsign, route, phase, meta, 4 stats + ETA.

function fmtAlt(v) { return v != null ? `${v} ft` : "--"; }
function fmtSpd(v) { return v != null ? `${v} kts` : "--"; }
function fmtHdg(v) { return v != null ? `${v}°` : "--"; }

function phaseFromHero(hero, timeline) {
  if (!hero) return "--";
  if (timeline?.state === "rerouted") return "REROUTED";
  if (timeline?.state === "delayed")  return "DELAYED";
  if (timeline?.state === "congested") return "CONGESTED";
  if (hero.altitude_ft == null) return "GROUND";
  if (hero.altitude_ft > 10000) return "CRUISE";
  return "CLIMB";
}

export function renderHeroCard(state, els) {
  const h = state.hero || {};

  // callsign + route + phase
  els.heroCallsign.textContent = h.callsign || "--";
  const from = h.origin || state.query?.station || "--";
  const to   = h.destination || "--";
  els.heroRoute.textContent = `${from} → ${to}`;

  const phase = phaseFromHero(h, state.timelineComputed);
  els.heroPhase.textContent = phase;
  els.heroPhase.className = "hero-phase" +
    (phase === "DELAYED" || phase === "CONGESTED" ? " warn" : "") +
    (phase === "REROUTED" ? " err" : "");

  // meta line
  const icao = (h.icao24 || state.query?.icao24 || "--").toString().toLowerCase();
  const stn  = state.query?.station || "--";
  els.heroMeta.textContent = `icao24: ${icao} · station: ${stn}`;

  // 4 stats
  els.heroAlt.textContent     = fmtAlt(h.altitude_ft);
  els.heroSpeed.textContent   = fmtSpd(h.velocity_kts);
  els.heroHeading.textContent = fmtHdg(h.heading_deg);

  // ETA — prefer hero.eta, else derive from timeline gate time
  const eta = h.eta || state.timelineComputed?.times?.gate || "--";
  els.heroEta.textContent = eta;
}