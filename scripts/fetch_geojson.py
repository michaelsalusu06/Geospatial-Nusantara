#!/usr/bin/env python3
"""
Fetch and normalize a simplified 34-province Indonesia GeoJSON file
into public/data/indonesia_provinces.geojson with canonical ISO 3166-2:ID
province_id keys matching api/data/env_metrics.json.

Uses only the Python standard library.
"""

import json
import re
import sys
import urllib.request
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

SOURCES = [
    "https://raw.githubusercontent.com/ans-4175/peta-indonesia-geojson/master/indonesia-prov.geojson",
    "https://raw.githubusercontent.com/superpikar/indonesia-geojson/master/indonesia-province-simple.json",
]

OUTPUT_PATH = Path(__file__).resolve().parent.parent / "public" / "data" / "indonesia_provinces.geojson"

# Canonical 34-province registry: (province_id, display_name, region)
CANONICAL_PROVINCES: Dict[str, Tuple[str, str]] = {
    "ID-AC": ("Aceh", "Sumatra"),
    "ID-SU": ("North Sumatra", "Sumatra"),
    "ID-SB": ("West Sumatra", "Sumatra"),
    "ID-RI": ("Riau", "Sumatra"),
    "ID-KR": ("Riau Islands", "Sumatra"),
    "ID-JA": ("Jambi", "Sumatra"),
    "ID-SS": ("South Sumatra", "Sumatra"),
    "ID-BB": ("Bangka Belitung Islands", "Sumatra"),
    "ID-BE": ("Bengkulu", "Sumatra"),
    "ID-LA": ("Lampung", "Sumatra"),
    "ID-JK": ("DKI Jakarta", "Java"),
    "ID-BT": ("Banten", "Java"),
    "ID-JB": ("West Java", "Java"),
    "ID-JT": ("Central Java", "Java"),
    "ID-YO": ("DI Yogyakarta", "Java"),
    "ID-JI": ("East Java", "Java"),
    "ID-BA": ("Bali", "Nusa Tenggara"),
    "ID-NB": ("West Nusa Tenggara", "Nusa Tenggara"),
    "ID-NT": ("East Nusa Tenggara", "Nusa Tenggara"),
    "ID-KB": ("West Kalimantan", "Kalimantan"),
    "ID-KT": ("Central Kalimantan", "Kalimantan"),
    "ID-KS": ("South Kalimantan", "Kalimantan"),
    "ID-KI": ("East Kalimantan", "Kalimantan"),
    "ID-KU": ("North Kalimantan", "Kalimantan"),
    "ID-SA": ("North Sulawesi", "Sulawesi"),
    "ID-GO": ("Gorontalo", "Sulawesi"),
    "ID-ST": ("Central Sulawesi", "Sulawesi"),
    "ID-SR": ("West Sulawesi", "Sulawesi"),
    "ID-SN": ("South Sulawesi", "Sulawesi"),
    "ID-SG": ("Southeast Sulawesi", "Sulawesi"),
    "ID-MA": ("Maluku", "Maluku"),
    "ID-MU": ("North Maluku", "Maluku"),
    "ID-PB": ("West Papua", "Papua"),
    "ID-PA": ("Papua", "Papua"),
}

# Normalized uppercase name aliases -> ISO 3166-2:ID code
NAME_TO_ISO: Dict[str, str] = {
    "ACEH": "ID-AC",
    "DI ACEH": "ID-AC",
    "D I ACEH": "ID-AC",
    "NANGGROE ACEH DARUSSALAM": "ID-AC",
    "SUMATERA UTARA": "ID-SU",
    "NORTH SUMATRA": "ID-SU",
    "SUMATERA BARAT": "ID-SB",
    "WEST SUMATRA": "ID-SB",
    "RIAU": "ID-RI",
    "KEPULAUAN RIAU": "ID-KR",
    "RIAU ISLANDS": "ID-KR",
    "JAMBI": "ID-JA",
    "SUMATERA SELATAN": "ID-SS",
    "SOUTH SUMATRA": "ID-SS",
    "BANGKA BELITUNG": "ID-BB",
    "KEPULAUAN BANGKA BELITUNG": "ID-BB",
    "BANGKA BELITUNG ISLANDS": "ID-BB",
    "BENGKULU": "ID-BE",
    "LAMPUNG": "ID-LA",
    "DKI JAKARTA": "ID-JK",
    "JAKARTA RAYA": "ID-JK",
    "JAKARTA": "ID-JK",
    "BANTEN": "ID-BT",
    "PROBANTEN": "ID-BT",
    "JAWA BARAT": "ID-JB",
    "WEST JAVA": "ID-JB",
    "JAWA TENGAH": "ID-JT",
    "CENTRAL JAVA": "ID-JT",
    "DI YOGYAKARTA": "ID-YO",
    "D I YOGYAKARTA": "ID-YO",
    "DAERAH ISTIMEWA YOGYAKARTA": "ID-YO",
    "YOGYAKARTA": "ID-YO",
    "JAWA TIMUR": "ID-JI",
    "EAST JAVA": "ID-JI",
    "BALI": "ID-BA",
    "NUSA TENGGARA BARAT": "ID-NB",
    "NUSATENGGARA BARAT": "ID-NB",
    "WEST NUSA TENGGARA": "ID-NB",
    "NUSA TENGGARA TIMUR": "ID-NT",
    "EAST NUSA TENGGARA": "ID-NT",
    "KALIMANTAN BARAT": "ID-KB",
    "WEST KALIMANTAN": "ID-KB",
    "KALIMANTAN TENGAH": "ID-KT",
    "CENTRAL KALIMANTAN": "ID-KT",
    "KALIMANTAN SELATAN": "ID-KS",
    "SOUTH KALIMANTAN": "ID-KS",
    "KALIMANTAN TIMUR": "ID-KI",
    "EAST KALIMANTAN": "ID-KI",
    "KALIMANTAN UTARA": "ID-KU",
    "NORTH KALIMANTAN": "ID-KU",
    "SULAWESI UTARA": "ID-SA",
    "NORTH SULAWESI": "ID-SA",
    "GORONTALO": "ID-GO",
    "SULAWESI TENGAH": "ID-ST",
    "CENTRAL SULAWESI": "ID-ST",
    "SULAWESI BARAT": "ID-SR",
    "WEST SULAWESI": "ID-SR",
    "SULAWESI SELATAN": "ID-SN",
    "SOUTH SULAWESI": "ID-SN",
    "SULAWESI TENGGARA": "ID-SG",
    "SOUTHEAST SULAWESI": "ID-SG",
    "MALUKU": "ID-MA",
    "MALUKU UTARA": "ID-MU",
    "NORTH MALUKU": "ID-MU",
    "PAPUA BARAT": "ID-PB",
    "IRIAN JAYA BARAT": "ID-PB",
    "WEST PAPUA": "ID-PB",
    "PAPUA": "ID-PA",
    "IRIAN JAYA TIMUR": "ID-PA",
    "IRIAN JAYA TENGAH": "ID-PA",
}


