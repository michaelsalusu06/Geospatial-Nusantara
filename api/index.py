"""
Nusantara Land & Climate Explorer — FastAPI Backend
Vercel Serverless Function entry point (/api/index.py) and local dev server.
"""

import csv
import io
import json
import os
from pathlib import Path
from typing import Any, Dict, List, Optional

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from fastapi.staticfiles import StaticFiles

# Resolve data path relative to this file so it works reliably in Vercel's serverless runtime
BASE_DIR = Path(__file__).resolve().parent
DATA_PATH = BASE_DIR / "data" / "env_metrics.json"
if not DATA_PATH.exists():
    DATA_PATH = Path.cwd() / "api" / "data" / "env_metrics.json"
PUBLIC_DIR = BASE_DIR.parent / "public"

with DATA_PATH.open("r", encoding="utf-8") as fh:
    DATASET: Dict[str, Any] = json.load(fh)

METADATA: Dict[str, Any] = DATASET["metadata"]
AVAILABLE_YEARS: List[int] = METADATA["years"]
METRICS_META: Dict[str, Any] = METADATA["metrics"]
PROVINCES_LIST: List[Dict[str, Any]] = DATASET["provinces"]
PROVINCES_BY_ID: Dict[str, Dict[str, Any]] = {
    p["province_id"].upper(): p for p in PROVINCES_LIST
}

# Fixed domain-meaningful choropleth breaks per metric for consistent visual comparison across years
METRIC_BREAKS: Dict[str, List[float]] = {
    "tree_cover_loss_ha": [0, 5000, 15000, 35000, 65000, 100000],
    "carbon_emissions_mt": [0, 5, 15, 30, 50, 80],
    "restoration_priority_score": [0, 55, 68, 76, 84, 90],
    "water_stress_index": [0, 1.0, 2.0, 3.0, 3.8, 4.3],
}

app = FastAPI(
    title="Nusantara Land & Climate Explorer API",
    description="Open provincial Food, Land, and Water environmental metrics for Indonesia (2015–2024).",
    version="1.0.0",
    redirect_slashes=False,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["GET"],
    allow_headers=["*"],
)


def validate_query(year: int, metric: str) -> None:
    if year not in AVAILABLE_YEARS:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid year '{year}'. Valid years: {AVAILABLE_YEARS[0]}–{AVAILABLE_YEARS[-1]}.",
        )
    if metric not in METRICS_META:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid metric '{metric}'. Valid metrics: {', '.join(METRICS_META.keys())}.",
        )


def compute_yoy_pct(current: float, previous: Optional[float]) -> Optional[float]:
    if previous is None or previous == 0:
        return None
    return round(((current - previous) / abs(previous)) * 100.0, 1)


def compute_ranks(year: int, metric: str) -> Dict[str, int]:
    """Rank provinces descending (1 = highest value) for a given year and metric."""
    year_key = str(year)
    scored = [
        (p["province_id"], float(p["records"][year_key][metric]))
        for p in PROVINCES_LIST
    ]
    scored.sort(key=lambda item: (-item[1], item[0]))
    return {pid: idx + 1 for idx, (pid, _) in enumerate(scored)}


def build_province_rows(year: int, metric: str) -> List[Dict[str, Any]]:
    year_key = str(year)
    prev_year_key = str(year - 1) if (year - 1) in AVAILABLE_YEARS else None
    ranks = compute_ranks(year, metric)

    rows: List[Dict[str, Any]] = []
    for p in PROVINCES_LIST:
        val = float(p["records"][year_key][metric])
        prev_val = (
            float(p["records"][prev_year_key][metric])
            if prev_year_key is not None
            else None
        )
        rows.append(
            {
                "province_id": p["province_id"],
                "name": p["name"],
                "region": p["region"],
                "area_km2": p["area_km2"],
                "value": val,
                "yoy_change_pct": compute_yoy_pct(val, prev_val),
                "rank": ranks[p["province_id"]],
            }
        )

    rows.sort(key=lambda r: r["rank"])
    return rows


# ---------------------------------------------------------------------------
# API Routes (registered BEFORE static file mount so /api/* is never shadowed)
# ---------------------------------------------------------------------------


@app.get("/api/health")
@app.get("/api/index")
def health_check() -> Dict[str, Any]:
    return {
        "status": "ok",
        "provinces_loaded": len(PROVINCES_LIST),
        "years": [AVAILABLE_YEARS[0], AVAILABLE_YEARS[-1]],
    }


