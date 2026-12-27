// src/ui/radarScope.js
// Live VOHS (RGIA) Approach Radar Scope using /api/vohs-live ADS-B contacts.

const CENTER = { lat: 17.2403, lon: 78.4294 }; // VOHS RGIA
const KM_PER_LAT = 111.32;
const KM_PER_LON = 111.32 * Math.cos((CENTER.lat * Math.PI) / 180);
const MAX_NM = 80;
const MAX_KM = MAX_NM * 1.852;
const SIZE = 520;
const CX = SIZE / 2;
const CY = SIZE / 2;
const R = 215;

function project(lat, lon) {
    if (lat == null || lon == null) return null;
    const dxKm = (lon - CENTER.lon) * KM_PER_LON;
    const dyKm = (lat - CENTER.lat) * KM_PER_LAT;
    const km = Math.hypot(dxKm, dyKm);
    if (km > MAX_KM) return null;
    const ratio = km / MAX_KM;
    const theta = Math.atan2(dxKm, dyKm); // 0 = North, clockwise
    return {
        x: CX + Math.sin(theta) * ratio * R,
        y: CY - Math.cos(theta) * ratio * R,
        km,
        nm: km / 1.852,
        inRange: true,
    };
}

function altitudeColor(alt) {
    if (alt == null) return "var(--muted)";
    if (alt > 25000) return "var(--accent)";
    if (alt > 8000) return "var(--warn)";
    return "var(--ok)";
}

function fmtAlt(alt) {
    if (alt == null) return "GND";
    if (alt === 0) return "GND";
    if (alt >= 18000) return `FL${String(Math.round(alt / 100)).padStart(3, "0")}`;
    return `${alt.toLocaleString()}ft`;
}

