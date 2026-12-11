#!/usr/bin/env python3
"""
Generate realistic, WRI-inspired provincial environmental metrics
for Indonesia's 34 provinces across 2015-2024 into api/data/env_metrics.json.
"""

import json
import math
from pathlib import Path

OUTPUT_PATH = Path(__file__).resolve().parent.parent / "api" / "data" / "env_metrics.json"

YEARS = list(range(2015, 2025))

# Regional annual tree-cover-loss multipliers reflecting Indonesia's 2015-2024 dynamics:
# 2015-2016 El Nino fire peak, 2017-2021 peat/moratorium decline, 2023 mild El Nino bump, 2024 moderation.
TCL_CURVE = {
    2015: 1.55,
    2016: 1.48,
    2017: 1.05,
    2018: 0.96,
    2019: 1.12,
    2020: 0.84,
    2021: 0.72,
    2022: 0.75,
    2023: 0.86,
    2024: 0.78,
}

# (province_id, name, region, area_km2, base_tcl_ha, peat_factor, base_restoration, base_water_stress)
PROVINCES = [
    ("ID-AC", "Aceh", "Sumatra", 57956, 26500, 0.56, 78.0, 1.35),
    ("ID-SU", "North Sumatra", "Sumatra", 72981, 31200, 0.52, 75.5, 1.85),
    ("ID-SB", "West Sumatra", "Sumatra", 42013, 18400, 0.50, 71.0, 1.55),
    ("ID-RI", "Riau", "Sumatra", 87024, 92000, 0.78, 91.5, 2.05),
    ("ID-KR", "Riau Islands", "Sumatra", 8202, 4800, 0.48, 56.0, 2.30),
    ("ID-JA", "Jambi", "Sumatra", 50058, 44500, 0.70, 84.0, 1.75),
    ("ID-SS", "South Sumatra", "Sumatra", 91592, 68500, 0.76, 88.0, 2.15),
    ("ID-BB", "Bangka Belitung Islands", "Sumatra", 16424, 15200, 0.54, 73.5, 2.25),
    ("ID-BE", "Bengkulu", "Sumatra", 19919, 11800, 0.49, 68.5, 1.60),
    ("ID-LA", "Lampung", "Sumatra", 34624, 14600, 0.46, 72.0, 2.85),
    ("ID-JK", "DKI Jakarta", "Java", 664, 110, 0.42, 44.0, 4.65),
    ("ID-BT", "Banten", "Java", 9663, 2400, 0.44, 59.5, 3.85),
    ("ID-JB", "West Java", "Java", 35378, 5600, 0.45, 74.0, 4.35),
    ("ID-JT", "Central Java", "Java", 32801, 4100, 0.43, 69.0, 4.15),
    ("ID-YO", "DI Yogyakarta", "Java", 3133, 380, 0.41, 52.0, 3.95),
    ("ID-JI", "East Java", "Java", 47800, 6300, 0.44, 71.5, 4.25),
    ("ID-BA", "Bali", "Nusa Tenggara", 5780, 520, 0.42, 61.0, 3.75),
    ("ID-NB", "West Nusa Tenggara", "Nusa Tenggara", 18572, 4200, 0.45, 66.5, 3.90),
    ("ID-NT", "East Nusa Tenggara", "Nusa Tenggara", 48718, 6900, 0.44, 70.5, 3.65),
    ("ID-KB", "West Kalimantan", "Kalimantan", 147307, 84000, 0.74, 90.0, 1.25),
    ("ID-KT", "Central Kalimantan", "Kalimantan", 153565, 89500, 0.80, 93.0, 1.10),
    ("ID-KS", "South Kalimantan", "Kalimantan", 38744, 29400, 0.65, 81.5, 1.95),
    ("ID-KI", "East Kalimantan", "Kalimantan", 129067, 71000, 0.62, 86.5, 1.40),
    ("ID-KU", "North Kalimantan", "Kalimantan", 75468, 28500, 0.58, 79.0, 0.95),
    ("ID-SA", "North Sulawesi", "Sulawesi", 13852, 4900, 0.46, 62.5, 2.10),
    ("ID-GO", "Gorontalo", "Sulawesi", 11257, 6200, 0.47, 65.0, 2.20),
    ("ID-ST", "Central Sulawesi", "Sulawesi", 61841, 21500, 0.52, 77.0, 1.65),
    ("ID-SR", "West Sulawesi", "Sulawesi", 16787, 9400, 0.49, 69.5, 1.70),
    ("ID-SN", "South Sulawesi", "Sulawesi", 46717, 13800, 0.48, 73.0, 2.75),
    ("ID-SG", "Southeast Sulawesi", "Sulawesi", 38068, 16500, 0.51, 75.0, 1.90),
    ("ID-MA", "Maluku", "Maluku", 46914, 12900, 0.50, 67.0, 0.90),
    ("ID-MU", "North Maluku", "Maluku", 31983, 14200, 0.51, 71.0, 0.85),
    ("ID-PB", "West Papua", "Papua", 102955, 29800, 0.60, 82.0, 0.55),
    ("ID-PA", "Papua", "Papua", 319036, 54000, 0.64, 85.0, 0.50),
]


