// src/main.js
// Entry point. Wires DOM, store subscriptions, UI renderers, Terminal Navigator & Boarding Pass.

import {
  getState,
  subscribe,
  setQuery,
  setError,
  setPlaying,
  beginLiveFetch,
  applyLiveTelemetry,
  applyLiveError,
  applyDelay,
  applySecuritySurge,
  applyNotamReroute,
  resetScenarios,
  toggleWatch,
  loadVohsFlights,
  loadLiveVohs,
  loadRotationChains,
  loadNotamTexts,
  setBoardFilter,
  setBoardSearch,
  selectFlight,
  closeDrawer,
  setDrawerTab,
  syncBackendHealth,
} from "./state/store.js";

import { renderBadges } from "./ui/badges.js";
import { validateInputs, renderBanner } from "./ui/banner.js";
import { renderHeroCard } from "./ui/heroCard.js";
import { renderRouteArc } from "./ui/routeArc.js";
import { initReplayDeck, renderReplayDeck, loadFixtureFile } from "./ui/replayDeck.js";
import { renderTopBar, startClock } from "./ui/topBar.js";
import { renderTimeline } from "./ui/timeline.js";
import { renderRotation } from "./ui/rotation.js";
import { renderNotamPanel } from "./ui/notamPanel.js";
import { initTerminalNav, renderTerminalNav } from "./ui/terminalNav.js";
import { renderFoodRow } from "./ui/foodRow.js";
import { renderEventLog } from "./ui/eventLog.js";
import { renderStatusStrip } from "./ui/statusStrip.js";
import { initAutoSim, renderAutoSim } from "./ui/autoSim.js";
import { initShortcuts } from "./ui/shortcuts.js";
import { renderFlightDetail } from "./ui/flightDetail.js";
import { renderVohsBoard } from "./ui/vohsBoard.js";
import { renderBoardingPassCard } from "./ui/boardingPassCard.js";
import { renderWaitsPanel } from "./ui/waitsPanel.js";
import { renderLiveVohs } from "./ui/liveVohs.js";
import { renderRadarScope } from "./ui/radarScope.js";
import { renderRippleGraph } from "./ui/rippleGraph.js";
import { renderWaveRadar } from "./ui/waveRadar.js";
import { renderAmenitiesStrip } from "./ui/amenitiesStrip.js";
import { initItineraryModal, renderItineraryModal } from "./ui/itineraryModal.js";
import { initBackgroundScene, setBgMood } from "./ui/bgScene.js";
import { initSkySight, renderSkySight } from "./ui/skySight.js";
import { initFlexCard, renderFlexCard } from "./ui/flexCard.js";

const FIXTURE_URL = "./fixtures/snapshots.jsonl";
const VOHS_URL = "./fixtures/vohs-flights.json";
const NOTAMS_URL = "./fixtures/notams.json";
const PROXY_BASE = "https://empirical-api-fjhg.onrender.com";
const CHAINS_URL = "./fixtures/vohs-rotation-chains.json";

const $ = (id) => document.getElementById(id);

