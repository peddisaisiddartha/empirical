// Empirical — application state store (VOHS + Terminal Navigation + Boarding Pass)
// Single source of truth for telemetry, VOHS flights, terminal router, scenarios & boarding pass.

import {
  VOHS_NODES,
  VOHS_EDGES,
  GATE_TO_NODE,
} from "../data/vohsTerminal.js";

import {
  fetchBackendTerminalRoute,
  fetchBackendBoardingPass,
  fetchBackendRipple,
  fetchBackendHealthBundle,
} from "../api/backend.js";

const listeners = new Set();
const MAX_EVENTS = 50;
const INTL_PREFIXES = new Set([
  "EY", "BA", "EK", "SQ", "KL", "QR", "TK", "LH", "AF",
  "QF", "TG", "MH", "JL", "NH", "AI", "UA", "DL", "AA", "CX", "NZ",
]);

function readCaughtPlanes() {
  try {
    const raw = localStorage.getItem("empirical_caught_planes");
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch (_) {
    return [];
  }
}

function persistCaughtPlanes() {
  try {
    localStorage.setItem("empirical_caught_planes", JSON.stringify(state.caughtPlanes || []));
  } catch (_) { }
}

export function getPlaneRarity(ac) {
  const cs = String(ac?.callsign || ac?.flight || "").toUpperCase();
  const prefix = cs.slice(0, 2);
  const alt = Number(ac?.altitude_ft);

  let altTag = "LOW";
  let score = 1;
  if (Number.isFinite(alt)) {
    if (alt >= 30000) { altTag = "CRUISE"; score = 3; }
    else if (alt >= 10000) { altTag = "APPROACH"; score = 2; }
  }

  const intl = INTL_PREFIXES.has(prefix);
  const label = intl ? `INTL · ${altTag}` : altTag;
  const cls = intl ? "live" : (score >= 3 ? "fixture" : "stub");
  return { label, score: score + (intl ? 2 : 0), cls };
}

function nowHHMMSS() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

function addMinutes(timeStr, mins) {
  if (!timeStr) return "--";
  const parts = String(timeStr).split(":").map(Number);
  if (parts.some((n) => Number.isNaN(n))) return "--";
  const [h, m, s = 0] = parts;
  const base = new Date();
  base.setHours(h, m, s, 0);
  base.setMinutes(base.getMinutes() + Math.round(mins));
  const p = (n) => String(n).padStart(2, "0");
  return parts.length === 3
    ? `${p(base.getHours())}:${p(base.getMinutes())}:${p(base.getSeconds())}`
    : `${p(base.getHours())}:${p(base.getMinutes())}`;
}

/* ---------- timeline ---------- */

function nominalTimeline(boardTime = "08:35") {
  return {
    offsets: { bag: -75, sec: -55, food: -35, gate: -15 },
    boardTime,
    securitySurge: 0,
    inboundDelay: 0,
    notamReroute: false,
  };
}

function computeTimeline(tl) {
  const shift = tl.inboundDelay || 0;
  const secShift = tl.securitySurge || 0;
  const t = (off, extra = 0) => addMinutes(tl.boardTime, off + shift + extra);

  const bag = t(tl.offsets.bag);
  const sec = t(tl.offsets.sec, secShift);
  const food = t(tl.offsets.food, secShift);
  const gate = t(tl.offsets.gate);

  const bagStatus = shift > 0 ? "warn" : "ok";
  const secStatus = secShift > 0 ? "err" : "ok";
  const foodStatus = secShift > 0 ? "warn" : "ok";
  const gateStatus = tl.notamReroute ? "warn" : "ok";

  return {
    times: { bag, sec, food, gate },
    status: { bag: bagStatus, sec: secStatus, food: foodStatus, gate: gateStatus },
    state: tl.notamReroute
      ? "rerouted"
      : secShift > 0
        ? "congested"
        : shift > 0
          ? "delayed"
          : "nominal",
  };
}

/* ---------- VOHS T4 Dijkstra router ---------- */

function buildAdjacency() {
  const adj = new Map();
  for (const id of Object.keys(VOHS_NODES)) adj.set(id, []);
  for (const e of VOHS_EDGES) {
    if (!adj.has(e.from) || !adj.has(e.to)) continue;
    adj.get(e.from).push({ to: e.to, edge: e, forward: true });
    adj.get(e.to).push({ to: e.from, edge: e, forward: false });
  }
  return adj;
}

const ADJ = buildAdjacency();

function resolveGateNode(gateStr, flightNumber) {
  if (gateStr) {
    const clean = String(gateStr).trim().toUpperCase();
    if (GATE_TO_NODE[clean]) return GATE_TO_NODE[clean];
    if (VOHS_NODES[clean]) return clean;
    // Try matching node label (e.g. "Gate C38" or "29")
    for (const [id, n] of Object.entries(VOHS_NODES)) {
      if (String(n.label).toUpperCase().includes(clean)) return id;
    }
  }
  if (flightNumber) {
    const f = state.vohsFlights.find((x) => x.flight === flightNumber);
    if (f && f.gate && GATE_TO_NODE[String(f.gate).toUpperCase()]) {
      return GATE_TO_NODE[String(f.gate).toUpperCase()];
    }
  }
  return "B22";
}

function dijkstra(startId, endId, mode = "fastest") {
  if (!VOHS_NODES[startId] || !VOHS_NODES[endId]) return null;
  if (startId === endId) {
    const n = VOHS_NODES[startId];
    return {
      nodeIds: [startId],
      steps: [{ text: `You are already at ${n.label} (${n.sub || "Gate"})`, minutes: 0, meters: 0, nodeId: startId }],
      minutes: 0,
      meters: 0,
    };
  }

  const dist = new Map();
  const prev = new Map();
  const visited = new Set();
  for (const id of Object.keys(VOHS_NODES)) dist.set(id, Infinity);
  dist.set(startId, 0);

  while (true) {
    let u = null;
    let best = Infinity;
    for (const [id, d] of dist.entries()) {
      if (!visited.has(id) && d < best) {
        best = d;
        u = id;
      }
    }
    if (u === null || u === endId) break;
    visited.add(u);

    for (const { to, edge, forward } of ADJ.get(u) || []) {
      if (visited.has(to)) continue;
      if (mode === "step_free" && !edge.accessible) continue;

      let cost = edge.minutes + edge.meters / 1200;
      if (mode === "buggy" && edge.meters >= 70) cost *= 0.45;
      if (state.timeline?.securitySurge > 0 && (u === "SEC_GEN" || to === "SEC_GEN")) {
        cost += 4;
      }

      const nd = dist.get(u) + cost;
      if (nd < dist.get(to)) {
        dist.set(to, nd);
        prev.set(to, { from: u, edge, forward });
      }
    }
  }

  if (!prev.has(endId)) return null;

  const chain = [];
  let cur = endId;
  while (cur !== startId) {
    const step = prev.get(cur);
    if (!step) return null;
    chain.unshift({ ...step, toNode: cur });
    cur = step.from;
  }

  const nodeIds = [startId, ...chain.map((c) => c.toNode)];
  let totalMin = 0;
  let totalM = 0;
  const surge = state.timeline?.securitySurge || 0;
  const delay = state.timeline?.inboundDelay || 0;

  const steps = chain.map((c) => {
    let mins = c.edge.minutes;
    let meters = c.edge.meters;

    if (mode === "buggy" && meters >= 70) mins = Math.max(1, Math.round(mins * 0.45));
    if (surge > 0 && (c.from === "SEC_GEN" || c.toNode === "SEC_GEN")) {
      mins += Math.min(8, Math.round(surge / 3));
    }
    if (delay > 0) mins += 1;

    totalMin += mins;
    totalM += meters;

    const destNode = VOHS_NODES[c.toNode];
    let text = c.forward ? c.edge.ins : c.edge.rev;
    if (c.toNode.startsWith("GATE_") || destNode?.type === "gate") {
      text = `Arrive at ${destNode.label} — confirm boarding screen`;
    }
    return {
      text,
      minutes: mins,
      meters,
      nodeId: c.toNode,
      label: destNode?.label || c.toNode,
    };
  });

  if (mode === "via_food" && startId !== "FOOD_COURT" && endId !== "FOOD_COURT") {
    totalMin += 12;
  }
  if (mode === "via_lounge" && startId !== "LOUNGE_PLAZA" && endId !== "LOUNGE_PLAZA") {
    totalMin += 18;
  }

  return {
    nodeIds,
    steps,
    minutes: Math.max(1, Math.round(totalMin)),
    meters: Math.round(totalM),
  };
}

function computeTerminalRoute(originId, destGateNode, mode = "fastest") {
  const origin = VOHS_NODES[originId] ? originId : "CURB_W";
  const dest = VOHS_NODES[destGateNode] ? destGateNode : "B22";
  const activeMode = mode || "fastest";

  if (activeMode === "via_food") {
    const leg1 = dijkstra(origin, "FOOD_COURT", "fastest");
    const leg2 = dijkstra("FOOD_COURT", dest, "fastest");
    if (leg1 && leg2) {
      return {
        origin,
        dest,
        mode: activeMode,
        minutes: leg1.minutes + 12 + leg2.minutes,
        meters: leg1.meters + leg2.meters,
        nodeIds: [...leg1.nodeIds, ...leg2.nodeIds.slice(1)],
        steps: [
          ...leg1.steps,
          { text: "Stop at Food Court (allow ~12 min)", minutes: 12, meters: 0, nodeId: "FOOD_COURT", label: "Food Court" },
          ...leg2.steps,
        ],
      };
    }
  }

  if (activeMode === "via_lounge") {
    const leg1 = dijkstra(origin, "LOUNGE_PLAZA", "fastest");
    const leg2 = dijkstra("LOUNGE_PLAZA", dest, "fastest");
    if (leg1 && leg2) {
      return {
        origin,
        dest,
        mode: activeMode,
        minutes: leg1.minutes + 18 + leg2.minutes,
        meters: leg1.meters + leg2.meters,
        nodeIds: [...leg1.nodeIds, ...leg2.nodeIds.slice(1)],
        steps: [
          ...leg1.steps,
          { text: "Plaza Premium Lounge — allow ~18 min", minutes: 18, meters: 0, nodeId: "LOUNGE_PLAZA", label: "Plaza Premium Lounge" },
          ...leg2.steps,
        ],
      };
    }
  }

  const r = dijkstra(origin, dest, activeMode === "via_food" || activeMode === "via_lounge" ? "fastest" : activeMode);
  if (!r) {
    return {
      origin,
      dest,
      mode: activeMode,
      minutes: 0,
      meters: 0,
      nodeIds: [origin, dest],
      steps: [],
    };
  }

  return {
    origin,
    dest,
    mode: activeMode,
    minutes: r.minutes,
    meters: r.meters,
    nodeIds: r.nodeIds,
    steps: r.steps,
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

  timeline: nominalTimeline(),
  timelineComputed: computeTimeline(nominalTimeline()),
  rotation: { inbound: "--", turnaround: "--", outbound: "--" },
  notams: [],
  flightTimeBounds: null,
  gateNav: { from: "BAG_DROP", to: "B22", minutes: 0, nodes: [], edges: [] },

  // Terminal Navigator & Boarding Pass state
  navOrigin: "CURB_W",
  navDest: "B22",
  navMode: "fastest", // fastest | step_free | via_lounge | via_food | buggy
  navRoute: null,
  navRouteSource: "local",       // local | backend
  rippleSource: "local",         // local | backend
  boardingPassSource: "local",   // local | backend
  backendHealth: null,
  nearestAmenities: null,
  rotationChains: [],
  gateSchedule: [],
  waves: [],
  waveHour: null,
  ripple: null,
  boardingPass: null, // { flight, gate, seat, boardingTime, passenger, photoPreview, rawText, matchedFlight }
  boardingPassStatus: "idle", // idle | scanning | parsed | error
  boardingPassMessage: "",

  food: [],
  eventLog: [],
  errors: 0,
  caughtPlanes: readCaughtPlanes(),
  autoSim: false,
  securityWaits: { general: 12, fastTrack: 5, digiYatra: 3, bagDrop: 8 },

  // VOHS board + drawer
  vohsFlights: [],
  liveVohs: [],
  liveVohsStatus: "loading", // loading | live | stale | empty
  liveVohsError: null,
  liveVohsSource: null,
  liveVohsUpdatedAt: null,
  selectedFlight: null,
  drawerOpen: false,
  drawerTab: "overview",
  notamTexts: {},
  boardFilter: "all",
  boardSearch: "",
};

/* ---------- pub/sub ---------- */

export function getState() {
  return state;
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function computeRipple(s) {
  if (s.rippleSource === "backend" && s.ripple) return;
  const chains = s.rotationChains || [];
  const activeName = s.boardingPass?.flight || s.selectedFlight?.flight || "EY353";
  let chain = chains.find((c) => c.steps?.some((st) => st.flight === activeName)) || chains[0] || null;
  const delay = s.timeline?.inboundDelay || 0;
  const surge = s.timeline?.securitySurge || 0;
  const reroute = !!s.timeline?.notamReroute;

  let activeStepIdx = 0;
  let gate = s.selectedFlight?.gate || "29";
  if (chain) {
    const idx = chain.steps.findIndex((st) => st.flight === activeName);
    activeStepIdx = idx >= 0 ? idx : 0;
    gate = chain.steps[activeStepIdx]?.gate || gate;
  }

  const turnaroundBreach = Boolean(chain && (delay > 15 || delay > (chain.critical_buffer_min || 45) * 0.35));
  const downstreamAffected = chain && delay > 0 ? chain.steps.slice(activeStepIdx + 1).map((x) => x.flight) : [];
  const gs = (s.gateSchedule || []).find((g) => String(g.gate) === String(gate));
  const gateConflict = Boolean(gs && (delay >= (gs.conflict_if_delayed_min || 30) || surge >= 20));
  const leaveShiftMin = delay + Math.round(surge * 0.25);

  // resolve wave by waveHour override or active flight scheduled HH:MM
  const sched = s.selectedFlight?.scheduled || "04:00";
  const [sh, sm] = sched.split(":").map(Number);
  const schedMin = (sh || 0) * 60 + (sm || 0);
  const wave = (s.waves || []).find((w) => {
    if (s.waveHour != null) {
      const m = s.waveHour * 60;
      const [a, b] = String(w.start).split(":").map(Number);
      const [c, d] = String(w.end).split(":").map(Number);
      let st = a * 60 + b, en = c * 60 + d;
      if (en < st) en += 1440;
      let cur = m < st && en > 1440 ? m + 1440 : m;
      return cur >= st && cur <= en;
    }
    const [a, b] = String(w.start).split(":").map(Number);
    const [c, d] = String(w.end).split(":").map(Number);
    let st = a * 60 + b, en = c * 60 + d;
    if (en < st) en += 1440;
    let cur = schedMin < st && en > 1440 ? schedMin + 1440 : schedMin;
    return cur >= st && cur <= en;
  }) || (s.waves || [])[0] || null;

  const waveStress = wave ? Math.min(0.99, (wave.stress || 0.5) + (delay ? 0.15 : 0) + (surge ? 0.12 : 0) + (reroute ? 0.10 : 0)) : 0.4;

  s.ripple = {
    activeName,
    chain,
    activeStepIdx,
    delay,
    surge,
    reroute,
    turnaroundBreach,
    downstreamAffected,
    gate,
    gateConflict,
    leaveShiftMin,
    wave,
    waveStress,
  };
}

export function loadRotationChains(data) {
  state.rotationChains = data?.chains || [];
  state.gateSchedule = data?.gate_schedule || [];
  state.waves = data?.waves || [];
  emit();
}

export function setWaveHour(hour) {
  state.waveHour = hour == null ? null : Number(hour);
  emit();
}

function emit() {
  computeRipple(state);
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

  const baseTimeline = snap.board_time ? nominalTimeline(snap.board_time) : state.timeline;
  const computed = computeTimeline(baseTimeline);

  set({
    frameIndex: i,
    hero: snap.hero ?? null,
    source: "fixture",
    cached: null,
    updatedAt: snap.timestamp ?? null,
    error: null,
    timeline: baseTimeline,
    timelineComputed: computed,
    rotation: snap.rotation ?? state.rotation,
    notams: snap.notams ?? state.notams,
    flightTimeBounds: snap.flightTimeBounds ?? state.flightTimeBounds,
    gateNav: snap.gateNav ?? state.gateNav,
    food: snap.food ?? state.food,
  });
  logEvent(`fixture frame ${i + 1}/${state.fixtures.length}`);
}

export function advanceFrame() {
  if (!state.fixtures.length) return;
  selectFrame((state.frameIndex + 1) % state.fixtures.length);
}

/* ---------- playback / query / watchlist ---------- */

export function setPlaying(playing) { set({ playing: !!playing }); }
export function setSpeed(speedMs) { set({ speedMs }); }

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
    watchlist: has ? state.watchlist.filter((x) => x !== h) : [...state.watchlist, h],
  });
  logEvent(has ? `watch removed: ${h}` : `watch added: ${h}`);
}


