// src/ui/heroCard.js
// Flagship hero strip: airline badge, callsign, route + cities, phase, 4 stats.

const CITY = {
  VOHS: "Hyderabad",
  OMAA: "Abu Dhabi",
  EGLL: "London",
  OOMS: "Muscat",
  VABB: "Mumbai",
  VIDP: "Delhi",
  OMDB: "Dubai",
  VOBL: "Bengaluru",
  VOMM: "Chennai",
  VAAH: "Ahmedabad",
  WSSS: "Singapore",
  EHAM: "Amsterdam",
  KJFK: "New York",
};

function prefixOf(callsign) {
  const m = String(callsign || "").match(/^([A-Z0-9]{2})/i);
  return m ? m[1].toUpperCase() : "--";
}

function phaseFromHero(hero, timeline, flight) {
  if (timeline?.state === "rerouted") return "REROUTED";
  if (timeline?.state === "delayed") return "DELAYED";
  if (timeline?.state === "congested") return "CONGESTED";
  if (hero?.altitude_ft == null) {
    if (flight?.status === "delayed") return "DELAYED";
    return flight?.direction === "arrival" ? "INBOUND" : "ON GROUND";
  }
  if (hero.altitude_ft > 10000) return "CRUISE";
  return "CLIMB";
}

export function renderHeroCard(state, els) {
  const h = state.hero || {};
  const f = state.selectedFlight || null;

  const cs = h.callsign || f?.flight || "--";
  const prefix = prefixOf(cs);
  const from = h.origin || f?.from || "VOHS";
  const to = h.destination || f?.to || "--";
  const fromCity = CITY[from] || "";
  const toCity = CITY[to] || "";

  els.heroCallsign.innerHTML = `
    <span class="air-badge air-${prefix.toLowerCase()}" style="width:32px;height:32px;font-size:12px;vertical-align:middle;margin-right:8px;">${prefix}</span>${cs}
  `;

  els.heroRoute.innerHTML = `
    ${from}${fromCity ? ` <span class="dim" style="font-size:12px">${fromCity}</span>` : ""}
    &nbsp;→&nbsp;
    ${to}${toCity ? ` <span class="dim" style="font-size:12px">${toCity}</span>` : ""}
  `;

  const phase = phaseFromHero(h, state.timelineComputed, f);
  els.heroPhase.textContent = phase;
  els.heroPhase.className = "hero-phase" +
    (phase === "DELAYED" || phase === "CONGESTED" || phase === "ON GROUND" ? " warn" : "") +
    (phase === "REROUTED" ? " err" : "");

  const icao = (h.icao24 || state.query?.icao24 || "").toLowerCase();
  const stn = state.query?.station || from || "VOHS";
  const deepTag = f?.deep
    ? ` · ${f.airline} ${f.aircraft ? `· ${f.aircraft.type} (${f.aircraft.reg})` : ""}`
    : "";
  els.heroMeta.textContent =
    (icao ? `icao24: ${icao} · ` : "") + `station: ${stn}${deepTag}`;

  els.heroAlt.textContent = h.altitude_ft != null ? `${h.altitude_ft.toLocaleString()} ft` : "--";
  els.heroSpeed.textContent = h.velocity_kts != null ? `${h.velocity_kts} kts` : "--";
  els.heroHeading.textContent = h.heading_deg != null ? `${h.heading_deg}°` : "--";


  // Real aircraft photo banner
  if (els.heroPhoto) {
    const imgUrl = f?.photo || h.photo || "https://images.unsplash.com/photo-1436491865332-7a61a109cc05?auto=format&fit=crop&w=900&q=80";
    els.heroPhoto.innerHTML = `
      <div class="hero-photo-card">
        <img src="${imgUrl}" alt="${f?.aircraft?.type || cs}" loading="lazy" />
        <div class="hero-photo-overlay">
          <span class="mono">${f?.aircraft?.type || f?.airline || "VOHS Airspace"}</span>
          <span class="mono dim">${f?.aircraft?.reg || from + " → " + to}</span>
        </div>
      </div>
    `;
  }


  const eta = h.eta || f?.scheduled || state.timelineComputed?.times?.gate || "--";
  els.heroEta.textContent = eta;
}