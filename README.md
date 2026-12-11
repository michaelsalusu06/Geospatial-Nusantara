# Nusantara Land & Climate Explorer

An open, full-stack geospatial dashboard for exploring ten years (2015-2024) of provincial food, land, and water indicators across Indonesia's 34 provinces. Built with zero frontend build steps and a lightweight Python FastAPI backend designed for Vercel Serverless Functions.

## Key Features

- **Shaded-Relief Interactive Choropleth Map (Leaflet):** Renders simplified 34-province Indonesia polygons over Esri World Hillshade using CSS `mix-blend-mode: multiply`, a custom canvas ocean mask with southeast island drop shadows (`#E6ECEF`), dynamic legends, hover tooltips, and province search.
- **Temporal & Indicator Controls:** Scrub across 2015-2024 or play an animated timelapse across four environmental indicators, with a collapsible control sidebar for full-width map inspection.
- **Three Exploration Modes:**
  1. **Interactive Map:** Click any province to open its KPI summary (current value, year-over-year percentage change, national rank out of 34) and 2015-2024 Chart.js trendline.
  2. **Province Profiles:** Ranked national leaderboard for the active year and indicator.
  3. **Compare Provinces:** Toggle Compare Mode to benchmark two provinces side by side on the same Chart.js graph. Clicking provinces alternates slots automatically (`A -> B -> C replaces A -> D replaces B`).
- **Open REST API & Live Inspector:** Built-in interactive response preview for public `GET` endpoints, Swagger UI at `/docs`, and one-click filtered UTF-8 CSV export.
- **Methodology & Technical Specifications:** Stacked methodology breakdown covering formulas, fixed choropleth scales, national aggregation rules, and dataset provenance.

## Architecture & Tech Stack

