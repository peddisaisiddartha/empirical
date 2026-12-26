// src/ui/boardingPassCard.js
// Apple Wallet-style live VOHS digital boarding pass card.

function pad(n) { return String(n).padStart(2, "0"); }

function parseHHMM(str) {
  if (!str || typeof str !== "string") return null;
  const m = str.match(/^(\d{1,2}):(\d{2})/);
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

function minutesUntil(targetStr) {
  const targetMin = parseHHMM(targetStr);
  if (targetMin == null) return null;
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  let diff = targetMin - nowMin;
  if (diff < -12 * 60) diff += 24 * 60;
  return diff;
}

function formatCountdown(diff) {
  if (diff == null) return "--";
  if (diff <= 0) return "CLOSED";
  const h = Math.floor(diff / 60);
  const m = diff % 60;
  return h > 0 ? `${h}h ${pad(m)}m` : `${m} min`;
}

function airlinePrefix(flight) {
  const m = String(flight || "").match(/^([A-Z0-9]{2})/i);
  return m ? m[1].toUpperCase() : "??";
}

// Deterministic barcode bars from flight + seat
function barcodeSvg(seed) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const bars = [];
  let x = 0;
  for (let i = 0; i < 44; i++) {
    h = Math.imul(h ^ (i + 7), 2654435761);
    const w = 1 + (Math.abs(h) % 3);
    const gap = 1 + (Math.abs(h >> 3) % 2);
    if (i % 2 === 0) {
      bars.push(`<rect x="${x}" y="0" width="${w}" height="34" fill="#0b1222"/>`);
    }
    x += w + gap;
  }
  return `<svg viewBox="0 0 ${x} 34" width="100%" height="34" preserveAspectRatio="none">${bars.join("")}</svg>`;
}

function renderCardHtml(bp, state) {
  if (!bp) return "";
  const prefix = airlinePrefix(bp.flight);
  const matched = bp.matchedFlight || state.selectedFlight || null;
  const from = matched?.from || "VOHS";
  const to = matched?.to || "OMAA";
  const airline = bp.airline || matched?.airline || "VOHS Carrier";
  const aircraft = matched?.aircraft
    ? `${matched.aircraft.type} · ${matched.aircraft.reg}`
    : "Terminal 4 Intl";

  // Gate closes ~20 min before boarding or 35m before departure; estimate boarding time
  const boardMin = parseHHMM(bp.boardingTime);
  const nowMin = (() => {
    const d = new Date();
    return d.getHours() * 60 + d.getMinutes();
  })();
  let boardDiff =
    boardMin != null
      ? boardMin - nowMin
      : state.timelineComputed?.times?.gate
      ? (parseHHMM(state.timelineComputed.times.gate) ?? 0) - nowMin
      : null;
  if (boardDiff != null && boardDiff < -12 * 60) boardDiff += 24 * 60;

  const walkMin = state.navRoute?.minutes ?? 6;
  const leaveIn = boardDiff != null ? boardDiff - walkMin - 5 : null;
  const status =
    leaveIn == null
      ? "SCHEDULED"
      : leaveIn <= 0
      ? "LEAVE NOW"
      : leaveIn <= 15
      ? "HEAD TO GATE"
      : "ON TIME";
  const statusCls =
    status === "LEAVE NOW" ? "err" : status === "HEAD TO GATE" ? "warn" : "ok";

  return `
    <div class="bp-wallet-card">
      <div class="bp-wallet-top">
        <div class="bp-wallet-air">
          <span class="air-badge air-${prefix.toLowerCase()}" style="width:28px;height:28px;font-size:11px;">${prefix}</span>
          <div>
            <div class="bp-airline">${airline}</div>
            <div class="bp-sub mono">${from} → ${to} · ${aircraft}</div>
          </div>
        </div>
        <span class="bp-status-pill ${statusCls}">${status}</span>
      </div>

      <div class="bp-wallet-route">
        <div class="bp-point">
          <span class="bp-code mono">${from}</span>
          <span class="bp-city">Hyderabad</span>
          <span class="bp-time mono">${bp.boardingTime || "--"}</span>
        </div>
        <div class="bp-route-mid">
          <span class="bp-flight mono">${bp.flight}</span>
          <svg viewBox="0 0 120 20" class="bp-route-svg" aria-hidden="true">
            <line x1="4" y1="10" x2="116" y2="10" stroke="rgba(120,180,255,0.45)" stroke-width="1.5" stroke-dasharray="4 3"/>
            <circle cx="60" cy="10" r="4" fill="#38bdf8"/>
          </svg>
          <span class="bp-pax mono">${bp.passenger || "TRAVELLER"}</span>
        </div>
        <div class="bp-point">
          <span class="bp-code mono">${to}</span>
          <span class="bp-city">${matched?.to === "OMAA" ? "Abu Dhabi" : "Destination"}</span>
          <span class="bp-time mono">${matched?.scheduled || "--"}</span>
        </div>
      </div>

      <div class="bp-wallet-grid">
        <div class="bp-cell">
          <span class="fd-k">Gate</span>
          <span class="bp-val mono">${bp.gate || "--"}</span>
        </div>
        <div class="bp-cell">
          <span class="fd-k">Seat</span>
          <span class="bp-val mono">${bp.seat || "--"}</span>
        </div>
        <div class="bp-cell">
          <span class="fd-k">Boarding</span>
          <span class="bp-val mono">${bp.boardingTime || "--"}</span>
        </div>
        <div class="bp-cell">
          <span class="fd-k">Walk to Gate</span>
          <span class="bp-val mono">${walkMin} min</span>
        </div>
        <div class="bp-cell bp-cell-wide">
          <span class="fd-k">Leave for Gate by</span>
          <span class="bp-val mono" style="color:${
            status === "LEAVE NOW" ? "var(--err)" : status === "HEAD TO GATE" ? "var(--warn)" : "var(--ok)"
          }">
            ${leaveIn == null
              ? "--"
              : leaveIn <= 0
              ? "NOW"
              : `${Math.max(0, leaveIn)} min`}
          </span>
        </div>
      </div>

      <div class="bp-wallet-barcode">
        ${barcodeSvg(`${bp.flight}-${bp.seat}-${bp.gate}`)}
        <div class="bp-barcode-foot mono">EMPIRICAL · VOHS T4 · ${bp.flight} · ${bp.seat}</div>
      </div>
    </div>
  `;
}

export function renderBoardingPassCard(state, els) {
  if (!els.bpWalletCard) return;
  const bp = state.boardingPass;

  if (!bp) {
    els.bpWalletCard.innerHTML = "";
    els.bpWalletCard.classList.remove("show");
    return;
  }

  els.bpWalletCard.classList.add("show");
  els.bpWalletCard.innerHTML = renderCardHtml(bp, state);
}