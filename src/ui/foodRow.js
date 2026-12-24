// src/ui/foodRow.js
// Time-aware food chips: vendor chips that fit before the food window closes.

function parseHHMM(s) {
  if (!s || typeof s !== "string") return null;
  const m = s.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (!m) return null;
  const [, hh, mm, ss = "0"] = m;
  return Number(hh) * 60 + Number(mm) + Number(ss) / 60;
}

export function renderFoodRow(state, els) {
  const vendors = Array.isArray(state.food) ? state.food : [];
  const foodTime = state.timelineComputed?.times?.food || null;
  const gateTime = state.timelineComputed?.times?.gate || null;

  const foodMin = parseHHMM(foodTime);
  const gateMin = parseHHMM(gateTime);

  els.foodRow.innerHTML = "";

  if (vendors.length === 0) {
    els.foodState.textContent = "no vendors";
    return;
  }

  let fitsCount = 0;

  for (const v of vendors) {
    const openUntilMin = parseHHMM(v.openUntil);
    // "fits" = vendor is still open by the time the passenger can eat,
    // and there's enough buffer before walking to the gate.
    const fits =
      openUntilMin == null ||
      foodMin == null ||
      (openUntilMin >= foodMin + (v.eat_minutes || 15) && gateMin != null &&
        foodMin + (v.eat_minutes || 15) <= gateMin);

    if (fits) fitsCount++;

    const chip = document.createElement("span");
    chip.className = "chip" + (fits ? " active" : "");
    chip.title = v.name + (v.openUntil ? ` · open until ${v.openUntil}` : "");
    chip.textContent = v.name;
    if (!fits) chip.style.opacity = "0.45";
    els.foodRow.appendChild(chip);
  }

  els.foodState.textContent = `${fitsCount}/${vendors.length} fit before boarding`;
}