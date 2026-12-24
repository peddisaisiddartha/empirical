# empirical (AeroPulse MVP)

Static frontend hosted on GitHub Pages (`main` branch).

## Workflow & Architecture
- **`dev` branch:** Active batching branch for UI updates, config examples, and replay fixtures (`fixtures/snapshots.jsonl`).
- **`main` branch:** Release branch deployed to GitHub Pages via GitHub Actions.
- **Backend proxy:** Keep FastAPI (`main.py`), API keys (`OPENSKY_CLIENT_SECRET`), caching, and live snapshot storage on a separate backend host (not in Pages).
