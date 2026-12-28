// src/ui/flexCard.js
// Shareable Flex Card modal generated from caught Sky Sight aircraft.

import { getState } from "../state/store.js";

let isOpen = false;
let lastSvg = "";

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

function buildShareText(state) {
  const caught = Array.isArray(state.caughtPlanes) ? state.caughtPlanes : [];
  const lines = caught
    .slice(0, 5)
    .map((p) => `${p.callsign || p.icao24} (${p.rarity?.label || "SPOTTED"})`);
  return `MY SKY SIGHT · VOHS T4 (RGIA)\nCaught: ${caught.length}\n${lines.join(" · ")}\nEMPIRICAL · LIVE ADS-B`;
}

function buildSvg(state) {
  const caught = Array.isArray(state.caughtPlanes) ? state.caughtPlanes.slice(0, 6) : [];
  const total = Array.isArray(state.caughtPlanes) ? state.caughtPlanes.length : 0;
  const dateStr = new Date().toLocaleString();

  const rows = caught.length
    ? caught.map((p, i) => {
        const y = 154 + i * 38;
        const rarity = p.rarity?.label || "SPOTTED";
        const spd = p.velocity_kts != null ? `${Math.round(p.velocity_kts)}kts` : "--";
        return `<g>
          <rect x="48" y="${y - 18}" width="624" height="30" rx="6" fill="rgba(255,255,255,0.04)" stroke="rgba(120,180,255,0.18)"/>
          <text x="64" y="${y + 2}" font-family="monospace" font-size="13" font-weight="700" fill="#f2f6ff">${escapeXml(p.callsign || p.icao24)}</text>
          <text x="230" y="${y + 2}" font-family="monospace" font-size="11" fill="#9fb4d8">${escapeXml(fmtAlt(p.altitude_ft))} · ${escapeXml(spd)}</text>
          <rect x="470" y="${y - 11}" width="180" height="18" rx="9" fill="rgba(56,189,248,0.14)" stroke="rgba(56,189,248,0.35)"/>
          <text x="560" y="${y + 1}" text-anchor="middle" font-family="monospace" font-size="9.5" font-weight="700" fill="#7dd3fc">${escapeXml(rarity)}</text>
        </g>`;
      }).join("")
    : `<text x="360" y="200" text-anchor="middle" font-family="monospace" font-size="13" fill="#7f93ba">No planes caught yet — tap an aircraft in Sky Sight</text>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="420" viewBox="0 0 720 420">
    <defs>
      <linearGradient id="flexBg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#050914"/><stop offset="55%" stop-color="#0b1730"/><stop offset="100%" stop-color="#071022"/>
      </linearGradient>
      <radialGradient id="flexGlow" cx="80%" cy="10%" r="65%">
        <stop offset="0%" stop-color="rgba(56,189,248,0.30)"/><stop offset="100%" stop-color="rgba(56,189,248,0)"/>
      </radialGradient>
    </defs>
    <rect width="720" height="420" fill="url(#flexBg)"/>
    <rect width="720" height="420" fill="url(#flexGlow)"/>
    <rect x="24" y="24" width="672" height="372" rx="18" fill="none" stroke="rgba(120,180,255,0.28)"/>
    <text x="48" y="70" font-family="monospace" font-size="11" letter-spacing="2" fill="#7f93ba">MY SKY SIGHT · VOHS T4 (RGIA)</text>
    <text x="48" y="104" font-family="sans-serif" font-size="26" font-weight="700" fill="#f2f6ff">Empirical Skyprint</text>
    <text x="672" y="70" text-anchor="end" font-family="monospace" font-size="10.5" fill="#7f93ba">${escapeXml(dateStr)}</text>
    <text x="672" y="104" text-anchor="end" font-family="monospace" font-size="12" fill="#38bdf8">${total} aircraft caught</text>
    ${rows}
    <text x="48" y="380" font-family="monospace" font-size="9.5" fill="#4e6085">EMPIRICAL · LIVE ADS-B · VOHS HYDERABAD</text>
  </svg>`;
}

export function renderFlexCard(state, els) {
  if (!els.flexModal) return;
  els.flexModal.classList.toggle("show", isOpen);
  if (isOpen && els.flexCardPreview) {
    lastSvg = buildSvg(state);
    els.flexCardPreview.innerHTML = lastSvg;
  }
}

export function initFlexCard(els) {
  if (els.skyFlexBtn) {
    els.skyFlexBtn.addEventListener("click", () => {
      isOpen = true;
      renderFlexCard(getState(), els);
    });
  }

  if (els.flexCloseBtn) {
    els.flexCloseBtn.addEventListener("click", () => {
      isOpen = false;
      renderFlexCard(getState(), els);
    });
  }

  if (els.flexModal) {
    els.flexModal.addEventListener("click", (e) => {
      if (e.target === els.flexModal) {
        isOpen = false;
        renderFlexCard(getState(), els);
      }
    });
  }

  if (els.flexDownloadBtn) {
    els.flexDownloadBtn.addEventListener("click", () => {
      const svg = lastSvg || buildSvg(getState());
      const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "empirical-skyprint.svg";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
  }

  if (els.flexShareBtn) {
    els.flexShareBtn.addEventListener("click", async () => {
      const text = buildShareText(getState());
      try {
        if (navigator.share) {
          await navigator.share({ title: "Empirical Skyprint", text });
        } else if (navigator.clipboard) {
          await navigator.clipboard.writeText(text);
          els.flexShareBtn.textContent = "Copied!";
          setTimeout(() => { els.flexShareBtn.textContent = "Share"; }, 1500);
        }
      } catch (_) {}
    });
  }

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && isOpen) {
      isOpen = false;
      renderFlexCard(getState(), els);
    }
  });
}