export function renderRadarScope(state, els) {
    if (!els.radarScope) return;
    const contacts = state.liveVohs || [];
    const src = state.liveVohsSource || "--";

    // Range rings (15, 30, 45, 60, 80 NM)
    const rings = [15, 30, 45, 60, 80]
        .map((nm) => {
            const rr = (nm / MAX_NM) * R;
            return `
        <circle cx="${CX}" cy="${CY}" r="${rr.toFixed(1)}" fill="none"
                stroke="rgba(120,180,255,0.18)" stroke-width="1" stroke-dasharray="${nm === 60 ? "" : "3 4"}"/>
        <text x="${CX + 5}" y="${(CY - rr + 12).toFixed(1)}" font-size="9"
              font-family="var(--font-mono)" fill="var(--faint)">${nm}NM</text>
      `;
        })
        .join("");

    // Compass labels
    const compass = [
        ["N", CX, CY - R - 8],
        ["E", CX + R + 10, CY + 3],
        ["S", CX, CY + R + 16],
        ["W", CX - R - 12, CY + 3],
    ]
        .map(
            ([lbl, x, y]) =>
                `<text x="${x}" y="${y}" text-anchor="middle" font-size="11" font-weight="700"
               font-family="var(--font-mono)" fill="var(--muted)">${lbl}</text>`
        )
        .join("");

    // Runway 09/27 axis (east-west)
    const rwyHalf = 28;
    const rwy = `
    <line x1="${CX - rwyHalf}" y1="${CY}" x2="${CX + rwyHalf}" y2="${CY}"
          stroke="#f2f6ff" stroke-width="3" stroke-linecap="round"/>
    <line x1="${CX - R}" y1="${CY}" x2="${CX + R}" y2="${CY}"
          stroke="rgba(56,189,248,0.16)" stroke-width="1" stroke-dasharray="4 5"/>
    <text x="${CX - rwyHalf - 22}" y="${CY + 4}" font-size="9" font-family="var(--font-mono)" fill="var(--accent)">09</text>
    <text x="${CX + rwyHalf + 6}" y="${CY + 4}" font-size="9" font-family="var(--font-mono)" fill="var(--accent)">27</text>
  `;

    // Aircraft blips
    const blips = contacts
        .map((ac) => {
            const p = project(ac.lat, ac.lon);
            if (!p) return "";
            const hdg = typeof ac.heading_deg === "number" ? ac.heading_deg : 0;
            const spd = typeof ac.velocity_kts === "number" ? ac.velocity_kts : 200;
            const vecLen = Math.max(10, Math.min(28, spd * 0.045));
            const rad = ((hdg - 90) * Math.PI) / 180;
            const vx = p.x + Math.cos(rad) * vecLen;
            const vy = p.y + Math.sin(rad) * vecLen;
            const col = altitudeColor(ac.altitude_ft);
            const cs = ac.callsign || ac.icao24.toUpperCase();

            return `
        <g class="radar-blip" data-hex="${ac.icao24}" style="cursor:pointer">
          <line x1="${p.x.toFixed(1)}" y1="${p.y.toFixed(1)}"
                x2="${vx.toFixed(1)}" y2="${vy.toFixed(1)}"
                stroke="${col}" stroke-width="1.6" opacity="0.85"/>
          <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4.5"
                  fill="${col}" stroke="#040812" stroke-width="1.5"/>
          <text x="${(p.x + 7).toFixed(1)}" y="${(p.y - 4).toFixed(1)}"
                font-size="9.5" font-family="var(--font-mono)" font-weight="700"
                fill="#f2f6ff">${cs}</text>
          <text x="${(p.x + 7).toFixed(1)}" y="${(p.y + 7).toFixed(1)}"
                font-size="8.5" font-family="var(--font-mono)"
                fill="var(--muted)">${fmtAlt(ac.altitude_ft)} · ${Math.round(p.nm)}NM</text>
        </g>
      `;
        })
        .join("");

    els.radarScope.innerHTML = `
    <div class="radar-wrap">
      <svg viewBox="0 0 ${SIZE} ${SIZE}" class="radar-svg" role="img" aria-label="Live VOHS Approach Radar">
        <defs>
          <radialGradient id="radarBg" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="rgba(16,45,85,0.35)"/>
            <stop offset="100%" stop-color="rgba(4,8,18,0.85)"/>
          </radialGradient>
        </defs>
        <circle cx="${CX}" cy="${CY}" r="${R}" fill="url(#radarBg)" stroke="rgba(56,189,248,0.35)" stroke-width="1.4"/>
        ${rings}
        ${compass}
        ${rwy}

        <!-- Rotating radar sweep -->
        <g transform="translate(${CX},${CY})">
          <line x1="0" y1="0" x2="0" y2="${-R}" stroke="rgba(56,189,248,0.55)" stroke-width="2">
            <animateTransform attributeName="transform" type="rotate" from="0" to="360" dur="5s" repeatCount="indefinite"/>
          </line>
        </g>

        <!-- Airport beacon -->
        <circle cx="${CX}" cy="${CY}" r="3.5" fill="#38bdf8"/>

        <!-- Live aircraft -->
        ${blips}
      </svg>

            <div class="radar-legend">
        <span class="mono dim">VOHS RGIA · Runway 09/27 · 60 NM radius</span>
        <span class="mono faint">${contacts.length} live contacts · ${src}</span>
        <span class="mono ${state.liveVohsStatus === "live" ? "" : "warn"}">
          ${state.liveVohsStatus === "live"
            ? "LIVE ADS-B tracking active"
            : state.liveVohsStatus === "stale"
                ? `Stale — keeping last good contacts (${state.liveVohsError || "retrying"})`
                : state.liveVohsStatus === "loading"
                    ? "Waking Render proxy / fetching live ADS-B…"
                    : `No contacts in 60NM right now (${state.liveVohsError || "empty"})`
        }
        </span>
        <div class="row wrap">
          <span class="pill live">CRUISE &gt;25k ft</span>
          <span class="pill stub">APPROACH 8k–25k</span>
          <span class="pill fixture">LOW / GND &lt;8k</span>
        </div>
      </div>
    </div>
  `;

    // Click blip -> load live aircraft into hero
    els.radarScope.querySelectorAll(".radar-blip").forEach((g) => {
        g.addEventListener("click", () => {
            const hex = g.dataset.hex;
            if (!hex) return;
            const icaoInput = document.getElementById("icao24");
            const stationInput = document.getElementById("station");
            const fetchBtn = document.getElementById("fetchBtn");
            if (icaoInput) icaoInput.value = hex;
            if (stationInput) stationInput.value = "VOHS";
            if (fetchBtn) fetchBtn.click();
        });
    });
}