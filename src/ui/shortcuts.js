// src/ui/shortcuts.js
// Global keyboard shortcuts + "?" help overlay.

import {
  getState,
  setPlaying,
  applyDelay,
  applySecuritySurge,
  applyNotamReroute,
  resetScenarios,
} from "../state/store.js";

const HELP_ROWS = [
  ["Space", "Play / pause replay"],
  ["F",     "Save & Fetch hero flight"],
  ["D",     "Scenario: +25 min inbound delay"],
  ["S",     "Scenario: security surge"],
  ["N",     "Scenario: NOTAM reroute"],
  ["R",     "Reset scenarios"],
  ["?",     "Toggle this help"],
  ["Esc",   "Close this help"],
];

let overlayOpen = false;

function buildHelp(els) {
  els.shortcutsOverlay.innerHTML = "";
  const box = document.createElement("div");
  box.className = "overlay-box";

  const title = document.createElement("div");
  title.className = "overlay-title";
  title.textContent = "Keyboard shortcuts";
  box.appendChild(title);

  for (const [key, desc] of HELP_ROWS) {
    const row = document.createElement("div");
    row.className = "overlay-row";
    const k = document.createElement("span");
    k.className = "overlay-key";
    k.textContent = key;
    const d = document.createElement("span");
    d.className = "overlay-desc";
    d.textContent = desc;
    row.appendChild(k);
    row.appendChild(d);
    box.appendChild(row);
  }

  els.shortcutsOverlay.appendChild(box);
}

function toggleHelp(els, show) {
  const open = show === undefined ? !overlayOpen : !!show;
  overlayOpen = open;
  els.shortcutsOverlay.classList.toggle("show", open);
}

export function initShortcuts(els, fetchBtn) {
  buildHelp(els);

  els.shortcutsOverlay.addEventListener("click", (e) => {
    // click outside the box closes it
    if (e.target === els.shortcutsOverlay) toggleHelp(els, false);
  });

  document.addEventListener("keydown", (e) => {
    // ignore when typing in an input
    const tag = (e.target && e.target.tagName) || "";
    if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;

    const key = e.key.toLowerCase();

    if (key === "?") { e.preventDefault(); toggleHelp(els); return; }
    if (key === "escape") { toggleHelp(els, false); return; }

    if (key === " ") {
      e.preventDefault();
      setPlaying(!getState().playing);
      return;
    }
    if (key === "d") { applyDelay(25); return; }
    if (key === "s") { applySecuritySurge(20); return; }
    if (key === "n") { applyNotamReroute(); return; }
    if (key === "r") { resetScenarios(); return; }
    if (key === "f") { fetchBtn?.click(); return; }
  });
}