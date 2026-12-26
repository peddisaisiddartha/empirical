// src/ui/itineraryModal.js
// Share / Itinerary Summary Card modal (print + copy summary).

import { VOHS_NODES } from "../data/vohsTerminal.js";

let isOpen = false;

function pad(n) { return String(n).padStart(2, "0"); }

function buildSummaryText(state) {
  const bp = state.boardingPass;
  const f = state.selectedFlight;
  const route = state.navRoute;
  const w = state.securityWaits || {};

  const flight = bp?.flight || f?.flight || "--";
  const gate = bp?.gate || f?.gate || "--";
  const seat = bp?.seat || "--";
  const boarding = bp?.boardingTime || f?.scheduled || "--";
  const originNode = VOHS_NODES[state.navOrigin] || VOHS_NODES.CURB_W;
  const destNode = VOHS_NODES[state.navDest] || VOHS_NODES.B22;

  const lines = [
    `EMPIRICAL · VOHS (RGIA) ITINERARY`,
    `Flight: ${flight}`,
    `Gate: ${gate} · Seat: ${seat} · Boarding: ${boarding}`,
    `Walking route: ${originNode.label} → ${destNode.label} (${route?.minutes ?? "--"} min, ${route?.meters ?? "--"} m)`,
    `Waits: General ${w.general ?? "--"}m · Fast Track ${w.fastTrack ?? "--"}m · DigiYatra ${w.digiYatra ?? "--"}m · Bag Drop ${w.bagDrop ?? "--"}m`,
    ``,
    `Turn-by-turn:`,
    ...(route?.steps || []).map((s, i) => `${i + 1}. ${s.text} (${s.minutes} min${s.meters ? `, ${s.meters}m` : ""})`),
  ];
  return lines.join("\n");
}

function renderContentHtml(state) {
  const bp = state.boardingPass;
  const f = state.selectedFlight;
  const route = state.navRoute;
  const w = state.securityWaits || {};

  const flight = bp?.flight || f?.flight || "VOHS Flight";
  const airline = bp?.airline || f?.airline || "VOHS";
  const from = f?.from || "VOHS";
  const to = f?.to || "OMAA";
  const gate = bp?.gate || f?.gate || "--";
  const seat = bp?.seat || "--";
  const boarding = bp?.boardingTime || f?.scheduled || "--";
  const originNode = VOHS_NODES[state.navOrigin] || VOHS_NODES.CURB_W;
  const destNode = VOHS_NODES[state.navDest] || VOHS_NODES.B22;

  const stepsHtml = (route?.steps || [])
    .map(
      (s, i) => `
      <div class="itin-step">
        <span class="itin-step-num mono">${i + 1}</span>
        <span class="itin-step-text">${s.text}</span>
        <span class="itin-step-meta mono">${s.minutes > 0 ? `${s.minutes}m` : "Start"}${s.meters ? ` · ${s.meters}m` : ""}</span>
      </div>
    `
    )
    .join("");

  return `
    <div class="itin-card">
      <div class="itin-head">
        <div>
          <div class="panel-title">EMPIRICAL · VOHS T4 ITINERARY</div>
          <div class="itin-flight mono">${flight} · ${airline}</div>
          <div class="itin-route mono">${from} → ${to}</div>
        </div>
        <div class="itin-date mono">${new Date().toLocaleString()}</div>
      </div>

      <div class="itin-grid">
        <div class="itin-cell">
          <span class="fd-k">Gate</span>
          <span class="itin-val mono">${gate}</span>
        </div>
        <div class="itin-cell">
          <span class="fd-k">Seat</span>
          <span class="itin-val mono">${seat}</span>
        </div>
        <div class="itin-cell">
          <span class="fd-k">Boarding</span>
          <span class="itin-val mono">${boarding}</span>
        </div>
        <div class="itin-cell">
          <span class="fd-k">Walk Time</span>
          <span class="itin-val mono">${route?.minutes ?? "--"} min</span>
        </div>
      </div>

      <div class="itin-section">
        <div class="panel-title">Route: ${originNode.label} → ${destNode.label}</div>
        <div class="itin-steps">${stepsHtml || `<span class="faint mono">No steps</span>`}</div>
      </div>

      <div class="itin-section">
        <div class="panel-title">Live VOHS T4 Wait Estimates</div>
        <div class="itin-waits mono">
          <span>General: <b>${w.general ?? "--"}m</b></span>
          <span>Fast Track: <b>${w.fastTrack ?? "--"}m</b></span>
          <span>DigiYatra: <b>${w.digiYatra ?? "--"}m</b></span>
          <span>Bag Drop: <b>${w.bagDrop ?? "--"}m</b></span>
        </div>
      </div>
    </div>
  `;
}

export function renderItineraryModal(state, els) {
  if (!els.itineraryModal) return;
  if (!isOpen) {
    els.itineraryModal.classList.remove("show");
    return;
  }

  els.itineraryModal.classList.add("show");
  if (els.itineraryContent) {
    els.itineraryContent.innerHTML = renderContentHtml(state);
  }
}

export function initItineraryModal(els) {
  if (els.itineraryBtn) {
    els.itineraryBtn.addEventListener("click", () => {
      isOpen = true;
      renderItineraryModal(els._state || {}, els);
      // Prefer latest state if available
      import("../state/store.js").then(({ getState }) => {
        renderItineraryModal(getState(), els);
      });
    });
  }

  if (els.itineraryCloseBtn) {
    els.itineraryCloseBtn.addEventListener("click", () => {
      isOpen = false;
      els.itineraryModal.classList.remove("show");
    });
  }

  if (els.itineraryModal) {
    els.itineraryModal.addEventListener("click", (e) => {
      if (e.target === els.itineraryModal) {
        isOpen = false;
        els.itineraryModal.classList.remove("show");
      }
    });
  }

  if (els.itineraryCopyBtn) {
    els.itineraryCopyBtn.addEventListener("click", async () => {
      const { getState } = await import("../state/store.js");
      const txt = buildSummaryText(getState());
      try {
        await navigator.clipboard.writeText(txt);
        els.itineraryCopyBtn.textContent = "Copied!";
        setTimeout(() => { els.itineraryCopyBtn.textContent = "Copy Summary"; }, 1800);
      } catch {
        els.itineraryCopyBtn.textContent = "Copy failed";
      }
    });
  }

  if (els.itineraryPrintBtn) {
    els.itineraryPrintBtn.addEventListener("click", () => {
      window.print();
    });
  }

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && isOpen) {
      isOpen = false;
      els.itineraryModal?.classList.remove("show");
    }
  });
}