# Nusantara Land & Climate Explorer

An open, interactive, evidence-based geospatial dashboard for exploring provincial **Food, Land, and Water (FLW)** environmental indicators across Indonesia (2015–2024), inspired by **WRI Indonesia's Data Lab**.

## Stack

- **Frontend:** Vanilla HTML5, CSS3, ES6+ JavaScript, **Leaflet.js** (CDN), and **Chart.js** (CDN) — zero build steps.
- **Backend:** **Python (FastAPI)** deployed as a Vercel Serverless Function (`/api/index.py`).
- **Dependencies:** Ultra-lightweight `requirements.txt` (`fastapi`, `uvicorn` only; uses Python's standard library `json`, `csv`, `io`, and `pathlib`).
- **Geospatial Data:** Simplified 34-province Indonesia GeoJSON served statically from `/public/data/indonesia_provinces.geojson` (~282 KB).

## Project Structure

```text
├── api/
│   ├── index.py                         # FastAPI app (/api/* routes + local static mount)
│   └── data/
│       └── env_metrics.json             # 34 provinces × 10 years (2015–2024) FLW dataset
├── public/
│   ├── index.html                       # Dashboard layout (Leaflet & Chart.js via CDN)
│   ├── css/styles.css                   # Responsive research-grade dashboard styles
│   ├── js/
│   │   ├── api.js                       # Fetch client, error handling, formatters
│   │   ├── map.js                       # Leaflet choropleth, legend, hover tooltips
│   │   ├── charts.js                    # Chart.js 2015–2024 trend & 2-province comparison
│   │   └── app.js                       # State, timelapse slider, search, side panel
│   └── data/
│       └── indonesia_provinces.geojson  # Real simplified 34-province polygons (ISO 3166-2:ID)
├── scripts/
│   ├── fetch_geojson.py                 # Downloads & normalizes Indonesia provinces GeoJSON
│   └── generate_sample_data.py          # Generates structured 2015–2024 baseline metrics
├── requirements.txt
├── vercel.json
└── README.md
```

## Run Locally

1. **Create a virtual environment & install dependencies:**

   ```bash
   python -m venv .venv
   # Windows (PowerShell):
   .venv\Scripts\Activate.ps1
   # macOS / Linux:
   source .venv/bin/activate

   pip install -r requirements.txt
   ```

2. **Start the local FastAPI + static server:**

   ```bash
   uvicorn api.index:app --reload --port 8000
   ```

3. **Open the dashboard:**
   Visit [http://localhost:8000](http://localhost:8000) in your browser.
   Interactive OpenAPI docs are available at [http://localhost:8000/docs](http://localhost:8000/docs).

## API Endpoints

| Endpoint | Description |
| --- | --- |
| `GET /api/health` | Health check returning loaded province count and year range |
| `GET /api/summary?year=2024&metric=tree_cover_loss_ha` | National KPI summary, choropleth breaks, and ranked provincial values |
| `GET /api/provinces/{province_id}?year=2024&metric=tree_cover_loss_ha` | Province KPI cards (value, YoY %, national rank) and 2015–2024 time series |
| `GET /api/export?year=2024&metric=tree_cover_loss_ha` | Downloads a clean CSV of the active filtered view |

**Valid `metric` values:** `tree_cover_loss_ha`, `carbon_emissions_mt`, `restoration_priority_score`, `water_stress_index`.

## Swapping in Official WRI / Global Forest Watch Data

- Replace `/api/data/env_metrics.json` while keeping the same JSON structure and ISO 3166-2:ID `province_id` codes (`ID-AC` through `ID-PA`), or adapt `scripts/generate_sample_data.py` to ingest CSV exports from Global Forest Watch / WRI Aqueduct.
- To refresh or re-normalize the static GeoJSON boundaries, run:
  ```bash
  python scripts/fetch_geojson.py
  ```

## Deploy to Vercel

1. Push this repository to GitHub, GitLab, or Bitbucket (or use the Vercel CLI).
2. Import the project in [Vercel](https://vercel.com/new) — `vercel.json` is pre-configured to:
   - Serve `/public` statically via Vercel's Edge CDN (`outputDirectory: "public"`).
   - Route `/api/*` requests to the Python Serverless Function at `/api/index.py`.
3. Or deploy directly from the terminal:
   ```bash
   npm i -g vercel
   vercel --prod
   ```
