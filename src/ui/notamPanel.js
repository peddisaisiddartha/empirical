// src/ui/notamPanel.js
// NOTAM count + flight-time bounds + list of NOTAM zones.

export function renderNotamPanel(state, els) {
  const notams = state.notams || [];
  const bounds = state.flightTimeBounds || null;

  // count label
  const intersecting = notams.filter((n) => n.intersect).length;
  els.notamCount.textContent =
    notams.length === 0
      ? "no NOTAMs"
      : `${notams.length} zone${notams.length > 1 ? "s" : ""} · ${intersecting} intersect`;

  // build panel contents
  els.notamPanel.innerHTML = "";

  if (bounds) {
    const b = document.createElement("div");
    b.className = "stat grow";
    b.innerHTML = `
      <div class="k">Flight time bounds</div>
      <div class="v small mono">
        MIN ${bounds.min} · NOM ${bounds.nominal} · MAX ${bounds.max}
      </div>
    `;
    els.notamPanel.appendChild(b);
  }

  for (const n of notams) {
    const chip = document.createElement("span");
    chip.className = "chip" + (n.intersect ? " active" : "");
    chip.title = n.label || n.id || "";
    chip.textContent =
      `${n.id || "NOTAM"} · ${n.radius_nm ?? "?"}nm` +
      (n.intersect ? " · intersect" : "");
    els.notamPanel.appendChild(chip);
  }

  if (!bounds && notams.length === 0) {
    const empty = document.createElement("span");
    empty.className = "faint mono";
    empty.textContent = "no NOTAM data";
    els.notamPanel.appendChild(empty);
  }
}