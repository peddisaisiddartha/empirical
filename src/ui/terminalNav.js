// src/ui/terminalNav.js
// Google Maps-style interactive VOHS Terminal 4 indoor navigator
// + Boarding Pass upload/paste parser controls + turn-by-turn directions
// + animated "You Are Here" traveller dot moving along the route.

import { VOHS_NODES, VOHS_ZONES } from "../data/vohsTerminal.js";
import {
  getState,
  setNavOrigin,
  setNavMode,
  setNavDestNode,
  processBoardingPassText,
  processBoardingPassFile,
  loadDemoBoardingPass,
  selectFlight,
} from "../state/store.js";

let scale = 1;
let tx = 0;
let ty = 0;
let isPanning = false;
let panStartX = 0;
let panStartY = 0;
let startTx = 0;
let startTy = 0;
let movedDuringDrag = false;
let animPhase = 0;

let activeLayer = "all"; // all | gates | food | lounges | amenities | restrooms

const ORIGIN_OPTIONS = [
  { id: "CURB_W", label: "Departures Curb (West)" },
  { id: "CURB_E", label: "Departures Curb (East)" },
  { id: "CHK_A", label: "Check-in Row A" },
  { id: "BAG_DROP", label: "Bag Drop Counters" },
  { id: "CHK_C", label: "Check-in Row C (Intl)" },
  { id: "BUGGY_DESK", label: "Buggy Assistance Desk" },
  { id: "SEC_GEN", label: "Security General (inside)" },
  { id: "SEC_FAST", label: "Fast Track Security (inside)" },
  { id: "FOOD_COURT", label: "Food Court" },
  { id: "LOUNGE_PLAZA", label: "Plaza Premium Lounge" },
  { id: "ATRIUM", label: "Central Atrium" },
];

const MODE_OPTIONS = [
  { id: "fastest", label: "Fastest" },
  { id: "step_free", label: "Step-free" },
  { id: "via_lounge", label: "Via Lounge" },
  { id: "via_food", label: "Via Food" },
  { id: "buggy", label: "Buggy" },
];

function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }

function applyTransform(els) {
  const vp = els.tnMap?.querySelector("#tnViewport");
  if (vp) {
    vp.setAttribute("transform", `translate(${tx.toFixed(1)}, ${ty.toFixed(1)}) scale(${scale.toFixed(2)})`);
  }
  if (els.tnZoomBadge) {
    els.tnZoomBadge.textContent = `${Math.round(scale * 100)}%`;
  }
}

function resetView(els, centerOnRoute = false) {
  const route = els._lastRoute;
  if (centerOnRoute && route && route.nodeIds?.length) {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const id of route.nodeIds) {
      const n = VOHS_NODES[id];
      if (!n) continue;
      minX = Math.min(minX, n.x);
      maxX = Math.max(maxX, n.x);
      minY = Math.min(minY, n.y);
      maxY = Math.max(maxY, n.y);
    }
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    scale = clamp(1.35, 0.9, 2.2);
    tx = 500 - cx * scale;
    ty = 280 - cy * scale;
  } else {
    scale = 1;
    tx = 0;
    ty = 0;
  }
  applyTransform(els);
}

function nodeColor(n) {
  if (n.type === "gate") return "#38bdf8";
  if (n.type === "security") return "#f59e0b";
  if (n.type === "food") return "#10b981";
  if (n.type === "lounge") return "#818cf8";
  if (n.type === "bagdrop" || n.type === "checkin") return "#22d3ee";
  return "#94a3b8";
}