const els = {
  // top bar
  tickerTrack: $("tickerTrack"),
  clock: $("clock"),
  sourcePill: $("sourcePill"),
  cachePill: $("cachePill"),
  updatedPill: $("updatedPill"),

  // status strip
  statusStrip: $("statusStrip"),
  statusDot: $("statusDot"),
  statusLabel: $("statusLabel"),
  statusCounters: $("statusCounters"),

  // left rail
  proxyUrl: $("proxyUrl"),
  icao24: $("icao24"),
  station: $("station"),
  fetchBtn: $("fetchBtn"),
  errorBanner: $("errorBanner"),
  watchlistChips: $("watchlistChips"),
  scnDelay: $("scnDelay"),
  scnSecurity: $("scnSecurity"),
  scnNotam: $("scnNotam"),
  scnReset: $("scnReset"),
  autoSimToggle: $("autoSimToggle"),

  // stage
  vohsBoard: $("vohsBoard"),
  vohsSearch: $("vohsSearch"),
  vohsFilters: $("vohsFilters"),

  heroCallsign: $("heroCallsign"),
  heroRoute: $("heroRoute"),
  heroPhase: $("heroPhase"),
  heroMeta: $("heroMeta"),
  heroRouteArc: $("heroRouteArc"),
  heroPhoto: $("heroPhoto"),
  heroAlt: $("heroAlt"),
  heroSpeed: $("heroSpeed"),
  heroHeading: $("heroHeading"),
  heroEta: $("heroEta"),

  timelineState: $("timelineState"),
  timelineRail: $("timelineRail"),

  rotIn: $("rotIn"),
  rotTurn: $("rotTurn"),
  rotOut: $("rotOut"),

  notamCount: $("notamCount"),
  notamPanel: $("notamPanel"),

  // Terminal Navigator + Boarding Pass
  gateRouteLabel: $("gateRouteLabel"),
  bpWalletCard: $("bpWalletCard"),
  waitsSummary: $("waitsSummary"),
  waitsPanel: $("waitsPanel"),
  liveVohsMeta: $("liveVohsMeta"),
  liveVohsStrip: $("liveVohsStrip"),
  radarScope: $("radarScope"),
  ripplePanel: $("ripplePanel"),
  waveRadar: $("waveRadar"),
  amenitiesStrip: $("amenitiesStrip"),
  skySightMeta: $("skySightMeta"),
  skyCompassBtn: $("skyCompassBtn"),
  skyHeadingRange: $("skyHeadingRange"),
  skyHeadingLabel: $("skyHeadingLabel"),
  skyFlexBtn: $("skyFlexBtn"),
  skyCaughtCount: $("skyCaughtCount"),
  skySightView: $("skySightView"),
  skySightList: $("skySightList"),
  flexModal: $("flexModal"),
  flexCardPreview: $("flexCardPreview"),
  flexDownloadBtn: $("flexDownloadBtn"),
  flexShareBtn: $("flexShareBtn"),
  flexCloseBtn: $("flexCloseBtn"),
  itineraryBtn: $("itineraryBtn"),
  itineraryModal: $("itineraryModal"),
  itineraryContent: $("itineraryContent"),
  itineraryCopyBtn: $("itineraryCopyBtn"),
  itineraryPrintBtn: $("itineraryPrintBtn"),
  itineraryCloseBtn: $("itineraryCloseBtn"),
  bpUploadBtn: $("bpUploadBtn"),
  bpFileInput: $("bpFileInput"),
  bpDemoBtn: $("bpDemoBtn"),
  bpTextInput: $("bpTextInput"),
  bpParseBtn: $("bpParseBtn"),
  bpStatus: $("bpStatus"),
  bpPreview: $("bpPreview"),
  tnOriginSelect: $("tnOriginSelect"),
  tnModes: $("tnModes"),
  tnLayers: $("tnLayers"),
  tnZoomIn: $("tnZoomIn"),
  tnZoomOut: $("tnZoomOut"),
  tnZoomFit: $("tnZoomFit"),
  tnZoomReset: $("tnZoomReset"),
  tnZoomBadge: $("tnZoomBadge"),
  tnMap: $("tnMap"),
  tnSteps: $("tnSteps"),

  foodRow: $("foodRow"),
  foodState: $("foodState"),

  // right rail
  loadFixtureBtn: $("loadFixtureBtn"),
  toggleJsonBtn: $("toggleJsonBtn"),
  scrubber: $("scrubber"),
  frameLabel: $("frameLabel"),
  playBtn: $("playBtn"),
  speedSelect: $("speedSelect"),
  jsonView: $("jsonView"),
  eventLog: $("eventLog"),

  // bottom bar
  bbSource: $("bbSource"),
  bbLastGood: $("bbLastGood"),
  bbErrors: $("bbErrors"),
  bbStation: $("bbStation"),

  // drawer + overlay
  flightDetailDrawer: $("flightDetailDrawer"),
  fdBackdrop: $("fdBackdrop"),
  fdTabs: $("fdTabs"),
  fdTitle: $("fdTitle"),
  fdRoute: $("fdRoute"),
  fdAircraft: $("fdAircraft"),
  fdHistory: $("fdHistory"),
  fdPerf: $("fdPerf"),
  fdNotams: $("fdNotams"),
  fdCloseBtn: $("fdCloseBtn"),
  shortcutsOverlay: $("shortcutsOverlay"),
};

