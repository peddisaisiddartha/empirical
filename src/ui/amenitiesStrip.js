// src/ui/amenitiesStrip.js
// Shows nearest Restroom, Lounge, Food, Water & Gate from your current VOHS T4 position.

import { setNavDestNode } from "../state/store.js";

const CARDS = [
    { key: "restroom", label: "Nearest Restroom", icon: "WC" },
    { key: "lounge", label: "Nearest Lounge", icon: "LG" },
    { key: "food", label: "Nearest Food", icon: "FD" },
    { key: "water", label: "Water Refill", icon: "H2O" },
    { key: "gate", label: "Nearest Gate", icon: "GT" },
];

export function renderAmenitiesStrip(state, els) {
    if (!els.amenitiesStrip) return;
    const nearest = state.nearestAmenities;
    if (!nearest) {
        els.amenitiesStrip.innerHTML = `<span class="faint mono">Walking distance to nearest facilities will appear here.</span>`;
        return;
    }

    els.amenitiesStrip.innerHTML = CARDS.map((c) => {
        const item = nearest[c.key];
        if (!item || !item.node) return "";
        return `
      <button class="amenity-card" type="button" data-node="${item.node.id}" title="Route me to ${item.node.label}">
        <div class="amenity-top">
          <span class="amenity-icon mono">${c.icon}</span>
          <span class="amenity-time mono">${item.minutes} min · ${item.meters}m</span>
        </div>
        <div class="amenity-label">${c.label}</div>
        <div class="amenity-name">${item.node.label}</div>
        <div class="amenity-sub mono">${item.node.sub || ""}</div>
      </button>
    `;
    }).join("");

    els.amenitiesStrip.querySelectorAll(".amenity-card").forEach((btn) => {
        btn.addEventListener("click", () => {
            const nodeId = btn.dataset.node;
            if (nodeId) setNavDestNode(nodeId);
        });
    });
}