// Compute point + segment index along route polyline for walking dot
function pointAlongRoute(route, t) {
  const ids = route?.nodeIds || [];
  if (ids.length === 0) return null;
  if (ids.length === 1) {
    const n = VOHS_NODES[ids[0]];
    return n ? { x: n.x, y: n.y, stepIndex: 0, progress: 0 } : null;
  }
  const segs = [];
  let total = 0;
  for (let i = 0; i < ids.length - 1; i++) {
    const a = VOHS_NODES[ids[i]];
    const b = VOHS_NODES[ids[i + 1]];
    if (!a || !b) continue;
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    segs.push({ a, b, len });
    total += len;
  }
  if (total === 0) return null;
  let target = clamp(t, 0, 1) * total;
  let acc = 0;
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    if (target <= acc + s.len || i === segs.length - 1) {
      const local = s.len > 0 ? clamp((target - acc) / s.len, 0, 1) : 0;
      return {
        x: s.a.x + (s.b.x - s.a.x) * local,
        y: s.a.y + (s.b.y - s.a.y) * local,
        stepIndex: i,
        progress: local,
        totalSegs: segs.length,
      };
    }
    acc += s.len;
  }
  return null;
}

function renderMapSvg(state, els) {
  const route = state.navRoute || {
    nodeIds: ["CURB_W", state.navDest || "B22"],
    minutes: 8,
    meters: 360,
    steps: [],
    mode: "fastest",
  };
  els._lastRoute = route;

  const fromId = route.origin || state.navOrigin || "CURB_W";
  const toId = route.dest || state.navDest || "B22";

  const routeEdges = new Set();
  for (let i = 0; i < route.nodeIds.length - 1; i++) {
    const a = route.nodeIds[i];
    const b = route.nodeIds[i + 1];
    routeEdges.add(a < b ? `${a}|${b}` : `${b}|${a}`);
  }

  // Walking dot position (oscillates slowly along path)
  const walker = pointAlongRoute(route, animPhase);

  const parts = [];
  parts.push(`
    <svg viewBox="0 0 1000 560" width="100%" height="100%" preserveAspectRatio="xMidYMid meet"
         class="tn-svg" role="img" aria-label="VOHS Terminal 4 map">
      <defs>
        <pattern id="tnGrid" width="32" height="32" patternUnits="userSpaceOnUse">
          <path d="M 32 0 L 0 0 0 32" fill="none" stroke="rgba(120,165,255,0.07)" stroke-width="1"/>
        </pattern>
        <filter id="tnRouteGlow" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="4" result="blur"/>
          <feMerge>
            <feMergeNode in="blur"/>
            <feMergeNode in="SourceGraphic"/>
          </feMerge>
        </filter>
        <linearGradient id="tnRouteGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#10b981"/>
          <stop offset="55%" stop-color="#38bdf8"/>
          <stop offset="100%" stop-color="#818cf8"/>
        </linearGradient>
      </defs>

      <rect width="1000" height="560" fill="#040812" rx="12"/>
      <rect width="1000" height="560" fill="url(#tnGrid)" rx="12"/>

      <g id="tnViewport" transform="translate(${tx.toFixed(1)}, ${ty.toFixed(1)}) scale(${scale.toFixed(2)})">
  `);

  // Zones
  for (const z of VOHS_ZONES) {
    parts.push(`
      <rect x="${z.x}" y="${z.y}" width="${z.w}" height="${z.h}" rx="12"
            fill="${z.color}" stroke="rgba(120,175,255,0.22)" stroke-width="1.2"/>
      <text x="${z.x + 10}" y="${z.y + 18}" font-size="10" font-family="var(--font-mono)"
            fill="rgba(180,205,245,0.65)" letter-spacing="0.08em">${z.label.toUpperCase()}</text>
    `);
  }

  // Corridors
  const drawn = new Set();
  for (const id of Object.keys(VOHS_NODES)) {
    const a = VOHS_NODES[id];
    for (const otherId of Object.keys(VOHS_NODES)) {
      if (id >= otherId) continue;
      const b = VOHS_NODES[otherId];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      if (dist > 155) continue;
      const key = `${id}|${otherId}`;
      if (drawn.has(key)) continue;
      drawn.add(key);

      const isRoute = routeEdges.has(key);
      parts.push(`
        <line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"
              stroke="${isRoute ? "rgba(56,189,248,0.28)" : "rgba(120,165,255,0.13)"}"
              stroke-width="${isRoute ? 7 : 1.4}" stroke-linecap="round"/>
      `);
    }
  }

  // Glowing route polyline
  if (route.nodeIds && route.nodeIds.length >= 2) {
    const pts = route.nodeIds
      .map((id) => VOHS_NODES[id])
      .filter(Boolean)
      .map((n) => `${n.x},${n.y}`)
      .join(" ");

    parts.push(`
      <polyline points="${pts}" fill="none" stroke="url(#tnRouteGrad)"
                stroke-width="5" stroke-linecap="round" stroke-linejoin="round"
                filter="url(#tnRouteGlow)" class="tn-route-line"/>
    `);
  }

  // Nodes
  for (const n of Object.values(VOHS_NODES)) {
    const isFrom = n.id === fromId;
    const isTo = n.id === toId;
    const onRoute = route.nodeIds?.includes(n.id);

    // Layer filter: always show start/end/on-route nodes; filter POIs otherwise
    const keepByLayer =
      activeLayer === "all" ||
      isFrom ||
      isTo ||
      onRoute ||
      (activeLayer === "gates" && n.type === "gate") ||
      (activeLayer === "food" && n.type === "food") ||
      (activeLayer === "lounges" && n.type === "lounge") ||
      (activeLayer === "restrooms" && n.type === "restroom") ||
      (activeLayer === "amenities" &&
        ["amenity", "bagdrop", "checkin", "security", "hub", "entry", "junction"].includes(n.type));

    if (!keepByLayer) continue;
    const col = nodeColor(n);
    const r = isTo || isFrom ? 8.5 : onRoute ? 6 : 4.2;

    if (isTo || isFrom) {
      parts.push(`
        <circle cx="${n.x}" cy="${n.y}" r="16" fill="rgba(56,189,248,0.16)">
          <animate attributeName="r" values="12;20;12" dur="2.2s" repeatCount="indefinite"/>
          <animate attributeName="opacity" values="0.75;0.15;0.75" dur="2.2s" repeatCount="indefinite"/>
        </circle>
      `);
    }

    parts.push(`
      <g class="tn-node" data-node="${n.id}" style="cursor:pointer">
        <circle cx="${n.x}" cy="${n.y}" r="${r}"
                fill="${isTo ? "#38bdf8" : isFrom ? "#10b981" : onRoute ? col : "#0f1b33"}"
                stroke="${isTo ? "#ffffff" : isFrom ? "#a7f3d0" : col}"
                stroke-width="${isTo || isFrom ? 2.4 : 1.5}"/>
        ${n.type === "gate" || isTo || isFrom ? `
          <text x="${n.x}" y="${n.y - 12}" text-anchor="middle" font-size="9.5"
                font-family="var(--font-mono)" font-weight="${isTo || isFrom ? 700 : 500}"
                fill="${isTo ? "#7dd3fc" : isFrom ? "#6ee7b7" : "#cbd5e1"}">
            ${n.label}
          </text>
        ` : ""}
      </g>
    `);
  }

  // Animated "You Are Here" walking traveller dot
  if (walker) {
    parts.push(`
      <g class="tn-walker" pointer-events="none">
        <circle cx="${walker.x}" cy="${walker.y}" r="18" fill="rgba(56,189,248,0.22)">
          <animate attributeName="r" values="10;22;10" dur="1.8s" repeatCount="indefinite"/>
          <animate attributeName="opacity" values="0.85;0.15;0.85" dur="1.8s" repeatCount="indefinite"/>
        </circle>
        <circle cx="${walker.x}" cy="${walker.y}" r="6.5" fill="#ffffff" stroke="#38bdf8" stroke-width="2.4"/>
        <text x="${walker.x}" y="${walker.y - 14}" text-anchor="middle" font-size="9.5"
              font-family="var(--font-mono)" font-weight="700" fill="#e0f2fe">YOU</text>
      </g>
    `);
  }

  parts.push(`</g></svg>`);
  els.tnMap.innerHTML = parts.join("");
  applyTransform(els);

  els.tnMap.querySelectorAll(".tn-node").forEach((g) => {
    g.addEventListener("click", (e) => {
      if (movedDuringDrag) return;
      e.stopPropagation();
      const nodeId = g.dataset.node;
      if (!nodeId) return;
      const node = VOHS_NODES[nodeId];
      if (!node) return;

      if (node.type === "gate") {
        const gateLabel = node.label.replace(/^Gate\s*/i, "");
        const matchedFlight = state.vohsFlights?.find(
          (f) => String(f.gate).toUpperCase() === gateLabel.toUpperCase()
        );
        if (matchedFlight) {
          selectFlight(matchedFlight.flight, { keepBoardingPass: true });
          return;
        }
      }
      setNavDestNode(nodeId);
    });
  });
}

