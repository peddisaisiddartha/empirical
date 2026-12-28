// src/ui/rippleGraph.js
// VOHS Ripple Cascade Digital Twin: aircraft chain, turnaround breach,
// gate conflict, downstream flights, passenger leave-by shift, wave load.

export function renderRippleGraph(state, els) {
  if (!els.ripplePanel) return;
  const r = state.ripple;
  if (!r || !r.chain) {
    els.ripplePanel.innerHTML = `<div class="faint mono">Loading rotation chain…</div>`;
    return;
  }

  const chain = r.chain;
  const stepsHtml = (chain.steps || [])
    .map((st, idx) => {
      const isActive = idx === r.activeStepIdx;
      const isDownstream = idx > r.activeStepIdx && r.delay > 0;
      const cls = isActive
        ? "rp-step active"
        : isDownstream
          ? "rp-step downstream"
          : "rp-step";

      return `
        <div class="${cls}">
          <div class="rp-step-top">
            <span class="rp-flight mono">${st.flight}</span>
            <span class="rp-role mono">${st.role}</span>
          </div>
          <div class="rp-route mono">${st.from} → ${st.to} · ${st.scheduled}</div>
          <div class="rp-gate mono">Gate ${st.gate} · turn ${st.turnaround_min}m</div>
        </div>
      `;
    })
    .join(`<div class="rp-arrow mono">→</div>`);

  const impactChips = [
    { label: "Inbound delay", val: `+${r.delay}m`, on: r.delay > 0, lvl: "warn" },
    { label: "Turnaround breach", val: r.turnaroundBreach ? "YES" : "OK", on: r.turnaroundBreach, lvl: "err" },
    { label: "Gate conflict", val: r.gateConflict ? `Gate ${r.gate}` : "Clear", on: r.gateConflict, lvl: "err" },
    { label: "Leave-by shift", val: `-${r.leaveShiftMin}m`, on: r.leaveShiftMin > 0, lvl: "warn" },
    { label: "NOTAM reroute", val: r.reroute ? "ACTIVE" : "None", on: r.reroute, lvl: "err" },
  ]
    .map(
      (c) => `
      <div class="rp-chip ${c.on ? c.lvl : "ok"}">
        <span class="rp-chip-k">${c.label}</span>
        <span class="rp-chip-v mono">${c.val}</span>
      </div>
    `
    )
    .join("");

  const downstreamText =
    r.downstreamAffected && r.downstreamAffected.length
      ? `Downstream affected: <b class="mono">${r.downstreamAffected.join(", ")}</b>`
      : "No downstream flights impacted";

  const wave = r.wave;
  const stressPct = Math.round((r.waveStress || 0) * 100);
  const stressClass = stressPct >= 80 ? "err" : stressPct >= 60 ? "warn" : "ok";

  els.ripplePanel.innerHTML = `
    <div class="rp-head">
        <div class="mono">
          <span class="rp-tail">${chain.tail}</span> · ${chain.aircraft} · <span class="faint">${chain.airline}</span>
          ${state.rippleSource === "backend" ? `<span class="pill live" style="margin-left:6px">backend</span>` : ""}
        </div>
      <div class="rp-wave ${wave ? "" : "faint"} mono">
        ${wave ? `Wave: ${wave.label} · stress ${stressPct}%` : "Wave: --"}
      </div>
    </div>

    <div class="rp-chain">${stepsHtml}</div>

    <div class="rp-impacts">${impactChips}</div>

    <div class="rp-foot">
      <span class="mono dim">${downstreamText}</span>
      <span class="mono faint">Critical buffer: ${chain.critical_buffer_min || 45}m · Alt: ${(chain.alt_corridors || []).join(" / ")}</span>
    </div>
  `;
}