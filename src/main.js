// src/main.js
// Entry point. Wires DOM, store subscriptions, UI renderers, and events.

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
  loadNotamTexts,
  setBoardFilter,
  setBoardSearch,
  selectFlight,
  closeDrawer,
  setDrawerTab,
} from "./state/store.js";

import { renderBadges } from "./ui/badges.js";
import { validateInputs, renderBanner } from "./ui/banner.js";
import { renderHeroCard } from "./ui/heroCard.js";
import { renderRouteArc } from "./ui/routeArc.js";
import { initBackgroundScene, setBgMood } from "./ui/bgScene.js";
import { initReplayDeck, renderReplayDeck, loadFixtureFile } from "./ui/replayDeck.js";
import { renderTopBar, startClock } from "./ui/topBar.js";
import { renderTimeline } from "./ui/timeline.js";
import { renderRotation } from "./ui/rotation.js";
import { renderNotamPanel } from "./ui/notamPanel.js";
import { renderGateNav } from "./ui/gateNav.js";
import { renderFoodRow } from "./ui/foodRow.js";
import { renderEventLog } from "./ui/eventLog.js";
import { renderStatusStrip } from "./ui/statusStrip.js";
import { renderVohsBoard } from "./ui/vohsBoard.js";
import { renderFlightDetail } from "./ui/flightDetail.js";
import { initAutoSim, renderAutoSim } from "./ui/autoSim.js";
import { initShortcuts } from "./ui/shortcuts.js";

const FIXTURE_URL = "./fixtures/snapshots.jsonl";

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
  vohsBoard: $("vohsBoard"),
  vohsSearch: $("vohsSearch"),
  vohsFilters: $("vohsFilters"),
  fdCloseBtn: $("fdCloseBtn"),
  fdBackdrop: $("fdBackdrop"),
  fdTabs: $("fdTabs"),
  flightDetailDrawer: $("flightDetailDrawer"),
  fdTitle: $("fdTitle"),
  fdRoute: $("fdRoute"),
  fdAircraft: $("fdAircraft"),
  fdHistory: $("fdHistory"),
  fdPerf: $("fdPerf"),
  fdNotams: $("fdNotams"),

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

  gateNav: $("gateNav"),
  gateRouteLabel: $("gateRouteLabel"),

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

  // overlay
  shortcutsOverlay: $("shortcutsOverlay"),
};

/* ---------- render on every store change ---------- */

function render(state) {
  renderBadges(state, els);
  renderBanner(state, els);
  renderTopBar(state, els);
  renderStatusStrip(state, els);
  renderVohsBoard(state, els);
  renderFlightDetail(state, els);
  if (els.fdBackdrop) {
    els.fdBackdrop.classList.toggle("show", !!state.drawerOpen && !!state.selectedFlight?.deep);
  }
  renderHeroCard(state, els);
  renderRouteArc(state, els);
  setBgMood(state.timelineComputed?.state || "nominal");
  renderTimeline(state, els);
  renderRotation(state, els);
  renderNotamPanel(state, els);
  renderGateNav(state, els);
  renderFoodRow(state, els);
  renderReplayDeck(state, els);
  renderAutoSim(state, els);
  renderEventLog(state, els);
  renderWatchlist(state, els);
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

// Close flight detail drawer on Esc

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

/* ---------- clock + boot ---------- */

startClock(els);

initBackgroundScene();

const NOTAMS_URL = "./fixtures/notams.json";

const VOHS_URL = "./fixtures/vohs-flights.json";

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