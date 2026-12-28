// src/ui/skySight.js
// Sky Sight: live ADS-B sky projection from VOHS T4 or user's GPS location,
// compass/manual heading, tap-to-catch, direct browser ADS-B fetch for GPS mode.

import { getState, catchPlane } from "../state/store.js";

const VOHS_OBSERVER = {
  lat: 17.2403,
  lon: 78.4294,
  label: "VOHS T4 · Hyderabad",
};

const FOV_DEG = 75;
const RADIUS_NM = 80;

let headingDeg = 0;
let compassAttached = false;
let elsRef = null;
let dragX = null;
let dragStartHeading = 0;

let useGps = false;
let gpsObserver = null;
let gpsPlanes = [];
let gpsLoading = false;
let gpsMsg = "";

function norm360(d) {
  return ((Number(d) || 0) % 360 + 360) % 360;
}

function norm180(d) {
  let x = norm360(d);
  if (x > 180) x -= 360;
  return x;
}

function toRad(d) {
  return (d * Math.PI) / 180;
}

function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

function bearingDeg(lat1, lon1, lat2, lon2) {
  const φ1 = toRad(lat1);
  const φ2 = toRad(lat2);
  const Δλ = toRad(lon2 - lon1);
  const y = Math.sin(Δλ) * Math.cos(φ2);
  const x =
    Math.cos(φ1) * Math.sin(φ2) -
    Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ);
  return norm360((Math.atan2(y, x) * 180) / Math.PI);
}

function elevationDeg(altitudeFt, distKm) {
  if (altitudeFt == null || distKm <= 0) return 0;
  const altM = Number(altitudeFt) * 0.3048;
  const distM = distKm * 1000;
  return (Math.atan2(altM, distM) * 180) / Math.PI;
}

function escapeXml(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function fmtAlt(ft) {
  if (ft == null) return "--";
  if (ft >= 18000) return `FL${String(Math.round(ft / 100)).padStart(3, "0")}`;
  return `${Math.round(ft).toLocaleString()}ft`;
}

function fmtDist(nm) {
  return `${nm.toFixed(1)}NM`;
}

function parseAdsbList(data) {
  const list = data?.ac || data?.aircraft || [];
  return list
    .map((ac) => {
      const hex = String(ac.hex || "").toLowerCase();
      const lat = Number(ac.lat);
      const lon = Number(ac.lon);
      if (!hex || !Number.isFinite(lat) || !Number.isFinite(lon)) return null;

      let alt = null;
      if (typeof ac.alt_baro === "number") alt = Math.round(ac.alt_baro);
      else if (typeof ac.alt_baro === "string" && ac.alt_baro.toLowerCase() === "ground") alt = 0;

      return {
        icao24: hex,
        callsign: (ac.flight || "").trim() || hex.toUpperCase(),
        flight: (ac.flight || "").trim(),
        altitude_ft: alt,
        velocity_kts: typeof ac.gs === "number" ? Math.round(ac.gs) : null,
        heading_deg: typeof ac.track === "number" ? Math.round(ac.track) : null,
        lat,
        lon,
      };
    })
    .filter(Boolean);
}

async function fetchDirectNearby(lat, lon) {
  const urls = [
    `https://api.adsb.lol/v2/point/${lat.toFixed(4)}/${lon.toFixed(4)}/${RADIUS_NM}`,
    `https://opendata.adsb.fi/api/v2/lat/${lat.toFixed(4)}/lon/${lon.toFixed(4)}/dist/${RADIUS_NM}`,
    `https://api.airplanes.live/v2/point/${lat.toFixed(4)}/${lon.toFixed(4)}/${RADIUS_NM}`,
  ];

  for (const url of urls) {
    try {
      const res = await fetch(url);
      if (!res.ok) continue;
      const data = await res.json();
      const planes = parseAdsbList(data);
      if (planes.length > 0) return planes;
    } catch (_) {}
  }
  return [];
}

function loadFromGps() {
  if (!navigator.geolocation) {
    gpsMsg = "Geolocation not supported on this browser";
    if (elsRef) renderSkySight(getState(), elsRef);
    return;
  }

  gpsLoading = true;
  gpsMsg = "Getting your location…";
  if (elsRef) renderSkySight(getState(), elsRef);

  navigator.geolocation.getCurrentPosition(
    async (pos) => {
      const lat = Number(pos.coords.latitude);
      const lon = Number(pos.coords.longitude);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
        gpsLoading = false;
        gpsMsg = "Invalid GPS coordinates";
        if (elsRef) renderSkySight(getState(), elsRef);
        return;
      }

      gpsObserver = {
        lat,
        lon,
        label: `My Location · ${lat.toFixed(2)}, ${lon.toFixed(2)}`,
      };
      useGps = true;
      gpsMsg = "Fetching live aircraft around you…";
      if (elsRef) renderSkySight(getState(), elsRef);

      const planes = await fetchDirectNearby(lat, lon);
      gpsPlanes = planes;
      gpsLoading = false;
      gpsMsg = planes.length
        ? `${planes.length} live aircraft within ${RADIUS_NM} NM`
        : `No live aircraft within ${RADIUS_NM} NM right now`;
      if (elsRef) renderSkySight(getState(), elsRef);
    },
    (err) => {
      gpsLoading = false;
      gpsMsg = `Location permission failed (${err?.message || "denied"})`;
      if (elsRef) renderSkySight(getState(), elsRef);
    },
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 15000 }
  );
}

