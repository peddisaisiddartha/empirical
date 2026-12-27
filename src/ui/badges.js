// src/ui/badges.js
// Fills the three header pills: Source, Cache, Updated.
// Called by main.js on every store change.

const SOURCE_LABEL = {
  "opensky-oauth2": "OpenSky live",
  "adsb-lol": "ADS-B live",
  "adsb-one": "ADS-B live",
  "adsb-fi": "ADS-B live",
  "airplanes-live": "ADS-B live",
  "proxy-stub": "Proxy stub",
  "fixture": "Fixture",
};

const SOURCE_CLASS = {
  "opensky-oauth2": "live",
  "adsb-lol": "live",
  "adsb-one": "live",
  "adsb-fi": "live",
  "airplanes-live": "live",
  "proxy-stub": "stub",
  "fixture": "fixture",
};

function formatTime(iso) {
  if (!iso) return "--";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "--";
  return d.toLocaleTimeString();
}

export function renderBadges(state, els) {
  const src = state.source || "fixture";

  els.sourcePill.className = "pill " + (SOURCE_CLASS[src] || "fixture");
  els.sourcePill.textContent = SOURCE_LABEL[src] || "Fixture";

  const cacheText =
    state.cached === true ? "hit" :
      state.cached === false ? "miss" :
        "n/a";
  els.cachePill.textContent = "Cache: " + cacheText;

  els.updatedPill.textContent = "Updated: " + formatTime(state.updatedAt);
}