/* ---------- Sky Sight caught planes ---------- */

export function catchPlane(ac) {
  if (!ac || !ac.icao24) return;
  const icao = String(ac.icao24).toLowerCase();
  const list = Array.isArray(state.caughtPlanes) ? state.caughtPlanes : [];
  const existing = list.find((p) => String(p.icao24).toLowerCase() === icao);

  if (existing) {
    logEvent(`already caught ${existing.callsign}`);
    emit();
    return;
  }

  const entry = {
    icao24: icao,
    callsign: ac.callsign || ac.flight || icao.toUpperCase(),
    altitude_ft: ac.altitude_ft ?? null,
    velocity_kts: ac.velocity_kts ?? null,
    heading_deg: ac.heading_deg ?? ac.track ?? null,
    lat: ac.lat ?? null,
    lon: ac.lon ?? null,
    caughtAt: new Date().toISOString(),
    rarity: getPlaneRarity(ac),
  };

  state.caughtPlanes = [entry, ...list].slice(0, 60);
  persistCaughtPlanes();
  logEvent(`caught ${entry.callsign} · ${entry.rarity.label}`);
  emit();
}

export function clearCaughtPlanes() {
  state.caughtPlanes = [];
  persistCaughtPlanes();
  logEvent("caught planes cleared");
  emit();
}


