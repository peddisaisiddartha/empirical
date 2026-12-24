// src/ui/rotation.js
// Inbound → turnaround → outbound context line.

export function renderRotation(state, els) {
  const r = state.rotation || {};
  els.rotIn.textContent   = r.inbound   || "--";
  els.rotTurn.textContent = r.turnaround || "--";
  els.rotOut.textContent  = r.outbound   || "--";
}