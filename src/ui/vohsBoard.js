// src/ui/vohsBoard.js
// VOHS flight board: all departures/arrivals, click a row to select.
// Deep flights get a "DEEP" badge; basic flights show basic only.

import { selectFlight } from "../state/store.js";

function badge(f) {
  if (f.deep) return `<span class="pill live">DEEP</span>`;
  return `<span class="pill">BASIC</span>`;
}

function statusClass(s) {
  if (s === "delayed") return "warn";
  if (s === "cancelled") return "err";
  return "ok";
}

function rowHtml(f, isSelected) {
  const arrow = f.direction === "departure" ? "→" : "←";
  const other = f.direction === "departure" ? f.to : f.from;
  return `
    <div class="vohs-row${isSelected ? " selected" : ""}" data-flight="${f.flight}">
      <span class="vohs-flight mono">${f.flight}</span>
      <span class="vohs-dir mono">${arrow} ${other}</span>
      <span class="vohs-time mono">${f.scheduled}</span>
      <span class="vohs-gate mono">${f.gate || "--"}</span>
      <span class="vohs-status ${statusClass(f.status)}">${f.status}</span>
      <span class="vohs-badge">${badge(f)}</span>
    </div>
  `;
}

export function renderVohsBoard(state, els) {
  const flights = state.vohsFlights || [];
  const sel = state.selectedFlight?.flight || null;

  if (flights.length === 0) {
    els.vohsBoard.innerHTML = `<div class="faint mono">no VOHS flights loaded</div>`;
    return;
  }

  // sort: departures then arrivals, by scheduled time
  const sorted = [...flights].sort((a, b) => {
    if (a.direction !== b.direction) return a.direction === "departure" ? -1 : 1;
    return String(a.scheduled).localeCompare(String(b.scheduled));
  });

  const dep = sorted.filter((f) => f.direction === "departure");
  const arr = sorted.filter((f) => f.direction === "arrival");

  const html = [
    `<div class="vohs-section-title">DEPARTURES <span class="faint">${dep.length}</span></div>`,
    ...dep.map((f) => rowHtml(f, f.flight === sel)),
    `<div class="vohs-section-title">ARRIVALS <span class="faint">${arr.length}</span></div>`,
    ...arr.map((f) => rowHtml(f, f.flight === sel)),
  ].join("");

  els.vohsBoard.innerHTML = html;

  // wire clicks (delegate on container)
  els.vohsBoard.querySelectorAll(".vohs-row").forEach((row) => {
    row.addEventListener("click", () => {
      const fn = row.dataset.flight;
      if (fn) selectFlight(fn);
    });
  });
}