@app.get("/api/summary")
def get_summary(
    year: int = Query(default=2024, description="Target year (2015–2024)"),
    metric: str = Query(
        default="tree_cover_loss_ha",
        description="Metric key",
    ),
) -> Dict[str, Any]:
    validate_query(year, metric)
    metric_info = METRICS_META[metric]
    rows = build_province_rows(year, metric)
    values = [r["value"] for r in rows]

    if metric_info["aggregation"] == "sum":
        national_val = round(sum(values), 2)
    else:
        national_val = round(sum(values) / len(values), 2) if values else 0.0

    # Compute national YoY % change
    prev_year = year - 1
    national_yoy: Optional[float] = None
    if prev_year in AVAILABLE_YEARS:
        prev_key = str(prev_year)
        prev_vals = [float(p["records"][prev_key][metric]) for p in PROVINCES_LIST]
        if metric_info["aggregation"] == "sum":
            prev_national = sum(prev_vals)
        else:
            prev_national = sum(prev_vals) / len(prev_vals) if prev_vals else 0.0
        national_yoy = compute_yoy_pct(national_val, prev_national)

    return {
        "year": year,
        "metric": metric,
        "metric_info": metric_info,
        "available_years": AVAILABLE_YEARS,
        "available_metrics": METRICS_META,
        "national_summary": {
            "total_or_avg": national_val,
            "aggregation": metric_info["aggregation"],
            "yoy_change_pct": national_yoy,
            "min": min(values) if values else 0.0,
            "max": max(values) if values else 0.0,
            "breaks": METRIC_BREAKS[metric],
        },
        "provinces": rows,
    }


@app.get("/api/provinces/{province_id}")
def get_province_detail(
    province_id: str,
    year: int = Query(default=2024, description="Selected year (2015–2024)"),
    metric: str = Query(
        default="tree_cover_loss_ha",
        description="Selected metric key",
    ),
) -> Dict[str, Any]:
    validate_query(year, metric)
    pid_key = province_id.strip().upper()
    province = PROVINCES_BY_ID.get(pid_key)
    if province is None:
        raise HTTPException(
            status_code=404,
            detail=f"Province '{province_id}' not found.",
        )

    year_key = str(year)
    prev_year_key = str(year - 1) if (year - 1) in AVAILABLE_YEARS else None
    current_val = float(province["records"][year_key][metric])
    prev_val = (
        float(province["records"][prev_year_key][metric])
        if prev_year_key is not None
        else None
    )
    ranks = compute_ranks(year, metric)

    timeseries: List[Dict[str, Any]] = []
    for y in AVAILABLE_YEARS:
        rec = province["records"][str(y)]
        timeseries.append(
            {
                "year": y,
                "tree_cover_loss_ha": rec["tree_cover_loss_ha"],
                "carbon_emissions_mt": rec["carbon_emissions_mt"],
                "restoration_priority_score": rec["restoration_priority_score"],
                "water_stress_index": rec["water_stress_index"],
            }
        )

    return {
        "province_id": province["province_id"],
        "name": province["name"],
        "region": province["region"],
        "area_km2": province["area_km2"],
        "selected_year": year,
        "selected_metric": metric,
        "metric_info": METRICS_META[metric],
        "kpi": {
            "current_value": current_val,
            "unit": METRICS_META[metric]["unit"],
            "yoy_change_pct": compute_yoy_pct(current_val, prev_val),
            "national_rank": ranks[province["province_id"]],
            "total_provinces": len(PROVINCES_LIST),
        },
        "timeseries": timeseries,
    }


@app.get("/api/export")
def export_csv(
    year: int = Query(default=2024, description="Target year (2015–2024)"),
    metric: str = Query(
        default="tree_cover_loss_ha",
        description="Metric key",
    ),
) -> Response:
    validate_query(year, metric)
    metric_info = METRICS_META[metric]
    rows = build_province_rows(year, metric)

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        [
            "province_id",
            "province_name",
            "region",
            "year",
            "metric",
            "value",
            "unit",
            "yoy_change_pct",
            "national_rank",
        ]
    )
    for r in rows:
        writer.writerow(
            [
                r["province_id"],
                r["name"],
                r["region"],
                year,
                metric,
                r["value"],
                metric_info["unit"],
                "" if r["yoy_change_pct"] is None else r["yoy_change_pct"],
                r["rank"],
            ]
        )

    filename = f"nusantara_{metric}_{year}.csv"
    return Response(
        content=buf.getvalue(),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


# ---------------------------------------------------------------------------
# Static Frontend Mount (for local uvicorn development; Vercel serves /public via CDN)
# ---------------------------------------------------------------------------

if PUBLIC_DIR.exists() and not os.environ.get("VERCEL"):
    app.mount("/", StaticFiles(directory=str(PUBLIC_DIR), html=True), name="public")