function updateHeadingUI() {
  if (!elsRef) return;
  if (elsRef.skyHeadingRange) elsRef.skyHeadingRange.value = String(Math.round(headingDeg));
  if (elsRef.skyHeadingLabel) elsRef.skyHeadingLabel.textContent = `${Math.round(headingDeg)}°`;
}

function applyHeading(deg) {
  headingDeg = norm360(deg);
  updateHeadingUI();
  if (elsRef) renderSkySight(getState(), elsRef);
}

function onOrientation(e) {
  let h = null;
  if (typeof e.webkitCompassHeading === "number") h = e.webkitCompassHeading;
  else if (typeof e.alpha === "number") h = 360 - e.alpha;
  if (h != null && Number.isFinite(h)) applyHeading(h);
}

export function initSkySight(els) {
  elsRef = els;
  if (!els.skySightView) return;

  const locBtn = els.skyLocBtn || document.getElementById("skyLocBtn");
  const vohsBtn = els.skyVohsBtn || document.getElementById("skyVohsBtn");

  updateHeadingUI();

  if (els.skyHeadingRange) {
    els.skyHeadingRange.addEventListener("input", (e) => {
      applyHeading(Number(e.target.value));
    });
  }

  if (locBtn) {
    locBtn.addEventListener("click", () => {
      locBtn.classList.add("active");
      if (vohsBtn) vohsBtn.classList.remove("active");
      loadFromGps();
    });
  }

  if (vohsBtn) {
    vohsBtn.addEventListener("click", () => {
      useGps = false;
      gpsObserver = null;
      gpsMsg = "";
      vohsBtn.classList.add("active");
      if (locBtn) locBtn.classList.remove("active");
      renderSkySight(getState(), elsRef);
    });
  }

  if (els.skyCompassBtn) {
    els.skyCompassBtn.addEventListener("click", async () => {
      try {
        if (
          typeof DeviceOrientationEvent !== "undefined" &&
          typeof DeviceOrientationEvent.requestPermission === "function"
        ) {
          const res = await DeviceOrientationEvent.requestPermission();
          if (res !== "granted") {
            els.skyCompassBtn.textContent = "Compass denied";
            return;
          }
        }
        if (!compassAttached) {
          window.addEventListener("deviceorientation", onOrientation, true);
          compassAttached = true;
        }
        els.skyCompassBtn.textContent = "Compass ON";
        els.skyCompassBtn.classList.add("active");
      } catch (_) {
        els.skyCompassBtn.textContent = "Compass unavailable";
      }
    });
  }

  els.skySightView.addEventListener("pointerdown", (e) => {
    if (e.target.closest && e.target.closest(".sky-plane")) return;
    dragX = e.clientX;
    dragStartHeading = headingDeg;
    if (els.skySightView.setPointerCapture) {
      try { els.skySightView.setPointerCapture(e.pointerId); } catch (_) {}
    }
  });

  window.addEventListener("pointermove", (e) => {
    if (dragX == null) return;
    const dx = e.clientX - dragX;
    applyHeading(dragStartHeading - dx * 0.35);
  });

  window.addEventListener("pointerup", () => { dragX = null; });
  window.addEventListener("pointercancel", () => { dragX = null; });
}

