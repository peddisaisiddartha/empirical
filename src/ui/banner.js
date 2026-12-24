// src/ui/banner.js
// Validation + error banner. Two jobs:
//   1) validateInputs(query) -> error message or null (before fetch)
//   2) renderBanner(state, els) -> shows/hides the red banner

const ICAO24_RE = /^[0-9a-f]{6}$/;
const STATION_RE = /^[A-Z0-9]{4}$/;

export function validateInputs(query) {
  const icao = (query.icao24 || "").trim().toLowerCase();
  const station = (query.station || "").trim().toUpperCase();

  if (!ICAO24_RE.test(icao)) {
    return "icao24 must be 6 hex characters (e.g., a8083c).";
  }
  if (!STATION_RE.test(station)) {
    return "station must be 4 uppercase characters (e.g., KJFK).";
  }
  return null;
}

export function renderBanner(state, els) {
  const msg = state.error || "";
  els.errorBanner.textContent = msg;
  els.errorBanner.classList.toggle("show", Boolean(msg));
}