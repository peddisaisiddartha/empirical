// src/ui/replayDeck.js
// Replay controls: JSONL loader, scrubber, Play/Pause, speed, JSON inspector.
// The interval timer lives here (UI layer). The store only holds
// fixtures / frameIndex / playing / speedMs.

import {
  loadFixtures,
  selectFrame,
  advanceFrame,
  setPlaying,
  setSpeed,
  getState,
} from "../state/store.js";

let timer = null;
let timerMs = 0;

// Load fixtures/snapshots.jsonl (one JSON object per non-empty line).
export async function loadFixtureFile(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Fixture HTTP ${res.status}`);
  const text = await res.text();
  const fixtures = [];
  for (const line of text.split("\n")) {
    const t = line.trim();
    if (!t) continue;
    try {
      fixtures.push(JSON.parse(t));
    } catch (e) {
      console.warn("[replay] skipping bad fixture line:", e);
    }
  }
  loadFixtures(fixtures);
  return fixtures.length;
}

// Wire DOM events once. main.js calls this after the page is ready.
export function initReplayDeck(els, fixtureUrl) {
  els.loadFixtureBtn.addEventListener("click", () => {
    loadFixtureFile(fixtureUrl).catch((e) => {
      console.error("[replay] load failed:", e);
    });
  });

  els.scrubber.addEventListener("input", (e) => {
    setPlaying(false);
    selectFrame(Number(e.target.value));
  });

  els.playBtn.addEventListener("click", () => {
    setPlaying(!getState().playing);
  });

  els.speedSelect.addEventListener("change", (e) => {
    setSpeed(Number(e.target.value));
  });

  els.toggleJsonBtn.addEventListener("click", () => {
    const hidden = els.jsonView.style.display === "none";
    els.jsonView.style.display = hidden ? "block" : "none";
    els.toggleJsonBtn.textContent = hidden ? "Hide JSON" : "Show JSON";
  });

  // Collapsed by default, per the spec.
  els.jsonView.style.display = "none";
  els.toggleJsonBtn.textContent = "Show JSON";
}

// Called by main.js on every store change.
export function renderReplayDeck(state, els) {
  const n = state.fixtures.length;

  els.scrubber.max = String(Math.max(0, n - 1));
  els.scrubber.value = String(state.frameIndex);
  els.scrubber.disabled = n === 0;

  els.frameLabel.textContent = n ? `${state.frameIndex + 1} / ${n}` : "0 / 0";

  els.playBtn.textContent = state.playing ? "Pause" : "Play";
  els.playBtn.disabled = n === 0;

  els.speedSelect.value = String(state.speedMs);

  const snap = state.fixtures[state.frameIndex];
  els.jsonView.textContent = snap ? JSON.stringify(snap, null, 2) : "";

  // Keep the timer in sync with state.playing + state.speedMs.
  if (state.playing && n > 1) {
    if (!timer || timerMs !== state.speedMs) {
      if (timer) clearInterval(timer);
      timer = setInterval(advanceFrame, state.speedMs);
      timerMs = state.speedMs;
    }
  } else if (timer) {
    clearInterval(timer);
    timer = null;
    timerMs = 0;
  }
}