function renderSteps(state, els) {
  const route = state.navRoute;
  if (!els.tnSteps) return;

  if (!route || !route.steps || route.steps.length === 0) {
    els.tnSteps.innerHTML = `<div class="faint mono">Select a gate or flight to calculate terminal directions.</div>`;
    return;
  }

  const bp = state.boardingPass;
  const items = route.steps.map((s, idx) => `
    <div class="tn-step">
      <div class="tn-step-num mono">${idx + 1}</div>
      <div class="tn-step-body">
        <div class="tn-step-text">${s.text}</div>
        <div class="tn-step-meta mono">
          ${s.minutes > 0 ? `${s.minutes} min` : "Start"}${s.meters > 0 ? ` · ${s.meters} m` : ""}
        </div>
      </div>
    </div>
  `).join("");

  const bpBanner = bp
    ? `
      <div class="tn-bp-summary">
        <span class="pill live">BOARDING PASS</span>
        <span class="mono">${bp.flight} · Gate ${bp.gate} · Seat ${bp.seat} · Board ${bp.boardingTime}</span>
      </div>
    `
    : "";

  els.tnSteps.innerHTML = bpBanner + items;
}

function renderBoardingPassUI(state, els) {
  if (!els.bpStatus) return;
  const st = state.boardingPassStatus || "idle";
  const msg = state.boardingPassMessage || "";
  const bp = state.boardingPass;

  els.bpStatus.textContent = msg || "Upload or paste a boarding pass to get gate directions";
  els.bpStatus.className = "tn-bp-status mono" + (st === "error" ? " err" : st === "parsed" ? " ok" : "");

  if (els.bpPreview) {
    if (bp?.photoPreview) {
      els.bpPreview.innerHTML = `<img src="${bp.photoPreview}" alt="Boarding pass preview" />`;
      els.bpPreview.classList.add("show");
    } else {
      els.bpPreview.innerHTML = "";
      els.bpPreview.classList.remove("show");
    }
  }
}

