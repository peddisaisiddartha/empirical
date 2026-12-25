// Empirical — application state store.
// Single source of truth for telemetry, replay, passenger timeline,
// scenarios, NOTAMs, rotation, gate nav, food, and the event log.

const listeners = new Set();

const MAX_EVENTS = 50;

function nowHHMMSS() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

function addMinutes(timeStr, mins) {
  // timeStr is "HH:MM" or "HH:MM:SS"; returns same format + mins.
  if (!timeStr) return "--";
  const parts = timeStr.split(":").map(Number);
  const [h, m, s = 0] = parts;
  const base = new Date();
  base.setHours(h, m, s, 0);
  base.setMinutes(base.getMinutes() + mins);
  const p = (n) => String(n).padStart(2, "0");
  return parts.length === 3
    ? `${p(base.getHours())}:${p(base.getMinutes())}:${p(base.getSeconds())}`
    : `${p(base.getHours())}:${p(base.getMinutes())}`;
}

/* ---------- default timeline ----------
   Derived from the fixture's boarding time + nominal waits.
   Scenario buttons mutate the offsets. */
function nominalTimeline(boardTime = "08:35") {
  return {
    offsets: { bag: -75, sec: -55, food: -35, gate: -15 }, // relative to board time
    boardTime,
    securitySurge: 0,   // +min added to security wait
    inboundDelay: 0,    // +min added to everything (signed)
    notamReroute: false,
  };
}

function computeTimeline(tl) {
  // Returns display times for the 4 nodes + status.
  const shift = tl.inboundDelay;
  const secShift = tl.securitySurge;
  const t = (off, extra = 0) => addMinutes(tl.boardTime, off + shift + extra);

  const bag = t(tl.offsets.bag);
  const sec = t(tl.offsets.sec, secShift);
  const food = t(tl.offsets.food, secShift);
  const gate = t(tl.offsets.gate);

  // Status: red if security surge pushes food window past board, etc.
  const bagStatus = tl.inboundDelay > 0 ? "warn" : "ok";
  const secStatus = secShift > 0 ? "err" : "ok";
  const foodStatus = secShift > 0 ? "warn" : "ok";
  const gateStatus = tl.notamReroute ? "warn" : "ok";

  return {
    times: { bag, sec, food, gate },
    status: { bag: bagStatus, sec: secStatus, food: foodStatus, gate: gateStatus },
    state: tl.notamReroute ? "rerouted"
      : secShift > 0 ? "congested"
        : tl.inboundDelay > 0 ? "delayed"
          : "nominal",
  };
}

/* ---------- initial state ---------- */

const state = {
  fixtures: [],
  frameIndex: 0,

  hero: null,
  source: "fixture",
  cached: null,
  updatedAt: null,
  error: null,
  loading: false,

  playing: false,
  speedMs: 1000,

  query: { icao24: "", station: "" },
  watchlist: ["a8083c"],

  // new slices
  timeline: nominalTimeline(),
  rotation: { inbound: "--", turnaround: "--", outbound: "--" },
  notams: [],        // [{id, radius_nm, label, intersect:boolean}]
  gateNav: { from: "Security", to: "Gate B22", minutes: 6, nodes: [] },
  food: [],          // [{name, openUntil, fits:boolean}]
  eventLog: [],      // [{t, m, level}]
  errors: 0,
  autoSim: false,    // auto-simulation toggle
  // VOHS board
  vohsFlights: [],       // all flights from/to VOHS (basic + deep)
  selectedFlight: null,  // currently clicked flight object (deep or basic)
  boardFilter: "all",    // all | departures | arrivals | deep | delayed
  boardSearch: "",
  drawerOpen: false,
  drawerTab: "overview", // overview | history | notams
  notamTexts: {},        // id -> { id, title, text, severity }
};

/* ---------- pub/sub ---------- */

