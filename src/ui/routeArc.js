// src/ui/routeArc.js
// Animated SVG route arc for fixture flights (VOHS ↔ destination)
// + live ADS-B tracking arc when a live radar aircraft is selected.

const AIRPORTS = {
  VOHS: { lat: 17.24, lon: 78.43, city: "Hyderabad" },
  OMAA: { lat: 24.43, lon: 54.65, city: "Abu Dhabi" },
  EGLL: { lat: 51.47, lon: -0.45, city: "London" },
  OOMS: { lat: 23.59, lon: 58.28, city: "Muscat" },
  VABB: { lat: 19.09, lon: 72.87, city: "Mumbai" },
  VIDP: { lat: 28.56, lon: 77.10, city: "Delhi" },
  OMDB: { lat: 25.25, lon: 55.36, city: "Dubai" },
  VOBL: { lat: 13.20, lon: 77.71, city: "Bengaluru" },
  VOMM: { lat: 12.99, lon: 80.17, city: "Chennai" },
  VAAH: { lat: 23.07, lon: 72.63, city: "Ahmedabad" },
  WSSS: { lat: 1.36, lon: 103.99, city: "Singapore" },
  EHAM: { lat: 52.31, lon: 4.76, city: "Amsterdam" },
  KJFK: { lat: 40.64, lon: -73.78, city: "New York" },
};

function haversineKm(a, b) {
  const R = 6371;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(s)));
}