def build_dataset() -> dict:
    provinces_out = []

    for idx, (pid, name, region, area_km2, base_tcl, peat_factor, base_rest, base_ws) in enumerate(PROVINCES):
        records = {}
        for y_idx, year in enumerate(YEARS):
            # Subtle deterministic province-specific variation
            wave = 1.0 + 0.08 * math.sin((idx + 1) * 0.7 + y_idx * 0.9)
            # Frontier shift: Papua & Maluku experience slightly slower decline after 2020
            frontier_adj = 1.0 + (0.025 * y_idx if region in ("Papua", "Maluku") else -0.012 * y_idx)

            tcl = round(max(40.0, base_tcl * TCL_CURVE[year] * wave * frontier_adj), 1)
            # Carbon emissions (Mt CO2e) tied to tree cover loss + peatland emission factor
            emissions = round(max(0.05, (tcl / 1000.0) * peat_factor * (1.0 + 0.04 * math.cos(idx + y_idx))), 2)
            # Restoration priority (0-100): gradual upward pressure from cumulative degradation, capped at 99
            rest_delta = (y_idx * 0.45) + (1.8 if year in (2015, 2019, 2023) else 0.0) - (0.3 * math.sin(idx + y_idx))
            restoration = round(min(99.0, max(20.0, base_rest + rest_delta)), 1)
            # Water stress (0-5): gradual climate/demand climb + El Nino dry-year spikes (2015, 2019, 2023)
            el_nino_ws = 0.28 if year in (2015, 2019, 2023) else 0.0
            ws_trend = y_idx * 0.035 + 0.06 * math.sin(idx * 0.5 + y_idx)
            water_stress = round(min(5.0, max(0.2, base_ws + ws_trend + el_nino_ws)), 2)

            records[str(year)] = {
                "tree_cover_loss_ha": tcl,
                "carbon_emissions_mt": emissions,
                "restoration_priority_score": restoration,
                "water_stress_index": water_stress,
            }

        provinces_out.append(
            {
                "province_id": pid,
                "name": name,
                "region": region,
                "area_km2": area_km2,
                "records": records,
            }
        )

    return {
        "metadata": {
            "source": "Synthetic baseline modeled on WRI Indonesia / Global Forest Watch & Aqueduct indicators (2015-2024)",
            "years": YEARS,
            "metrics": {
                "tree_cover_loss_ha": {
                    "label": "Tree Cover Loss",
                    "unit": "ha",
                    "aggregation": "sum",
                    "description": "Annual gross tree cover loss across forest and agroforestry landscapes (hectares).",
                },
                "carbon_emissions_mt": {
                    "label": "CO2 Emissions",
                    "unit": "Mt CO2e",
                    "aggregation": "sum",
                    "description": "Estimated annual greenhouse gas emissions from tree cover loss and peatland disturbance (megatons CO2e).",
                },
                "restoration_priority_score": {
                    "label": "Restoration Priority",
                    "unit": "score (0-100)",
                    "aggregation": "avg",
                    "description": "Composite Nature-Based Solutions priority index combining carbon potential, biodiversity, and degradation risk.",
                },
                "water_stress_index": {
                    "label": "Water Stress Index",
                    "unit": "index (0-5)",
                    "aggregation": "avg",
                    "description": "Baseline ratio of total water withdrawals to available renewable surface and groundwater supplies.",
                },
            },
        },
        "provinces": provinces_out,
    }


def main() -> None:
    dataset = build_dataset()
    OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    with OUTPUT_PATH.open("w", encoding="utf-8") as fh:
        json.dump(dataset, fh, indent=2)
    print(f"Wrote {len(dataset['provinces'])} provinces x {len(YEARS)} years to {OUTPUT_PATH}")


if __name__ == "__main__":
    main()