/* ---------- render on every store change ---------- */

function render(state) {
  renderBadges(state, els);
  renderBanner(state, els);
  renderTopBar(state, els);
  renderStatusStrip(state, els);
  renderVohsBoard(state, els);
  renderBoardingPassCard(state, els);
  renderHeroCard(state, els);
  renderRouteArc(state, els);
  renderTimeline(state, els);
  renderRotation(state, els);
  renderNotamPanel(state, els);
  renderTerminalNav(state, els);
  renderFoodRow(state, els);
  renderReplayDeck(state, els);
  renderAutoSim(state, els);
  renderEventLog(state, els);
  renderWatchlist(state, els);
  renderLiveVohs(state, els);
  renderRadarScope(state, els);
  renderWaitsPanel(state, els);
  renderAmenitiesStrip(state, els);
  renderSkySight(state, els);
  renderFlexCard(state, els);
  renderRippleGraph(state, els);
  renderWaveRadar(state, els);
  renderItineraryModal(state, els);
  renderFlightDetail(state, els);

  // React 3D aviation background mood
  setBgMood(state.timelineComputed?.state || "nominal");

  // Backdrop for mobile bottom sheet
  if (els.fdBackdrop) {
    els.fdBackdrop.classList.toggle("show", !!state.drawerOpen && !!state.selectedFlight?.deep);
  }
}

subscribe(render);

/* ---------- watchlist chips ---------- */

function renderWatchlist(state, els) {
  const list = state.watchlist || [];
  els.watchlistChips.innerHTML = "";
  if (list.length === 0) {
    const empty = document.createElement("span");
    empty.className = "faint mono";
    empty.textContent = "none";
    els.watchlistChips.appendChild(empty);
    return;
  }
  for (const hex of list) {
    const chip = document.createElement("span");
    chip.className = "chip" + (state.query?.icao24 === hex ? " active" : "");
    chip.textContent = hex;
    chip.title = "click to load";
    chip.addEventListener("click", () => {
      els.icao24.value = hex;
      setQuery({ icao24: hex });
      els.fetchBtn.click();
    });
    els.watchlistChips.appendChild(chip);
  }
}

/* ---------- replay deck ---------- */

initReplayDeck(els, FIXTURE_URL);

/* ---------- Terminal Navigator + Boarding Pass ---------- */

initTerminalNav(els);
initItineraryModal(els);
initSkySight(els);
initFlexCard(els);

/* ---------- scenario buttons ---------- */

els.scnDelay.addEventListener("click", () => applyDelay(25));
els.scnSecurity.addEventListener("click", () => applySecuritySurge(20));
els.scnNotam.addEventListener("click", () => applyNotamReroute());
els.scnReset.addEventListener("click", () => resetScenarios());

/* ---------- auto-sim + shortcuts ---------- */

initAutoSim(els);
initShortcuts(els, els.fetchBtn);

/* ---------- VOHS board search + filter pills ---------- */

if (els.vohsFilters) {
  els.vohsFilters.addEventListener("click", (e) => {
    const btn = e.target.closest(".vohs-filter-btn");
    if (!btn) return;
    setBoardFilter(btn.dataset.filter || "all");
  });
}

if (els.vohsSearch) {
  els.vohsSearch.addEventListener("input", (e) => {
    setBoardSearch(e.target.value);
  });
}

/* ---------- flight detail drawer close + tabs ---------- */

if (els.fdBackdrop) {
  els.fdBackdrop.addEventListener("click", () => closeDrawer());
}
if (els.fdTabs) {
  els.fdTabs.addEventListener("click", (e) => {
    const btn = e.target.closest(".fd-tab-btn");
    if (!btn) return;
    setDrawerTab(btn.dataset.tab || "overview");
  });
}
if (els.fdCloseBtn) {
  els.fdCloseBtn.addEventListener("click", () => closeDrawer());
}
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeDrawer();
});

/* ---------- fetch button ---------- */

