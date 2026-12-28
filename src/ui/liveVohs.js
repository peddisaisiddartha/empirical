// src/ui/liveVohs.js
// Compact live ADS-B traffic strip around VOHS (Hyderabad RGIA).

import { setQuery } from "../state/store.js";

export function renderLiveVohs(state, els) {
  if (!els.liveVohsStrip) return;
  const list = state.liveVohs || [];
  const src = state.liveVohsSource || "--";

  if (els.liveVohsMeta) {
    const bh = state.backendHealth;
    const up = bh?.metrics?.uptime_sec;
    const snaps = bh?.metrics?.history_snapshots;
    const backendTag = bh?.metrics?.ok
      ? ` · backend ${typeof up === "number" ? Math.round(up) + "s" : "ok"}${typeof snaps === "number" ? " · hist " + snaps : ""}`
      : "";
    els.liveVohsMeta.textContent = list.length
      ? `${list.length} aircraft · source ${src}${backendTag}`
      : `no live aircraft · source ${src}${backendTag}`;
  }

  if (!list.length) {
    els.liveVohsStrip.innerHTML = `<span class="faint mono">No live ADS-B aircraft within 60nm of VOHS right now.</span>`;
    return;
  }

  els.liveVohsStrip.innerHTML = list
    .slice(0, 12)
    .map((ac) => {
      const alt = ac.altitude_ft != null ? `${ac.altitude_ft.toLocaleString()} ft` : "--";
      const spd = ac.velocity_kts != null ? `${ac.velocity_kts} kts` : "--";
      const hdg = ac.heading_deg != null ? `${ac.heading_deg}°` : "--";
      return `
        <button class="live-ac-card" type="button" data-hex="${ac.icao24}" title="Load into hero flight">
          <div class="live-ac-top">
            <span class="mono live-ac-cs">${ac.callsign || ac.icao24.toUpperCase()}</span>
            <span class="mono live-ac-hex">${ac.icao24}</span>
          </div>
          <div class="mono live-ac-stats">${alt} · ${spd} · ${hdg}</div>
        </button>
      `;
    })
    .join("");

  els.liveVohsStrip.querySelectorAll(".live-ac-card").forEach((btn) => {
    btn.addEventListener("click", () => {
      const hex = btn.dataset.hex;
      if (!hex) return;
      const icaoInput = document.getElementById("icao24");
      const stationInput = document.getElementById("station");
      const fetchBtn = document.getElementById("fetchBtn");
      if (icaoInput) icaoInput.value = hex;
      if (stationInput) stationInput.value = "VOHS";
      setQuery({ icao24: hex, station: "VOHS" });
      if (fetchBtn) fetchBtn.click();
    });
  });
}