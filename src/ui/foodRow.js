// src/ui/foodRow.js
// Time-aware VOHS food discovery cards.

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
    els.foodState.textContent = "select deep flight";
    els.foodRow.innerHTML = `<span class="faint mono">No vendor data for this flight</span>`;
    return;
  }

  let fitsCount = 0;
  let tightCount = 0;

  for (const v of vendors) {
    const openMin = parseHHMM(v.openUntil);
    const eat = v.eat_minutes || 12;
    const endEat = foodMin != null ? foodMin + eat : null;

    let status = "good";
    if (openMin != null && endEat != null && openMin < endEat) {
      status = "late";
    } else if (gateMin != null && endEat != null && endEat + 10 > gateMin) {
      status = "tight";
      tightCount++;
    } else {
      fitsCount++;
    }

    const badgeText = status === "good" ? "FITS" : status === "tight" ? "TIGHT" : "LATE";

    const card = document.createElement("div");
    card.className = "food-card " + status;
    card.innerHTML = `
      <div class="food-top">
        <span class="food-name">${v.name}</span>
        <span class="food-badge ${status}">${badgeText}</span>
      </div>
      <div class="food-meta mono">
        <span>${v.cuisine || "Dining"}</span>
        <span>· ${eat}m eat</span>
        <span>· till ${v.openUntil || "--"}</span>
      </div>
    `;
    els.foodRow.appendChild(card);
  }

  els.foodState.textContent =
    `${fitsCount} good · ${tightCount} tight · window ${foodTime || "--"}–${gateTime || "--"}`;
}