export function renderSkySight(state, els) {
  if (!els.skySightView) return;
  elsRef = els;

  const usingGps = useGps && gpsObserver;
  const observer = usingGps ? gpsObserver : VOHS_OBSERVER;
  const planes = usingGps ? gpsPlanes : (Array.isArray(state.liveVohs) ? state.liveVohs : []);

  const caughtList = Array.isArray(state.caughtPlanes) ? state.caughtPlanes : [];
  const caughtIds = new Set(caughtList.map((p) => String(p.icao24 || "").toLowerCase()));

  const W = 600;
  const H = 300;
  const horizonY = 262;
  const centerX = 300;
  const spanX = 265;

  const inView = [];

  for (const ac of planes) {
    if (ac.lat == null || ac.lon == null) continue;
    const lat = Number(ac.lat);
    const lon = Number(ac.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;

    const distKm = haversineKm(observer.lat, observer.lon, lat, lon);
    const distNm = distKm / 1.852;
    const brg = bearingDeg(observer.lat, observer.lon, lat, lon);
    const rel = norm180(brg - headingDeg);

    if (Math.abs(rel) > FOV_DEG) continue;

    const elev = Math.max(0, Math.min(85, elevationDeg(ac.altitude_ft, distKm)));
    const x = centerX + (rel / FOV_DEG) * spanX;
    const y = horizonY - (elev / 85) * (horizonY - 26);

    inView.push({ ac, rel, distNm, elev, x, y });
  }

  inView.sort((a, b) => a.distNm - b.distNm);
  const shown = inView.slice(0, 18);

  const planesSvg = shown.map(({ ac, x, y, distNm }) => {
    const cs = ac.callsign || ac.flight || String(ac.icao24 || "").toUpperCase();
    const alt = fmtAlt(ac.altitude_ft);
    const track = Number(ac.heading_deg ?? ac.track ?? 0);
    const hdgRel = track - headingDeg;
    const icao = String(ac.icao24 || "").toLowerCase();
    const caught = caughtIds.has(icao);

    return `<g class="sky-plane${caught ? " caught" : ""}" data-icao="${escapeXml(icao)}" transform="translate(${x.toFixed(1)},${y.toFixed(1)})">
      <circle r="12" fill="${caught ? "rgba(16,185,129,0.25)" : "rgba(56,189,248,0.18)"}"/>
      <g transform="rotate(${hdgRel.toFixed(1)})">
        <path d="M0,-8 L5,5 L0,2.5 L-5,5 Z" fill="${caught ? "#6ee7b7" : "#f2f6ff"}" stroke="#38bdf8" stroke-width="1"/>
      </g>
      <text x="0" y="-16" text-anchor="middle" font-size="9.5" font-family="var(--font-mono)" font-weight="700" fill="#f2f6ff">${escapeXml(cs)}</text>
      <text x="0" y="19" text-anchor="middle" font-size="8.5" font-family="var(--font-mono)" fill="#9fb4d8">${escapeXml(alt)} · ${fmtDist(distNm)}</text>
    </g>`;
  }).join("");

  const ticks = [];
  for (let deg = 0; deg < 360; deg += 30) {
    const rel = norm180(deg - headingDeg);
    if (Math.abs(rel) > FOV_DEG) continue;
    const x = centerX + (rel / FOV_DEG) * spanX;
    const label =
      deg === 0 ? "N" :
      deg === 90 ? "E" :
      deg === 180 ? "S" :
      deg === 270 ? "W" : String(deg);

    ticks.push(
      `<line x1="${x.toFixed(1)}" y1="${horizonY - 6}" x2="${x.toFixed(1)}" y2="${horizonY + 6}" stroke="rgba(120,180,255,0.35)" stroke-width="1"/>`
    );
    ticks.push(
      `<text x="${x.toFixed(1)}" y="${horizonY + 20}" text-anchor="middle" font-size="9" font-family="var(--font-mono)" fill="#7f93ba">${label}</text>`
    );
  }

  const emptyMsg =
    shown.length === 0
      ? `<text x="${centerX}" y="130" text-anchor="middle" font-size="11.5" font-family="var(--font-mono)" fill="#7f93ba">${escapeXml(gpsLoading ? gpsMsg : (gpsMsg || "No live aircraft in this slice of sky — rotate view or enable compass"))}</text>`
      : "";

  els.skySightView.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" width="100%" height="300" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Sky Sight live sky view">
      <defs>
        <linearGradient id="skyBg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#02050c"/>
          <stop offset="60%" stop-color="#07142a"/>
          <stop offset="100%" stop-color="#0d2242"/>
        </linearGradient>
        <radialGradient id="horizonGlow" cx="50%" cy="88%" r="60%">
          <stop offset="0%" stop-color="rgba(56,189,248,0.25)"/>
          <stop offset="100%" stop-color="rgba(56,189,248,0)"/>
        </radialGradient>
      </defs>
      <rect width="${W}" height="${H}" fill="url(#skyBg)" rx="10"/>
      <rect width="${W}" height="${H}" fill="url(#horizonGlow)" rx="10"/>
      <line x1="20" y1="${horizonY}" x2="${W - 20}" y2="${horizonY}" stroke="rgba(120,180,255,0.35)" stroke-width="1.5"/>
      ${ticks.join("")}
      ${planesSvg}
      ${emptyMsg}
      <text x="${centerX}" y="18" text-anchor="middle" font-size="10" font-family="var(--font-mono)" fill="#38bdf8">SKY SIGHT · ${escapeXml(observer.label)} · HDG ${Math.round(headingDeg)}°</text>
    </svg>
  `;

  if (els.skySightMeta) {
    els.skySightMeta.textContent = `${observer.label} · ${shown.length} in view · ${planes.length} live`;
  }
  if (els.skyCaughtCount) {
    els.skyCaughtCount.textContent = `${caughtList.length} caught`;
  }
  updateHeadingUI();

  if (els.skySightList) {
    const recent = caughtList.slice(0, 6);
    els.skySightList.innerHTML = recent.length
      ? recent.map((p) =>
          `<span class="chip active" title="${escapeXml(p.caughtAt || "")}">${escapeXml(p.callsign || p.icao24)} · ${escapeXml(p.rarity?.label || "SPOTTED")}</span>`
        ).join("")
      : `<span class="faint mono">Tap a live aircraft in the sky view to catch it.</span>`;
  }

  els.skySightView.querySelectorAll(".sky-plane").forEach((g) => {
    g.addEventListener("click", (e) => {
      e.stopPropagation();
      const icao = String(g.dataset.icao || "").toLowerCase();
      const ac = planes.find((p) => String(p.icao24 || "").toLowerCase() === icao);
      if (ac) catchPlane(ac);
    });
  });
}