def normalize_name(raw: str) -> str:
    cleaned = re.sub(r"[^A-Za-z0-9\s]", " ", raw.upper())
    cleaned = re.sub(r"\bPROVINSI\b|\bPROPINSI\b|\bPROB\b", " ", cleaned)
    return re.sub(r"\s+", " ", cleaned).strip()


def extract_province_name(props: Dict[str, Any]) -> Optional[str]:
    for key in ("Propinsi", "PROVINSI", "provinsi", "NAME_1", "name", "province", "state", "PROV"):
        val = props.get(key)
        if isinstance(val, str) and val.strip():
            return val.strip()
    return None


def round_coords(obj: Any, precision: int = 4) -> Any:
    if isinstance(obj, list):
        return [round_coords(item, precision) for item in obj]
    if isinstance(obj, float):
        return round(obj, precision)
    return obj


def download_geojson() -> Dict[str, Any]:
    last_err = None
    for url in SOURCES:
        try:
            print(f"Fetching {url} ...")
            req = urllib.request.Request(url, headers={"User-Agent": "NusantaraLandClimateExplorer/1.0"})
            with urllib.request.urlopen(req, timeout=30) as resp:
                raw = resp.read().decode("utf-8")
                data = json.loads(raw)
                if data.get("type") == "FeatureCollection" and data.get("features"):
                    print(f"Downloaded {len(data['features'])} features from {url}")
                    return data
        except Exception as exc:
            print(f"Failed to fetch {url}: {exc}")
            last_err = exc
    raise RuntimeError(f"Could not fetch Indonesia GeoJSON from any source: {last_err}")


def normalize_geojson(raw_fc: Dict[str, Any]) -> Dict[str, Any]:
    # Group features by ISO code in case an older dataset splits Papua (e.g. Irian Jaya Timur & Tengah)
    grouped: Dict[str, List[Dict[str, Any]]] = {}
    unmatched: List[str] = []

    for feat in raw_fc.get("features", []):
        props = feat.get("properties") or {}
        raw_name = extract_province_name(props)
        if not raw_name:
            continue
        norm = normalize_name(raw_name)
        iso = NAME_TO_ISO.get(norm)
        if not iso:
            unmatched.append(raw_name)
            continue
        grouped.setdefault(iso, []).append(feat)

    if unmatched:
        print(f"Warning: Unmatched features: {unmatched}")

    normalized_features: List[Dict[str, Any]] = []
    for iso, (display_name, region) in CANONICAL_PROVINCES.items():
        feats = grouped.get(iso, [])
        if not feats:
            continue
        if len(feats) == 1:
            geom = feats[0]["geometry"]
            geometry = {
                "type": geom["type"],
                "coordinates": round_coords(geom["coordinates"], 4),
            }
        else:
            # Merge multiple polygons into a single MultiPolygon
            polygons: List[Any] = []
            for f in feats:
                g = f["geometry"]
                if g["type"] == "Polygon":
                    polygons.append(round_coords(g["coordinates"], 4))
                elif g["type"] == "MultiPolygon":
                    polygons.extend(round_coords(g["coordinates"], 4))
            geometry = {
                "type": "MultiPolygon",
                "coordinates": polygons,
            }

        normalized_features.append(
            {
                "type": "Feature",
                "properties": {
                    "province_id": iso,
                    "name": display_name,
                    "region": region,
                },
                "geometry": geometry,
            }
        )

    return {
        "type": "FeatureCollection",
        "features": normalized_features,
    }


def main() -> int:
    raw_fc = download_geojson()
    normalized = normalize_geojson(raw_fc)
    OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    with OUTPUT_PATH.open("w", encoding="utf-8") as fh:
        json.dump(normalized, fh, separators=(",", ":"))
    found = {f["properties"]["province_id"] for f in normalized["features"]}
    missing = sorted(set(CANONICAL_PROVINCES.keys()) - found)
    size_kb = OUTPUT_PATH.stat().st_size / 1024
    print(f"Wrote {len(found)} provinces to {OUTPUT_PATH} ({size_kb:.1f} KB)")
    if missing:
        print(f"Note: Missing {len(missing)} province(s) in source GeoJSON: {missing}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