els.fetchBtn.addEventListener("click", async () => {
  const base = els.proxyUrl.value.trim().replace(/\/+$/, "");
  const query = {
    icao24: els.icao24.value.trim().toLowerCase(),
    station: els.station.value.trim().toUpperCase(),
  };
  els.icao24.value = query.icao24;
  els.station.value = query.station;
  setQuery(query);

  const err = validateInputs(query);
  if (err) { setError(err); return; }

  els.fetchBtn.disabled = true;
  els.fetchBtn.textContent = "Fetching...";
  beginLiveFetch();

  try {
    // Use already-fetched live VOHS ADS-B aircraft first (avoids 429)
    const liveMatch = (getState().liveVohs || []).find(
      (ac) => String(ac.icao24 || "").toLowerCase() === query.icao24
    );
    if (liveMatch) {
      applyLiveTelemetry({
        source: getState().liveVohsSource || "adsb-fi",
        icao24: liveMatch.icao24,
        callsign: liveMatch.callsign || liveMatch.flight || query.icao24.toUpperCase(),
        station: query.station,
        origin: "VOHS",
        destination: "LIVE",
        altitude_ft: liveMatch.altitude_ft,
        velocity_kts: liveMatch.velocity_kts,
        heading_deg: liveMatch.heading_deg,
        eta: "--",
        cached: false,
      });
      els.fetchBtn.disabled = false;
      els.fetchBtn.textContent = "Save & Fetch";
      return;
    }
    const url = `${base}/api/hero-flight?icao24=${query.icao24}&station=${query.station}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    applyLiveTelemetry(data);
  } catch (e) {
    applyLiveError(`Fetch failed: ${e.message || e}`);
  } finally {
    els.fetchBtn.disabled = false;
    els.fetchBtn.textContent = "Save & Fetch";
  }
});

/* ---------- clock, 3D scene + boot ---------- */

startClock(els);
let liveRetryTimer = null;
let liveIntervalTimer = null;

async function refreshLiveVohs() {
  const ctrl = new AbortController();
  const timeoutId = setTimeout(() => ctrl.abort(), 15000);

  try {
    const res = await fetch(`${PROXY_BASE}/api/vohs-live`, { signal: ctrl.signal });
    clearTimeout(timeoutId);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    loadLiveVohs(data);

    // If we got real contacts, settle into 30s polling
    if (data?.flights?.length > 0) {
      if (liveRetryTimer) { clearTimeout(liveRetryTimer); liveRetryTimer = null; }
      if (!liveIntervalTimer) {
        liveIntervalTimer = setInterval(refreshLiveVohs, 30000);
      }
      return;
    }
  } catch (_) {
    clearTimeout(timeoutId);
    loadLiveVohs({ source: "proxy-stub", flights: [], fallback_reason: "backend_waking_or_unreachable" });
  }

  // Retry in 4s until Render wakes or contacts appear
  if (!liveRetryTimer) {
    liveRetryTimer = setTimeout(() => {
      liveRetryTimer = null;
      refreshLiveVohs();
    }, 4000);
  }
}

refreshLiveVohs();
syncBackendHealth();
setInterval(refreshLiveVohs, 30000);
initBackgroundScene();

Promise.all([
  loadFixtureFile(FIXTURE_URL),
  fetch(VOHS_URL).then((r) => {
    if (!r.ok) throw new Error(`VOHS HTTP ${r.status}`);
    return r.json();
  }).then((data) => loadVohsFlights(data.flights || [])),
  fetch(NOTAMS_URL).then((r) => {
    if (!r.ok) throw new Error(`NOTAM HTTP ${r.status}`);
    return r.json();
  }).then((data) => loadNotamTexts(data.notams || {})),
  fetch(CHAINS_URL).then((r) => {
    if (!r.ok) throw new Error(`Chains HTTP ${r.status}`);
    return r.json();
  }).then((data) => loadRotationChains(data)),
])
  .then(() => {
    selectFlight("EY353");
    render(getState());
    if (window.innerWidth <= 1100) {
      closeDrawer();
    }
  })
  .catch((e) => {
    console.error("[boot] load failed:", e);
    render(getState());
  });