/* ---------- live fetch ---------- */

export function beginLiveFetch() { set({ loading: true, error: null }); }

export function applyLiveTelemetry(data) {
  const incoming = data?.hero ?? data ?? {};
  const incomingCs = String(incoming.callsign || "").trim().toUpperCase();
  const incomingHex = String(incoming.icao24 || "").trim().toLowerCase();

  const sel = state.selectedFlight;
  const selCs = String(sel?.flight || "").trim().toUpperCase();
  const matchesSelected =
    sel &&
    ((incomingCs && incomingCs === selCs) ||
      (incomingHex && sel.icao24 && incomingHex === String(sel.icao24).toLowerCase()));

  // If this live contact is not the fixture flight currently selected, detach EY353 deep data
  if (sel && !matchesSelected) {
    state.selectedFlight = null;
    state.drawerOpen = false;
    state.rotation = { inbound: "--", turnaround: "--", outbound: "--" };
    state.notams = [];
    state.food = [];
  }

  set({
    hero: {
      ...incoming,
      origin: incoming.origin || (matchesSelected ? sel?.from : "VOHS") || "VOHS",
      destination: incoming.destination || (matchesSelected ? sel?.to : "LIVE") || "LIVE",
      eta: incoming.eta || (matchesSelected ? sel?.scheduled : "--") || "--",
      photo: matchesSelected ? sel?.photo : null,
    },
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

export function clearError() { set({ error: null }); }

/* ---------- scenarios ---------- */

export function applyDelay(minutes = 25) {
  const tl = { ...state.timeline, inboundDelay: state.timeline.inboundDelay + minutes };
  const computed = computeTimeline(tl);
  state.timeline = tl;
  state.timelineComputed = computed;
  state.navRoute = computeTerminalRoute(state.navOrigin, state.navDest, state.navMode);
  logEvent(`scenario: inbound delay +${minutes}m`, "warn");
  emit();
  syncTerminalRoute();
  syncRipple();
}

export function applySecuritySurge(minutes = 20) {
  const tl = { ...state.timeline, securitySurge: state.timeline.securitySurge + minutes };
  const computed = computeTimeline(tl);
  state.timeline = tl;
  state.timelineComputed = computed;
  state.securityWaits = {
    general: Math.min(55, 12 + state.timeline.securitySurge),
    fastTrack: Math.min(25, 5 + Math.round(state.timeline.securitySurge * 0.45)),
    digiYatra: Math.min(15, 3 + Math.round(state.timeline.securitySurge * 0.25)),
    bagDrop: Math.min(35, 8 + Math.round(state.timeline.securitySurge * 0.35)),
  };
  state.navRoute = computeTerminalRoute(state.navOrigin, state.navDest, state.navMode);
  logEvent(`scenario: security surge +${minutes}m`, "warn");
  emit();
  syncTerminalRoute();
  syncRipple();
}

export function applyNotamReroute() {
  const tl = { ...state.timeline, notamReroute: true };
  const computed = computeTimeline(tl);
  state.timeline = tl;
  state.timelineComputed = computed;
  state.navRoute = computeTerminalRoute(state.navOrigin, state.navDest, state.navMode);
  logEvent("scenario: NOTAM reroute active", "warn");
  emit();
  syncTerminalRoute();
  syncRipple();
}

export function resetScenarios() {
  const tl = nominalTimeline(state.timeline.boardTime);
  const computed = computeTimeline(tl);
  state.timeline = tl;
  state.timelineComputed = computed;
  state.securityWaits = { general: 12, fastTrack: 5, digiYatra: 3, bagDrop: 8 };
  state.navRoute = computeTerminalRoute(state.navOrigin, state.navDest, state.navMode);
  logEvent("scenarios reset");
  emit();
  syncTerminalRoute();
  syncRipple();
}

export function setAutoSim(on) {
  const next = !!on;
  if (state.autoSim === next) return;
  set({ autoSim: next });
  logEvent(next ? "auto-sim enabled" : "auto-sim disabled");
}

export function getTimelineComputed() {
  return state.timelineComputed || computeTimeline(state.timeline);
}

/* ---------- VOHS flights + NOTAMs ---------- */

export function loadLiveVohs(data) {
  const incoming = Array.isArray(data)
    ? data
    : Array.isArray(data?.flights)
      ? data.flights
      : [];
  const source = Array.isArray(data)
    ? "adsb-fi"
    : data?.source || null;
  const reason = Array.isArray(data) ? null : data?.fallback_reason || null;

  if (incoming.length > 0) {
    state.liveVohs = incoming;
    state.liveVohsSource = source;
    state.liveVohsUpdatedAt = new Date().toISOString();
    state.liveVohsStatus = "live";
    state.liveVohsError = null;
    logEvent(`live VOHS radar: ${incoming.length} aircraft (${source || "live"})`);
    emit();
    return;
  }

  if (state.liveVohs.length > 0) {
    state.liveVohsStatus = "stale";
    state.liveVohsError = reason || "no_live_contacts_now";
    emit();
    return;
  }

  state.liveVohs = [];
  state.liveVohsSource = source;
  state.liveVohsUpdatedAt = new Date().toISOString();
  state.liveVohsStatus = "empty";
  state.liveVohsError = reason || "no_aircraft_in_60nm";
  emit();
}

export function loadVohsFlights(flights) {
  state.vohsFlights = Array.isArray(flights) ? flights : [];
  logEvent(`VOHS board loaded: ${state.vohsFlights.length} flights`);
  emit();
}

export function loadNotamTexts(map) {
  state.notamTexts = map && typeof map === "object" ? map : {};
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

export function buildVohsTerminal(flight) {
  const gateNodeId = resolveGateNode(flight?.gate, flight?.flight);
  const route = computeTerminalRoute(state.navOrigin, gateNodeId, state.navMode);

  return {
    from: route.origin,
    to: gateNodeId,
    minutes: route.minutes,
    nodes: Object.values(VOHS_NODES),
    edges: VOHS_EDGES.map((e) => [e.from, e.to]),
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

/* ---------- Terminal Navigator actions ---------- */

export function setNavOrigin(originId) {
  if (!VOHS_NODES[originId]) return;
  state.navOrigin = originId;
  state.navRoute = computeTerminalRoute(state.navOrigin, state.navDest, state.navMode);
  logEvent(`terminal origin: ${VOHS_NODES[originId].label}`);
  state.nearestAmenities = computeNearestAmenities(state.navOrigin);
  emit();
  syncTerminalRoute();
}

export function setNavMode(mode) {
  const allowed = ["fastest", "step_free", "via_lounge", "via_food", "buggy"];
  state.navMode = allowed.includes(mode) ? mode : "fastest";
  state.navRoute = computeTerminalRoute(state.navOrigin, state.navDest, state.navMode);
  logEvent(`terminal mode: ${state.navMode}`);
  emit();
  syncTerminalRoute();
}

export function setNavDestNode(gateNodeId) {
  if (!VOHS_NODES[gateNodeId]) return;
  state.navDest = gateNodeId;
  state.navRoute = computeTerminalRoute(state.navOrigin, state.navDest, state.navMode);
  emit();
  syncTerminalRoute();
}

/* ---------- Boarding Pass Scanner / Parser ---------- */

export function parseBoardingPassText(text) {
  const raw = String(text || "");
  const result = {
    flight: null,
    gate: null,
    seat: null,
    boardingTime: null,
    passenger: null,
    rawText: raw,
  };

  // Flight number (e.g. EY 353, EY353, BA276, SQ 523, 6E 1273)
  const flightMatch = raw.match(/\b([A-Z]{2}|6E|UK|SG|AI)\s?(\d{2,4})\b/i);
  if (flightMatch) {
    result.flight = `${flightMatch[1].toUpperCase()}${flightMatch[2]}`;
  }

  // Gate (e.g. Gate 29, Gate C38, GATE: B22)
  const gateMatch =
    raw.match(/(?:gate|g)\s*[:#-]?\s*([A-Z]?\d{1,3}[A-Z]?)\b/i) ||
    raw.match(/\bGate\s*([0-9]{1,3}|[A-C]\d{2})\b/i);
  if (gateMatch) result.gate = gateMatch[1].toUpperCase();

  // Seat (e.g. Seat 14A, 32K)
  const seatMatch = raw.match(/(?:seat|seating|sit)\s*[:#-]?\s*(\d{1,2}[A-K])\b/i);
  if (seatMatch) result.seat = seatMatch[1].toUpperCase();

  // Boarding time (e.g. Boarding 03:20, Board 03:20 AM)
  const boardMatch = raw.match(/(?:boarding|board|dep)\s*[:#-]?\s*(\d{1,2}:\d{2})/i);
  if (boardMatch) result.boardingTime = boardMatch[1];

  // Passenger name
  const paxMatch = raw.match(/(?:passenger|name|pax)\s*[:#-]?\s*([A-Za-z .'-]{3,40})/i);
  if (paxMatch) result.passenger = paxMatch[1].trim();

  return result;
}

export function applyBoardingPassData(parsed, photoPreview = null) {
  const cleanFlight = parsed.flight
    ? String(parsed.flight).toUpperCase().replace(/\s+/g, "")
    : null;

  // Try matching against VOHS flights
  let matched = null;
  if (cleanFlight) {
    matched =
      state.vohsFlights.find((f) => f.flight.toUpperCase() === cleanFlight) ||
      state.vohsFlights.find((f) => f.flight.toUpperCase().includes(cleanFlight)) ||
      null;
  }

  const gateStr = parsed.gate || matched?.gate || null;
  const destNode = resolveGateNode(gateStr, matched?.flight);

  state.boardingPass = {
    flight: matched?.flight || cleanFlight || "UNKNOWN",
    airline: matched?.airline || "",
    gate: gateStr || VOHS_NODES[destNode]?.label || "--",
    seat: parsed.seat || "14A",
    boardingTime: parsed.boardingTime || matched?.scheduled || "--",
    passenger: parsed.passenger || "TRAVELLER",
    photoPreview,
    rawText: parsed.rawText || "",
    matchedFlight: matched,
  };
  state.boardingPassStatus = "parsed";
  state.boardingPassMessage = matched
    ? `Boarding pass matched: ${matched.flight} → Gate ${gateStr || matched.gate}`
    : `Boarding pass parsed (${state.boardingPass.flight}) — showing Terminal 4 route to Gate ${gateStr || "--"}`;

  state.navDest = destNode;
  state.navRoute = computeTerminalRoute(state.navOrigin, state.navDest, state.navMode);

  if (matched) {
    // Select matched flight so hero, timeline, rotation & drawer sync automatically
    selectFlight(matched.flight, { keepBoardingPass: true });
    state.navDest = destNode;
    state.navRoute = computeTerminalRoute(state.navOrigin, state.navDest, state.navMode);
  } else {
    state.nearestAmenities = computeNearestAmenities(state.navOrigin);
    emit();
  }

  logEvent(`boarding pass: ${state.boardingPass.flight} · Gate ${state.boardingPass.gate} · Seat ${state.boardingPass.seat}`);
}

export function processBoardingPassText(text) {
  const parsed = parseBoardingPassText(text);
  if (!parsed.flight && !parsed.gate) {
    state.boardingPassStatus = "error";
    state.boardingPassMessage = "Could not find flight or gate in text. Try e.g. 'EY353 Gate 29 Seat 14A Boarding 03:20'.";
    emit();
    return;
  }
  applyBoardingPassData(parsed, null);
  syncBoardingPass(text);
  syncRipple();
}

export function processBoardingPassFile(file) {
  if (!file) return;
  state.boardingPassStatus = "scanning";
  state.boardingPassMessage = `Scanning ${file.name}...`;
  emit();

  const reader = new FileReader();
  reader.onload = () => {
    const dataUrl = typeof reader.result === "string" ? reader.result : null;
    // If filename includes flight or gate hints, parse them; otherwise default to EY353 sample
    const nameParsed = parseBoardingPassText(file.name || "");
    if (nameParsed.flight || nameParsed.gate) {
      setTimeout(() => applyBoardingPassData(nameParsed, dataUrl), 500);
    } else {
      // Simulated OCR result for uploaded boarding pass images (frontend-only week)
      setTimeout(() => {
        applyBoardingPassData(
          {
            flight: "EY353",
            gate: "29",
            seat: "18A",
            boardingTime: "03:20",
            passenger: "RGIA PASSENGER",
            rawText: `SIMULATED OCR · ${file.name}`,
          },
          dataUrl
        );
      }, 650);
    }
  };
  reader.onerror = () => {
    state.boardingPassStatus = "error";
    state.boardingPassMessage = "Failed to read image file.";
    emit();
  };
  reader.readAsDataURL(file);
}

export function loadDemoBoardingPass() {
  processBoardingPassText(
    "BOARDING PASS\nPASSENGER: AARAV SHARMA\nFLIGHT: EY353\nFROM: VOHS HYD\nTO: OMAA AUH\nGATE: 29\nSEAT: 18A\nBOARDING: 03:20"
  );
}

/* ---------- Nearest Amenities Finder ---------- */

export function findNearestByType(fromNodeId, nodeType) {
  const start = VOHS_NODES[fromNodeId] ? fromNodeId : state.navOrigin || "CURB_W";
  const candidates = Object.values(VOHS_NODES).filter(
    (n) => n.type === nodeType && (n.open !== false)
  );

  let best = null;
  for (const c of candidates) {
    const route = dijkstra(start, c.id, "fastest");
    if (!route) continue;
    if (!best || route.minutes < best.minutes) {
      best = {
        node: c,
        minutes: route.minutes,
        meters: route.meters,
        steps: route.steps,
        nodeIds: route.nodeIds,
      };
    }
  }
  return best;
}

export function computeNearestAmenities(fromNodeId = state.navOrigin || "CURB_W") {
  return {
    restroom: findNearestByType(fromNodeId, "restroom"),
    lounge: findNearestByType(fromNodeId, "lounge"),
    food: findNearestByType(fromNodeId, "food"),
    water: findNearestByType(fromNodeId, "amenity"),
    gate: findNearestByType(fromNodeId, "gate"),
  };
}


// (ripple computed automatically in emit)
/* ---------- Backend feature sync (with local fallback) ---------- */

function mapBackendSteps(data) {
  return (data.steps || []).map((s, i) => ({
    text: s.instruction || `${s.from} → ${s.to}`,
    minutes: s.minutes,
    meters: s.meters,
    nodeId: data.node_ids?.[i + 1] || data.dest,
    label: s.to,
  }));
}

export async function syncTerminalRoute() {
  try {
    const data = await fetchBackendTerminalRoute({
      origin: state.navOrigin || "CURB_W",
      gate: state.navDest || "GATE_29",
      mode: state.navMode || "fastest",
      securitySurge: state.timeline?.securitySurge || 0,
    });
    if (!data || !data.ok || !Array.isArray(data.node_ids)) return;

    state.navRoute = {
      origin: data.origin,
      dest: data.dest,
      mode: data.mode,
      minutes: data.minutes,
      meters: data.meters,
      nodeIds: data.node_ids,
      steps: mapBackendSteps(data),
    };
    state.navRouteSource = "backend";
    emit();
  } catch (_) {
    // Keep local route when Render is asleep/unreachable
  }
}

export async function syncBoardingPass(text) {
  try {
    const data = await fetchBackendBoardingPass(text);
    if (!data || !data.ok) return;

    const bp = state.boardingPass || {};
    state.boardingPass = {
      ...bp,
      flight: data.flight || bp.flight,
      gate: data.gate || bp.gate,
      seat: data.seat || bp.seat,
      boardingTime: data.boarding_time || bp.boardingTime,
      passenger: data.passenger || bp.passenger,
    };
    if (data.gate_node) state.navDest = data.gate_node;

    if (data.route_preview && data.route_preview.ok) {
      const rp = data.route_preview;
      state.navRoute = {
        origin: rp.origin,
        dest: rp.dest,
        mode: rp.mode,
        minutes: rp.minutes,
        meters: rp.meters,
        nodeIds: rp.node_ids,
        steps: mapBackendSteps(rp),
      };
      state.navRouteSource = "backend";
    }

    state.boardingPassSource = "backend";
    state.boardingPassStatus = "parsed";
    state.boardingPassMessage = `Backend parsed: ${state.boardingPass.flight} · Gate ${state.boardingPass.gate} · Seat ${state.boardingPass.seat}`;
    emit();
  } catch (_) { }
}

export async function syncRipple() {
  try {
    const flight =
      state.boardingPass?.flight ||
      state.selectedFlight?.flight ||
      "EY353";
    const data = await fetchBackendRipple({
      flight,
      delayMin: state.timeline?.inboundDelay || 0,
      securitySurgeMin: state.timeline?.securitySurge || 0,
      notamReroute: !!state.timeline?.notamReroute,
    });
    if (!data || !data.ok) return;

    state.ripple = {
      activeName: data.flight,
      chain: {
        tail: data.tail,
        airline: data.airline,
        aircraft: data.aircraft,
        critical_buffer_min: data.critical_buffer_min,
        alt_corridors: data.alt_corridors || [],
        steps: data.steps || [],
      },
      activeStepIdx: data.active_step_index || 0,
      delay: data.impacts?.inbound_delay_min || 0,
      surge: data.impacts?.security_surge_min || 0,
      reroute: !!data.impacts?.notam_reroute,
      turnaroundBreach: !!data.impacts?.turnaround_breach,
      downstreamAffected: (data.impacts?.downstream_affected || []).map(
        (x) => (typeof x === "string" ? x : x.flight)
      ),
      gate: data.gate,
      gateConflict: !!data.impacts?.gate_conflict,
      leaveShiftMin: data.impacts?.leave_by_shift_min || 0,
      wave: data.wave || null,
      waveStress: (data.wave?.stress_pct || 0) / 100,
      source: "backend",
    };
    state.rippleSource = "backend";
    emit();
  } catch (_) { }
}

export async function syncBackendHealth() {
  try {
    const bundle = await fetchBackendHealthBundle();
    state.backendHealth = {
      ...bundle,
      updatedAt: new Date().toISOString(),
    };
    emit();
  } catch (_) { }
}

/* ---------- Flight selection ---------- */

export function selectFlight(flightNumber, opts = {}) {
  const list = state.vohsFlights || [];
  const f = list.find((x) => x.flight === flightNumber) || null;
  if (!f) return;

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

  const isDeep = !!f.deep;
  const boardTime = f.scheduled || "08:35";

  const baseTimeline = nominalTimeline(boardTime);
  const computed = computeTimeline(baseTimeline);

  const notams =
    isDeep && Array.isArray(f.notams)
      ? f.notams.map((id) => ({
        id,
        radius_nm: null,
        label: state.notamTexts?.[id]?.title || "",
        intersect: false,
      }))
      : [];

  const destNode = resolveGateNode(f.gate, f.flight);
  state.navDest = destNode;
  const navRoute = computeTerminalRoute(state.navOrigin, destNode, state.navMode);

  const gateNav = {
    from: state.navOrigin,
    to: destNode,
    minutes: navRoute.minutes,
    nodes: Object.values(VOHS_NODES),
    edges: VOHS_EDGES.map((e) => [e.from, e.to]),
  };

  state.selectedFlight = f;
  state.drawerOpen = !!f.deep && !opts.keepBoardingPass;
  if (!opts.keepBoardingPass) state.drawerTab = "overview";

  state.hero = {
    icao24: null,
    callsign: f.flight,
    origin: f.from,
    destination: f.to,
    altitude_ft: f.direction === "arrival" ? 12400 : 24800,
    velocity_kts: f.direction === "arrival" ? 285 : 435,
    heading_deg: f.direction === "arrival" ? 274 : 288,
    eta: f.scheduled,
    photo: PHOTOS[f.flight] || "https://images.unsplash.com/photo-1436491865332-7a61a109cc05?auto=format&fit=crop&w=900&q=80",
  };
  state.source = "fixture";
  state.cached = null;
  state.updatedAt = new Date().toISOString();
  state.timeline = baseTimeline;
  state.timelineComputed = computed;
  state.rotation = isDeep
    ? {
      inbound:
        f.direction === "arrival"
          ? `${f.airline} ${f.flight} · ${f.from} → ${f.to}`
          : `${f.from} → ${f.to}`,
      turnaround: isDeep && f.turnaround_history_min
        ? `${f.turnaround_history_min.join(" / ")} min`
        : "--",
      outbound: isDeep && f.taxi_history_min
        ? `taxi ${f.taxi_history_min.join(" / ")} min`
        : "--",
    }
    : { inbound: "--", turnaround: "--", outbound: "--" };
  state.notams = notams;
  state.flightTimeBounds = null;
  state.gateNav = gateNav;
  state.navRoute = navRoute;
  state.food = isDeep ? vohsFoodCatalog() : [];

  logEvent(`selected ${f.flight} · ${f.from} → ${f.to} · ${isDeep ? "deep" : "basic"}`);
  emit();
  syncTerminalRoute();
  syncRipple();
}

/* ---------- Drawer actions ---------- */

export function openDrawer() { set({ drawerOpen: true }); }
export function closeDrawer() { set({ drawerOpen: false }); }

export function setDrawerTab(tab) {
  const allowed = ["overview", "history", "notams"];
  state.drawerTab = allowed.includes(tab) ? tab : "overview";
  emit();
}