export function getState() {
  return state;
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function emit() {
  for (const fn of listeners) {
    try { fn(state); } catch (e) { console.error("[store]", e); }
  }
}

function set(patch) {
  Object.assign(state, patch);
  emit();
}

function logEvent(m, level = "info") {
  const entry = { t: nowHHMMSS(), m, level };
  state.eventLog = [entry, ...state.eventLog].slice(0, MAX_EVENTS);
}

/* ---------- fixtures / replay ---------- */

export function loadNotamTexts(map) {
  state.notamTexts = (map && typeof map === "object") ? map : {};
  emit();
}


export function setBoardFilter(filter) {
  state.boardFilter = filter || "all";
  emit();
}

export function setBoardSearch(q) {
  state.boardSearch = String(q || "");
  emit();
}


export function loadVohsFlights(flights) {
  state.vohsFlights = Array.isArray(flights) ? flights : [];
  logEvent(`VOHS board loaded: ${state.vohsFlights.length} flights`);
  emit();
}


export function loadFixtures(fixtures) {
  state.fixtures = Array.isArray(fixtures) ? fixtures : [];
  logEvent(`fixtures loaded: ${state.fixtures.length} frames`);
  if (state.fixtures.length === 0) {
    set({ frameIndex: 0, playing: false });
    return;
  }
  selectFrame(state.fixtures.length - 1);
}

export function selectFrame(index) {
  if (!state.fixtures.length) return;
  const i = Math.min(Math.max(index, 0), state.fixtures.length - 1);
  const snap = state.fixtures[i];

  // If the fixture carries a rotation/timeline, adopt it. Otherwise keep current.
  const baseTimeline = snap.board_time
    ? nominalTimeline(snap.board_time)
    : state.timeline;
  const computed = computeTimeline(baseTimeline);

  set({
    frameIndex: i,
    hero: snap.hero ?? null,
    source: "fixture",
    cached: null,
    updatedAt: snap.timestamp ?? null,
    error: null,
    timeline: baseTimeline,
    rotation: snap.rotation ?? state.rotation,
    notams: snap.notams ?? state.notams,
    gateNav: snap.gateNav ?? state.gateNav,
    food: snap.food ?? state.food,
    timelineComputed: computed,
  });
  logEvent(`fixture frame ${i + 1}/${state.fixtures.length}`);
}

/* ---------- VOHS T4 terminal graph + food catalog ---------- */

function buildVohsTerminal(flight) {
  const gate = flight?.gate || "B22";
  const gateNodeId = String(gate).replace(/\s+/g, "").toUpperCase();

  const nodes = [
    { id: "SEC", label: "Security", x: 35, y: 55 },
    { id: "WALK1", label: "Concourse", x: 145, y: 55 },
    { id: "FOOD", label: "Food Court", x: 145, y: 130 },
    { id: "DUTY", label: "Duty Free", x: 245, y: 130 },
    { id: gateNodeId, label: gate, x: 255, y: 55 },
  ];

  const edges = [
    ["SEC", "WALK1"],
    ["WALK1", "FOOD"],
    ["FOOD", "DUTY"],
    ["DUTY", gateNodeId],
    ["WALK1", gateNodeId],
  ];

  return {
    from: "SEC",
    to: gateNodeId,
    minutes: 6,
    nodes,
    edges,
  };
}

function vohsFoodCatalog() {
  return [
    { name: "Paradise Biryani", cuisine: "Hyderabadi", openUntil: "23:59", eat_minutes: 18 },
    { name: "Blue Bottle", cuisine: "Coffee", openUntil: "23:30", eat_minutes: 8 },
    { name: "Chaayos", cuisine: "Chai & Snacks", openUntil: "22:45", eat_minutes: 10 },
    { name: "Haldiram's", cuisine: "Indian Sweets", openUntil: "23:00", eat_minutes: 12 },
    { name: "Starbucks", cuisine: "Coffee", openUntil: "23:45", eat_minutes: 7 },
    { name: "KFC", cuisine: "Fast Food", openUntil: "22:30", eat_minutes: 15 },
  ];
}


/* ---------- VOHS flight selection ---------- */

export function selectFlight(flightNumber) {
  const list = state.vohsFlights || [];
  const f = list.find((x) => x.flight === flightNumber) || null;
  if (!f) return;

  const isDeep = !!f.deep;
  // Real aircraft photo library (Wikimedia / Unsplash aviation imagery)
  const PHOTOS = {
    EY353: "https://images.unsplash.com/photo-1540959733332-eab4deabeeaf?auto=format&fit=crop&w=900&q=80",
    EY358: "https://images.unsplash.com/photo-1436491865332-7a61a109cc05?auto=format&fit=crop&w=900&q=80",
    BA276: "https://images.unsplash.com/photo-1520437358207-323b43b50729?auto=format&fit=crop&w=900&q=80",
    BA275: "https://images.unsplash.com/photo-1517479149777-5f3b1511d5ad?auto=format&fit=crop&w=900&q=80",
    EK528: "https://images.unsplash.com/photo-1569154941061-e231b4725ef1?auto=format&fit=crop&w=900&q=80",
    EK529: "https://images.unsplash.com/photo-1540959733332-eab4deabeeaf?auto=format&fit=crop&w=900&q=80",
    SQ523: "https://images.unsplash.com/photo-1436491865332-7a61a109cc05?auto=format&fit=crop&w=900&q=80",
    KL874: "https://images.unsplash.com/photo-1520437358207-323b43b50729?auto=format&fit=crop&w=900&q=80",
    KL873: "https://images.unsplash.com/photo-1504150558240-0b4fd8946624?auto=format&fit=crop&w=900&q=80",
  };
  const boardTime = f.scheduled || "08:35";

  // Only deep flights get the full passenger timeline / rotation / NOTAMs / gate.
  // Basic flights show the hero card only; other panels fall back to "--".
  const baseTimeline = isDeep ? nominalTimeline(boardTime) : nominalTimeline(boardTime);
  const computed = computeTimeline(baseTimeline);

  const notams = isDeep && Array.isArray(f.notams)
    ? f.notams.map((id) => ({
      id,
      radius_nm: null,
      label: state.notamTexts?.[id]?.title || "",
      intersect: false,
    }))
    : [];

  const gateNav = isDeep
    ? buildVohsTerminal(f)
    : { from: null, to: null, minutes: null, nodes: [], edges: [] };

  set({
    selectedFlight: f,
    drawerOpen: !!f.deep,
    drawerTab: "overview",
    hero: {
      icao24: null,
      callsign: f.flight,
      origin: f.from,
      destination: f.to,
      altitude_ft: f.direction === "arrival" ? 12400 : 24800,
      velocity_kts: f.direction === "arrival" ? 285 : 435,
      heading_deg: f.direction === "arrival" ? 274 : 288,
      photo: PHOTOS[f.flight] || "https://images.unsplash.com/photo-1436491865332-7a61a109cc05?auto=format&fit=crop&w=900&q=80",
      eta: f.scheduled,
    },
    source: "fixture",
    cached: null,
    updatedAt: new Date().toISOString(),
    timeline: baseTimeline,
    timelineComputed: computed,
    rotation: isDeep
      ? {
        inbound: f.direction === "arrival" ? `${f.airline} ${f.flight} · ${f.from} → ${f.to}` : `${f.from} → ${f.to}`,
        turnaround: isDeep && f.turnaround_history_min
          ? `${f.turnaround_history_min.join(" / ")} min`
          : "--",
        outbound: isDeep && f.taxi_history_min
          ? `taxi ${f.taxi_history_min.join(" / ")} min`
          : "--",
      }
      : { inbound: "--", turnaround: "--", outbound: "--" },
    notams,
    flightTimeBounds: null,
    gateNav,
    food: isDeep ? vohsFoodCatalog() : [],
  });

  logEvent(`selected ${f.flight} · ${f.from} → ${f.to} · ${isDeep ? "deep" : "basic"}`);
}


export function advanceFrame() {
  if (!state.fixtures.length) return;
  selectFrame((state.frameIndex + 1) % state.fixtures.length);
}

/* ---------- playback ---------- */

export function setPlaying(playing) {
  set({ playing: !!playing });
}

export function setSpeed(speedMs) {
  set({ speedMs });
}

/* ---------- query / watchlist ---------- */

export function setQuery(patch) {
  const q = { ...state.query, ...patch };
  set({
    query: {
      icao24: String(q.icao24 || "").trim().toLowerCase(),
      station: String(q.station || "").trim().toUpperCase(),
    },
  });
}

export function toggleWatch(hex) {
  const h = String(hex || "").trim().toLowerCase();
  if (!/^[0-9a-f]{6}$/.test(h)) return;
  const has = state.watchlist.includes(h);
  set({
    watchlist: has
      ? state.watchlist.filter((x) => x !== h)
      : [...state.watchlist, h],
  });
  logEvent(has ? `watch removed: ${h}` : `watch added: ${h}`);
}

/* ---------- live fetch ---------- */

export function beginLiveFetch() {
  set({ loading: true, error: null });
}

export function applyLiveTelemetry(data) {
  set({
    hero: data.hero ?? data,
    source: data.source || "proxy-stub",
    cached: typeof data.cached === "boolean" ? data.cached : null,
    updatedAt: new Date().toISOString(),
    error: null,
  });
  logEvent(`live telemetry: ${data.source || "proxy-stub"}`);
}

export function applyLiveError(message) {
  const errors = state.errors + 1;
  set({ error: message, errors });
  logEvent(String(message), "err");
}

export function setError(message) {
  if (message) {
    set({ error: message, errors: state.errors + 1 });
    logEvent(String(message), "err");
  } else {
    set({ error: null });
  }
}

export function clearError() {
  set({ error: null });
}

/* ---------- scenarios ---------- */

export function applyDelay(minutes = 25) {
  const tl = { ...state.timeline, inboundDelay: state.timeline.inboundDelay + minutes };
  set({ timeline: tl, timelineComputed: computeTimeline(tl) });
  logEvent(`scenario: inbound delay +${minutes}m`, "warn");
}

export function applySecuritySurge(minutes = 20) {
  const tl = { ...state.timeline, securitySurge: state.timeline.securitySurge + minutes };
  set({ timeline: tl, timelineComputed: computeTimeline(tl) });
  logEvent(`scenario: security surge +${minutes}m`, "warn");
}

export function applyNotamReroute() {
  const tl = { ...state.timeline, notamReroute: true };
  set({ timeline: tl, timelineComputed: computeTimeline(tl) });
  logEvent("scenario: NOTAM reroute active", "warn");
}

export function resetScenarios() {
  const tl = nominalTimeline(state.timeline.boardTime);
  set({ timeline: tl, timelineComputed: computeTimeline(tl) });
  logEvent("scenarios reset");
}


export function setAutoSim(on) {
  const next = !!on;
  if (state.autoSim === next) return;
  set({ autoSim: next });
  logEvent(next ? "auto-sim enabled" : "auto-sim disabled");
}

/* ---------- computed helper (read by UI) ---------- */

export function openDrawer() {
  set({ drawerOpen: true });
}

export function setDrawerTab(tab) {
  const allowed = ["overview", "history", "notams"];
  state.drawerTab = allowed.includes(tab) ? tab : "overview";
  emit();
}


export function closeDrawer() {
  set({ drawerOpen: false });
}


export function isDeepSelected() {
  return !!(state.selectedFlight && state.selectedFlight.deep);
}


export function getTimelineComputed() {
  return state.timelineComputed || computeTimeline(state.timeline);
}