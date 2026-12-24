// src/ui/autoSim.js
// Auto-sim toggle. When on, fires a random scenario every 8s so the
// console feels alive during a demo.

import {
  getState,
  setAutoSim,
  applyDelay,
  applySecuritySurge,
  applyNotamReroute,
  resetScenarios,
} from "../state/store.js";

const TICK_MS = 8000;

let timer = null;

function pick() {
  const r = Math.random();
  if (r < 0.35) return () => applyDelay(15 + Math.floor(Math.random() * 20));
  if (r < 0.65) return () => applySecuritySurge(10 + Math.floor(Math.random() * 15));
  if (r < 0.85) return () => applyNotamReroute();
  return () => resetScenarios();
}

export function initAutoSim(els) {
  els.autoSimToggle.addEventListener("click", () => {
    setAutoSim(!getState().autoSim);
  });
}

export function renderAutoSim(state, els) {
  const on = !!state.autoSim;
  els.autoSimToggle.textContent = on ? "Auto-sim: ON" : "Auto-sim: OFF";
  els.autoSimToggle.classList.toggle("active", on);
  els.autoSimToggle.classList.toggle("ghost", !on);

  // keep timer in sync with state.autoSim
  if (on && !timer) {
    timer = setInterval(() => pick()(), TICK_MS);
  } else if (!on && timer) {
    clearInterval(timer);
    timer = null;
  }
}