function estDuration(km) {
  const mins = Math.round((km / 780) * 60 + 32);
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h}h ${String(m).padStart(2, "0")}m`;
}

export function renderRouteArc(state, els) {
  const wrap = els.heroRouteArc;
  if (!wrap) return;

  const h = state.hero || {};
  const f = state.selectedFlight || null;

  const from = h.origin || f?.from || "VOHS";
  const to = h.destination || f?.to || (f ? "OMAA" : "LIVE");
  const isLive = !f || to === "LIVE";

  // -------- LIVE ADS-B TRACK (no fixture EY353 bleed) --------
  if (isLive) {
    const hdg = h.heading_deg != null ? `${h.heading_deg}°` : "--";
    const alt = h.altitude_ft != null ? `${h.altitude_ft.toLocaleString()} ft` : "--";
    const spd = h.velocity_kts != null ? `${h.velocity_kts} kts` : "--";
    const cs = h.callsign || h.icao24 || "LIVE";

    wrap.innerHTML = `
      <svg viewBox="0 0 600 130" width="100%" height="130" preserveAspectRatio="xMidYMid meet"
           font-family="var(--font-mono)" role="img" aria-label="Live ADS-B aircraft track">
        <defs>
          <linearGradient id="liveGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="#10b981"/>
            <stop offset="100%" stop-color="#38bdf8"/>
          </linearGradient>
        </defs>
        <line x1="60" y1="96" x2="540" y2="96" stroke="rgba(120,165,255,0.18)" stroke-width="1.5" stroke-dasharray="4 5"/>
        <line x1="300" y1="96" x2="300" y2="42" stroke="url(#liveGrad)" stroke-width="2.6"/>
        <circle cx="300" cy="96" r="6" fill="var(--panel-3)" stroke="#10b981" stroke-width="2.5"/>
        <circle cx="300" cy="42" r="8" fill="rgba(56,189,248,0.25)">
          <animate attributeName="r" values="6;13;6" dur="1.8s" repeatCount="indefinite"/>
        </circle>
        <circle cx="300" cy="42" r="5" fill="#ffffff" stroke="#38bdf8" stroke-width="2"/>
        <text x="60" y="118" font-size="13" font-weight="700" fill="#f2f6ff">VOHS · Hyderabad</text>
        <text x="540" y="118" text-anchor="end" font-size="13" font-weight="700" fill="#38bdf8">LIVE ADS-B · ${cs}</text>
        <text x="300" y="22" text-anchor="middle" font-size="11" fill="#7f93ba">LIVE TRACK · HDG ${hdg} · ${spd} · ${alt}</text>
        <text x="300" y="70" text-anchor="middle" font-size="12" font-weight="600" fill="#38bdf8">TRACKING ${hdg}</text>
      </svg>
    `;
    return;
  }

  // -------- FIXTURE / DEEP FLIGHT ROUTE ARC (VOHS ↔ destination) --------
  const a = AIRPORTS[from] || AIRPORTS.VOHS;
  const b = AIRPORTS[to] || AIRPORTS.OMAA;

  const km = haversineKm(a, b);
  const dur = estDuration(km);
  const speedKts = h.velocity_kts != null ? `${h.velocity_kts} kts` : "—";
  const altTxt = h.altitude_ft != null ? `${h.altitude_ft.toLocaleString()} ft` : "Cruise TBD";
  const aircraft = f?.aircraft
    ? `${f.aircraft.type} · ${f.aircraft.reg}`
    : state.isDeep ? "" : (f ? `${f.airline} · ${f.flight}` : "VOHS Movement");

  const x1 = 62, y1 = 96;
  const x2 = 538, y2 = 96;
  const cx = 300, cy = 8;
  const pathD = `M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}`;

  const isArrival = f?.direction === "arrival";

  wrap.innerHTML = `
    <svg viewBox="0 0 600 130" width="100%" height="130" preserveAspectRatio="xMidYMid meet"
         font-family="var(--font-mono)" role="img" aria-label="Route from ${a.city} to ${b.city}">
      <defs>
        <linearGradient id="arcGrad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.95"/>
          <stop offset="50%" stop-color="#818cf8" stop-opacity="0.85"/>
          <stop offset="100%" stop-color="#10b981" stop-opacity="0.95"/>
        </linearGradient>
        <filter id="arcGlow" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="3" result="blur"/>
          <feMerge>
            <feMergeNode in="blur"/>
            <feMergeNode in="SourceGraphic"/>
          </feMerge>
        </filter>
      </defs>

      <path d="${pathD}" fill="none" stroke="rgba(120,165,255,0.18)" stroke-width="2" stroke-dasharray="4 5"/>
      <path id="activeArc" d="${pathD}" fill="none" stroke="url(#arcGrad)" stroke-width="2.6"
            filter="url(#arcGlow)" stroke-dasharray="320" stroke-dashoffset="320">
        <animate attributeName="stroke-dashoffset" from="320" to="0" dur="1.4s" fill="freeze"/>
      </path>

      <circle cx="${x1}" cy="${y1}" r="6" fill="var(--panel-3)" stroke="#38bdf8" stroke-width="2.5"/>
      <circle cx="${x2}" cy="${y2}" r="6" fill="var(--panel-3)" stroke="#10b981" stroke-width="2.5"/>

      <g>
        <circle r="5" fill="#f2f6ff" filter="url(#arcGlow)"/>
        <circle r="11" fill="rgba(56,189,248,0.22)">
          <animate attributeName="r" values="8;15;8" dur="2.4s" repeatCount="indefinite"/>
          <animate attributeName="opacity" values="0.8;0.15;0.8" dur="2.4s" repeatCount="indefinite"/>
        </circle>
        <animateMotion dur="6s" repeatCount="indefinite" rotate="auto">
          <mpath href="#activeArc"/>
        </animateMotion>
      </g>

      <text x="${x1}" y="118" text-anchor="start" font-size="13" font-weight="700" fill="#f2f6ff">${from}</text>
      <text x="${x1}" y="30" text-anchor="start" font-size="11" fill="#7f93ba">${a.city}</text>

      <text x="${x2}" y="118" text-anchor="end" font-size="13" font-weight="700" fill="#f2f6ff">${to}</text>
      <text x="${x2}" y="30" text-anchor="end" font-size="11" fill="#7f93ba">${b.city}</text>

      <text x="300" y="22" text-anchor="middle" font-size="11" fill="#7f93ba">${isArrival ? "INBOUND TO HYD" : "OUTBOUND FROM HYD"} · ${km.toLocaleString()} km · ~${dur}</text>
      <text x="300" y="42" text-anchor="middle" font-size="12" font-weight="600" fill="#38bdf8">${aircraft || `${speedKts} · ${altTxt}`}</text>
    </svg>
  `;
}