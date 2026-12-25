// src/ui/vohsBoard.js
// VOHS board: search, filter pills, airline badges, city names, deep/basic pills.

import { selectFlight } from "../state/store.js";

const CITY = {
  VOHS: "Hyderabad",
  OMAA: "Abu Dhabi",
  EGLL: "London",
  OOMS: "Muscat",
  VABB: "Mumbai",
  VIDP: "Delhi",
  OMDB: "Dubai",
  VOBL: "Bengaluru",
  VOMM: "Chennai",
  VAAH: "Ahmedabad",
  WSSS: "Singapore",
  EHAM: "Amsterdam",
};

function airlinePrefix(flight) {
  const m = String(flight || "").match(/^([A-Z0-9]{2})/i);
  return m ? m[1].toUpperCase() : "??";
}

function statusClass(s) {
  if (s === "delayed") return "warn";
  if (s === "cancelled") return "err";
  return "ok";
}

function matches(f, filter, search) {
  if (filter === "departures" && f.direction !== "departure") return false;
  if (filter === "arrivals" && f.direction !== "arrival") return false;
  if (filter === "deep" && !f.deep) return false;
  if (filter === "delayed" && f.status === "scheduled") return false;

  if (!search) return true;
  const q = search.trim().toLowerCase();
  const hay = [
    f.flight,
    f.airline,
    f.from,
    f.to,
    CITY[f.from] || "",
    CITY[f.to] || "",
    f.gate || "",
    f.status || "",
  ].join(" ").toLowerCase();
  return hay.includes(q);
}

function rowHtml(f, isSelected) {
  const prefix = airlinePrefix(f.flight);
  const arrow = f.direction === "departure" ? "→" : "←";
  const other = f.direction === "departure" ? f.to : f.from;
  const city = CITY[other] || "";
  const badge = f.deep
    ? `<span class="pill live">DEEP</span>`
    : `<span class="pill">BASIC</span>`;

  return `
    <div class="vohs-row${isSelected ? " selected" : ""}" data-flight="${f.flight}">
      <span class="vohs-flight vohs-air-wrap">
        <span class="air-badge air-${prefix.toLowerCase()}">${prefix}</span>
        <span class="mono">${f.flight}</span>
      </span>
      <span class="vohs-dir mono">
        ${arrow} ${other}${city ? `<span class="vohs-city">${city}</span>` : ""}
      </span>
      <span class="vohs-time mono">${f.scheduled}</span>
      <span class="vohs-gate mono">${f.gate || "--"}</span>
      <span class="vohs-status ${statusClass(f.status)}">${f.status}</span>
      <span class="vohs-badge">${badge}</span>
    </div>
  `;
}

export function renderVohsBoard(state, els) {
  const all = state.vohsFlights || [];
  const filter = state.boardFilter || "all";
  const search = state.boardSearch || "";

  // Sync toolbar without stealing focus from search input
  if (els.vohsSearch && document.activeElement !== els.vohsSearch) {
    els.vohsSearch.value = search;
  }
  if (els.vohsFilters) {
    els.vohsFilters.querySelectorAll(".vohs-filter-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.filter === filter);
    });
  }

  if (all.length === 0) {
    els.vohsBoard.innerHTML = `<div class="faint mono">no VOHS flights loaded</div>`;
    return;
  }

  const filtered = all.filter((f) => matches(f, filter, search));
  const sel = state.selectedFlight?.flight || null;

  if (filtered.length === 0) {
    els.vohsBoard.innerHTML = `<div class="faint mono" style="padding:12px">no matching flights</div>`;
    return;
  }

  const sorted = [...filtered].sort((a, b) => {
    if (a.direction !== b.direction) return a.direction === "departure" ? -1 : 1;
    return String(a.scheduled).localeCompare(String(b.scheduled));
  });

  const dep = sorted.filter((f) => f.direction === "departure");
  const arr = sorted.filter((f) => f.direction === "arrival");

  const sections = [];
  if (dep.length) {
    sections.push(`<div class="vohs-section-title">DEPARTURES <span class="faint">${dep.length}</span></div>`);
    sections.push(...dep.map((f) => rowHtml(f, f.flight === sel)));
  }
  if (arr.length) {
    sections.push(`<div class="vohs-section-title">ARRIVALS <span class="faint">${arr.length}</span></div>`);
    sections.push(...arr.map((f) => rowHtml(f, f.flight === sel)));
  }

  els.vohsBoard.innerHTML = sections.join("");

  els.vohsBoard.querySelectorAll(".vohs-row").forEach((row) => {
    row.addEventListener("click", () => {
      const fn = row.dataset.flight;
      if (fn) selectFlight(fn);
    });
  });
}