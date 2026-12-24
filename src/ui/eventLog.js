// src/ui/eventLog.js
// Right-rail event feed. Newest first. Capped by store at 50.

export function renderEventLog(state, els) {
  const events = state.eventLog || [];
  els.eventLog.innerHTML = "";

  if (events.length === 0) {
    const empty = document.createElement("div");
    empty.className = "evt";
    empty.innerHTML = `<span class="t">--:--:--</span><span class="m faint">no events yet</span>`;
    els.eventLog.appendChild(empty);
    return;
  }

  for (const ev of events) {
    const row = document.createElement("div");
    row.className = "evt" + (ev.level && ev.level !== "info" ? " " + ev.level : "");

    const t = document.createElement("span");
    t.className = "t";
    t.textContent = ev.t || "--:--:--";

    const m = document.createElement("span");
    m.className = "m";
    m.textContent = ev.m || "";

    row.appendChild(t);
    row.appendChild(m);
    els.eventLog.appendChild(row);
  }
}