| Layer | Technology | Notes |
| --- | --- | --- |
| Frontend | HTML5, CSS3, ES6+ JavaScript | Zero build pipeline (no React, Next.js, or Tailwind) |
| Mapping | Leaflet.js 1.9.4 (CDN) | Custom 5-pane stack (hillshade, multiply choropleth, ocean canvas, interaction, labels) |
| Charts | Chart.js 4.4.4 (CDN) | Single-province and 2-province side-by-side 2015-2024 trendlines |
| Backend | Python + FastAPI | Single serverless entry point at `api/index.py` |
| Python Dependencies | `fastapi`, `uvicorn` | Built-in `json`, `csv`, `io`, `pathlib` only (well under Vercel's 250 MB limit) |
| Hosting | Vercel | Static `/public` served via Edge CDN; `/api/*`, `/docs`, `/openapi.json` routed to FastAPI |

## Project Structure

```text
├── api/
│   ├── index.py                         # FastAPI app (/api/* routes + local dev static mount)
│   └── data/
│       └── env_metrics.json             # 34 provinces x 10 years (2015-2024) indicator dataset
├── public/
│   ├── index.html                       # Single-page editorial layout and interactive dashboard
│   ├── css/
│   │   ├── map.css                      # Map canvas, hillshade filter, labels, legend, tooltips
│   │   └── styles.css                   # Responsive layout, controls, API & Methodology sections
│   ├── js/
│   │   ├── api.js                       # Fetch wrapper, error handling, number/YoY formatters
│   │   ├── bathymetry.js                # Custom Leaflet canvas layer (ocean fill & drop shadow)
│   │   ├── map.js                       # 5-layer Leaflet choropleth, search highlight, legend
│   │   ├── charts.js                    # Chart.js 2015-2024 trend & 2-province comparison
│   │   ├── app.js                       # App state, timelapse, search, alternating A/B compare
│   │   └── layout.js                    # Scroll-spy navbar, sidebar toggle, live API preview
│   ├── data/
│   │   └── indonesia_provinces.geojson  # Simplified 34-province WGS 84 boundaries (~282 KB)
│   └── img/                             # Editorial photography and methodology studio visuals
├── scripts/
│   ├── fetch_geojson.py                 # Downloads and normalizes Indonesia GeoJSON by ISO code
│   └── generate_sample_data.py          # Generates structured 2015-2024 baseline metrics
├── requirements.txt                     # fastapi, uvicorn
├── vercel.json                          # Static outputDirectory + FastAPI rewrites
├── .vercelignore                        # Excludes .venv, __pycache__, and scripts from deploys
└── README.md
```

## Indicators & Methodology

| Metric Key | Label | Unit | National Aggregation | Fixed Choropleth Breaks |
| --- | --- | --- | --- | --- |
| `tree_cover_loss_ha` | Tree Cover Loss | `ha` | Sum | `0, 5000, 15000, 35000, 65000, 100000+` |
| `carbon_emissions_mt` | CO2 Emissions | `Mt CO2e` | Sum | `0, 5, 15, 30, 50, 80+` |
| `restoration_priority_score` | Restoration Priority | `0-100` | Average | `0, 55, 68, 76, 84, 90+` |
| `water_stress_index` | Water Stress Index | `0-5` | Average | `0, 1.0, 2.0, 3.0, 3.8, 4.3+` |

- **Year-over-Year Change:** Computed as `((V_t - V_{t-1}) / V_{t-1}) * 100`, with `2015` returning `null` as the baseline year.
- **Geographic Continuity:** Uses Indonesia's pre-2022 34-province `ISO 3166-2:ID` standard (`ID-AC` through `ID-PA`) in WGS 84 (`EPSG:4326`) so 2015-2024 time series and national rankings remain consistent without structural breaks.

## REST API Reference

All endpoints are public, read-only `GET` routes requiring no API key. Interactive OpenAPI documentation is available at `/docs`.

| Endpoint | Query Parameters | Description |
| --- | --- | --- |
| `GET /api/health` | None | Returns service status, province count (`34`), and supported years (`2015-2024`). |
| `GET /api/summary` | `year` (2015-2024), `metric` | Returns national summary (total/average, YoY %), choropleth breaks, and ranked values for all 34 provinces. |
| `GET /api/provinces/{province_id}` | `year` (2015-2024), `metric` | Returns KPIs (value, YoY %, national rank) and the full 2015-2024 series for an `ISO 3166-2:ID` code (e.g. `ID-RI`). |
| `GET /api/export` | `year` (2015-2024), `metric` | Streams a UTF-8 CSV attachment (`nusantara_{metric}_{year}.csv`) with province ID, name, region, value, unit, YoY %, and rank. |

Example request:

```bash
curl "http://localhost:8000/api/provinces/ID-RI?year=2024&metric=tree_cover_loss_ha"
```

## Replacing the Baseline Dataset

The bundled 2015-2024 dataset in `api/data/env_metrics.json` is a structured baseline modeled on Global Forest Watch indicator schemas. Because data is decoupled from application logic via `ISO 3166-2:ID` keys, official KLHK, BPS, or GFW exports can replace it directly without modifying frontend or API code:

1. Keep the top-level `metadata` (`years`, `metrics`) and `provinces` array schema in `api/data/env_metrics.json`, matching each `province_id` (`ID-AC` through `ID-PA`) to `properties.province_id` in `public/data/indonesia_provinces.geojson`.
2. To re-fetch and normalize the simplified provincial boundaries from source, run:
   ```bash
   python scripts/fetch_geojson.py
   ```

## Run Locally

1. **Create a virtual environment and install dependencies:**

   ```bash
   python -m venv .venv
   # Windows (PowerShell):
   .venv\Scripts\Activate.ps1
   # macOS / Linux:
   source .venv/bin/activate

   pip install -r requirements.txt
   ```

2. **Start the local development server:**

   ```bash
   uvicorn api.index:app --reload --port 8000
   ```

3. **Open the application:**
   - Dashboard: `http://localhost:8000`
   - Swagger UI: `http://localhost:8000/docs`
   - Health check: `http://localhost:8000/api/health`

## Deploy to Vercel

This repository is pre-configured with `vercel.json` to serve `/public` from Vercel's Edge CDN and route `/api/*`, `/docs`, and `/openapi.json` to `api/index.py`.

### Via GitHub (Recommended)
1. Push your branch to GitHub.
2. Open [vercel.com/new](https://vercel.com/new) and import the repository.
3. Keep the default settings (auto-detected from `vercel.json`) and click **Deploy**.

### Via Vercel CLI
```bash
npx vercel login
npx vercel --prod
```