export function renderTerminalNav(state, els) {
  if (!els.tnMap) return;

  if (els.gateRouteLabel) {
    const originNode = VOHS_NODES[state.navOrigin] || VOHS_NODES.CURB_W;
    const destNode = VOHS_NODES[state.navDest] || VOHS_NODES.B22;
    const mins = state.navRoute?.minutes ?? "--";
    const meters = state.navRoute?.meters ?? "--";
    const srcTag = state.navRouteSource === "backend" ? " · backend" : "";
    els.gateRouteLabel.textContent =
      `${originNode.label} → ${destNode.label} · ${mins} min (${meters} m)${srcTag}`;
  }

  if (els.tnOriginSelect && document.activeElement !== els.tnOriginSelect) {
    els.tnOriginSelect.value = state.navOrigin || "CURB_W";
  }

  if (els.tnModes) {
    els.tnModes.querySelectorAll(".tn-mode-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.mode === (state.navMode || "fastest"));
    });
  }

  renderBoardingPassUI(state, els);
  renderMapSvg(state, els);
  renderSteps(state, els);
}

// Smooth animation loop for the walking dot
function startWalkerAnim(els) {
  let last = 0;
  function tick(ts) {
    if (!last) last = ts;
    const dt = Math.min(50, ts - last);
    last = ts;
    animPhase = (animPhase + dt * 0.00016) % 1;

    // Update only the walker group position smoothly if map exists
    if (els.tnMap && els._lastRoute) {
      const w = pointAlongRoute(els._lastRoute, animPhase);
      const g = els.tnMap.querySelector(".tn-walker");
      if (w && g) {
        const circles = g.querySelectorAll("circle");
        if (circles[0]) { circles[0].setAttribute("cx", w.x); circles[0].setAttribute("cy", w.y); }
        if (circles[1]) { circles[1].setAttribute("cx", w.x); circles[1].setAttribute("cy", w.y); }
        const txt = g.querySelector("text");
        if (txt) { txt.setAttribute("x", w.x); txt.setAttribute("y", w.y - 14); }
      }
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

export function initTerminalNav(els) {
  if (els.tnOriginSelect && els.tnOriginSelect.options.length === 0) {
    els.tnOriginSelect.innerHTML = ORIGIN_OPTIONS.map(
      (o) => `<option value="${o.id}">${o.label}</option>`
    ).join("");
    els.tnOriginSelect.addEventListener("change", (e) => {
      setNavOrigin(e.target.value);
    });
  }

  if (els.tnModes && els.tnModes.children.length === 0) {
    els.tnModes.innerHTML = MODE_OPTIONS.map(
      (m) => `<button class="tn-mode-btn${m.id === "fastest" ? " active" : ""}" data-mode="${m.id}" type="button">${m.label}</button>`
    ).join("");
    els.tnModes.addEventListener("click", (e) => {
      const btn = e.target.closest(".tn-mode-btn");
      if (!btn) return;
      setNavMode(btn.dataset.mode);
    });
  }

  if (els.tnZoomIn) {
    els.tnZoomIn.addEventListener("click", () => {
      scale = clamp(scale + 0.18, 0.75, 2.4);
      applyTransform(els);
    });
  }
  if (els.tnZoomOut) {
    els.tnZoomOut.addEventListener("click", () => {
      scale = clamp(scale - 0.18, 0.75, 2.4);
      applyTransform(els);
    });
  }
  if (els.tnZoomReset) {
    els.tnZoomReset.addEventListener("click", () => resetView(els, false));
  }
  if (els.tnZoomFit) {
    els.tnZoomFit.addEventListener("click", () => resetView(els, true));
  }

  if (els.tnMap) {
    els.tnMap.addEventListener("pointerdown", (e) => {
      const tag = (e.target && e.target.tagName) || "";
      if (tag === "BUTTON") return;
      isPanning = true;
      movedDuringDrag = false;
      panStartX = e.clientX;
      panStartY = e.clientY;
      startTx = tx;
      startTy = ty;
    });

    window.addEventListener("pointermove", (e) => {
      if (!isPanning) return;
      const dx = e.clientX - panStartX;
      const dy = e.clientY - panStartY;
      if (Math.hypot(dx, dy) > 5) movedDuringDrag = true;
      tx = startTx + dx * 1.1;
      ty = startTy + dy * 1.1;
      applyTransform(els);
    });

    window.addEventListener("pointerup", () => {
      isPanning = false;
      setTimeout(() => { movedDuringDrag = false; }, 40);
    });
  }

  if (els.bpFileInput) {
    els.bpFileInput.addEventListener("change", (e) => {
      const file = e.target.files?.[0];
      if (file) processBoardingPassFile(file);
      e.target.value = "";
    });
  }
  if (els.bpUploadBtn && els.bpFileInput) {
    els.bpUploadBtn.addEventListener("click", () => els.bpFileInput.click());
  }
  if (els.bpParseBtn && els.bpTextInput) {
    els.bpParseBtn.addEventListener("click", () => {
      processBoardingPassText(els.bpTextInput.value);
    });
  }

  // POI Layer filter buttons
  if (els.tnLayers) {
    els.tnLayers.addEventListener("click", (e) => {
      const btn = e.target.closest(".tn-layer-btn");
      if (!btn) return;
      activeLayer = btn.dataset.layer || "all";
      els.tnLayers.querySelectorAll(".tn-layer-btn").forEach((b) => {
        b.classList.toggle("active", b.dataset.layer === activeLayer);
      });
      renderTerminalNav(getState(), els);
    });
  }


  if (els.bpDemoBtn) {
    els.bpDemoBtn.addEventListener("click", () => loadDemoBoardingPass());
  }

  startWalkerAnim(els);
}